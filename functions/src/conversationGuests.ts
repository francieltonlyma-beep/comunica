import {randomBytes} from 'node:crypto';
import type {Firestore, Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';

type Identity = {uid: string; token: Record<string, unknown>};
const lifetime = 24 * 60 * 60 * 1000;
const identifier = /^[a-zA-Z0-9_-]{1,160}$/;
const inviteIdentifier = /^[a-f0-9]{48}$/;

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

  if (action === 'list' || action === 'create' || action === 'revoke') {
    if (!auth || auth.token.companyId !== companyId || auth.token.isDeveloper === true) throw unavailable();
    return database.runTransaction(async transaction => {
      const {thread, ownerId} = await getConversation(transaction);
      if (ownerId !== auth.uid) throw unavailable();
      if (action === 'revoke') {
        if (!inviteIdentifier.test(inviteId)) throw unavailable();
        transaction.delete(invitations.doc(inviteId));
        return {revoked: true};
      }
      const active = await transaction.get(invitations.where('expiresAt', '>', now).orderBy('expiresAt').limit(10));
      if (action === 'list') {
        return {invites: active.docs.map(invite => ({
          id: invite.id, expiresAt: invite.get('expiresAt'), name: String(invite.get('guestName') || ''),
        }))};
      }
      if (thread.completedAt) throw new HttpsError('failed-precondition', 'Reabra a conversa antes de criar um convite.');
      if (active.size >= 10) throw new HttpsError('resource-exhausted', 'Revogue um convite ativo para criar outro.');
      const id = randomBytes(24).toString('hex');
      const expiresAt = now + lifetime;
      transaction.create(invitations.doc(id), {createdAt: now, expiresAt});
      return {invite: {id, expiresAt, name: ''}};
    });
  }

  if (!inviteIdentifier.test(inviteId)) throw unavailable();
  const invitation = invitations.doc(inviteId);
  if (action === 'inspect') {
    return database.runTransaction(async transaction => {
      const invite = await transaction.get(invitation);
      if (!invite.exists || Number(invite.get('expiresAt')) <= now) throw unavailable();
      await getConversation(transaction);
      return {available: true};
    });
  }
  if (!['join', 'read', 'send'].includes(String(action))) throw unavailable();
  const provider = (auth?.token.firebase as {sign_in_provider?: string} | undefined)?.sign_in_provider;
  if (!auth || provider !== 'phone' || typeof auth.token.phone_number !== 'string' ||
    !/^\+[1-9]\d{7,14}$/.test(auth.token.phone_number)) {
    throw new HttpsError('unauthenticated', 'Confirme seu telefone por SMS para participar.');
  }

  const access = await database.runTransaction(async transaction => {
    const invite = await transaction.get(invitation);
    if (!invite.exists || Number(invite.get('expiresAt')) <= now) throw unavailable();
    const {thread, ownerId} = await getConversation(transaction);
    const guestUid = invite.get('guestUid');
    if ((guestUid && guestUid !== auth.uid) || (!guestUid && action !== 'join')) throw unavailable();
    let guestName = String(invite.get('guestName') || '');
    if (!guestUid) {
      guestName = typeof input.name === 'string' ? input.name.replace(/\s+/gu, ' ').trim() : '';
      if (guestName.length < 2 || guestName.length > 100 || !/\p{L}/u.test(guestName)) {
        throw new HttpsError('invalid-argument', 'Informe seu nome para participar.');
      }
    }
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
    if (!guestUid) transaction.update(invitation, {guestUid: auth.uid, guestName});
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
