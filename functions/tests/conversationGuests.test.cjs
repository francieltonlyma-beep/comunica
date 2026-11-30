const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const {initializeApp, deleteApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {conversationGuests} = require('../lib/conversationGuests.js');

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulador obrigatório.');
const app = initializeApp({projectId: 'demo-comunica-procurement'}, 'conversation-guests-tests');
const db = getFirestore(app);
after(() => deleteApp(app));

const owner = {uid: 'owner', token: {}};
const internal = {uid: 'member', token: {}};
const guestPhone = '+5545999000000';
const whatsappPhone = '(45) 99900-0001';
const guestSecret = 'a'.repeat(64);
const otherSecret = 'b'.repeat(64);

async function fixture(companyId, properties = {}) {
  const threadId = 'thread-123';
  const base = db.doc(`artifacts/comunica-salvador/public/data/companies/${companyId}`);
  const messages = base.collection('messages');
  const anchor = messages.doc('msg-123');
  const thread = {threadId, senderId: owner.uid, senderName: 'Organizador', content: 'Histórico interno',
    subject: 'Assunto', timestamp: Date.now() - 5000, participants: [owner.uid, internal.uid], ...properties};
  await Promise.all([
    base.set({name: 'Empresa fictícia'}),
    base.collection('users').doc(owner.uid).set({name:'Organizador'}),
    base.collection('conversationTickets').doc(threadId).set({messageId: anchor.id, createdBy: owner.uid}),
    anchor.set(thread),
  ]);
  const asMember = actor => ({...actor, token: {companyId}});
  const call = (action, auth, data = {}) => conversationGuests(db, auth, {action, companyId, threadId, ...data});
  return {call, anchor, base, thread, messages, asMember, threadId};
}

test('convite exige aprovação do autor com o número e o código recebidos pelo WhatsApp', async () => {
  const {call, asMember, thread, messages} = await fixture('guest-case');
  const host = asMember(owner);
  await assert.rejects(call('create', asMember(internal), {whatsappPhone}), {code: 'permission-denied'});
  await assert.rejects(call('create', host, {whatsappPhone: '12'}), {code: 'invalid-argument'});
  const {invite} = await call('create', host, {whatsappPhone});
  const key = {inviteId: invite.id, guestSecret};
  await assert.rejects(call('inspect', undefined, key), {code: 'permission-denied'});
  await assert.rejects(call('request', undefined, {...key, name: 'Convidada', phone: '12'}), {code: 'invalid-argument'});
  const request = {...key, name: '  Convidada Externa  ', phone: guestPhone};
  const pending = await call('request', undefined, request);
  assert.equal(pending.waiting, true);
  assert.match(pending.code, /^\d{8}$/);
  assert.equal(pending.whatsappPhone, '+5545999000001');
  assert.deepEqual(await call('request', undefined, request), pending);
  assert.deepEqual(await call('read', undefined, key), pending);
  assert.equal(pending.subject, undefined);
  await assert.rejects(call('send', undefined, key), {code: 'permission-denied'});
  await assert.rejects(call('read', undefined, {...key, guestSecret: otherSecret}), {code: 'permission-denied'});
  const list = await call('list', host);
  assert.equal(list.invites[0].pendingName, 'Convidada Externa');
  assert.equal(list.invites[0].code, undefined);
  assert.equal(list.invites[0].phone, undefined);

  const approval = {inviteId: invite.id, code: pending.code, phone: '(45) 99900-0000'};
  await assert.rejects(call('approve', asMember(internal), approval), {code: 'permission-denied'});
  await assert.rejects(call('approve', host, {...approval, phone: '+5545999000999'}), {code: 'invalid-argument'});
  await assert.rejects(call('approve', host, {...approval, code: '9'}), {code: 'invalid-argument'});
  await call('approve', host, approval);
  await assert.rejects(call('approve', host, approval), {code: 'failed-precondition'});
  assert.deepEqual(await call('read', undefined, key), {subject: 'Assunto', closed: false, messages: []});
  await assert.rejects(call('request', undefined, {...request, guestSecret: otherSecret}), {code: 'permission-denied'});

  const timestamp = Date.now();
  await Promise.all([
    messages.doc('public').set({...thread, timestamp, content: 'Olá, convidada'}),
    messages.doc('restricted').set({...thread, timestamp, content: 'Tem anexo', attachment: {name:'privado.pdf'}}),
    messages.doc('activity').set({...thread, timestamp, content: 'Atividade interna', activity: {status:'pending'}}),
    messages.doc('earlier').set({...thread, timestamp: timestamp - 60000}),
    messages.doc('other-thread').set({...thread, timestamp, threadId: 'thread-other', content: 'Outro assunto'}),
  ]);
  const send = {...key, clientId: 'ed3c73fb-52c0-46c3-ab46-2ca9aa186c19', text: 'Olá, equipe'};
  await call('send', undefined, send);
  await call('send', undefined, send);
  const result = await call('read', undefined, key);
  assert.deepEqual(result.messages.map(message => message.text), ['Olá, convidada', 'Olá, equipe']);
  assert.equal(result.messages[1].mine, true);
  assert.equal(result.messages[1].sender, 'Convidada Externa (convidado)');
  const stored = (await messages.doc(result.messages[1].id).get()).data();
  assert.deepEqual(stored.participants, [owner.uid, internal.uid]);
  assert.ok(!JSON.stringify(stored).includes(guestPhone));

  await call('revoke', asMember(owner), key);
  await assert.rejects(call('read', undefined, key), {code:'permission-denied'});
});

test('convite respeita vencimento, conclusão, liberação da aba e conversas de serviço', async () => {
  const {call, asMember, anchor, base, threadId} = await fixture('guest-limits');
  const host = asMember(owner);
  const start = () => call('create', host, {whatsappPhone});
  const {invite} = await start();
  const key = {inviteId: invite.id, guestSecret};
  const inviteDoc = base.collection('_conversationGuests').doc(threadId).collection('invites').doc(invite.id);
  const request = {...key, name: 'Convidada', phone: guestPhone};
  const first = await call('request', undefined, request);
  await call('reject', host, key);
  assert.deepEqual(await call('read', undefined, key), {waiting: false});
  await assert.rejects(call('approve', host, {...key, code: first.code, phone: guestPhone}), {code:'failed-precondition'});
  const second = await call('request', undefined, request);
  await inviteDoc.update({'pending.expiresAt': Date.now() - 1000});
  await assert.rejects(call('approve', host, {...key, code: second.code, phone: guestPhone}), {code:'failed-precondition'});
  const third = await call('request', undefined, request);
  await call('approve', host, {...key, code: third.code, phone: guestPhone});
  assert.equal((await inviteDoc.get()).get('pending'), undefined);
  await anchor.update({completedAt: Date.now()});
  assert.equal((await call('read', undefined, key)).closed, true);
  await assert.rejects(call('send', undefined, key), {code:'failed-precondition'});
  await assert.rejects(start(), {code:'failed-precondition'});
  await anchor.update({completedAt: null});
  await base.collection('platformAccess').doc('tabs').set({defaultEnabled:true, tabs:{inbox:false}});
  await assert.rejects(call('read', undefined, key), {code:'permission-denied'});
  await base.collection('platformAccess').doc('tabs').set({defaultEnabled:true});
  await inviteDoc.update({expiresAt: Date.now() - 1000});
  await assert.rejects(call('read', undefined, key), {code:'permission-denied'});
  await anchor.update({serviceRequest: true});
  await assert.rejects(start(), {code:'permission-denied'});
});
