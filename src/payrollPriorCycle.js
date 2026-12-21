import { emptyPayroll, validPayroll } from './payrollModel.js';
import { payrollReferenceDrafts } from './payrollReferences.js';
import { emptyPayrollPresetEntries } from './payrollEmployeeParameters.js';

const validMonth = month => /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
const has = value => value !== undefined && value !== null && String(value).trim() !== '';

// Never use another employee, a future competence, or a deleted revision.
export function latestPriorPayroll(records, person, month) {
  if (!person || !validMonth(month)) return null;
  const prefix = person + '_';
  const prior = Object.entries(records ?? {}).flatMap(([id, record]) => {
    const period = id.slice(prefix.length);
    return id.startsWith(prefix) && validMonth(period) && period < month && record && !record.removed
      ? [{ period, record }] : [];
  });
  return prior.sort((a, b) => b.period.localeCompare(a.period))[0] ?? null;
}

export function priorPayrollEntries(record, fields, values, referenceDrafts) {
  const references = payrollReferenceDrafts(record?.references);
  const monetary = {};
  const drafts = {};
  for (const [key, , group] of fields) {
    // Actual payment allocations must always be entered for the current month.
    if (group === 'payment') continue;
    const raw = record?.values?.[key];
    if (has(raw) && validPayroll({ ...emptyPayroll, [key]: raw })) monetary[key] = raw;
    if (references[key]) drafts[key] = references[key];
  }
  const empty = emptyPayrollPresetEntries({ values: monetary, referenceDrafts: drafts }, values, referenceDrafts);
  return fields.flatMap(([key, label]) => {
    const value = empty.values[key];
    const reference = empty.referenceDrafts[key];
    return has(value) || reference ? [{ key, label, value, reference }] : [];
  });
}

export function selectedPriorPayrollEntries(entries, selected) {
  const keys = new Set(selected);
  return entries.reduce((result, { key, value, reference }) => {
    if (keys.has(key)) {
      if (has(value)) result.values[key] = value;
      if (reference) result.referenceDrafts[key] = reference;
    }
    return result;
  }, { values: {}, referenceDrafts: {} });
}
