import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';

export function usePayrollPresets({ db, company, person }) {
  const scope = JSON.stringify([company, person]);
  const paramsPath = useMemo(() => [
    'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollEmployeeParameters', person, 'presets',
  ], [company, person]);
  const [result, setResult] = useState(null);
  useEffect(() => onSnapshot(collection(db, ...paramsPath), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
      setResult({ scope, value: snapshot.docs.map(item => item.data()) });
    }
  }, () => setResult({ scope, error: true })), [db, paramsPath, scope]);

  return { saved: result?.scope === scope ? result : null, paramsPath };
}
