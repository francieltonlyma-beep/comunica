import { payrollLabelKey } from './payrollImport.js';
import { payrollDisplayLabel, payrollFields } from './payrollModel.js';

export const payrollFieldGroups = [
  ['earning', 'Proventos'], ['deduction', 'Descontos'], ['employer', 'Encargos e bases'],
  ['outside', 'Fora do contracheque'], ['payment', 'Rateio do pagamento'],
];
const groupLabels = new Map(payrollFieldGroups);
const fieldKeys = new Set(payrollFields.map(([key]) => key));

// Bases são exibidas com Encargos, mas permanecem do tipo reference
// para não serem somadas aos encargos nem perderem a identidade contábil.
export const payrollFieldUiGroup = group => group === 'reference' ? 'employer' : group;
export const payrollFieldGroupLabel = key => groupLabels.get(payrollFieldUiGroup(key)) || '';
export const payrollFieldLabel = (key, original, aliases) => aliases?.[key] || original;
const rubricCollator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
export function sortPayrollFields(fields, aliases) {
  return [...fields].sort(([leftKey, leftName], [rightKey, rightName]) =>
    rubricCollator.compare(payrollFieldLabel(leftKey, leftName, aliases), payrollFieldLabel(rightKey, rightName, aliases))
    || rubricCollator.compare(leftName, rightName) || leftKey.localeCompare(rightKey));
}

export function duplicatePayrollDisplayNames(fields, aliases) {
  const byName = new Map();
  const duplicates = new Set();
  for (const [key, label] of fields) {
    const normalized = payrollLabelKey(payrollFieldLabel(key, label, aliases));
    if (!normalized) continue;
    if (byName.has(normalized)) {
      duplicates.add(key);
      duplicates.add(byName.get(normalized));
    } else byName.set(normalized, key);
  }
  return duplicates;
}

export const isPayrollFieldKey = key => fieldKeys.has(key);
export const normalizePayrollFieldLabel = value => value.trim().replace(/\s+/g, ' ');

export function hasPayrollFieldEntry(key, values, references) {
  const value = values?.[key];
  const rawReference = references?.[key];
  const reference = typeof rawReference === 'string' ? rawReference : rawReference?.value;
  return (value != null && String(value).trim() !== '') || (reference != null && String(reference).trim() !== '');
}

export function findPayrollFields({ fields = payrollFields, query, completion = 'all', fieldGroup = 'all', values, references, aliases }) {
  const tokens = payrollLabelKey(query).split(' ').filter(Boolean);
  return fields.filter(([key, canonical, group]) => {
    if (fieldGroup !== 'all' && payrollFieldUiGroup(group) !== payrollFieldUiGroup(fieldGroup)) return false;
    const hasValue = hasPayrollFieldEntry(key, values, references);
    if ((completion === 'filled' && !hasValue) || (completion === 'empty' && hasValue)) return false;
    const searchable = payrollLabelKey([
      canonical, key === 'base' ? 'salário contratual provento do mês dias de referência' : '', key.replace(/([a-z])([A-Z])/g, '$1 $2'), payrollFieldGroupLabel(group),
      payrollDisplayLabel(key, payrollFieldLabel(key, canonical, aliases), group),
    ].join(' '));
    const words = searchable.split(' ');
    return tokens.every(token => token.length === 1 ? words.includes(token) : searchable.includes(token));
  });
}

// Group filled/pending fields before optional blanks, with both groups alphabetized.
export function sortPayrollFieldsByEntry(fields, values, references, aliases, pending = new Set()) {
  return sortPayrollFields(fields, aliases).sort(([a], [b]) =>
    Number(hasPayrollFieldEntry(b, values, references) || pending.has(b)) - Number(hasPayrollFieldEntry(a, values, references) || pending.has(a)));
}

export function payrollReviewFields(fields, entry, drafts = {}) {
  const pending = entry.pendingFields ?? new Set();
  return sortPayrollFieldsByEntry(fields.filter(([key]) => hasPayrollFieldEntry(key, entry.values, entry.references) ||
    Object.hasOwn(entry.valuesFromFile ?? {}, key) || pending.has(key) || Object.hasOwn(drafts, key)), entry.values, entry.references, undefined, pending);
}
