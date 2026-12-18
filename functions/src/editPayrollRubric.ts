import {FieldValue, getFirestore} from 'firebase-admin/firestore';
import {HttpsError, type CallableRequest} from 'firebase-functions/v2/https';
import {randomUUID} from 'node:crypto';

export async function editUnusedRubric({auth, data}: CallableRequest) {
  const company = auth?.token.companyId;
  const denied = new HttpsError('permission-denied', 'Acesso restrito ao RH.');
  if (!auth || auth.token.isDeveloper || auth.uid === 'platform-support-francielton' ||
    typeof company !== 'string' || !company || company.includes('/')) throw denied;
  const {key, group, referenceUnit, label, original} = data ?? {};
  if (typeof key !== 'string' || !/^custom_(earning|deduction|employer)_[a-f0-9]{32}$/.test(key) ||
    !['earning','deduction','employer'].includes(group) ||
    (referenceUnit !== undefined && !['days','hours','minutes','percent','money'].includes(referenceUnit)) ||
    typeof label !== 'string' || !label.trim() || label.length > 80) {
    throw new HttpsError('invalid-argument', 'Cadastro inválido.');
  }
  const db = getFirestore();
  const root = db.doc('artifacts/comunica-salvador/public/data/companies/' + company);
  const catalog = root.collection('payrollCustomRubrics');
  const index = root.collection('payrollCustomRubricIndex').doc('current');
  const next = 'custom_' + group + '_' + randomUUID().replace(/-/g, '');
  return db.runTransaction(async tx => {
    const [org, user] = await tx.getAll(root, root.collection('users').doc(auth.uid));
    const profile = user.data();
    if (!org.exists || org.get('codeBlocked') || (org.get('demoExpiresAt') ?? Infinity) <= Date.now() ||
      !(profile?.isAdmin === true || (profile?.permissions?.personnel === true && profile.permissions.personnelPrivate === true))) throw denied;
    const state = (await tx.get(index)).data();
    const items = await tx.get(catalog);
    const old = items.docs.find(item => item.id === key)?.data();
    if (!old || old.deleted || old.label !== original || !state?.keys.includes(key))
      throw new HttpsError('aborted', 'Cadastro desatualizado.');
    const normalize = (name: string) => name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if (items.docs.some(d => d.id !== key && !d.get('deleted') && normalize(d.get('label')) === normalize(label)))
      throw new HttpsError('already-exists', 'Nome em uso.');
    const fields = ['values.' + key, 'references.' + key];
    const used = (row: FirebaseFirestore.QueryDocumentSnapshot) => fields.some(field => row.get(field) !== undefined);
    const cycles = await tx.get(root.collection('payrollCycles').select('revision', ...fields));
    for (const cycle of cycles.docs) {
      if (used(cycle) || (cycle.get('revision') !== 1 && (await tx.get(cycle.ref.collection('history').select(...fields))).docs.some(used)))
        throw new HttpsError('failed-precondition', 'Rubrica já utilizada.');
    }
    // Rotate the ID even for renames so stale forms cannot post under the new name.
    const replace = (id: string) => id === key ? next : id;
    const audit = {updatedBy: auth.uid, updatedAt: FieldValue.serverTimestamp()};
    tx.create(catalog.doc(next), {label: label.trim(), group, archived: !!old.archived,
      ...(referenceUnit ? {referenceUnit} : {}), ...audit});
    tx.delete(catalog.doc(key));
    tx.update(index, {keys: state.keys.map(replace), archivedKeys: (state.archivedKeys ?? []).map(replace),
      lastAdded: replace(state.lastAdded), ...(state.lastArchived ? {lastArchived: replace(state.lastArchived)} : {}), ...audit});
    return {key: next};
  });
}
