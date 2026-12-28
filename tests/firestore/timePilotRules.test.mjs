import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-comunica',
  firestore: {
    host: '127.0.0.1',
    port: 8088,
    rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
  },
});

const supportId = 'platform-support-francielton';
const company = 'time-pilot-company';
const base = 'artifacts/comunica-salvador/public/data/companies/' + company;
const client = (uid, companyId = company) => env.authenticatedContext(uid, { companyId }).firestore();
const config = db => doc(db, base, 'timePilot', 'config');
const record = (db, uid, id) => doc(db, base, 'timePilotUsers', uid, 'records', id.padEnd(20, '0'));
const pilot = (uid, enabled) => ({ enabled, updatedAt: serverTimestamp(), updatedBy: uid });
const punch = () => ({ kind: 'punch', createdAt: serverTimestamp(), occurredAt: serverTimestamp() });
const adjustment = () => ({
  kind: 'adjustment', createdAt: serverTimestamp(), occurredAt: new Date('2026-01-06T14:00:00Z'),
  status: 'pending', reason: 'Esqueceu a batida',
});
const review = uid => ({ status: 'approved', reviewedAt: serverTimestamp(), reviewedBy: uid });

try {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, base), {});
    await setDoc(doc(db, '_platformSupport', supportId), {enabled:true,appId:'comunica-salvador'});
    for (const uid of ['admin', 'person', 'peer', 'hr', 'hr-role', 'manager', 'limited-manager']) {
      const role = uid.endsWith('manager') ? 'Gerente' : uid === 'hr-role' ? 'Analista de RH' : '';
      const departments = [uid === 'peer' ? 'other' : 'store'];
      const permissions = { personnel: uid === 'hr', canManageCalendar: uid !== 'limited-manager' };
      await setDoc(doc(db, base, 'users', uid), { isAdmin: uid === 'admin', role, departments, permissions });
    }
    for (const department of ['store', 'other']) await setDoc(doc(db, base, 'departments', department), {});
    await setDoc(record(db, 'person', 'mark'), { kind: 'punch', createdAt: new Date(), occurredAt: new Date() });
  });

  const person = client('person');
  const admin = client('admin');
  const hr = client('hr');
  const peer = client('peer');
  const manager = client('manager');
  const limitedManager = client('limited-manager');
  const hrRole = client('hr-role');
  const outside = client('person', 'other-company');
  await assertSucceeds(getDoc(config(person)));
  await assertFails(getDoc(config(outside)));
  await assertFails(setDoc(config(person), pilot('person', true)));
  await assertFails(setDoc(record(person, 'person', 'mark'), punch()));

  const support = client(supportId);
  const tabs = db => doc(db, base, 'platformAccess', 'tabs');
  const tabPolicy = {defaultEnabled:false, tabs:{scale:true},updatedBy:supportId,updatedAt:serverTimestamp()};
  await assertFails(setDoc(tabs(admin), {...tabPolicy,updatedBy:'admin'}));
  await assertSucceeds(setDoc(tabs(support),tabPolicy));
  await assertSucceeds(getDoc(tabs(person)));
  await assertFails(getDoc(tabs(outside)));
  await assertFails(setDoc(config(admin), pilot('admin', true)));
  await assertSucceeds(setDoc(config(support), pilot(supportId, true)));
  const diagnostics = db => doc(db, base, 'timePilotUsers', 'person', 'records', '_reminderDiagnostics');
  await env.withSecurityRulesDisabled(async context => setDoc(diagnostics(context.firestore()), {example:{status:'sent'}}));
  await assertSucceeds(getDoc(diagnostics(person)));
  await assertSucceeds(getDoc(diagnostics(manager)));
  await assertFails(getDoc(diagnostics(peer)));
  await assertFails(getDoc(diagnostics(outside)));
  await assertFails(setDoc(diagnostics(admin), {example:{status:'sent'}}));
  await assertFails(getDoc(doc(person,base,'timePilotUsers','person','reminders','recent')));

  await assertFails(setDoc(record(person, 'peer', 'mark'), punch()));
  await assertFails(setDoc(record(outside, 'person', 'mark'), punch()));
  await assertFails(setDoc(record(person, 'person', 'invalid'), { ...punch(), occurredAt: new Date(0) }));
  await assertFails(setDoc(record(person, 'person', 'bypass'), punch()));
  await assertSucceeds(getDoc(record(person, 'person', 'mark')));
  await assertFails(updateDoc(record(admin, 'person', 'mark'), review('admin')));
  await assertFails(deleteDoc(record(admin, 'person', 'mark')));
  await assertFails(deleteDoc(record(person, 'person', 'mark')));
  await assertFails(getDoc(record(peer, 'person', 'mark')));
  await assertFails(getDoc(record(outside, 'person', 'mark')));

  await assertFails(setDoc(record(person, 'person', 'adjustment'), { ...adjustment(), status: 'approved' }));
  await assertSucceeds(setDoc(record(person, 'person', 'adjustment'), adjustment()));
  await assertFails(updateDoc(record(person, 'person', 'adjustment'), review('person')));
  await assertFails(updateDoc(record(hr, 'person', 'adjustment'), { ...review('hr'), reason: 'Mudou o original' }));
  await assertSucceeds(updateDoc(record(hr, 'person', 'adjustment'), review('hr')));
  await assertFails(updateDoc(record(admin, 'person', 'adjustment'), { ...review('admin'), status: 'rejected' }));
  const records = collection(hr, base, 'timePilotUsers', 'person', 'records');
  await assertSucceeds(getDocs(query(records, where('occurredAt', '>=', new Date(0)), orderBy('occurredAt', 'desc'))));

  await assertFails(setDoc(record(person, 'person', 'fakeproof'), { ...punch(), verification: 'webauthn' }));
  await assertFails(setDoc(doc(admin, '_timeDeviceKeys', 'foreign'), { credential: {} }));
  const parameters = db => doc(db, base, 'timePilot', 'parameters');
  const limits = { adjustmentDays: 7, reasonLength: 12, updatedAt: serverTimestamp(), updatedBy: 'admin' };
  await assertFails(setDoc(parameters(person), { ...limits, updatedBy: 'person' }));
  await assertFails(setDoc(parameters(admin), { ...limits, adjustmentDays: -1 }));
  await assertSucceeds(setDoc(parameters(admin), limits));
  await assertFails(setDoc(parameters(admin), {...limits, reminderFollowUp: 1}));
  await assertFails(setDoc(parameters(admin), {...limits, attendanceTolerance: 31}));
  await assertFails(setDoc(parameters(admin), {...limits, reminderFollowUp:5, attendanceTolerance:5}));
  await assertFails(getDoc(parameters(outside)));
  const recent = { ...adjustment(), occurredAt: new Date(Date.now() - 60000) };
  await assertFails(setDoc(record(person, 'person', 'short'), { ...recent, reason: 'curto' }));
  await assertFails(setDoc(record(person, 'person', 'expired'), { ...recent, occurredAt: new Date(0) }));
  await assertSucceeds(setDoc(record(person, 'person', 'recent'), recent));
  await assertFails(setDoc(record(person, 'person', 'entry'), { ...punch(), punchType: 'entry' }));
  await assertFails(setDoc(record(person, 'person', 'invalidtype'), { ...punch(), punchType: 'invalid' }));
  const typed = record(person, 'person', 'typed');
  const workStart = new Date(recent.occurredAt.toISOString().slice(0, 10) + 'T00:00:00Z');
  const entryAdjustment = { ...recent, punchType: 'entry', workStart, occurredAt: new Date(workStart.getTime() - 1000) };
  await assertFails(setDoc(typed, entryAdjustment));
  await assertSucceeds(setDoc(typed, { ...entryAdjustment, workStart: new Date(recent.occurredAt.getTime() - 3600000), occurredAt: recent.occurredAt }));
  await assertFails(updateDoc(record(hr, 'person', 'typed'), review('hr')));
  await assertSucceeds(updateDoc(record(hr, 'person', 'typed'), { ...review('hr'), reviewReason: 'Horário confirmado' }));

  const correctionStart = new Date('2026-01-05T03:00:00Z');
  const originalDate = new Date('2026-01-05T14:00:00Z');
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(record(db, 'person', 'original'), { kind:'punch', punchType:'entry', createdAt:originalDate, occurredAt:originalDate });
  });
  await assertSucceeds(setDoc(parameters(admin), { ...limits, adjustmentDays: 0 }));
  const linked = {...adjustment(), punchType:'entry', occurredAt:new Date('2026-01-05T14:30:00Z'), workStart:correctionStart,
    reason:'Corrigir horário original', replacesId:'original'.padEnd(20,'0')};
  await assertFails(setDoc(record(person, 'person','badlinked'), {...linked, replacesId:'absent'.padEnd(20,'0')}));
  await assertFails(setDoc(record(person, 'person','badlinked'), {...linked, punchType:'exit'}));
  await assertFails(setDoc(record(person, 'person','badlinked'), {...linked, occurredAt:new Date('2026-01-06T14:00:00Z')}));
  await assertFails(setDoc(record(peer, 'peer','badlinked'), linked));
  await assertSucceeds(setDoc(record(person, 'person','linked'), linked));
  await assertFails(updateDoc(record(person, 'person','linked'), {...review('person'), reviewReason:'Não pode se aprovar'}));
  await assertFails(updateDoc(record(hr, 'person','linked'), {...review('hr'), reviewedBy:'peer', reviewReason:'Não pode falsificar'}));
  await assertSucceeds(updateDoc(record(hr, 'person','linked'), {...review('hr'), reviewReason:'Conferência realizada'}));
  await assertFails(updateDoc(record(hr, 'person','original'), { occurredAt:linked.occurredAt }));
  await assertSucceeds(setDoc(record(person, 'person','pending2'), linked));
  await env.withSecurityRulesDisabled(async context => setDoc(doc(context.firestore(), base, 'timePilotUsers', 'person', 'closures', '2026-01'), {status:'closed'}));
  await assertFails(setDoc(record(person, 'person','closedlink'), linked));
  await assertFails(updateDoc(record(hr, 'person','pending2'), {...review('hr'), reviewReason:'Mês já fechado'}));
  await assertSucceeds(updateDoc(record(hr, 'person','pending2'), {...review('hr'), status:'rejected', reviewReason:'Mês já fechado'}));
  await env.withSecurityRulesDisabled(async context => deleteDoc(doc(context.firestore(), base, 'timePilotUsers', 'person', 'closures', '2026-01')));
  await assertSucceeds(setDoc(parameters(admin), limits));
  const pendingContingency = 'contingency'.padEnd(20, '0');
  const reviewedContingency = db => doc(db, base, 'timePilotUsers', 'person', 'records', 'contingencyReview_' + pendingContingency);
  await env.withSecurityRulesDisabled(async context => setDoc(record(context.firestore(), 'person', 'contingency'), {
    kind:'punch', punchType:'entry', verification:'contingency', contingencyReason:'device', createdAt:originalDate, occurredAt:originalDate,
  }));
  const verifyContingency = uid => ({kind:'contingencyReview', originalId:pendingContingency, occurredAt:originalDate,
    status:'reviewed', reviewedAt:serverTimestamp(), reviewedBy:uid, reviewReason:'Conferência da exceção'});
  await assertFails(setDoc(reviewedContingency(person), verifyContingency('person')));
  await assertFails(setDoc(reviewedContingency(peer), verifyContingency('peer')));
  await assertFails(setDoc(reviewedContingency(hr), {...verifyContingency('hr'), occurredAt:new Date(0)}));
  await assertFails(setDoc(reviewedContingency(hr), {...verifyContingency('hr'), reviewedBy:'person'}));
  await env.withSecurityRulesDisabled(async context => setDoc(doc(context.firestore(), base, 'timePilotUsers', 'person', 'closures', '2026-01'), {status:'closed'}));
  await assertFails(setDoc(reviewedContingency(hr), verifyContingency('hr')));
  await env.withSecurityRulesDisabled(async context => deleteDoc(doc(context.firestore(), base, 'timePilotUsers', 'person', 'closures', '2026-01')));
  await assertSucceeds(setDoc(reviewedContingency(hr), verifyContingency('hr')));
  await assertSucceeds(getDoc(reviewedContingency(person)));
  await assertFails(setDoc(reviewedContingency(hr), verifyContingency('hr')));
  await assertFails(deleteDoc(reviewedContingency(hr)));
  await assertFails(updateDoc(record(hr, 'person', 'contingency'), {verification:'webauthn'}));

  const companyArea = db => doc(db, base, 'timePunchAreas', 'company');
  const sectorArea = (db, sector = 'store') => doc(db, base, 'timePunchDepartments', sector);
  const area = actor => ({ name: 'Loja', latitude: -25.5, longitude: -54.5, radius: 100, updatedAt: serverTimestamp(), updatedBy: actor });
  await assertFails(setDoc(companyArea(person), area('person')));
  await assertFails(setDoc(companyArea(manager), area('manager')));
  await assertSucceeds(setDoc(companyArea(admin), area('admin')));
  await assertSucceeds(setDoc(companyArea(hrRole), area('hr-role')));
  await assertFails(getDoc(companyArea(outside)));
  await assertFails(setDoc(sectorArea(limitedManager), area('limited-manager')));
  await assertFails(setDoc(sectorArea(manager, 'other'), area('manager')));
  await assertFails(setDoc(sectorArea(manager), { ...area('manager'), radius: 0 }));
  await assertSucceeds(setDoc(sectorArea(manager), area('manager')));
  await assertFails(deleteDoc(sectorArea(peer)));
  await assertFails(setDoc(record(person, 'person', 'fakeLocation'), { ...punch(), position: area('person') }));

  const companyLocations = db => collection(companyArea(db), 'locations');
  const sectorLocations = (db, sector = 'store') => collection(sectorArea(db, sector), 'locations');
  const personalLocations = (db, uid = 'person') => collection(db, base, 'timePunchEmployees', uid, 'locations');
  await assertSucceeds(setDoc(doc(companyLocations(admin), 'first'), area('admin')));
  await assertSucceeds(setDoc(doc(companyLocations(hrRole), 'second'), area('hr-role')));
  await assertFails(getDocs(companyLocations(manager)));
  await assertFails(setDoc(doc(companyLocations(manager), 'first'), area('manager')));
  await assertSucceeds(setDoc(doc(sectorLocations(manager), 'first'), area('manager')));
  await assertSucceeds(setDoc(doc(sectorLocations(manager), 'second'), area('manager')));
  await assertFails(setDoc(doc(sectorLocations(manager, 'other'), 'first'), area('manager')));
  await assertSucceeds(getDocs(sectorLocations(manager)));
  await assertSucceeds(setDoc(doc(personalLocations(manager), 'first'), area('manager')));
  await assertSucceeds(setDoc(doc(personalLocations(admin), 'second'), area('admin')));
  await assertSucceeds(getDocs(personalLocations(manager)));
  await assertFails(getDocs(personalLocations(person)));
  await assertFails(getDocs(personalLocations(manager, 'peer')));
  await assertFails(getDocs(personalLocations(outside)));
  await assertFails(setDoc(doc(personalLocations(manager, 'peer'), 'first'), area('manager')));
  await assertFails(setDoc(doc(personalLocations(manager, 'manager'), 'first'), area('manager')));
  await assertFails(setDoc(doc(personalLocations(admin, 'unknown'), 'first'), area('admin')));
  await assertSucceeds(setDoc(doc(personalLocations(hrRole, 'peer'), 'first'), area('hr-role')));
  await assertSucceeds(deleteDoc(doc(personalLocations(manager), 'second')));
  await assertSucceeds(updateDoc(doc(person, base, 'users', 'person'), { 'notificationPreferences.point': false }));
  await assertFails(updateDoc(doc(person, base, 'users', 'person'), { 'notificationPreferences.point': 'false' }));

  const scopedReview = { ...review('manager'), reviewReason: 'Batida confirmada' };
  await assertSucceeds(setDoc(record(person, 'person', 'manual'), recent));
  await assertSucceeds(setDoc(record(peer, 'peer', 'manual'), recent));
  await assertFails(getDoc(record(manager, 'peer', 'manual')));
  await assertFails(updateDoc(record(manager, 'peer', 'manual'), scopedReview));
  await assertFails(updateDoc(record(limitedManager, 'person', 'manual'), { ...scopedReview, reviewedBy: 'limited-manager' }));
  await assertSucceeds(getDoc(record(manager, 'person', 'manual')));
  await assertSucceeds(updateDoc(record(manager, 'person', 'manual'), scopedReview));
  await assertSucceeds(updateDoc(record(hrRole, 'peer', 'manual'), { ...scopedReview, status: 'rejected', reviewedBy: 'hr-role' }));

  const schedule = db => doc(db, base, 'schedules', 'person-shift');
  await env.withSecurityRulesDisabled(context => setDoc(schedule(context.firestore()), { userId: 'person', dept: 'store' }));
  const userSchedules = db => query(collection(db, base, 'schedules'), where('userId', '==', 'person'));
  await assertSucceeds(getDocs(userSchedules(person)));
  await assertSucceeds(getDocs(userSchedules(hr)));
  await assertSucceeds(getDocs(userSchedules(manager)));
  await assertFails(getDocs(userSchedules(peer)));

  const closure = (db, uid = 'person') => doc(db, base, 'timePilotUsers', uid, 'closures', '2026-01');
  const history = (db, number, uid) => doc(closure(db, uid), 'history', String(number));
  const totals = { planned: 480, worked: 300, justified: 120, balance: -60 };
  const change = (uid, revision, status, values = totals) => ({
    status, revision, totals: values, fingerprint: 'a'.repeat(64), updatedAt: serverTimestamp(), updatedBy: uid,
    reason: revision === 1 ? 'Competência conferida' : 'Conferir lançamento',
  });
  const saveClosure = (db, payload, uid) => runTransaction(db, async tx => {
    tx.set(closure(db, uid), payload);
    tx.set(history(db, payload.revision, uid), payload);
  });
  await assertFails(setDoc(closure(hr), change('hr', 1, 'closed')));
  await assertFails(saveClosure(person, change('person', 1, 'closed')));
  await assertFails(saveClosure(hr, change('hr', 1, 'closed'), 'hr'));
  await assertFails(saveClosure(hr, change('hr', 1, 'closed', { ...totals, balance: 0 })));
  await assertSucceeds(saveClosure(hr, change('hr', 1, 'closed')));
  await assertSucceeds(getDoc(closure(person)));
  await assertFails(getDoc(closure(peer)));
  await assertFails(updateDoc(history(hr, 1), { reason: 'Alterado' }));
  await assertFails(saveClosure(hr, change('hr', 2, 'closed')));
  await assertFails(saveClosure(hr, change('hr', 2, 'open', { ...totals, worked: 360, balance: 0 })));
  await assertSucceeds(saveClosure(hr, change('hr', 2, 'open')));
  await assertSucceeds(saveClosure(hr, change('hr', 3, 'closed')));
  await assertSucceeds(getDoc(history(person, 1)));
  await assertFails(getDoc(history(outside, 1)));
  const balanceRef = (db, uid = 'person') => doc(db, base, 'timePilotUsers', uid, 'balanceSettings', 'treatment');
  const bankConfig = (actor, revision, month, changes) => ({
    changes, effectiveMonth: month, revision, updatedAt: serverTimestamp(), updatedBy: actor,
  });
  await assertFails(setDoc(balanceRef(person), bankConfig('person', 1, '2026-02', { '2026-02': 'bank' })));
  await assertFails(setDoc(balanceRef(manager), bankConfig('manager', 1, '2026-02', { '2026-02': 'bank' })));
  await assertFails(setDoc(balanceRef(hr), bankConfig('hr', 1, '2026-01', { '2026-01': 'bank' })));
  await assertFails(setDoc(balanceRef(hr), bankConfig('hr', 1, '2026-13', { '2026-13': 'bank' })));
  await assertFails(setDoc(balanceRef(hr), bankConfig('hr', 1, '2026-02', { '2026-02': 'percentage' })));
  await assertFails(setDoc(balanceRef(hr), bankConfig('hr', 1, '2026-02', { '2026-02': 'bank', '2026-03': 'overtime' })));
  await assertSucceeds(setDoc(balanceRef(hr), bankConfig('hr', 1, '2026-02', { '2026-02': 'bank' })));
  await assertFails(setDoc(balanceRef(hr), bankConfig('hr', 2, '2026-03', { '2026-02': 'overtime', '2026-03': 'overtime' })));
  await assertSucceeds(setDoc(balanceRef(hr), bankConfig('hr', 2, '2026-03', { '2026-02': 'bank', '2026-03': 'overtime' })));
  await assertSucceeds(getDoc(balanceRef(person)));
  await assertSucceeds(getDoc(balanceRef(manager)));
  await assertFails(getDoc(balanceRef(limitedManager)));
  await assertFails(getDoc(balanceRef(peer)));
  await assertFails(getDoc(balanceRef(outside)));
  await assertFails(saveClosure(hr, { ...change('hr', 4, 'open'), treatment: 'overtime' }));
  await assertSucceeds(saveClosure(hr, change('hr', 4, 'open')));
  await assertFails(saveClosure(hr, { ...change('hr', 5, 'closed'), treatment: 'percentage' }));
  await assertSucceeds(saveClosure(hr, { ...change('hr', 5, 'closed'), treatment: 'bank' }));
  await assertFails(saveClosure(hr, change('hr', 6, 'open')));
  await assertSucceeds(saveClosure(hr, { ...change('hr', 6, 'open'), treatment: 'bank' }));
  await assertSucceeds(setDoc(config(support), pilot(supportId, false)));
  await assertFails(setDoc(record(person, 'person', 'disabled'), punch()));
  await assertSucceeds(getDoc(record(person, 'person', 'mark')));
} finally {
  await env.cleanup();
}
