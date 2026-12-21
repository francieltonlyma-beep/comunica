import { getFunctions, httpsCallable } from 'firebase/functions';
import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { normalizePayrollFieldLabel } from './payrollFieldFilters.js';
import { rubricNameKey } from './payrollNamedColumns.js';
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
  const labelKey = rubricNameKey(label);
  if (!labelKey || label.length > 80) throw new Error('custom-rubric-label');
  if (!Object.hasOwn(payrollCustomRubricGroups, group)) throw new Error('custom-rubric-group');
  if ([...payrollFields, ...fields].some(([, name]) => rubricNameKey(name) === labelKey)) {
    throw new Error('custom-rubric-duplicate');
  }
  if (fields.length >= maxCustomRubrics) throw new Error('custom-rubric-limit');
  return { label, group };
}

const catalogField = item => {
  const { label, group, archived } = item.data();
  const keyGroup = customKey.exec(item.id)?.[1];
  return keyGroup && keyGroup === group && typeof label === 'string' && label.trim() && label.length <= 80
    ? [{ field: [item.id, label, group], unit: item.data().referenceUnit, deleted: item.data().deleted === true, archived: archived === true }]
    : [];
};

export function usePayrollCustomRubrics({ db, company, uid, enabled }) {
  const scope = `${company}:${uid}`;
  const [catalog, setCatalog] = useState({ scope: '', fields: [], archivedKeys: new Set(), confirmed: false, error: false });
  const write = useRef(null);
  useEffect(() => {
    if (!enabled || !company || !uid) return undefined;
    return onSnapshot(
      collection(db, 'artifacts', 'comunica-salvador', 'public', 'data', 'companies', company, 'payrollCustomRubrics'),
      { includeMetadataChanges: true },
      snapshot => {
        const records = snapshot.docs.filter(item => !item.metadata.hasPendingWrites).flatMap(catalogField)
          .sort((a, b) => a.field[1].localeCompare(b.field[1], 'pt-BR'));
        const fields = records.map(({ field }) => field);
        const archivedKeys = new Set(records.filter(record => record.archived).map(({ field }) => field[0]));
        const deletedKeys = new Set(records.filter(r => r.deleted).map(r => r.field[0]));
        const units = Object.fromEntries(records.filter(r => r.unit).map(r => [r.field[0], r.unit]));
        setCatalog({ scope, fields, archivedKeys, deletedKeys, units, confirmed: !snapshot.metadata.fromCache, error: false });
      },
      () => setCatalog({ scope, fields: [], archivedKeys: new Set(), confirmed: false, error: true }),
    );
  }, [db, company, uid, enabled, scope]);

  const current = enabled && catalog.scope === scope && !catalog.error;
  const ready = current && catalog.confirmed;
  const fields = current ? catalog.fields : [];
  const archivedKeys = current ? catalog.archivedKeys : new Set();
  const path = ['artifacts', 'comunica-salvador', 'public', 'data', 'companies', company];

  async function create(input) {
    if (!ready) throw new Error('custom-rubric-offline');
    if (write.current) throw new Error('custom-rubric-busy');
    const { label, group } = normalizeCustomRubricInput(input, fields.filter(([id]) => !catalog.deletedKeys.has(id)));
    const suffix = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const key = `custom_${group}_${suffix}`;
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
        transaction.set(ref, { label, group, ...(input.referenceUnit ? { referenceUnit: input.referenceUnit } : {}), updatedBy: uid, updatedAt });
        transaction.set(indexRef, { ...previous, keys: [...keys, key], lastAdded: key, updatedBy: uid, updatedAt });
      });
      return key;
    } finally {
      write.current = null;
    }
  }

  async function edit(key, input) {
    if (!ready || write.current) throw new Error('custom-rubric-offline');
    const original = fields.find(([id]) => id === key)?.[1];
    const { label, group } = normalizeCustomRubricInput(input, fields.filter(([id]) => id !== key && !catalog.deletedKeys.has(id)));
    write.current = key;
    try {
      const update = httpsCallable(getFunctions(db.app, 'us-central1'), 'editPayrollRubric', { timeout: 120000 });
      await update({ key, original, label, group, ...(input.referenceUnit ? { referenceUnit: input.referenceUnit } : {}) });
    } finally {
      write.current = null;
    }
  }

  async function setArchived(key, archived, remove = false) {
    if (!ready) throw new Error('custom-rubric-offline');
    if (write.current) throw new Error('custom-rubric-busy');
    if (!customKey.test(key) || !fields.some(([id]) => id === key) || typeof archived !== 'boolean') {
      throw new Error('custom-rubric-not-found');
    }
    const ref = doc(db, ...path, 'payrollCustomRubrics', key);
    const indexRef = doc(db, ...path, 'payrollCustomRubricIndex', 'current');
    write.current = key;
    try {
      await runTransaction(db, async transaction => {
        const previous = (await transaction.get(ref)).data();
        const index = (await transaction.get(indexRef)).data();
        if (!previous || !index?.keys?.includes(key)) throw new Error('custom-rubric-not-found');
        if (previous.deleted || (remove && !archived)) throw new Error('custom-rubric-not-found');
        if (remove && previous.archived) {
          transaction.update(ref, { deleted: true, updatedBy: uid, updatedAt: serverTimestamp() });
          return;
        }
        const priorArchivedKeys = index.archivedKeys ?? [];
        if (!Array.isArray(priorArchivedKeys)) throw new Error('custom-rubric-invalid-index');
        if ((previous.archived === true) === archived && priorArchivedKeys.includes(key) === archived) return;
        const nextArchivedKeys = priorArchivedKeys.filter(id => id !== key);
        if (archived) nextArchivedKeys.push(key);
        const updatedAt = serverTimestamp();
        transaction.update(ref, { archived, ...(remove ? { deleted: true } : {}), updatedBy: uid, updatedAt });
        transaction.update(indexRef, { archivedKeys: nextArchivedKeys, lastArchived: key, updatedBy: uid, updatedAt });
      });
    } finally {
      write.current = null;
    }
  }

  return { fields, archivedKeys, deletedKeys: current ? catalog.deletedKeys : new Set(), units: current ? catalog.units : {}, edit, create, setArchived, ready, error: enabled && catalog.scope === scope && catalog.error };
}
