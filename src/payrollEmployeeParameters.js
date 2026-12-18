import { payrollFields } from './payrollModel.js';
import { calendarRecordsForDay, shiftCalendarDate } from './scheduleCalendarModel.js';

export const payrollRecurringFields = ['functionBonus', 'cashBonus', 'hazard', 'night', 'attendance', 'commission', 'salesBonus',
  'award', 'supplement', 'otherEarning', 'transport', 'health', 'purchases', 'pharmacy', 'credit', 'foodDeduction', 'otherDeduction', 'otherEmployer'];
export const payrollRecurringUnits = { brl: 'Valor em reais', days: 'Dias', hours: 'Horas', minutes: 'Minutos', percent: '%' };
export const payrollRecurringRubrics = payrollFields.filter(([field]) => payrollRecurringFields.includes(field));
const decimal = /^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/;
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function payrollParameterDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(`${value}T12:00:00Z`);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

export function payrollCompetenceEnd(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return '';
  const [year, number] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`;
}

export function validatePayrollPreset(input) {
  const value = String(input.value ?? '').trim().replace(',', '.');
  if (!payrollRecurringFields.includes(input.field) || !Object.hasOwn(payrollRecurringUnits, input.unit)
    || !payrollParameterDate(input.effective) || !decimal.test(value) || (input.unit === 'brl' && Number(value) > 10000000)
    || typeof input.enabled !== 'boolean') return null;
  return { field: input.field, effective: input.effective, unit: input.unit, value, enabled: input.enabled };
}

export function mostRecentPayrollPresets(records, asOf) {
  const active = new Map();
  for (const raw of records) {
    const row = validatePayrollPreset(raw);
    if (!row || row.effective > asOf || (active.get(row.field)?.effective ?? '') >= row.effective) continue;
    active.set(row.field, row);
  }
  return Array.from(active.values()).sort((a, b) => payrollRecurringFields.indexOf(a.field) - payrollRecurringFields.indexOf(b.field));
}

export function preparePayrollParameterDraft(records, asOf, salary, hasMidMonthRaise = false) {
  const values = {};
  const referenceDrafts = {};
  const amount = Number(salary?.amount);
  const start = `${asOf?.slice(0, 7)}-01`;
  if (!hasMidMonthRaise && payrollParameterDate(asOf) && payrollParameterDate(salary?.effective) && salary.effective <= start
    && Number.isFinite(amount) && amount > 0 && amount <= 10000000) values.base = amount.toFixed(2);
  if (!payrollParameterDate(asOf)) return { values, referenceDrafts };
  for (const { field, unit, value, enabled, effective } of mostRecentPayrollPresets(records, asOf)) {
    if (!enabled || effective > start) continue;
    if (unit === 'brl') values[field] = value;
    else referenceDrafts[field] = { unit, value };
  }
  return { values, referenceDrafts };
}

// A reference and its monetary value are separate cells, including explicit zeroes.
export function emptyPayrollPresetEntries(suggested, values, referenceDrafts) {
  const blank = value => value == null || String(value).trim() === '';
  return {
    values: Object.fromEntries(Object.entries(suggested.values ?? {}).filter(([key]) => blank(values[key]))),
    referenceDrafts: Object.fromEntries(Object.entries(suggested.referenceDrafts ?? {})
      .filter(([key]) => blank(referenceDrafts[key]?.value))),
  };
}

export function payrollSchedulePatterns(schedules, person, month) {
  const end = payrollCompetenceEnd(month);
  if (!end || !person) return [];
  const patterns = new Map();
  for (let date = `${month}-01`; date <= end; date = shiftCalendarDate(date, 1)) {
    const { schedules: shifts } = calendarRecordsForDay(date, { schedules }, { employee: person });
    for (const shift of shifts) {
      // Only display defined times of posted work shifts, never an invented weekly default.
      const { shiftStart, shiftEnd, status, breakStart, breakEnd } = shift;
      const finish = shiftEnd || shift.baseShiftEnd;
      if (!['Presencial', 'Home Office'].includes(status) || !clock.test(shiftStart) || !clock.test(finish)) continue;
      const pause = clock.test(breakStart) && clock.test(breakEnd) ? `${breakStart}–${breakEnd}` : '';
      const key = `${shiftStart}–${finish}${finish < shiftStart ? ' (+1 dia)' : ''}`;
      const pattern = patterns.get(key + '|' + pause) ?? { label: key, pause, dates: new Set() };
      pattern.dates.add(date);
      patterns.set(key + '|' + pause, pattern);
    }
  }
  return Array.from(patterns.values(), ({ label, pause, dates }) => ({ label, pause, count: dates.size }));
}

export function payrollClosedTime(closure) {
  const fields = ['planned', 'worked', 'justified', 'balance'];
  return closure?.status === 'closed' && fields.every(key => Number.isSafeInteger(closure.totals?.[key]))
    ? Object.fromEntries(fields.map(key => [key, closure.totals[key]])) : null;
}
