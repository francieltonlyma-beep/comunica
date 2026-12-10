import { payrollLabelKey } from './payrollImport.js';
import { payrollDisplayLabel, payrollFields } from './payrollModel.js';

export const payrollFieldGroups = [
  ['earning', 'Proventos'], ['deduction', 'Descontos'], ['employer', 'Encargos'],
  ['reference', 'Bases de cálculo'], ['outside', 'Fora do contracheque'], ['payment', 'Rateio do pagamento'],
];
const groupLabels = new Map(payrollFieldGroups);
const fieldKeys = new Set(payrollFields.map(([key]) => key));

export const payrollFieldGroupLabel = key => groupLabels.get(key) || '';
export const payrollFieldLabel = (key, original, aliases) => aliases?.[key] || original;
export const isPayrollFieldKey = key => fieldKeys.has(key);
export const normalizePayrollFieldLabel = value => value.trim().replace(/\s+/g, ' ');

export function hasPayrollFieldEntry(key, values, references) {
  const value = values?.[key];
  const reference = references?.[key]?.value;
  return (value != null && String(value).trim() !== '') || (reference != null && String(reference).trim() !== '');
}

export function findPayrollFields({ fields = payrollFields, query, completion = 'all', fieldGroup = 'all', values, references, aliases }) {
  const tokens = payrollLabelKey(query).split(' ').filter(Boolean);
  return fields.filter(([key, canonical, group]) => {
    if (fieldGroup !== 'all' && group !== fieldGroup) return false;
    const hasValue = hasPayrollFieldEntry(key, values, references);
    if ((completion === 'filled' && !hasValue) || (completion === 'empty' && hasValue)) return false;
    const searchable = payrollLabelKey([
      canonical, key.replace(/([a-z])([A-Z])/g, '$1 $2'), payrollFieldGroupLabel(group),
      payrollDisplayLabel(key, payrollFieldLabel(key, canonical, aliases), group),
    ].join(' '));
    const words = searchable.split(' ');
    return tokens.every(token => token.length === 1 ? words.includes(token) : searchable.includes(token));
  });
}
