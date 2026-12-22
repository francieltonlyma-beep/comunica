const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const {initializeApp, deleteApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {careerInternalReview, validateCareerInternalReview} = require('../lib/careers.js');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Emulador obrigatório');
const app = initializeApp({projectId: 'demo-comunica-procurement'});
const db = getFirestore(app);
const companyId = 'career-internal-review-fixture';
const base = db.doc('artifacts/comunica-salvador/public/data/companies/' + companyId);
const actor = (uid, tenant = companyId) => ({uid, token: {companyId: tenant, isAdmin: uid === 'admin'}});
const admin = actor('admin'), reviewer = actor('reviewer'), other = actor('other');
const call = (who, action, data = {}) => careerInternalReview(who, {companyId, action, ...data});
after(() => deleteApp(app));

test('parecer e agendamento são validados', () => {
  assert.throws(() => validateCareerInternalReview({opinion:'interested', nextAction:'test', observation:'Teste'}));
  assert.throws(() => validateCareerInternalReview({opinion:'interested', nextAction:'none', observation:' '}));
  assert.equal(validateCareerInternalReview({opinion:'interested', nextAction:'interview', observation:'  Agendado  ', scheduledFor:'2026-12-23T10:00'}).observation,'Agendado');
});

test('RH compartilha com colaboradores específicos, recebe histórico e revoga acesso sem alterar a candidatura', async () => {
  await base.set({name:'Empresa fictícia', codeBlocked:false});
  await Promise.all([
    base.collection('users').doc('admin').set({name:'RH', isAdmin:true}),
    base.collection('users').doc('reviewer').set({name:'Gerente'}),
    base.collection('users').doc('other').set({name:'Outro'}),
    base.collection('users').doc('inactive').set({name:'Desligado', terminationDate:'2020-01-01'}),
    base.collection('applications').doc('application').set({name:'Candidato fictício', vacancyTitle:'Vaga fictícia', status:'received', candidateUid:'candidate', email:'private@example.test', retentionUntil:Date.now()+600000}),
  ]);
  const share = {applicationId:'application', reviewerIds:['reviewer']};
  await assert.rejects(call(reviewer,'share',share), {code:'permission-denied'});
  await assert.rejects(call(admin,'share',{...share, reviewerIds:['inactive']}), {code:'failed-precondition'});
  await call(admin,'share',share);
  await call(admin,'share',share);
  const assigned = (await call(reviewer,'listAssigned')).reviews;
  assert.equal(assigned.length,1);
  assert.equal(assigned[0].candidateName,'Candidato fictício');
  assert.equal(JSON.stringify(assigned).includes('private@example.test'),false);
  assert.deepEqual((await call(other,'listAssigned')).reviews,[]);
  await assert.rejects(call(actor('reviewer','other-company'),'listAssigned'),{code:'permission-denied'});
  await assert.rejects(call(other,'listApplication',{applicationId:'application'}),{code:'permission-denied'});
  const reviewId = assigned[0].id;
  const response = {reviewId, opinion:'interested', nextAction:'test', observation:'Teste agendado', scheduledFor:'2026-12-23T10:00'};
  await assert.rejects(call(other,'respond',response),{code:'permission-denied'});
  await assert.rejects(call(other,'download',{reviewId}),{code:'permission-denied'});
  await call(reviewer,'respond',response);
  await call(reviewer,'respond',{...response, nextAction:'interview', observation:'Entrevista marcada'});
  const report = (await call(admin,'listApplication',{applicationId:'application'})).reviews;
  assert.equal(report[0].history.length,2);
  assert.equal(report[0].history[1].observation,'Entrevista marcada');
  assert.equal((await base.collection('applications').doc('application').get()).data().status,'received');
  await call(admin,'revoke',{applicationId:'application',reviewId});
  assert.deepEqual((await call(reviewer,'listAssigned')).reviews,[]);
  await assert.rejects(call(reviewer,'respond',response),{code:'permission-denied'});
  await assert.rejects(call(reviewer,'download',{reviewId}),{code:'permission-denied'});
  assert.equal((await call(admin,'listApplication',{applicationId:'application'})).reviews[0].history.length,2);
  await call(admin,'share',share);
  await base.collection('applications').doc('application').update({retentionUntil:Date.now()-1});
  assert.deepEqual((await call(reviewer,'listAssigned')).reviews,[]);
  await assert.rejects(call(reviewer,'respond',response),{code:'failed-precondition'});
  await assert.rejects(call(reviewer,'download',{reviewId}),{code:'failed-precondition'});
});
