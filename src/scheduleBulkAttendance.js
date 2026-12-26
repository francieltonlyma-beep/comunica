import { createMissedWorkRecord, isMissedWork } from './employeeAttendance.js';

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const isVacationRecord = record => normalize(record?.reason) === 'ferias';
const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date + 'T00:00:00Z')) && new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
const nextDay = date => new Date(Date.parse(date + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
const canonicalDate = date => /^\d{2}\/\d{2}\/\d{4}$/.test(date || '') ? date.split('/').reverse().join('-') : date;
const startOf = record => canonicalDate(record.startDate || record.date);
const endOf = record => canonicalDate(record.endDate || record.date || record.startDate);
const sameEmployee = (record, employee) => record.userId != null && String(record.userId) !== ''
  ? String(record.userId) === String(employee.id)
  : Boolean(record.userName && normalize(record.userName) === normalize(employee.name));
const overlaps = (record, start, end) => startOf(record) <= end && endOf(record) >= start;
const fullDay = record => !record.startTime || !record.endTime || record.startTime === record.endTime;

export function createVacationRecord({ employee, actor, startDate, endDate, existingId }) {
  if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) {
    throw new Error('Informe um período de férias válido.');
  }
  return {
    id: existingId || `abs-ferias-${employee.id}-${startDate}-${endDate}`,
    userId: employee.id, userName: employee.name,
    createdBy: actor.id, createdByName: actor.name,
    startDate, endDate, startTime: '', endTime: '', reason: 'Férias',
  };
}

export function attendanceMarkForDay(records, employee, date) {
  const active = records.filter(record => sameEmployee(record, employee) && overlaps(record, date, date));
  const record = active.find(isVacationRecord) || active.find(isMissedWork);
  return record ? { status: isVacationRecord(record) ? 'Férias' : 'Falta', record } : null;
}

export function planBulkAttendance({ employees, actor, kind, startDate, endDate, today, records, departmentFor }) {
  if (!['Falta', 'Férias'].includes(kind) || !validDate(startDate) || !validDate(endDate) || endDate < startDate) {
    throw new Error('Informe o tipo e um período válido.');
  }
  const days = Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86400000) + 1;
  if (days > 366) throw new Error('Selecione um período de até 366 dias.');
  if (kind === 'Falta' && endDate > today) throw new Error('Faltas só podem ser registradas até hoje.');
  const unique = [...new Map(employees.map(employee => [String(employee.id), employee])).values()];
  if (!unique.length) throw new Error('Selecione os colaboradores.');
  if (unique.length * (kind === 'Falta' ? days : 1) > 500) throw new Error('Divida o lançamento em grupos de até 500 ocorrências.');
  const planned = [];
  let skipped = 0;
  for (const employee of unique) {
    const existing = records.filter(record => sameEmployee(record, employee));
    const periods = [];
    if (kind === 'Férias') periods.push([startDate, endDate]);
    else for (let date = startDate; date <= endDate; date = nextDay(date)) periods.push([date, date]);
    for (const [start, end] of periods) {
      const collisions = existing.filter(record => overlaps(record, start, end));
      const matching = collisions.find(record => (kind === 'Férias' ? isVacationRecord(record) : isMissedWork(record))
        && startOf(record) === start && endOf(record) === end);
      if (matching) { skipped += 1; continue; }
      if (collisions.some(record => isVacationRecord(record) || isMissedWork(record) || fullDay(record))) {
        throw new Error(`${employee.name}: já existe uma ausência no período ${start} a ${end}. Confira no calendário antes de publicar.`);
      }
      planned.push(kind === 'Férias'
        ? createVacationRecord({ employee, actor, startDate: start, endDate: end })
        : createMissedWorkRecord({ employee, actor, date: start, today, department: departmentFor(employee) }));
    }
  }
  return { records: planned, skipped };
}

// Only complete, published single-day missed-work records may be removed here.
// The caller validates tenant, authorization and the current transaction snapshot.
export function isSameMissedWorkForUndo(expected, actual) {
  return isMissedWork(expected) && isMissedWork(actual) &&
    Boolean(expected.id && expected.userId) && expected.id === actual.id &&
    String(expected.userId) === String(actual.userId) &&
    validDate(expected.startDate) && expected.startDate === expected.endDate &&
    expected.startDate === actual.startDate && expected.endDate === actual.endDate &&
    expected.createdBy === actual.createdBy;
}
