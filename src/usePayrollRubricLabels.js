import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { isPayrollFieldKey, normalizePayrollFieldLabel } from './payrollFieldFilters.js';

export function usePayrollRubricLabels({ db, company, uid, enabled }) {
  const scope = `${company}:${uid}`;
  const [result, setResult] = useState({ scope: '', labels: {}, error: false });
  useEffect(() => {
    if (!enabled || !company || !uid) return undefined;
    return onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollRubricLabels'), snapshot => {
      const labels = Object.fromEntries(snapshot.docs.flatMap(item => {
        const label = item.data().label;
        return isPayrollFieldKey(item.id) && typeof label === 'string' && label.trim() && label.length <= 80 ? [[item.id, label]] : [];
      }));
      setResult({ scope, labels, error: false });
    }, () => setResult({ scope, labels: {}, error: true }));
  }, [db, company, uid, enabled, scope]);
  const ready = enabled && result.scope === scope && !result.error;
  async function save(key, raw) {
    if (!ready || !isPayrollFieldKey(key)) throw new Error('invalid-rubric');
    const label = normalizePayrollFieldLabel(raw);
    if (label.length > 80) throw new Error('invalid-label');
    const ref = doc(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollRubricLabels', key);
    if (!label) await deleteDoc(ref);
    else await setDoc(ref, { label, updatedBy: uid, updatedAt: serverTimestamp() });
  }
  return { aliases: ready ? result.labels : {}, save, ready, error: enabled && result.scope === scope && result.error };
}
