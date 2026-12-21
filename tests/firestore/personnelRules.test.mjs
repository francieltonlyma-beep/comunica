import assert from 'node:assert/strict';
import { removeSelectedPayroll, savePayrollRevision, setPayrollRemoved } from '../../src/payrollPersistence.js';
import { emptyPayroll } from '../../src/payrollModel.js';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  Bytes,
  collection,
  doc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
const env = await initializeTestEnvironment({
  projectId: 'demo-comunica',
  firestore: {
    host: '127.0.0.1',
    port: 8088,
    rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
  },
});
const company = 'rh-company',
  base = 'artifacts/comunica-salvador/public/data/companies/' + company;
const client = (uid, companyId = company) => env.authenticatedContext(uid, { companyId }).firestore();
const ref = (db, path) => doc(db, base + '/' + path);
const value = {
  employeeId: 'person',
  employeeName: 'Colaborador',
  owner: 'manager',
  kind: 'exam',
  title: 'Periódico',
  due: '2026-12-10',
  effective: '',
  nextDate: '',
  status: 'A agendar',
  checks: [],
  note: 'Restrito',
  instruction: 'Liberar para compromisso',
  hasFile: true,
};
const path = 'hrConfidential/case1';
function save(uid, previous = '', revision = 'a', document = path, fields = value) {
  const db = client(uid),
    batch = writeBatch(db);
  const row = { ...fields, updatedAt: serverTimestamp(), updatedBy: uid, previous, revision };
  batch.set(ref(db, document), row);
  batch.set(ref(db, document + '/history/' + revision), row);
  batch.set(ref(db, document + '/files/' + revision), {
    pdf: Bytes.fromUint8Array(new Uint8Array([37, 80, 68, 70])),
  });
  batch.set(ref(db, 'hrAssignments/' + document.split('/')[1]), {
    source: document.split('/')[0],
    owner: 'manager',
    employeeName: 'Colaborador',
    due: value.due,
    instruction: value.instruction,
    completed: false,
  });
  return batch.commit();
}
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, base), {});
    for (const [id, permissions] of Object.entries({
      person: {},
      manager: {},
      general: { personnel: true },
      hr: { personnel: true, personnelPrivate: true },
      admin: {},
    })) {
      await setDoc(ref(db, 'users/' + id), { permissions, isAdmin: id === 'admin' });
    }
  });
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(ref(ctx.firestore(), 'employeeIdentifiers/person'), {externalCode:'001', externalKey:'001', internalCode:'EMP-000001'});
  });
  await assertSucceeds(getDocs(collection(client('hr'), base + '/employeeIdentifiers')));
  await assertSucceeds(getDoc(ref(client('person'), 'employeeIdentifiers/person')));
  await assertFails(getDoc(ref(client('general'), 'employeeIdentifiers/person')));
  await assertFails(getDocs(collection(client('person'), base + '/employeeIdentifiers')));
  await assertFails(getDoc(ref(client('hr','other'), 'employeeIdentifiers/person')));
  await assertFails(updateDoc(ref(client('hr'), 'employeeIdentifiers/person'), {internalCode:'EMP-999999'}));
  await assertFails(setDoc(ref(client('admin'), 'employeeIdentifierCounters/sequence'), {last:999999}));
  await assertFails(save('general'));
  await assertSucceeds(save('hr'));
  await assertSucceeds(save('hr', 'a', 'b'));
  await assertFails(save('hr', 'a', 'c'));
  await assertFails(setDoc(ref(client('hr'), path + '/history/a'), {}));
  await assertSucceeds(save('general', '', 'initial', 'hrCases/admit', { ...value, kind: 'admission' }));
  await assertFails(save('general', '', 'bad', 'hrCases/fake'));
  for (const uid of ['person', 'manager', 'general']) {
    await assertFails(getDoc(ref(client(uid), path)));
    await assertFails(getDoc(ref(client(uid), path + '/files/a')));
    await assertFails(getDocs(collection(client(uid), base + '/' + path + '/history')));
  }
  await assertFails(getDoc(ref(client('hr', 'other'), path)));
  await assertSucceeds(getDoc(ref(client('admin'), path + '/files/a')));
  const manager = client('manager');
  const assigned = await assertSucceeds(
    getDocs(query(collection(manager, base + '/hrAssignments'), where('owner', '==', 'manager'))),
  );
  assert.equal(assigned.size, 2);
  assert.equal(assigned.docs[0].data().note, undefined);
  await assertSucceeds(updateDoc(ref(manager, 'hrAssignments/case1'), { completed: true }));
  await assertFails(updateDoc(ref(manager, 'hrAssignments/case1'), { owner: 'person' }));
  await assertFails(getDoc(ref(client('person'), 'hrAssignments/case1')));
  const goalPath = 'development/person/goals/goal1';
  const goal = () => ({
    title: 'Aprimorar a operação', due: '2026-12-20', status: 'active', nextStep: 'Acompanhar treinamento',
    feedback: '', feedbackAt: null, revision: 1, updatedAt: serverTimestamp(),
  });
  await assertFails(setDoc(ref(client('person'), goalPath), goal()));
  await assertFails(setDoc(ref(client('general'), goalPath), goal()));
  await assertSucceeds(setDoc(ref(client('hr'), goalPath), goal()));
  await assertSucceeds(getDoc(ref(client('person'), goalPath)));
  await assertSucceeds(getDocs(collection(client('person'), base + '/development/person/goals')));
  await assertFails(getDoc(ref(client('person', 'other'), goalPath)));
  await assertFails(getDoc(ref(client('manager'), goalPath)));
  await assertFails(getDocs(collection(client('manager'), base + '/development/person/goals')));
  await assertFails(updateDoc(ref(client('person'), goalPath), { title: 'Tentativa de editar' }));
  await assertFails(setDoc(ref(client('hr'), goalPath), goal()));
  await assertSucceeds(updateDoc(ref(client('admin'), goalPath), {
    feedback: 'Bom progresso', feedbackAt: serverTimestamp(), revision: 2, updatedAt: serverTimestamp(),
  }));
  assert.equal((await getDoc(ref(client('person'), goalPath))).data().feedback, 'Bom progresso');
  const linkedGoal = 'development/person/goals/linked-goal';
  await assertFails(setDoc(ref(client('general'), linkedGoal), {...goal(), sourceActivityKey:'standalone:activity1'}));
  await assertSucceeds(setDoc(ref(client('hr'), linkedGoal), {...goal(), sourceActivityKey:'standalone:activity1'}));
  await assertFails(updateDoc(ref(client('hr'), linkedGoal), {
    sourceActivityKey:'standalone:activity2', revision:2, updatedAt:serverTimestamp(),
  }));
  await assertFails(setDoc(ref(client('hr'), 'development/person/goals/malformed'), {...goal(), sourceActivityKey:'unexpected/path'}));
  const progressPath = 'development/person/progress/goal1';
  const progress = () => ({ progress: 'Treinamento concluído', difficulty: '', updatedAt: serverTimestamp() });
  await assertFails(setDoc(ref(client('manager'), progressPath), progress()));
  await assertFails(setDoc(ref(client('hr'), progressPath), progress()));
  await assertFails(setDoc(ref(client('person'), 'development/person/progress/missing'), progress()));
  await assertFails(setDoc(ref(client('person'), progressPath), { ...progress(), status: 'done' }));
  await assertSucceeds(setDoc(ref(client('person'), progressPath), progress()));
  await assertSucceeds(getDoc(ref(client('hr'), progressPath)));
  await assertFails(getDoc(ref(client('manager'), progressPath)));

  const reviewPath = 'careerReviews/person';
  const reviewData = uid => ({
    employeeName: 'Colaborador', nextDate: '', revision: 1, status: 'closed',
    decision: 'maintain', note: 'Revisado', updatedAt: serverTimestamp(), updatedBy: uid,
  });
  function saveReview(uid, revision = 1, data = {}, action = 'decide') {
    const db = client(uid);
    const batch = writeBatch(db);
    const review = { ...reviewData(uid), revision, ...data };
    batch.set(ref(db, reviewPath), review);
    batch.set(ref(db, reviewPath + '/history/' + revision), { ...review, action });
    return batch.commit();
  }
  await assertFails(setDoc(ref(client('hr'), reviewPath), reviewData('hr')));
  await assertFails(saveReview('person'));
  await assertSucceeds(saveReview('hr'));
  await assertSucceeds(getDocs(collection(client('hr'), base + '/careerReviews')));
  await assertFails(getDoc(ref(client('person'), reviewPath)));
  await assertFails(getDoc(ref(client('hr', 'other'), reviewPath)));
  await assertFails(saveReview('hr'));
  await assertSucceeds(saveReview('admin', 2, { nextDate: '2026-12-29', status: 'scheduled', decision: 'raise' }));
  await assertSucceeds(saveReview('hr', 3, { status: 'ready', decision: 'raise', note: 'Revisado' }, 'ready'));
  await assertSucceeds(saveReview('hr', 4, { nextDate: '2026-12-30', status: 'scheduled', decision: 'raise' }, 'schedule'));
  await assertFails(updateDoc(ref(client('hr'), reviewPath + '/history/1'), { note: 'Editar histórico' }));
  const salaryPath = role => 'salaryPlans/' + role;
  const payrollPath = 'payrollCycles/person_2026-10';
  function savePayroll(uid, revision, values = { ...emptyPayroll, base: '2000' }, writeHistory = true, changeReason) {
    const db = client(uid), batch = writeBatch(db);
    const data = { person: 'person', month: '2026-10', values, note: 'Fechamento', revision,
      ...(changeReason === undefined ? {} : { changeReason }),
      updatedBy: uid, updatedAt: serverTimestamp() };
    batch.set(ref(db, payrollPath), data);
    if (writeHistory) batch.set(ref(db, payrollPath + '/history/' + revision), data);
    return batch.commit();
  }
  await assertFails(savePayroll('general', 1));
  await assertFails(savePayroll('hr', 1, { ...emptyPayroll, base: '-1' }));
  await assertFails(savePayroll('hr', 1, { ...emptyPayroll, base: '2000' }, false));
  await assertFails(savePayroll('hr', 1, { ...emptyPayroll, base: '2000#0' }));
  await assertFails(savePayroll('hr', 1, { ...emptyPayroll, base: 2000 }));
  const legacyPayroll = Object.fromEntries(Object.entries({ ...emptyPayroll, base: '2000' }).slice(0, 34));
  await assertSucceeds(savePayroll('hr', 1, legacyPayroll));
  await assertSucceeds(savePayroll('admin', 2, legacyPayroll));
  await assertFails(savePayroll('hr', 2));
  const updatedPayroll = { ...emptyPayroll, base: '2100', fgts: '168', fgtsBase: '2100' };
  await assertSucceeds(savePayroll('hr', 3, updatedPayroll));
  const correction = { ...updatedPayroll, fgts: '167' };
  await assertFails(savePayroll('hr', 4, correction, true, 'a'.repeat(1501)));
  const reason = 'Ajuste após retorno contábil';
  await assertSucceeds(savePayroll('hr', 4, correction, true, reason));
  const correctionHistory = await assertSucceeds(getDoc(ref(client('hr'), payrollPath + '/history/4')));
  assert.equal(correctionHistory.data().changeReason, reason);
  await assertFails(updateDoc(ref(client('hr'), payrollPath + '/history/1'), { note: 'Alterado' }));
  await assertFails(getDoc(ref(client('general'), payrollPath)));
  await assertFails(getDoc(ref(client('hr', 'other'), payrollPath)));
  await assertSucceeds(getDoc(ref(client('admin'), payrollPath + '/history/1')));
  const importValues = { ...correction, pharmacy: '25', outsidePay: '1000', outsideAdvance: '300', paymentBank: '1900', paymentOutsideCash: '700', advanceOutsideCash: '300' };
  const importCycle = uid => ({ db: client(uid), company, uid, person: 'person', month: '2026-10',
    baseRevision: 4, values: importValues, changeReason: 'Importação de rubricas por planilha' });
  await assertFails(savePayrollRevision(importCycle('general')));
  await assertSucceeds(savePayrollRevision(importCycle('hr')));
  await assert.rejects(savePayrollRevision(importCycle('hr')), /payroll-revision-conflict/);
  const importedRevision = (await getDoc(ref(client('hr'), payrollPath + '/history/5'))).data();
  assert.equal(importedRevision.note, 'Fechamento');
  assert.equal(importedRevision.values.pharmacy, '25');
  assert.equal(importedRevision.values.fgts, '167');
  assert.equal(importedRevision.values.outsidePay, '1000');
  assert.equal(importedRevision.values.outsideAdvance, '300');
  assert.equal(importedRevision.values.paymentBank, '1900');
  assert.equal(importedRevision.values.advanceOutsideCash, '300');
  assert.equal(importedRevision.changeReason, 'Importação de rubricas por planilha');
  await assertFails(savePayrollRevision({ ...importCycle('hr'), baseRevision: 5,
    values: { ...importValues, paymentBank: 1901 } }));
  await assertFails(savePayrollRevision({ ...importCycle('hr'), baseRevision: 5,
    values: { ...importValues, paymentBank: '1900#0' } }));

  await assertFails(savePayrollRevision({ ...importCycle('hr'), baseRevision: 5,
    values: { ...importValues, outsidePay: '1000#0' } }));
  const withReferences = { ...importCycle('hr'), baseRevision: 5, references: { sunday: 'days:2', holiday: 'hours:7.5', absence: 'minutes:15' }, changeReason: 'Referência revisada' };
  await assertFails(savePayrollRevision({ ...withReferences, references: { sunday: 'days:-2' } }));
  await assertFails(savePayrollRevision({ ...withReferences, references: { paymentCash: 'money:20' } }));
  await assertSucceeds(savePayrollRevision(withReferences));
  const referenceRevision = (await getDoc(ref(client('hr'), payrollPath + '/history/6'))).data();
  assert.deepEqual(referenceRevision.references, withReferences.references);
  assert.equal(referenceRevision.changeReason, withReferences.changeReason);
  await assertSucceeds(savePayrollRevision({ ...importCycle('hr'), baseRevision: 6, values: { ...importValues, pharmacy: '27' } }));
  const preserved = (await getDoc(ref(client('hr'), payrollPath + '/history/7'))).data();
  assert.deepEqual(preserved.references, withReferences.references);
  const pendingReason = 'Importação de rubricas por planilha com pendências: Total de proventos';
  await assertSucceeds(savePayrollRevision({ ...importCycle('hr'), month: '2026-11', baseRevision: 0, changeReason: pendingReason }));
  const firstImport = await getDoc(ref(client('hr'), 'payrollCycles/person_2026-11/history/1'));
  assert.equal(firstImport.data().changeReason, pendingReason);
  const aliasPath = 'payrollRubricLabels/holiday';
  const saveAlias = (uid, path = aliasPath, label = 'Feriado da equipe') =>
    setDoc(ref(client(uid), path), { label, updatedBy: uid, updatedAt: serverTimestamp() });
  await assertSucceeds(saveAlias('hr'));
  await assertSucceeds(saveAlias('admin', aliasPath, 'Feriado trabalhado'));
  await assertFails(saveAlias('general'));
  await assertFails(saveAlias('hr', 'payrollRubricLabels/nonexistent'));
  await assertFails(saveAlias('hr', aliasPath, 'x'.repeat(81)));
  await assertFails(getDoc(ref(client('general'), aliasPath)));
  await assertFails(getDoc(ref(client('hr', 'other'), aliasPath)));
  const presetPath = 'payrollEmployeeParameters/person/presets/health_2026-10-01';
  const savePreset = (uid, patch = {}, path = presetPath) => setDoc(ref(client(uid), path), {
    field: 'health', effective: '2026-10-01', unit: 'brl', value: '15.00', enabled: true,
    updatedBy: uid, updatedAt: serverTimestamp(), ...patch,
  });
  await assertSucceeds(savePreset('hr'));
  await assertSucceeds(savePreset('admin', { unit: 'percent', value: '6.00' }));
  await assertFails(savePreset('general'));
  await assertFails(savePreset('hr', { value: 15 }));
  await assertFails(savePreset('hr', { value: '10000001.00' }));
  await assertFails(savePreset('hr', { unit: 'unidades' }));
  await assertFails(savePreset('hr', { field: 'inss' }, 'payrollEmployeeParameters/person/presets/inss_2026-10-01'));
  await assertFails(getDoc(ref(client('general'), presetPath)));
  await assertFails(getDoc(ref(client('hr', 'other'), presetPath)));
  const november = 'payrollCycles/person_2026-11';
  const removal = { db: client('hr'), company, uid: 'hr', person: 'person', month: '2026-11', baseRevision: 1, removed: true };
  await assertFails(setPayrollRemoved({ ...removal, db: client('general'), uid: 'general' }));
  await assertFails(deleteDoc(ref(client('hr'), november)));
  await assert.rejects(setPayrollRemoved({ ...removal, baseRevision: 0 }), /payroll-revision-conflict/);
  await assertSucceeds(setPayrollRemoved(removal));
  const archived = (await getDoc(ref(client('hr'), november))).data();
  assert.equal(archived.removed, true);
  assert.equal(archived.revision, 2);
  assert.equal(archived.updatedBy, 'hr');
  assert.deepEqual(archived.values, firstImport.data().values);
  assert.deepEqual((await getDoc(ref(client('hr'), november + '/history/2'))).data(), archived);
  await assert.rejects(savePayrollRevision({ ...importCycle('hr'), month: '2026-11', baseRevision: 2 }), /payroll-state-conflict/);
  const illegalRestore = { ...archived, removed: false, values: { ...archived.values, base: '1' }, revision: 3, updatedAt: serverTimestamp() };
  const restoreDb = client('hr');
  const invalidRestore = writeBatch(restoreDb);
  invalidRestore.set(ref(restoreDb, november), illegalRestore);
  invalidRestore.set(ref(restoreDb, november + '/history/3'), illegalRestore);
  await assertFails(invalidRestore.commit());
  await assertSucceeds(setPayrollRemoved({ ...removal, baseRevision: 2, removed: false }));
  const restored = (await getDoc(ref(client('hr'), november))).data();
  assert.equal(restored.removed, false);
  assert.deepEqual(restored.values, archived.values);
  assert.deepEqual((await getDoc(ref(client('hr'), november + '/history/1'))).data(), firstImport.data());
  // Create a fresh revision on a separate period and preserve the old history.
  const september = 'payrollCycles/person_2026-09';
  const oldSeptember = { ...importCycle('hr'), month: '2026-09', baseRevision: 0, note: 'Nota antiga', references: { sunday: 'days:2' } };
  await assertSucceeds(savePayrollRevision(oldSeptember));
  const previousSeptember = (await getDoc(ref(client('hr'), september + '/history/1'))).data();
  const septemberRemoval = { ...removal, month: '2026-09', baseRevision: 1 };
  await assertSucceeds(setPayrollRemoved(septemberRemoval));
  const archivedSeptember = (await getDoc(ref(client('hr'), september))).data();
  const newPayroll = { ...importCycle('hr'), month: '2026-09', baseRevision: 2, recreate: true, values: { ...emptyPayroll, base: '1200.00' } };
  await assert.rejects(savePayrollRevision({ ...newPayroll, baseRevision: 1 }), /payroll-revision-conflict/);
  await assert.rejects(savePayrollRevision({ ...newPayroll, values: emptyPayroll }), /payroll-empty-recreation/);
  await assertFails(savePayrollRevision({ ...newPayroll, db: client('general'), uid: 'general' }));
  await assertSucceeds(savePayrollRevision(newPayroll));
  const created = (await getDoc(ref(client('hr'), september))).data();
  assert.equal(created.removed, undefined);
  assert.equal(created.replacesRemovedRevision, 2);
  assert.equal(created.revision, 3);
  assert.equal(created.values.base, '1200.00');
  assert.equal(created.values.pharmacy, '');
  assert.equal(created.note, '');
  assert.equal(created.references, undefined);
  assert.deepEqual((await getDoc(ref(client('hr'), september + '/history/1'))).data(), previousSeptember);
  assert.deepEqual((await getDoc(ref(client('hr'), september + '/history/2'))).data(), archivedSeptember);
  assert.deepEqual((await getDoc(ref(client('hr'), september + '/history/3'))).data(), created);
  await assertSucceeds(setPayrollRemoved({ ...septemberRemoval, baseRevision: 3 }));
  await assertSucceeds(setPayrollRemoved({ ...septemberRemoval, baseRevision: 4, removed: false }));
  await assertSucceeds(savePayrollRevision({ ...newPayroll, recreate: false, baseRevision: 5 }));
  const custom = 'custom_earning_' + '1'.repeat(32);
  const secondCustom = 'custom_deduction_' + '2'.repeat(32);
  const catalogPath = key => 'payrollCustomRubrics/' + key;
  const indexPath = 'payrollCustomRubricIndex/current';
  function createCustom(uid, key, group, prior = []) {
    const db = client(uid);
    const batch = writeBatch(db);
    batch.set(ref(db, catalogPath(key)), { label: 'Rubrica fictícia', group, updatedBy: uid, updatedAt: serverTimestamp() });
    batch.set(ref(db, indexPath), { keys: [...prior, key], lastAdded: key, updatedBy: uid, updatedAt: serverTimestamp() });
    return batch.commit();
  }
  const customPayroll = { ...importCycle('hr'), month: '2026-11', baseRevision: 3, values: { ...importValues, [custom]: '45.00' },
    references: { [custom]: 'hours:3' } };
  await assertFails(savePayrollRevision(customPayroll));
  await assertFails(createCustom('general', custom, 'earning'));
  await assertFails(createCustom('hr', custom, 'deduction'));
  await assertSucceeds(createCustom('hr', custom, 'earning'));
  await assertFails(createCustom('hr', secondCustom, 'deduction'));
  await assertSucceeds(createCustom('hr', secondCustom, 'deduction', [custom]));
  await assertFails(updateDoc(ref(client('hr'), catalogPath(custom)), { group: 'deduction' }));
  await assertFails(getDoc(ref(client('general'), catalogPath(custom))));
  await assertFails(savePayrollRevision({ ...customPayroll, references: { ['custom_earning_' + '3'.repeat(32)]: 'days:1' } }));
  await assertSucceeds(savePayrollRevision(customPayroll));
  const customSaved = (await getDoc(ref(client('hr'), november + '/history/4'))).data();
  assert.equal(customSaved.values[custom], '45.00');
  assert.equal(customSaved.references[custom], 'hours:3');
  const toggleArchive = (uid, key, archived, keys) => {
    const db = client(uid);
    const batch = writeBatch(db);
    const updatedAt = serverTimestamp();
    batch.update(ref(db, catalogPath(key)), { archived, updatedBy: uid, updatedAt });
    batch.update(ref(db, indexPath), { archivedKeys: keys, lastArchived: key, updatedBy: uid, updatedAt });
    return batch.commit();
  };
  await assertFails(updateDoc(ref(client('hr'), catalogPath(custom)), { archived: true, updatedBy: 'hr', updatedAt: serverTimestamp() }));
  await assertFails(toggleArchive('general', custom, true, [custom]));
  await assertFails(toggleArchive('hr', 'base', true, ['base']));
  await assertSucceeds(toggleArchive('hr', custom, true, [custom]));
  await assertFails(toggleArchive('hr', secondCustom, true, [secondCustom]));
  await assertFails(savePayrollRevision({ ...customPayroll, month: '2026-12', baseRevision: 0 }));
  await assertFails(savePayrollRevision({ ...customPayroll, month: '2026-12', baseRevision: 0, values: importValues }));
  await assertFails(savePayrollRevision({ ...customPayroll, baseRevision: 4, values: { ...customPayroll.values, [custom]: '50.00' } }));
  await assertFails(savePayrollRevision({ ...customPayroll, baseRevision: 4, references: {} }));
  await assertSucceeds(savePayrollRevision({ ...customPayroll, baseRevision: 4, values: { ...customPayroll.values, base: '2200' } }));
  const kept = (await getDoc(ref(client('hr'), november + '/history/5'))).data();
  assert.equal(kept.values[custom], customSaved.values[custom]);
  assert.equal(kept.references[custom], customSaved.references[custom]);
  await assertSucceeds(toggleArchive('hr', custom, false, []));
  await assertSucceeds(savePayrollRevision({ ...customPayroll, baseRevision: 5, values: { ...customPayroll.values, [custom]: '50.00' } }));
  await assertSucceeds(toggleArchive('hr', custom, true, [custom]));
  await assertSucceeds(setPayrollRemoved({ ...removal, baseRevision: 6 }));
  const restartWithArchived = { ...customPayroll, baseRevision: 7, recreate: true };
  await assertFails(savePayrollRevision(restartWithArchived));
  await assertSucceeds(savePayrollRevision({ ...restartWithArchived, values: importValues, references: {} }));
  assert.equal((await getDoc(ref(client('hr'), november))).data().values[custom], undefined);
  assert.equal((await getDoc(ref(client('hr'), november + '/history/7'))).data().values[custom], '50.00');
  await assertSucceeds(toggleArchive('hr', custom, false, []));
  const batchReview = 'payrollBatchReviews/sample';
  const review = uid => ({ key: 'sample', decision: 'reviewed', evidence: '{}', month: '2026-10', person: 'person', note: 'Conferida',
    updatedBy: uid, updatedAt: serverTimestamp() });
  await assertFails(setDoc(ref(client('general'), batchReview), review('general')));
  await assertFails(setDoc(ref(client('hr'), batchReview), { ...review('hr'), decision: 'accepted', note: '' }));
  await assertSucceeds(setDoc(ref(client('hr'), batchReview), review('hr')));
  await assertFails(getDoc(ref(client('hr', 'other'), batchReview)));
  await assertFails(updateDoc(ref(client('hr'), batchReview), { note: 'Alterada' }));
  const template = 'payrollReviewTemplates/sample';
  await assertSucceeds(setDoc(ref(client('hr'), template), {
    name: 'Contabilidade', columns: '[]', updatedBy: 'hr', updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(ref(client('general'), template)));
  const rolePath = role => 'roles/' + role;
  const salaryPlan = {
    active: true, supervisor: '', effective: '2026-11-26', cct: '1800', minimum: '', base: '2000',
    bandRate: '5', levelRate: '10', score: '80', months: '12', overrides: Array(9).fill(''),
  };
  function saveSalary(uid, role, revision, plan = salaryPlan, { history = String(revision), coordinate = true } = {}) {
    const db = client(uid);
    const batch = writeBatch(db);
    const value = { plan, revision, updatedAt: serverTimestamp(), updatedBy: uid };
    batch.set(ref(db, salaryPath(role)), value);
    if (history) batch.set(ref(db, salaryPath(role) + '/history/' + history), value);
    if (coordinate) batch.set(ref(db, 'salaryPlanCoordination/current'), { updatedAt: serverTimestamp() });
    return batch.commit();
  }
  const adminDb = client('admin');
  for (const name of ['a', 'b', 'c', 'free', 'pair-a', 'pair-b']) {
    await assertSucceeds(setDoc(ref(adminDb, rolePath(name)), { name }));
  }
  await assertFails(saveSalary('hr', 'a', 1, salaryPlan, { history: '' }));
  await assertFails(saveSalary('hr', 'a', 1, salaryPlan, { history: 'wrong' }));
  await assertFails(saveSalary('hr', 'a', 1, salaryPlan, { coordinate: false }));
  await assertFails(saveSalary('general', 'a', 1));
  await assertFails(saveSalary('hr', 'a', 1, { ...salaryPlan, base: '-1' }));
  await assertFails(saveSalary('hr', 'a', 1, { ...salaryPlan, overrides: ['1000', ...Array(8).fill('')] }));
  await assertFails(saveSalary('hr', 'a', 1, { ...salaryPlan, supervisor: 'a' }));
  await assertFails(saveSalary('hr', 'a', 1, { ...salaryPlan, supervisor: 'missing' }));
  await assertSucceeds(saveSalary('hr', 'a', 1, { ...salaryPlan, supervisor: 'b' }));
  const savedPlan = await getDoc(ref(adminDb, salaryPath('a')));
  const savedHistory = await getDoc(ref(adminDb, salaryPath('a') + '/history/1'));
  assert.deepEqual(savedPlan.data(), savedHistory.data());
  await assertFails(saveSalary('admin', 'a', 1));
  await assertFails(getDoc(ref(client('general'), salaryPath('a'))));
  await assertFails(getDoc(ref(client('hr', 'other'), salaryPath('a'))));
  await assertFails(saveSalary('admin', 'b', 1, { ...salaryPlan, supervisor: 'a' }));
  const reciprocal = await Promise.allSettled([
    saveSalary('hr', 'pair-a', 1, { ...salaryPlan, supervisor: 'pair-b' }),
    saveSalary('admin', 'pair-b', 1, { ...salaryPlan, supervisor: 'pair-a' }),
  ]);
  assert.equal(reciprocal.filter(result => result.status === 'fulfilled').length, 1);
  await assertFails(deleteDoc(ref(adminDb, rolePath('a'))));
  await assertFails(updateDoc(ref(adminDb, rolePath('a')), { mergedIntoRoleId: 'b' }));
  await assertSucceeds(updateDoc(ref(adminDb, rolePath('a')), { name: 'Cargo atualizado' }));
  await assertSucceeds(deleteDoc(ref(adminDb, rolePath('free'))));
  await assertSucceeds(saveSalary('hr', 'pdi-company-standard-v1', 1));
  await assertSucceeds(saveSalary('hr', 'c', 1, {
    active: true, supervisor: 'b', effective: '', cct: '', minimum: '', base: '',
    bandRate: '', levelRate: '', score: '', months: '', overrides: Array(9).fill(''), hierarchyOnly: true,
  }));
  await assertFails(deleteDoc(ref(adminDb, rolePath('c'))));
  const detachedHierarchy = { ...(await getDoc(ref(adminDb, salaryPath('c')))).data().plan, supervisor: '' };
  await assertSucceeds(saveSalary('hr', 'c', 2, detachedHierarchy));
  await assertFails(deleteDoc(ref(client('general'), rolePath('c'))));
  await assertSucceeds(deleteDoc(ref(adminDb, rolePath('c'))));
  assert.equal((await getDoc(ref(adminDb, salaryPath('c') + '/history/1'))).data().plan.supervisor, 'b');
  assert.equal((await getDoc(ref(adminDb, salaryPath('c') + '/history/2'))).data().plan.supervisor, '');
  await assertFails(setDoc(ref(adminDb, rolePath('c')), { name: 'Outro cargo' }));

  console.log('Acesso por empresa e permissão, histórico, PDFs, concorrência e delegação validados.');
  // Test selective removal and partial success against the same audited user entry point.
  const bulkMonth = '2026-12';
  const bulkDb = client('hr');
  const bulkPeople = ['person', 'manager', 'general'];
  const bulkCycle = (id, month = bulkMonth) => ref(bulkDb, `payrollCycles/${id}_${month}`);
  for (const id of bulkPeople) await assertSucceeds(savePayrollRevision({
    db: bulkDb, company, uid: 'hr', person: id, month: bulkMonth, baseRevision: 0,
    values: { ...emptyPayroll, base: '1200' },
  }));
  const bulkArgs = { db: bulkDb, company, uid: 'hr', month: bulkMonth };
  const priorMonthBeforeBatch = (await getDoc(bulkCycle('person', '2026-11'))).data();
  const bulkRows = [{ person: 'person', revision: 0 }, { person: 'manager', revision: 1 }];
  const unauthorized = await removeSelectedPayroll({ ...bulkArgs, db: client('general'), uid: 'general', selection: bulkRows });
  assert.equal(unauthorized.succeeded.length, 0);
  const batchResult = await removeSelectedPayroll({ ...bulkArgs, selection: bulkRows });
  assert.deepEqual(batchResult.succeeded, [{ person: 'manager', revision: 2 }]);
  assert.deepEqual(batchResult.failed.map(row => row.person), ['person']);
  assert.match(batchResult.failed[0].error.message, /payroll-revision-conflict/);
  assert.equal((await getDoc(bulkCycle('manager'))).data().removed, true);
  assert.equal((await getDoc(doc(bulkCycle('manager'), 'history', '2'))).data().values.base, '1200');
  assert.equal((await getDoc(bulkCycle('person'))).data().removed, undefined);
  assert.equal((await getDoc(bulkCycle('general'))).data().removed, undefined);
  assert.deepEqual((await getDoc(bulkCycle('person', '2026-11'))).data(), priorMonthBeforeBatch);
  const formerPublic = 'employeeHistoryDirectory/ex';
  const formerPrivate = 'employeeHistory/ex';
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(ref(ctx.firestore(), formerPublic), { id: 'ex', name: 'Fictício', terminationDate: '2026-12-01' });
    await setDoc(ref(ctx.firestore(), formerPrivate), { profile: { name: 'Fictício' } });
  });
  await assertSucceeds(getDoc(ref(client('hr'), formerPublic)));
  await assertFails(getDoc(ref(client('general'), formerPublic)));
  await assertFails(getDoc(ref(client('hr', 'other'), formerPublic)));
  await assertFails(getDoc(ref(client('hr'), formerPrivate)));
  await assertFails(getDoc(ref(client('ex'), formerPublic)));
} finally {
  await env.cleanup();
}
