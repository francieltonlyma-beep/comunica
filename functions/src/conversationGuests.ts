import {createHash, randomBytes, randomInt} from 'node:crypto';
import {FieldValue} from 'firebase-admin/firestore';
import type {Firestore, Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';

type Identity = {uid: string; token: Record<string, unknown>};
const lifetime = 24 * 60 * 60 * 1000;
const identifier = /^[a-zA-Z0-9_-]{1,160}$/;
const inviteIdentifier = /^[a-f0-9]{48}$/;

const confirmationLifetime = 10 * 60 * 1000;

function normalizePhone(value: unknown) {
  if (typeof value !== 'string' || !/^[+0-9().\s-]{8,32}$/.test(value)) return '';
  const digits = value.replace(/\D/g, '');
  const international = value.trim().startsWith('+');
  if (!international && !/^[1-9]\d{9,10}$/.test(digits)) return '';
  const phone = international ? `+${digits}` : `+55${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : '';
}

export async function conversationGuests(database: Firestore, auth: Identity | undefined, input: Record<string, unknown> = {}) {
  const action = input.action;
  const companyId = String(input.companyId || '');
  const threadId = String(input.threadId || '');
  const inviteId = String(input.inviteId || '');
  if (!identifier.test(companyId) || !identifier.test(threadId)) {
    throw new HttpsError('invalid-argument', 'Link de conversa inválido.');
  }
  const company = database.doc(`artifacts/comunica-salvador/public/data/companies/${companyId}`);
  const messages = company.collection('messages');
  const ticket = company.collection('conversationTickets').doc(threadId);
  const invitations = company.collection('_conversationGuests').doc(threadId).collection('invites');
  const now = Date.now();
  const unavailable = () => new HttpsError('permission-denied', 'O convite está indisponível, expirou ou foi usado por outro convidado.');

  async function getConversation(transaction: Transaction) {
    const [organization, tabs, record] = await Promise.all([
      transaction.get(company), transaction.get(company.collection('platformAccess').doc('tabs')), transaction.get(ticket),
    ]);
    if (!organization.exists || organization.get('codeBlocked') === true ||
      (tabs.exists && (tabs.get('tabs.inbox') ?? tabs.get('defaultEnabled')) !== true)) throw unavailable();
    const anchorId = record.get('messageId');
    const ownerId = record.get('createdBy');
    if (typeof anchorId !== 'string' || !identifier.test(anchorId) || typeof ownerId !== 'string' || !identifier.test(ownerId)) {
      throw unavailable();
    }
    const [anchor, owner] = await Promise.all([
      transaction.get(messages.doc(anchorId)), transaction.get(company.collection('users').doc(ownerId)),
    ]);
    const thread = anchor.data();
    if (!thread || !owner.exists || owner.get('isDeveloper') === true || thread.threadId !== threadId ||
      thread.senderId !== ownerId || thread.serviceRequest || !Array.isArray(thread.participants) ||
      !thread.participants.includes(ownerId)) throw unavailable();
    return {thread, ownerId};
  }

  const invitation = inviteIdentifier.test(inviteId) ? invitations.doc(inviteId) : null;
  if (['list', 'create', 'revoke', 'approve', 'reject'].includes(String(action))) {
    if (!auth || auth.token.companyId !== companyId || auth.token.isDeveloper === true) throw unavailable();
    return database.runTransaction(async transaction => {
      const {thread, ownerId} = await getConversation(transaction);
      if (ownerId !== auth.uid) throw unavailable();
      if (action === 'approve' || action === 'reject' || action === 'revoke') {
        if (!invitation) throw unavailable();
        if (action === 'revoke') {
          transaction.delete(invitation);
          return {revoked: true};
        }
        const invite = await transaction.get(invitation);
        const pending = invite.get('pending');
        if (!invite.exists || invite.get('expiresAt') <= now || !pending || pending.expiresAt <= now) {
          throw new HttpsError('failed-precondition', 'O pedido venceu. Peça ao convidado para gerar outro código.');
        }
        if (action === 'reject') {
          transaction.update(invitation, {pending: FieldValue.delete()});
          return {rejected: true};
        }
        if (normalizePhone(input.phone) !== pending.phone || String(input.code || '').trim() !== pending.code) {
          throw new HttpsError('invalid-argument', 'O número do remetente ou o código não corresponde ao pedido.');
        }
        transaction.update(invitation, {
          guestProof: pending.proof, guestName: pending.name, pending: FieldValue.delete(),
        });
        return {approved: true, name: pending.name};
      }
      const active = await transaction.get(invitations.where('expiresAt', '>', now).orderBy('expiresAt').limit(10));
      if (action === 'list') {
        return {invites: active.docs.map(invite => {
          const pending = invite.get('pending');
          return {id: invite.id, expiresAt: invite.get('expiresAt'), name: String(invite.get('guestName') || ''),
            whatsapp: Boolean(invite.get('whatsappPhone')),
            pendingName: pending?.expiresAt > now ? String(pending.name) : ''};
        })};
      }
      if (thread.completedAt) throw new HttpsError('failed-precondition', 'Reabra a conversa antes de criar um convite.');
      if (active.size >= 10) throw new HttpsError('resource-exhausted', 'Revogue um convite ativo para criar outro.');
      const whatsappPhone = normalizePhone(input.whatsappPhone);
      if (!whatsappPhone) throw new HttpsError('invalid-argument', 'Informe o WhatsApp que receberá o código, com DDD.');
      const id = randomBytes(24).toString('hex');
      const expiresAt = now + lifetime;
      transaction.create(invitations.doc(id), {createdAt: now, expiresAt, whatsappPhone});
      return {invite: {id, expiresAt, name: '', whatsapp: true, pendingName: ''}};
    });
  }

  const secret = typeof input.guestSecret === 'string' ? input.guestSecret : '';
  if (!invitation || !['request', 'read', 'send'].includes(String(action)) || !/^[a-f0-9]{64}$/.test(secret)) {
    throw unavailable();
  }
  const proof = createHash('sha256').update(secret).digest('hex');
  const access = await database.runTransaction(async transaction => {
    const invite = await transaction.get(invitation);
    if (!invite.exists || invite.get('expiresAt') <= now) throw unavailable();
    const whatsappPhone = invite.get('whatsappPhone');
    if (!whatsappPhone) throw new HttpsError('failed-precondition', 'Este link foi criado para SMS. Peça um novo convite por WhatsApp.');
    const {thread, ownerId} = await getConversation(transaction);
    const approved = invite.get('guestProof');
    const pending = invite.get('pending');
    const awaitingApproval = pending && pending.expiresAt > now;
    if (approved && approved !== proof) throw unavailable();
    if (!approved && action === 'request') {
      if (awaitingApproval) {
        if (pending.proof !== proof) throw new HttpsError('resource-exhausted', 'Já existe um pedido em análise. Aguarde ou fale com quem enviou o convite.');
        return {waiting: true, code: pending.code, expiresAt: pending.expiresAt, whatsappPhone};
      }
      const name = typeof input.name === 'string' ? input.name.replace(/\s+/gu, ' ').trim() : '';
      const phone = normalizePhone(input.phone);
      if (name.length < 2 || name.length > 100 || !/\p{L}/u.test(name)) {
        throw new HttpsError('invalid-argument', 'Informe seu nome para participar.');
      }
      if (!phone) throw new HttpsError('invalid-argument', 'Informe o número do seu WhatsApp com DDD.');
      const code = String(randomInt(0, 100000000)).padStart(8, '0');
      const expiresAt = Math.min(now + confirmationLifetime, invite.get('expiresAt'));
      transaction.update(invitation, {pending: {name, phone, proof, code, expiresAt}});
      return {waiting: true, code, expiresAt, whatsappPhone};
    }
    if (!approved) {
      if (action === 'read' && awaitingApproval && pending.proof === proof) {
        return {waiting: true, code: pending.code, expiresAt: pending.expiresAt, whatsappPhone};
      }
      if (action === 'read' && !awaitingApproval) return {waiting: false};
      throw unavailable();
    }
    const guestName = String(invite.get('guestName') || '');
    const guestSenderId = `guest-${inviteId}`;
    if (action === 'send') {
      if (thread.completedAt) throw new HttpsError('failed-precondition', 'Esta conversa está concluída.');
      const text = typeof input.text === 'string' ? input.text.trim() : '';
      const clientId = String(input.clientId || '');
      if (!text || text.length > 4000 || !/^[a-f0-9-]{36}$/.test(clientId)) {
        throw new HttpsError('invalid-argument', 'Escreva uma mensagem de até 4.000 caracteres.');
      }
      const ref = messages.doc(`msg-${guestSenderId}-${clientId}`);
      const existing = await transaction.get(ref);
      if (existing.exists) return null;
      if (now - Number(invite.get('lastSentAt') || 0) < 1500) {
        throw new HttpsError('resource-exhausted', 'Aguarde um instante antes de enviar novamente.');
      }
      transaction.create(ref, {
        id: ref.id, threadId, subject: String(thread.subject || 'Conversa'),
        participants: thread.participants, senderId: guestSenderId, senderName: `${guestName} (convidado)`,
        content: text, timestamp: now, readBy: [], ticketNumber: thread.ticketNumber ?? null,
        mutedBy: thread.mutedBy ?? [], pinnedBy: thread.pinnedBy ?? [], archivedBy: thread.archivedBy ?? [],
      });
      transaction.update(invitation, {lastSentAt: now});
      return null;
    }

    const history = await transaction.get(messages.where('threadId', '==', threadId));
    const visibleMessages = history.docs.flatMap(message => {
      const data = message.data();
      return typeof data.timestamp === 'number' && data.timestamp >= Number(invite.get('createdAt')) &&
        data.senderId !== 'system' && !data.serviceRequest && !data.activity &&
        !data.attachment && typeof data.content === 'string' && data.content.trim() &&
        Array.isArray(data.participants) && data.participants.includes(ownerId)
        ? [{id: message.id, sender: String(data.senderName || 'Participante'), text: data.content,
          mine: data.senderId === guestSenderId, timestamp: data.timestamp}] : [];
    }).sort((a, b) => a.timestamp - b.timestamp).slice(-100);
    return {subject: String(thread.subject || 'Conversa'), closed: Boolean(thread.completedAt), messages: visibleMessages};
  });
  return access ?? {sent: true};
}
