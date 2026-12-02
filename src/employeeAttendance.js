const MISSED_WORK = 'missed-work';
const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

export function isMissedWork(record) {
  return record?.type === MISSED_WORK;
}

export function createMissedWorkRecord({ employee, actor, date, today, department }) {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date || date > today) {
    throw new Error('Selecione uma data válida até hoje para registrar a falta.');
  }
  return {
    id: `abs-falta-${encodeURIComponent(employee.id)}-${date}`,
    type: MISSED_WORK,
    reason: 'Falta',
    userId: String(employee.id),
    userName: employee.name,
    dept: String(department || ''),
    startDate: date,
    endDate: date,
    createdBy: actor.id,
    createdByName: actor.name,
  };
}

export function filterMissedWork(records, { start, end, department, search }) {
  const term = normalized(search);
  return records.filter(record => isMissedWork(record)
      && (!start || record.startDate >= start) && (!end || record.startDate <= end)
      && (!department || record.dept === department) && normalized(record.userName).includes(term))
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.userName.localeCompare(b.userName, 'pt-BR'));
}
