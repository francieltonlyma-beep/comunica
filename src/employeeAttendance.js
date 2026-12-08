export const DAILY_PRESENCE_STATUSES = ['Presencial', 'Home Office', 'Folga'];
export const dayPresenceId = (userId, date) => `pres-day-${userId}-${date}`;

const MISSED_WORK = 'missed-work';
export const MEDICAL_ATTENDANCE_LABELS = {
  certificate: 'Atestado médico',
  declaration: 'Declaração médica',
};

const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

export function isMissedWork(record) {
  return record?.type === MISSED_WORK;
}

function validDate(date) {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
}

export function createMissedWorkRecord({ employee, actor, date, today, department }) {
  if (!validDate(date) || date > today) {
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

export function isRecordedUnavailability(record) {
  return record?.type === 'unavailable';
}

export function createMedicalAttendance({ kind, employee, actor, department, startDate, endDate, startTime, endTime, today }) {
  if (!Object.hasOwn(MEDICAL_ATTENDANCE_LABELS, kind)) throw new Error('Selecione o tipo de documento.');
  if (!validDate(startDate) || startDate > today) throw new Error('Selecione uma data inicial válida até hoje.');
  const partial = kind === 'declaration';
  const validTime = value => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
  if (partial && (!validTime(startTime) || !validTime(endTime) || startTime >= endTime)) {
    throw new Error('Informe um horário final posterior ao inicial.');
  }
  if (!partial && (!validDate(endDate) || endDate < startDate)) throw new Error('Informe um último dia igual ou posterior à data inicial.');
  const period = partial ? `${startDate}-${startTime}-${endTime}` : `${startDate}-${endDate}`;
  const id = `abs-status-${encodeURIComponent(employee.id)}-${period}`;
  return {
    calendarRecord: {
      id, type: 'unavailable', reason: 'Indisponível',
      userId: String(employee.id), userName: employee.name, dept: String(department || ''),
      createdBy: actor.id, createdByName: actor.name,
      startDate, endDate: partial ? startDate : endDate,
      startTime: partial ? startTime : '', endTime: partial ? endTime : '',
    },
    privateRecord: { kind },
  };
}

export function activeRecordedUnavailability(records, userId, date, time) {
  return records.find(record => isRecordedUnavailability(record) && record.userId === String(userId)
    && record.startDate <= date && record.endDate >= date
    && (!record.startTime || (record.startTime <= time && time < record.endTime)));
}

export function filterAttendanceRecords(records, { start, end, department, search, kind = '' }) {
  const term = normalized(search);
  return records.filter(record => {
    const recordKind = isMissedWork(record) ? MISSED_WORK : record.medicalKind;
    return recordKind && (!kind || kind === recordKind)
      && (!start || record.endDate >= start) && (!end || record.startDate <= end)
      && (!department || record.dept === department) && normalized(record.userName).includes(term);
  }).sort((a, b) => b.startDate.localeCompare(a.startDate) || a.userName.localeCompare(b.userName, 'pt-BR'));
}

export function filterMissedWork(records, filters) {
  return filterAttendanceRecords(records, { ...filters, kind: MISSED_WORK });
}
