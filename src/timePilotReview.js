import { reviewPointFacts } from './pointOperationalReview.js';
import { isMissedWork } from './employeeAttendance.js';
import { scheduleTone, shiftCalendarDate } from './scheduleCalendarModel.js';

export const pointDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const pointLabels = { entry: 'Entrada', breakStart: 'Saída para intervalo', breakEnd: 'Retorno do intervalo', exit: 'Saída' };
export const pointIssues = {
  missing: 'Dia sem batida',
  entry: 'Entrada faltante',
  exit: 'Saída faltante',
  break: 'Intervalo incompleto',
  late: 'Atraso',
  early: 'Saída antecipada',
  off: 'Batida em folga',
  unscheduled: 'Batida sem jornada publicada',
  sequence: 'Sequência de batidas para conferir',
  absence: 'Batida em dia com falta registrada',
  leave: 'Batida durante afastamento integral',
  contingency: 'Registro de contingência para conferência',
};
export function pointVerificationLabel(row) {
  if (row.verification === 'webauthn') return 'Verificada pelo aparelho';
  if (row.verification !== 'contingency') return '';
  const reasons = { device: 'aparelho', location: 'localização', other: 'outra dificuldade' };
  return 'Contingência · ' + (reasons[row.contingencyReason] || 'sem verificação');
}
const minute = 60000;
const at = (date, time = '00:00') => Date.parse(date + 'T' + time + ':00-03:00');
const includesDate = (row, date) => (row.startDate || row.date) <= date && date <= (row.endDate || row.date || row.startDate);
export const isEffectivePointMark = row => !row.superseded && (row.kind === 'punch' || row.status === 'approved');
const orderedTypes = Object.keys(pointLabels);

function plannedMarks(date, shift) {
  if (shift?.status === 'Feriado' || !shift?.shiftStart || !shift?.shiftEnd || !['work', 'remote'].includes(scheduleTone(shift.status))) return [];
  const start = at(date, shift.shiftStart);
  const next = shiftCalendarDate(date, 1);
  const shiftTime = hour => at(hour < shift.shiftStart ? next : date, hour);
  const end = shiftTime(shift.shiftEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
  const breakStart = shiftTime(shift.breakStart);
  const breakEnd = shiftTime(shift.breakEnd);
  return [
    { type: 'entry', at: start },
    ...(start < breakStart && breakStart < breakEnd && breakEnd < end
      ? [{ type: 'breakStart', at: breakStart }, { type: 'breakEnd', at: breakEnd }] : []),
    { type: 'exit', at: end },
  ];
}

function periodsFor(date, end, absences) {
  const dates = [date];
  if (end && pointDay.format(end - 1) !== date) dates.push(shiftCalendarDate(date, 1));
  return dates.flatMap(day => absences.filter(row => includesDate(row, day)).flatMap(row => {
    const start = at(day, row.startTime || '00:00');
    const finish = row.endTime ? at(day, row.endTime) : at(shiftCalendarDate(day, 1));
    return start < finish ? [{ start, end: finish, missed: isMissedWork(row), partial: Boolean(row.startTime && row.endTime) }] : [];
  }));
}

function justifiedDuration(planned, periods, worked) {
  const windowStarts = planned.length === 4 ? [0, 2] : planned.length ? [0] : [];
  return windowStarts.reduce((total, index) => {
    const start = planned[index].at;
    const end = planned[index + 1].at;
    const ranges = [...periods.filter(row => !row.missed), ...worked];
    const boundaries = [start, end, ...ranges.flatMap(row => [row.start, row.end])
      .filter(value => start < value && value < end)].sort((a, b) => a - b);
    return total + boundaries.slice(0, -1).reduce((sum, left, offset) =>
      sum + (periods.some(row => !row.missed && row.start <= left && row.end > left)
        && !worked.some(row => row.start <= left && row.end > left) ? boundaries[offset + 1] - left : 0), 0);
  }, 0) / minute;
}

function classifyRecords(records, planned) {
  const used = new Set(records.filter(row => isEffectivePointMark(row) && row.punchType).map(row => row.punchType));
  return records.map(row => {
    if (row.punchType || !isEffectivePointMark(row)) return row;
    const remaining = planned.filter(item => !used.has(item.type)).sort((a, b) => Math.abs(a.at - row.at) - Math.abs(b.at - row.at));
    const inferred = remaining[0]?.type;
    if (inferred && (remaining.length === 1 || Math.abs(remaining[0].at - row.at) < Math.abs(remaining[1].at - row.at))) {
      used.add(inferred);
      return { ...row, inferredType: inferred };
    }
    return row;
  });
}

function workedPeriods(marks) {
  const intervals = [];
  let start = null;
  let inconsistent = false;
  let previous = -1;
  for (const row of marks) {
    const type = row.punchType || row.inferredType;
    const index = orderedTypes.indexOf(type);
    if (index < 0) {
      inconsistent = true;
      continue;
    }
    if (index === 0 && previous === 3) previous = -1;
    if (index <= previous) inconsistent = true;
    previous = index;
    if (type === 'entry' || type === 'breakEnd') {
      if (start !== null) inconsistent = true;
      start = row.at;
    } else if (start !== null && row.at > start) {
      intervals.push({ start, end: row.at });
      start = null;
    }
  }
  return { intervals, inconsistent, open: start !== null };
}

export function buildPointDays({ month, today, now = at(today), rows, schedules, absences, employee, confirmedMonth, scheduleReady = true, holidays = [] }) {
  const holidayDates = new Set(holidays);
  const shifts = schedules.filter(row => String(row.userId) === String(employee))
    .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0) || String(a.id).localeCompare(String(b.id)));
  const leaves = absences.filter(row => String(row.userId) === String(employee));
  const first = month + '-01';
  const nextMonth = pointDay.format(at(shiftCalendarDate(first, 32))).slice(0, 7) + '-01';
  const calendar = new Map();
  for (let date = shiftCalendarDate(first, -1); date <= nextMonth; date = shiftCalendarDate(date, 1)) {
    const shiftsForDay = shifts.filter(row => includesDate(row, date));
    const working = shiftsForDay.find(row => plannedMarks(date, row).length);
    const planned = plannedMarks(date, working);
    calendar.set(date, { shifts: working ? [working] : shiftsForDay, planned, rows: [] });
  }

  const sorted = rows.map(row => ({ ...row, at: row.occurredAt.toDate().getTime() }))
    .sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
  const correctionGroups = new Map();
  const contingencyReviews = new Map(sorted.filter(row => row.kind === 'contingencyReview' && row.status === 'reviewed').map(row => [row.originalId, row]));
  for (const row of sorted) {
    if (row.replacesId || row.kind === 'contingencyReview') continue;
    const civil = pointDay.format(row.at);
    const previous = shiftCalendarDate(civil, -1);
    const prior = calendar.get(previous);
    const priorEnd = prior?.planned.at(-1)?.at;
    const currentStart = calendar.get(civil)?.planned[0]?.at;
    const limit = Math.min((priorEnd || 0) + 6 * 60 * minute, currentStart || Infinity);
    const afterMidnight = priorEnd >= at(civil) && row.at < limit;
    const hasPriorExit = prior?.rows.some(item => isEffectivePointMark(item) && item.punchType === 'exit');
    const currentStarted = calendar.get(civil)?.rows.some(item => isEffectivePointMark(item) && item.punchType === 'entry');
    const explicit = row.workStart?.toDate();
    const date = explicit ? pointDay.format(explicit) : afterMidnight && !hasPriorExit && !currentStarted && row.punchType !== 'entry' ? previous : civil;
    calendar.get(date)?.rows.push(row);
    if (row.kind === 'punch' && row.id && calendar.has(date)) correctionGroups.set(row.id, { date, row });
  }
  // Retain all originals and requests in the audit trail. Only the latest
  // approved, same-date/type correction counts in the treated journey.
  const approved = new Map();
  for (const row of sorted.filter(item => item.replacesId)) {
    const original = correctionGroups.get(row.replacesId);
    if (!original || row.kind !== 'adjustment' || row.punchType !== original.row.punchType ||
      pointDay.format(row.at) !== pointDay.format(original.row.at)) continue;
    calendar.get(original.date).rows.push(row);
    if (row.status !== 'approved') continue;
    const previous = approved.get(row.replacesId);
    const reviewed = entry => entry.reviewedAt?.toDate?.().getTime() || entry.createdAt?.toDate?.().getTime() || 0;
    if (!previous || reviewed(row) > reviewed(previous) ||
      (reviewed(row) === reviewed(previous) && String(row.id) > String(previous.id))) approved.set(row.replacesId, row);
  }
  for (const data of calendar.values()) {
    data.rows = data.rows.map(row => {
      if (row.kind === 'punch') {
        const review = contingencyReviews.get(row.id);
        const correction = approved.get(row.id);
        return { ...row, ...(correction ? { superseded: true } : {}),
          ...(row.verification === 'contingency' && review?.at === row.at ? { contingencyReview: review } : {}) };
      }
      if (row.replacesId && row.status === 'approved' && approved.get(row.replacesId)?.id !== row.id) return { ...row, superseded: true };
      return row;
    }).sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
  }

  const days = [];
  let previous = null;
  for (const [date, data] of calendar) {
    if (date === nextMonth) continue;
    const { planned, shifts: dayShifts } = data;
    const end = planned.at(-1)?.at;
    const attendance = leaves.filter(row => includesDate(row, date)
      || (end && pointDay.format(end - 1) !== date && includesDate(row, shiftCalendarDate(date, 1))));
    const periods = periodsFor(date, end, attendance);
    const holiday = holidayDates.has(date) || dayShifts.some(row => row.status === 'Feriado');
    if (!holiday && !dayShifts.length && !attendance.length && !data.rows.length) continue;
    const records = classifyRecords(data.rows, planned);
    const marks = records.filter(isEffectivePointMark);
    const pending = records.filter(row => row.kind === 'adjustment' && row.status === 'pending').length;
    const contingencyPending = records.filter(row => row.verification === 'contingency' && !row.contingencyReview).length;
    const { intervals, inconsistent, open } = workedPeriods(marks);
    const plannedMinutes = planned.length ? (end - planned[0].at - (planned.length === 4 ? planned[2].at - planned[1].at : 0)) / minute : 0;
    const recordedMinutes = intervals.reduce((sum, row) => sum + row.end - row.start, 0) / minute;
    const partial = periods.filter(row => row.partial && !row.missed);
    const coveredWork = justifiedDuration(planned, partial, []) - justifiedDuration(planned, partial, intervals);
    const worked = Math.floor(recordedMinutes - coveredWork);
    const justified = Math.floor(justifiedDuration(planned, periods, intervals) + coveredWork);
    const missed = justifiedDuration(planned, periods.filter(row => row.missed).map(row => ({ ...row, missed: false })), []);
    const past = end ? now > end : date < today;
    const expected = planned.filter(mark => !periods.some(period => mark.type === 'exit'
      ? period.start < mark.at && mark.at <= period.end
      : period.start <= mark.at && mark.at < period.end));
    const types = new Set(marks.map(row => row.punchType || row.inferredType));
    const missingMarks = expected.filter(mark => !types.has(mark.type));
    const issues = [];
    if (contingencyPending) issues.push('contingency');
    if (confirmedMonth && scheduleReady && past) {
      if (!marks.length && expected.length) issues.push('missing');
      if (missingMarks.some(mark => mark.type === 'entry')) issues.push('entry');
      if (missingMarks.some(mark => mark.type === 'exit')) issues.push('exit');
      if (missingMarks.some(mark => mark.type.startsWith('break'))) issues.push('break');
      const entry = marks.find(row => (row.punchType || row.inferredType) === 'entry');
      const exit = marks.findLast(row => (row.punchType || row.inferredType) === 'exit');
      const entryLimit = Math.max(planned[0]?.at || 0, ...periods.filter(row => row.start <= planned[0]?.at && planned[0]?.at < row.end).map(row => row.end));
      const exitLimit = Math.min(end ?? Infinity, ...periods.filter(row => row.start < end && end <= row.end).map(row => row.start));
      if (planned.length && entry && entry.at - entryLimit >= minute) issues.push('late');
      if (end && exit && exitLimit - exit.at >= minute) issues.push('early');
      if (!planned.length && marks.length) issues.push(dayShifts.some(row => scheduleTone(row.status) === 'off') ? 'off' : 'unscheduled');
      if (inconsistent || (open && !missingMarks.some(mark => mark.type === 'breakStart' || mark.type === 'exit')) || (!planned.length && marks.length && (!types.has('entry') || !types.has('exit')))) issues.push('sequence');
      if (missed && marks.length) issues.push('absence');
      if (periods.some(period => !period.missed && !period.partial && marks.some(row => period.start <= row.at && row.at < period.end))) issues.push('leave');
    }
    const reviewReady = Boolean(confirmedMonth && scheduleReady && past);
    const differenceReady = reviewReady && !pending && !open && !inconsistent
      && !issues.some(issue => ['missing', 'entry', 'exit', 'break', 'sequence', 'absence', 'leave', 'unscheduled'].includes(issue));
    const facts = { reliable: differenceReady || (reviewReady && issues.length === 1 && issues[0] === 'unscheduled' && !open && !pending && !inconsistent), intervals, plannedMinutes };
    const review = reviewPointFacts(facts, previous);
    // A partial or disputed day invalidates the adjacent comparison, rather than
    // silently borrowing an older exit. Days without records do not establish an exit.
    if (marks.length || pending) previous = { ...facts, reliable: !pending && facts.reliable };
    if (!date.startsWith(month)) continue;
    days.push({
      reviewReady, differenceReady, review,
      date, holiday, records: records.reverse(), shifts: dayShifts, attendance, planned, pending, contingencyPending, confirmed: marks.length,
      missedMinutes: missed, hasAbsence: attendance.length > 0, missing: issues.includes('missing'), missingMarks: past ? missingMarks : [], issues,
      plannedMinutes, worked, justified, balance: worked + justified - plannedMinutes, past, end: end || 0,
    });
  }
  return days.reverse();
}

export function summarizePointDays(days) {
  return days.filter(day => day.past).reduce((totals, day) => ({
    planned: totals.planned + day.plannedMinutes,
    worked: totals.worked + day.worked,
    justified: totals.justified + day.justified,
    balance: totals.balance + day.balance,
  }), { planned: 0, worked: 0, justified: 0, balance: 0 });
}
