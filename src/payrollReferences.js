import { customPayrollGroup, payrollFields } from './payrollModel.js';

export const payrollReferenceUnits = {
  days: 'dias', hours: 'horas', minutes: 'minutos', percent: '%', money: 'R$',
};
export const payrollReferenceFields = payrollFields.filter(([, , group]) => ['earning', 'deduction', 'employer'].includes(group));
const labels = new Map(payrollReferenceFields.map(([key, label]) => [key, label]));
const encoded = /^(days|hours|minutes|percent|money):((?:0|[1-9]\d{0,7})(?:\.\d{1,2})?)$/;

export function decodePayrollReference(value) {
  const match = typeof value === 'string' && encoded.exec(value);
  return match ? { unit: match[1], value: match[2] } : null;
}

export function buildPayrollReferences(drafts) {
  const references = {};
  const invalid = [];
  for (const [key, draft] of Object.entries(drafts ?? {})) {
    const value = draft.value.trim().replace(',', '.');
    if (!value) continue;
    const next = `${draft.unit}:${value}`;
    if ((!labels.has(key) && !customPayrollGroup(key)) || !decodePayrollReference(next)) invalid.push(labels.get(key) || key);
    else references[key] = next;
  }
  return { references, invalid };
}

export function payrollReferenceDrafts(references) {
  return Object.fromEntries(Object.entries(references ?? {}).flatMap(([key, raw]) => {
    const draft = decodePayrollReference(raw);
    return (labels.has(key) || customPayrollGroup(key)) && draft ? [[key, draft]] : [];
  }));
}

export function payrollReferenceChanges(before, after, customFields = []) {
  const named = new Map(customFields.map(([key, label]) => [key, label]));
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})].filter(customPayrollGroup));
  return [...payrollReferenceFields, ...Array.from(keys, key => [key, named.get(key) ?? 'Rubrica personalizada'])].flatMap(([key, label]) => before?.[key] === after?.[key] ? [] :
    [{ key, label: `${label} (referência)`, before: before?.[key], after: after?.[key] }]);
}

export function formatPayrollReference(raw) {
  const reference = decodePayrollReference(raw);
  return reference ? `${reference.value.replace('.', ',')} ${payrollReferenceUnits[reference.unit]}` : 'Sem referência';
}
