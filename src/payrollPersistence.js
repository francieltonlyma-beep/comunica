import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { payrollRevisionChanges, payrollValuesForSave } from './payrollModel.js';

export function savePayrollRevision({ db, company, uid, person, month, baseRevision, values, note, changeReason = '' }) {
  const ref = doc(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCycles', `${person}_${month}`);
  return runTransaction(db, async transaction => {
    const saved = (await transaction.get(ref)).data();
    if ((saved?.revision || 0) !== baseRevision) throw new Error('payroll-revision-conflict');
    const revision = baseRevision + 1;
    const nextValues = payrollValuesForSave(saved?.values, values);
    const changed = !saved || payrollRevisionChanges(saved.values, nextValues).length > 0;
    const data = {
      person, month, values: nextValues, note: (note ?? saved?.note ?? '').trim(), revision,
      updatedBy: uid, updatedAt: serverTimestamp(),
      ...(changed && changeReason.trim() ? { changeReason: changeReason.trim() } : {}),
    };
    transaction.set(ref, data);
    transaction.set(doc(ref, 'history', String(revision)), data);
  });
}
