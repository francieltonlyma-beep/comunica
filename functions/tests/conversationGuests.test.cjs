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
const verified = {uid: 'guest-verified', token: {phone_number: '+5545999000000', firebase: {sign_in_provider: 'phone'}}};
const anotherPhone = {...verified, uid: 'another-guest'};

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

test('convite de uso individual exige telefone confirmado e limita dados e mensagens à conversa', async () => {
  const {call, asMember, thread, messages} = await fixture('guest-case');
  await assert.rejects(call('create', asMember(internal)), {code: 'permission-denied'});
  const {invite} = await call('create', asMember(owner));
  const key = {inviteId: invite.id};
  assert.deepEqual(await call('inspect', undefined, key), {available: true});
  await assert.rejects(call('join', {...verified, token: {...verified.token, firebase: {sign_in_provider: 'custom'}}},
    {...key, name: 'Convidada'}), {code: 'unauthenticated'});
  await assert.rejects(call('read', verified, key), {code: 'permission-denied'});
  const view = await call('join', verified, {...key, name: '  Convidada Externa  '});
  assert.deepEqual(view, {subject: 'Assunto', closed: false, messages: []});
  await assert.rejects(call('join', anotherPhone, {...key, name: 'Outra pessoa'}), {code: 'permission-denied'});

  const timestamp = Date.now();
  await Promise.all([
    messages.doc('public').set({...thread, timestamp, content: 'Olá, convidada'}),
    messages.doc('restricted').set({...thread, timestamp, content: 'Tem anexo', attachment: {name:'privado.pdf'}}),
    messages.doc('activity').set({...thread, timestamp, content: 'Atividade interna', activity: {status:'pending'}}),
    messages.doc('earlier').set({...thread, timestamp: timestamp - 60000}),
    messages.doc('other-thread').set({...thread, timestamp, threadId: 'thread-other', content: 'Outro assunto'}),
  ]);
  const send = {...key, clientId: 'ed3c73fb-52c0-46c3-ab46-2ca9aa186c19', text: 'Olá, equipe'};
  await call('send', verified, send);
  await call('send', verified, send);
  const result = await call('read', verified, key);
  assert.deepEqual(result.messages.map(message => message.text), ['Olá, convidada', 'Olá, equipe']);
  assert.equal(result.messages[1].mine, true);
  assert.equal(result.messages[1].sender, 'Convidada Externa (convidado)');
  const stored = (await messages.doc(result.messages[1].id).get()).data();
  assert.deepEqual(stored.participants, [owner.uid, internal.uid]);
  assert.ok(!JSON.stringify(stored).includes(verified.token.phone_number));

  await call('revoke', asMember(owner), key);
  await assert.rejects(call('read', verified, key), {code:'permission-denied'});
});

test('convite respeita vencimento, conclusão, liberação da aba e conversas de serviço', async () => {
  const {call, asMember, anchor, base, threadId} = await fixture('guest-limits');
  const start = () => call('create', asMember(owner));
  const {invite} = await start();
  const key = {inviteId: invite.id};
  await call('join', verified, {...key, name: 'Convidada'});
  await anchor.update({completedAt: Date.now()});
  assert.equal((await call('read', verified, key)).closed, true);
  await assert.rejects(call('send', verified, key), {code:'failed-precondition'});
  await assert.rejects(start(), {code:'failed-precondition'});
  await anchor.update({completedAt: null});
  await base.collection('platformAccess').doc('tabs').set({defaultEnabled:true, tabs:{inbox:false}});
  await assert.rejects(call('read', verified, key), {code:'permission-denied'});
  await base.collection('platformAccess').doc('tabs').set({defaultEnabled:true});
  await base.collection('_conversationGuests').doc(threadId).collection('invites').doc(invite.id).update({expiresAt: Date.now() - 1000});
  await assert.rejects(call('read', verified, key), {code:'permission-denied'});
  await anchor.update({serviceRequest: true});
  await assert.rejects(start(), {code:'permission-denied'});
});
