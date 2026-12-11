import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';

export function useEmployeeHistory({ db, company, uid, enabled = true }) {
  const scope = `${company}:${uid}`;
  const [source, setSource] = useState({ scope: '', rows: [], error: false });
  useEffect(() => {
    if (!enabled || !db || !company || !uid) return undefined;
    return onSnapshot(collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'employeeHistoryDirectory'), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return;
      setSource({ scope, rows: snapshot.docs.map(item => ({ ...item.data(), id: item.id, former: true })), error: false });
    }, () => setSource({ scope, rows: [], error: true }));
  }, [db, company, uid, enabled, scope]);
  return enabled && source.scope === scope
    ? { rows: source.rows, error: source.error, ready: true } : { rows: [], error: false, ready: false };
}
