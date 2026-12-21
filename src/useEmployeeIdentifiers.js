import {useEffect, useState} from 'react';
import {collection, onSnapshot} from 'firebase/firestore';
const path = company => ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'employeeIdentifiers'];
export function useEmployeeIdentifiers(db, company) {
  const [state, setState] = useState(null);
  useEffect(() => onSnapshot(collection(db, ...path(company)), {includeMetadataChanges: true}, snap => {
    if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) {
      setState({company, records: Object.fromEntries(snap.docs.map(item => [item.id, item.data()])), ready: true});
    }
  }, () => setState({company, records: {}, error: true})), [db, company]);
  return state?.company === company ? state : {records: {}, ready: false};
}

