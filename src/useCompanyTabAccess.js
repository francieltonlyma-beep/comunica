import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { confirmedCompanyTabPolicy } from './companyTabAccess.js';

export function useCompanyTabAccess(db, appId, company, uid, attempt = 0) {
  const [state, setState] = useState(null);
  const scope = useMemo(() => ({ db, appId, company, uid, attempt }), [db, appId, company, uid, attempt]);
  useEffect(() => {
    if (!scope.db || !scope.company || !scope.uid) return;
    let active = true;
    const timer = setTimeout(() => setState({ scope, slow: true }), 8000);
    const ref = doc(scope.db, 'artifacts', scope.appId, 'public', 'data', 'companies', scope.company, 'platformAccess', 'tabs');
    const unsubscribe = onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      const policy = confirmedCompanyTabPolicy(snapshot);
      if (!active || !policy) return;
      clearTimeout(timer);
      setState({ scope, policy });
    }, () => {
      if (!active) return;
      clearTimeout(timer);
      setState({ scope, error: true });
    });
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [scope]);
  return state?.scope === scope ? state : null;
}
