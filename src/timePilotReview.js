import { calendarRecordsForDay, scheduleTone, shiftCalendarDate } from './scheduleCalendarModel.js';

export const pointDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function buildPointDays({ month, today, rows, schedules, absences, employee, confirmedMonth }) {
  const byDay = new Map();
  for (const row of rows) {
    const date = pointDay.format(row.occurredAt.toDate());
    if (!byDay.has(date)) byDay.set(date, []);
    byDay.get(date).push(row);
  }

  const source = {
    schedules: schedules.filter(row => String(row.userId) === String(employee)),
    absences: absences.filter(row => String(row.userId) === String(employee)),
  };
  const days = [];
  for (let date = month + '-01'; date.startsWith(month); date = shiftCalendarDate(date, 1)) {
    const { schedules: shifts, absences: leaves } = calendarRecordsForDay(date, source);
    const records = byDay.get(date) || [];
    if (!shifts.length && !leaves.length && !records.length) continue;
    const planned = shifts.some(shift => shift.shiftStart && shift.shiftEnd && ['work', 'remote'].includes(scheduleTone(shift.status)));
    const pending = records.filter(row => row.kind === 'adjustment' && row.status === 'pending').length;
    const confirmed = records.filter(row => row.kind === 'punch' || row.status === 'approved').length;
    const missing = confirmedMonth && date < today && planned && !leaves.length && !confirmed;
    days.push({ date, records, shifts, hasAbsence: leaves.length > 0, pending, confirmed, missing });
  }
  return days.reverse();
}
