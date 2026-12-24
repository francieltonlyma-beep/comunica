import { collection, type Firestore } from 'firebase/firestore';

type CompanyIdentity = { id: string };

// Reference construction only. Authentication, read/write authorization,
// subscriptions and mutation guards remain in the original workspace/rules.
export function companyCollection(db: Firestore, appId: string) {
  return collection(db, 'artifacts', appId, 'public', 'data', 'companies');
}

export function tenantCollection(db: Firestore, appId: string, activeCompany: CompanyIdentity | null | undefined, name: string) {
  return activeCompany
    ? collection(db, 'artifacts', appId, 'public', 'data', 'companies', activeCompany.id, name)
    : null;
}
