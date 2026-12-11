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

export function savePayrollRevision({ db, company, uid, person, month, baseRevision, values, references, note, changeReason = '', recreate = false }) {
  const ref = cycleRef(db, company, person, month);
  return runTransaction(db, async transaction => {
    const saved = (await transaction.get(ref)).data();
    if ((saved?.revision || 0) !== baseRevision) throw new Error('payroll-revision-conflict');
    if (Boolean(saved?.removed) !== recreate) throw new Error('payroll-state-conflict');
    const previous = recreate ? null : saved;
    const revision = baseRevision + 1;
    const nextValues = payrollValuesForSave(previous?.values, values);
    const nextReferences = references ?? previous?.references ?? {};
    const changed = !previous || payrollRevisionChanges(previous.values, nextValues).length > 0 ||
      payrollReferenceChanges(previous.references, nextReferences).length > 0;
    if (recreate && !Object.values(nextValues).some(value => value !== '' && value != null) && !Object.keys(nextReferences).length) {
      throw new Error('payroll-empty-recreation');
    }
    const data = {
      person, month, values: nextValues, ...(Object.keys(nextReferences).length ? { references: nextReferences } : {}), note: (note ?? previous?.note ?? '').trim(), revision,
      updatedBy: uid, updatedAt: serverTimestamp(),
      ...(recreate ? { replacesRemovedRevision: baseRevision } : {}),
      ...(changed && changeReason.trim() ? { changeReason: changeReason.trim() } : {}),
    };
    transaction.set(ref, data);
    transaction.set(doc(ref, 'history', String(revision)), data);
  });
}

// Independent transactions retain the existing per-cycle audit and rule checks.
// Keep concurrency bounded and surface partial results instead of assuming an all-or-nothing write.
export async function removeSelectedPayroll({ db, company, uid, month, selection }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('payroll-invalid-period');
  const targets = [...new Map(selection.map(target => [target.person, target])).values()];
  const succeeded = [];
  const failed = [];
  for (let offset = 0; offset < targets.length; offset += 4) {
    const attempted = targets.slice(offset, offset + 4);
    const results = await Promise.allSettled(attempted.map(({ person, revision }) =>
      setPayrollRemoved({ db, company, uid, month, person, baseRevision: revision, removed: true })));
    results.forEach((result, index) => {
      const { person } = attempted[index];
      if (result.status === 'fulfilled') succeeded.push({ person, revision: result.value });
      else failed.push({ person, error: result.reason });
    });
  }
  return { succeeded, failed };
}
