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

export function readPayrollReference(raw) {
  const text = raw.trim().toLocaleLowerCase('pt-BR');
  const clock = /^(\d{1,4}):([0-5]\d)(?::00)?\s*(?:h(?:s|oras?)?)?$/.exec(text);
  if (clock) return { unit: 'minutes', value: String(Number(clock[1]) * 60 + Number(clock[2])) };
  const parts = /^(r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(dias?|h(?:s|oras?)?|min(?:utos?)?|%)?$/.exec(text);
  if (!parts) return null;
  const [, currency, number, suffix] = parts;
  const units = { d: 'days', h: 'hours', m: 'minutes', '%': 'percent' };
  const value = number.replace(/^0+(?=\d)/, '').replace(',', '.');
  return { unit: currency ? 'money' : units[suffix?.[0]] || '', value };
}

export function importedPayrollReferenceDrafts(lines) {
  const drafts = {};
  const seen = new Set();
  for (const line of lines) {
    if (seen.has(line.field)) {
      delete drafts[line.field];
      continue;
    }
    seen.add(line.field);
    const draft = line.referenceDraft;
    if (draft && decodePayrollReference(`${draft.unit}:${draft.value}`)) drafts[line.field] = draft;
  }
  return drafts;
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
