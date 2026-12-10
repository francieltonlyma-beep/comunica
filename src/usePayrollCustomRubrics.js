import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { normalizePayrollFieldLabel } from './payrollFieldFilters.js';
import { payrollLabelKey } from './payrollImport.js';
import { payrollFields } from './payrollModel.js';

const maxCustomRubrics = 50;
export const payrollCustomRubricGroups = {
  earning: 'Provento · Crédito (C)',
  deduction: 'Desconto · Débito (D)',
  employer: 'Encargo da empresa',
};
const customKey = /^custom_(earning|deduction|employer)_[0-9a-f]{32}$/;

export function normalizeCustomRubricInput(input, fields) {
  const label = normalizePayrollFieldLabel(typeof input.label === 'string' ? input.label : '');
  const { group } = input;
  const labelKey = payrollLabelKey(label);
  if (!labelKey || label.length > 80) throw new Error('custom-rubric-label');
  if (!Object.hasOwn(payrollCustomRubricGroups, group)) throw new Error('custom-rubric-group');
  if ([...payrollFields, ...fields].some(([, name]) => payrollLabelKey(name) === labelKey)) {
    throw new Error('custom-rubric-duplicate');
  }
  if (fields.length >= maxCustomRubrics) throw new Error('custom-rubric-limit');
  return { label, group };
}

const catalogField = item => {
  const { label, group } = item.data();
  const keyGroup = customKey.exec(item.id)?.[1];
  return keyGroup && keyGroup === group && typeof label === 'string' && label.trim() && label.length <= 80
    ? [[item.id, label, group]]
    : [];
};

export function usePayrollCustomRubrics({ db, company, uid, enabled }) {
  const scope = `${company}:${uid}`;
  const [catalog, setCatalog] = useState({ scope: '', fields: [], confirmed: false, error: false });
  const write = useRef(null);
  useEffect(() => {
    if (!enabled || !company || !uid) return undefined;
    return onSnapshot(
      collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCustomRubrics'),
      { includeMetadataChanges: true },
      snapshot => {
        const fields = snapshot.docs.filter(item => !item.metadata.hasPendingWrites).flatMap(catalogField)
          .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
        setCatalog({ scope, fields, confirmed: !snapshot.metadata.fromCache, error: false });
      },
      () => setCatalog({ scope, fields: [], confirmed: false, error: true }),
    );
  }, [db, company, uid, enabled, scope]);

  const current = enabled && catalog.scope === scope && !catalog.error;
  const ready = current && catalog.confirmed;
  const fields = current ? catalog.fields : [];

  async function create(input) {
    if (!ready) throw new Error('custom-rubric-offline');
    if (write.current) throw new Error('custom-rubric-busy');
    const { label, group } = normalizeCustomRubricInput(input, fields);
    const suffix = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const key = `custom_${group}_${suffix}`;
    const path = ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];
    const ref = doc(db, ...path, 'payrollCustomRubrics', key);
    const indexRef = doc(db, ...path, 'payrollCustomRubricIndex', 'current');
    write.current = key;
    try {
      await runTransaction(db, async transaction => {
        const previous = (await transaction.get(indexRef)).data();
        const keys = previous?.keys ?? [];
        if (!Array.isArray(keys)) throw new Error('custom-rubric-invalid-index');
        if (keys.length >= maxCustomRubrics) throw new Error('custom-rubric-limit');
        const updatedAt = serverTimestamp();
        transaction.set(ref, { label, group, updatedBy: uid, updatedAt });
        transaction.set(indexRef, { keys: [...keys, key], lastAdded: key, updatedBy: uid, updatedAt });
      });
      return key;
    } finally {
      write.current = null;
    }
  }

  return { fields, create, ready, error: enabled && catalog.scope === scope && catalog.error };
}
