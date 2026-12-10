import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { payrollRevisionChanges, payrollValuesForSave } from './payrollModel.js';
import { payrollReferenceChanges } from './payrollReferences.js';

const cycleRef = (db, company, person, month) =>
  doc(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles', `${person}_${month}`);

export function setPayrollRemoved({ db, company, uid, person, month, baseRevision, removed }) {
  const ref = cycleRef(db, company, person, month);
  return runTransaction(db, async transaction => {
    const saved = (await transaction.get(ref)).data();
    if (!saved || saved.revision !== baseRevision) throw new Error('payroll-revision-conflict');
    if (typeof removed !== 'boolean' || (saved.removed === true) === removed) throw new Error('payroll-state-conflict');
    const next = { ...saved, removed, revision: saved.revision + 1, updatedBy: uid, updatedAt: serverTimestamp() };
    transaction.set(ref, next);
    transaction.set(doc(ref, 'history', String(next.revision)), next);
    return next.revision;
  });
}

export function savePayrollRevision({ db, company, uid, person, month, baseRevision, values, references, note, changeReason = '' }) {
  const ref = cycleRef(db, company, person, month);
  return runTransaction(db, async transaction => {
    const saved = (await transaction.get(ref)).data();
    if (saved?.removed === true) throw new Error('payroll-removed');
    if ((saved?.revision || 0) !== baseRevision) throw new Error('payroll-revision-conflict');
    const revision = baseRevision + 1;
    const nextValues = payrollValuesForSave(saved?.values, values);
    const nextReferences = references ?? saved?.references ?? {};
    const changed = !saved || payrollRevisionChanges(saved.values, nextValues).length > 0 ||
      payrollReferenceChanges(saved.references, nextReferences).length > 0;
    const data = {
      person, month, values: nextValues, ...(Object.keys(nextReferences).length ? { references: nextReferences } : {}), note: (note ?? saved?.note ?? '').trim(), revision,
      updatedBy: uid, updatedAt: serverTimestamp(),
      ...(changed && changeReason.trim() ? { changeReason: changeReason.trim() } : {}),
    };
    transaction.set(ref, data);
    transaction.set(doc(ref, 'history', String(revision)), data);
  });
}
