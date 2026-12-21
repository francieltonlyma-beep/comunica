import {Firestore, FieldValue} from 'firebase-admin/firestore';

const validId = (value: string) => /^[a-zA-Z0-9_-]{1,200}$/.test(value);
export function externalCode(value: unknown): string {
  if (typeof value !== 'string') throw new Error('invalid-code');
  const code = value.trim();
  if (!/^[A-Za-z0-9._/-]{0,40}$/.test(code)) throw new Error('invalid-code');
  return code;
}

export async function manageEmployeeIdentifiers(database: Firestore, companyId: string, actorId: string, employeeId: string, input: unknown) {
  if (![companyId, actorId, employeeId].every(validId)) throw new Error('invalid-identity');
  const code = externalCode(input);
  const company = database.doc(`artifacts/comunica-salvador/public/data/companies/${companyId}`);
  const identifiers = company.collection('employeeIdentifiers');
  const target = identifiers.doc(employeeId);
  const sequence = company.collection('employeeIdentifierCounters').doc('sequence');
  return database.runTransaction(async tx => {
    const [tenant, actor, employee, existing, counter] = await tx.getAll(company, company.collection('users').doc(actorId),
      company.collection('users').doc(employeeId), target, sequence);
    const profile = actor.data();
    const permissions = profile?.permissions;
    if (!tenant.exists || tenant.data()?.codeBlocked === true || Number(tenant.data()?.demoExpiresAt ?? Number.MAX_SAFE_INTEGER) <= Date.now()
      || !profile || profile.terminationDate || profile.isDeveloper === true
      || !(profile.isAdmin === true || (permissions?.personnel === true && permissions?.personnelPrivate === true))
      || !employee.exists || employee.data()?.isDeveloper === true || employee.data()?.terminationDate) throw new Error('not-authorized');
    const companyCode = String(tenant.data()?.code || '').toUpperCase();
    if (!/^[A-Z0-9-]{1,60}$/.test(companyCode)) throw new Error('invalid-company-code');
    const key = code.toUpperCase();
    if (key) {
      const duplicates = await tx.get(identifiers.where('externalKey', '==', key).limit(2));
      if (duplicates.docs.some(doc => doc.id !== employeeId)) throw new Error('duplicate-code');
    }
    let internalCode = String(existing.data()?.internalCode || '');
    const last = Number(counter.data()?.last ?? 0);
    if (!Number.isSafeInteger(last) || last < 0 || last >= 999999999) throw new Error('invalid-counter');
    const next = internalCode ? last : last + 1;
    if (!internalCode) internalCode = companyCode + '-' + String(next).padStart(6, '0');
    // Serialize every assignment, including external-code edits. Never reuse a number.
    tx.set(sequence, {last: next});
    tx.set(target, {externalCode: code, externalKey: key, internalCode, updatedBy: actorId, updatedAt: FieldValue.serverTimestamp()});
    return {externalCode: code, internalCode};
  });
}
