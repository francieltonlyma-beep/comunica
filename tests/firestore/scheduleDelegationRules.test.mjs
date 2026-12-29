import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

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
      setDoc(profile(db, 'delegate'), { role: 'Atendente', permissions: { canEdit: false, canManageCalendar: false, canPublishAbsenceForOthers: true } }),
      setDoc(profile(db, 'admin'), { isAdmin: true }),
      setDoc(profile(db, 'manager'), { role: 'Gerente de loja', depts: ['vila'] }),
      setDoc(profile(db, 'local-employee'), { role: 'Atendente', department: 'vila' }),
      setDoc(profile(db, 'employee'), { role: 'Atendente', depts: ['sales'] }),
      setDoc(profile(db, 'hr'), { role: 'Analista de RH', permissions: { personnel: true } }),
      setDoc(profile(db, 'hr-private'), { role: 'Analista de RH', permissions: { personnel: true, personnelPrivate: true } }),
      setDoc(schedule(db, 'sales-original'), { dept: 'sales', userId: 'employee', status: 'Presencial' }),
      setDoc(schedule(db, 'other-location'), { dept: 'other', userId: 'another' }),
    ]);
  });

  const manager = auth('manager');
  const publish = (db, name, dept) => setDoc(schedule(db, name), { dept, userId: 'employee' });
  const presence = (db, id) => doc(db, base, 'presence', id);
  const recordPresence = (db, userId, dept) => {
    const date = '2026-12-02';
    const id = `pres-day-${userId}-${date}`;
    return setDoc(presence(db, id), { id, userId, date, dept, name: userId, status: 'Presencial', notes: '' });
  };
  await assertSucceeds(recordPresence(manager, 'local-employee', 'vila'));
  await assertFails(recordPresence(manager, 'employee', 'sales'));
  await assertFails(recordPresence(manager, 'employee', 'vila'));
  await assertFails(recordPresence(auth('employee'), 'employee', 'sales'));
  const list = (db, sectors) => getDocs(query(collection(db, base, 'schedules'), where('dept', 'in', sectors)));
  await assertSucceeds(publish(manager, 'own-sector', 'vila'));
  await assertFails(publish(manager, 'before-grant', 'sales'));
  await assertFails(updateDoc(profile(manager, 'manager'), { scheduleDepartmentIds: ['vila', 'sales'] }));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { scheduleDepartmentIds: ['vila', 'sales'] }));
  await assertSucceeds(list(manager, ['vila', 'sales']));
  const dailyPresence = presence(manager, 'pres-day-employee-2026-12-02');
  await assertSucceeds(recordPresence(manager, 'employee', 'sales'));
  await assertSucceeds(updateDoc(dailyPresence, { status: 'Home Office' }));
  await assertFails(updateDoc(dailyPresence, { status: 'Férias' }));
  await assertFails(updateDoc(dailyPresence, { userId: 'local-employee', dept: 'vila' }));
  await assertFails(recordPresence(auth('manager', 'another-tenant'), 'employee', 'sales'));

  const batch = writeBatch(manager);
  batch.update(schedule(manager, 'sales-original'), { status: 'Folga' });
  batch.set(schedule(manager, 'sales-new'), { dept: 'sales', userId: 'employee' });
  await assertSucceeds(batch.commit());
  await assertFails(publish(manager, 'outside-scope', 'other'));
  // A calendar-specific grant is independent of general editing, but stays sector-scoped.
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { 'permissions.canEdit': false, 'permissions.canManageCalendar': true }));
  await assertSucceeds(publish(manager, 'calendar-only', 'sales'));
  await assertSucceeds(updateDoc(schedule(manager, 'calendar-only'), { status: 'Folga' }));
  await assertSucceeds(list(manager, ['sales']));
  await assertFails(recordPresence(manager, 'employee', 'sales'));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { 'permissions.canManageCalendar': false }));
  await assertFails(publish(manager, 'calendar-revoked', 'sales'));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { 'permissions.canManageCalendar': true }));
  await assertFails(publish(manager, 'calendar-only-outside', 'other'));
  await assertFails(publish(auth('manager', 'another-tenant'), 'calendar-only-cross-tenant', 'sales'));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { 'permissions.canEdit': true }));
  await assertFails(updateDoc(schedule(manager, 'other-location'), { dept: 'sales' }));
  await assertFails(list(manager, ['sales', 'other']));
  await assertFails(publish(auth('manager', 'another-tenant'), 'wrong-company', 'sales'));
  await assertFails(publish(auth('employee'), 'ungranted-employee', 'sales'));

  const absence = (db, id) => doc(db, base, 'absences', id);
  function publishBreak(uid, tenant, id) {
    const db = auth(uid, tenant);
    const batch = writeBatch(db);
    batch.set(absence(db, id), { id, createdBy: uid, userId: 'local-employee', reason: 'Folga', status: 'Folga', startDate: '2026-12-19', endDate: '2026-12-19', startTime: '03:00', endTime: '12:00' }, { merge: true });
    batch.set(doc(db, base, 'posts', 'post-abs-' + id), { authorId: 'system', dept: 'vila' }, { merge: true });
    return batch.commit();
  }
  await assertSucceeds(publishBreak('delegate', 'tenant-vila', 'abs-101'));
  await assertFails(publishBreak('employee', 'tenant-vila', 'abs-102'));
  await assertFails(publishBreak('delegate', 'another-tenant', 'abs-103'));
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

  const privateAttendance = (db, id) => doc(db, base, 'attendancePrivate', id);
  const medical = { ...missed, id: 'abs-status-employee-2026-12-02-2026-12-04', type: 'unavailable',
    reason: 'Indisponível', endDate: '2026-12-04', startTime: '', endTime: '', createdBy: 'hr-private' };
  const authorized = auth('hr-private');
  const writeMedical = (db, record, details) => {
    const writer = writeBatch(db);
    writer.set(absence(db, record.id), record);
    writer.set(privateAttendance(db, record.id), details);
    return writer.commit();
  };
  await assertFails(setDoc(absence(authorized, medical.id), medical));
  await assertFails(setDoc(privateAttendance(authorized, medical.id), { kind: 'certificate' }));
  await assertFails(setDoc(absence(authorized, 'normal-medical'), { ...medical, id: 'normal-medical' }));
  await assertFails(writeMedical(auth('hr'), { ...medical, createdBy: 'hr' }, { kind: 'certificate' }));
  await assertFails(writeMedical(auth('hr-private', 'another-tenant'), medical, { kind: 'certificate' }));
  await assertFails(writeMedical(authorized, medical, { kind: 'certificate', diagnosis: 'private' }));
  await assertFails(writeMedical(authorized, { ...medical, reason: 'Atestado' }, { kind: 'certificate' }));
  await assertFails(writeMedical(authorized, medical, { kind: 'declaration' }));
  await assertSucceeds(writeMedical(authorized, medical, { kind: 'certificate' }));
  const declaration = { ...medical, id: 'abs-status-employee-2026-12-02-09:00-11:00',
    endDate: medical.startDate, startTime: '09:00', endTime: '11:00' };
  await assertFails(writeMedical(authorized, { ...declaration, endTime: '08:00' }, { kind: 'declaration' }));
  await assertSucceeds(writeMedical(authorized, declaration, { kind: 'declaration' }));
  await assertSucceeds(getDocs(collection(authorized, base, 'attendancePrivate')));
  await assertFails(getDocs(collection(auth('hr'), base, 'attendancePrivate')));
  await assertFails(getDoc(privateAttendance(auth('employee'), medical.id)));
  await assertSucceeds(getDoc(absence(auth('employee'), medical.id)));
  await assertFails(updateDoc(absence(auth('admin'), medical.id), { reason: 'Outro' }));
  await assertFails(deleteDoc(absence(auth('admin'), medical.id)));
  await assertFails(deleteDoc(privateAttendance(authorized, medical.id)));
  const removeMedical = writeBatch(authorized);
  removeMedical.delete(absence(authorized, medical.id));
  removeMedical.delete(privateAttendance(authorized, medical.id));
  await assertSucceeds(removeMedical.commit());

  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { 'permissions.canManageCalendar': false }));
  await assertFails(publish(manager, 'calendar-disabled', 'sales'));
  await assertFails(updateDoc(dailyPresence, { status: 'Folga' }));
  await assertFails(list(manager, ['sales']));
  await assertSucceeds(updateDoc(profile(auth('admin'), 'manager'), { scheduleDepartmentIds: [], 'permissions.canManageCalendar': true }));
  await assertFails(publish(manager, 'after-removal', 'sales'));
  await assertFails(updateDoc(dailyPresence, { status: 'Folga' }));
  const localMissed = { ...missed, id: 'abs-falta-local-employee-2026-12-02', userId: 'local-employee', dept: 'vila' };
  await assertSucceeds(setDoc(absence(manager, localMissed.id), localMissed));
  console.log('Gerente publica nos setores liberados e perde acesso quando a delegação é removida.');
} finally {
  await env.cleanup();
}
