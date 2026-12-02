import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, deleteDoc, doc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-comunica',
  firestore: { host: '127.0.0.1', port: 8088, rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
});
const base = 'artifacts/comunica-salvador/public/data/companies/tenant-vila';
const auth = (uid, companyId = 'tenant-vila') => env.authenticatedContext(uid, { companyId }).firestore();
const schedule = (db, name) => doc(db, base, 'schedules', name);
const profile = (db, uid) => doc(db, base, 'users', uid);

try {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, base), { name: 'Vila' }),
      setDoc(profile(db, 'admin'), { isAdmin: true }),
      setDoc(profile(db, 'manager'), { role: 'Gerente de loja', depts: ['vila'] }),
      setDoc(profile(db, 'employee'), { role: 'Atendente', depts: ['sales'] }),
      setDoc(profile(db, 'hr'), { role: 'Analista de RH', permissions: { personnel: true } }),
      setDoc(schedule(db, 'sales-original'), { dept: 'sales', userId: 'employee', status: 'Presencial' }),
      setDoc(schedule(db, 'other-location'), { dept: 'other', userId: 'another' }),
    ]);
  });

  const manager = auth('manager');
  const publish = (db, name, dept) => setDoc(schedule(db, name), { dept, userId: 'employee' });
  const list = (db, sectors) => getDocs(query(collection(db, base, 'schedules'), where('dept', 'in', sectors)));
  await assertFails(publish(manager, 'before-grant', 'sales'));
  await assertFails(updateDoc(profile(manager, 'manager'), { scheduleDepartmentIds: ['vila', 'sales'] }));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { scheduleDepartmentIds: ['vila', 'sales'] }));
  await assertSucceeds(list(manager, ['vila', 'sales']));

  const batch = writeBatch(manager);
  batch.update(schedule(manager, 'sales-original'), { status: 'Folga' });
  batch.set(schedule(manager, 'sales-new'), { dept: 'sales', userId: 'employee' });
  await assertSucceeds(batch.commit());
  await assertFails(publish(manager, 'outside-scope', 'other'));
  await assertFails(updateDoc(schedule(manager, 'other-location'), { dept: 'sales' }));
  await assertFails(list(manager, ['sales', 'other']));
  await assertFails(publish(auth('manager', 'another-tenant'), 'wrong-company', 'sales'));
  await assertFails(publish(auth('employee'), 'ungranted-employee', 'sales'));

  const absence = (db, id) => doc(db, base, 'absences', id);
  const missed = { id: 'abs-falta-employee-2026-12-02', userId: 'employee', userName: 'Colaborador', dept: 'sales',
    type: 'missed-work', reason: 'Falta', startDate: '2026-12-02', endDate: '2026-12-02', createdBy: 'manager', createdByName: 'Gerente' };
  await assertFails(setDoc(absence(auth('employee'), missed.id), { ...missed, createdBy: 'employee' }));
  await assertFails(setDoc(absence(manager, missed.id), { ...missed, dept: 'vila' }));
  await assertFails(setDoc(absence(manager, missed.id), { ...missed, notes: 'informação de RH' }));
  await assertFails(setDoc(absence(auth('manager', 'another-tenant'), missed.id), missed));
  await assertSucceeds(setDoc(absence(manager, missed.id), missed));
  await assertSucceeds(getDocs(collection(auth('hr'), base, 'absences')));
  await assertFails(deleteDoc(absence(auth('employee'), missed.id)));
  await assertFails(updateDoc(absence(auth('employee'), missed.id), { reason: 'Férias' }));
  await assertSucceeds(deleteDoc(absence(auth('admin'), missed.id)));
  await assertSucceeds(setDoc(absence(auth('employee'), 'normal'), { userId: 'employee', reason: 'Consulta' }));

  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { 'permissions.canManageCalendar': false }));
  await assertFails(publish(manager, 'calendar-disabled', 'sales'));
  await assertFails(list(manager, ['sales']));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { scheduleDepartmentIds: [], 'permissions.canManageCalendar': true }));
  await assertFails(publish(manager, 'after-removal', 'sales'));
  console.log('Gerente publica nos setores liberados e perde acesso quando a delegação é removida.');
} finally {
  await env.cleanup();
}
