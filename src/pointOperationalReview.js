import { shiftCalendarDate } from './scheduleCalendarModel.js';

const pointDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
const minute = 60000;
const at = (date, time) => Date.parse(date + 'T' + time + ':00-03:00');

export const pointReviewLabels = {
  rest: 'Descanso entre jornadas abaixo de 11h',
  meal: 'Pausa abaixo da referência geral',
  extra: 'Trabalho acima da escala em mais de 2h',
  unplanned: 'Trabalho sem carga prevista',
  night: 'Trabalho entre 22h e 5h',
};

function overlap(a, b, start, end) {
  return Math.max(0, Math.min(b, end) - Math.max(a, start));
}

function nightDuration(intervals) {
  let duration = 0;
  for (const { start, end } of intervals) {
    const first = shiftCalendarDate(pointDay.format(start), -1);
    const last = pointDay.format(end - 1);
    for (let date = first; date <= last; date = shiftCalendarDate(date, 1)) {
      duration += overlap(start, end, at(date, '22:00'), at(shiftCalendarDate(date, 1), '05:00'));
    }
  }
  return Math.floor(duration / minute);
}

// Diagnostic only. Never use these recommendations to mutate punches,
// recalculate a frozen closure, generate a deduction or post to payroll.
export function reviewPointFacts(day, previous) {
  const result = { flags: [], night: 0, rest: null, longestPause: null, minimumPause: null, abovePlan: null };
  if (!day?.reliable || !day.intervals.length) return result;
  const intervals = day.intervals;
  const worked = intervals.reduce((total, row) => total + row.end - row.start, 0);
  const longestPause = intervals.slice(1).reduce((longest, row, index) => Math.max(longest, row.start - intervals[index].end), 0);
  const minimumPause = worked > 360 * minute ? 60 : worked > 240 * minute ? 15 : 0;
  const first = intervals[0].start;
  const previousEnd = previous?.reliable ? previous.intervals.at(-1)?.end : null;
  result.rest = previousEnd == null ? null : Math.floor((first - previousEnd) / minute);
  result.longestPause = Math.floor(longestPause / minute);
  result.minimumPause = minimumPause;
  result.abovePlan = day.plannedMinutes > 0 ? Math.floor(worked / minute - day.plannedMinutes) : null;
  result.night = nightDuration(intervals);
  if (result.rest !== null && result.rest < 660) result.flags.push('rest');
  if (minimumPause && longestPause < minimumPause * minute) result.flags.push('meal');
  if (worked - day.plannedMinutes * minute > 120 * minute && day.plannedMinutes > 0) result.flags.push('extra');
  if (!day.plannedMinutes) result.flags.push('unplanned');
  if (result.night > 0) result.flags.push('night');
  return result;
}

export function summarizePointReview(days) {
  return days.reduce((stats, day) => {
    // Do not present mismatched or partial records as confirmed extra/deficit.
    if (!day.past || !day.reviewReady) return stats;
    if (day.differenceReady) {
      if (day.balance > 0) stats.credits += day.balance;
      if (day.balance < 0) stats.debits -= day.balance;
    }
    stats.night += day.review.night;
    if (day.review.flags.some(flag => flag !== 'night')) stats.attention += 1;
    return stats;
  }, { credits: 0, debits: 0, night: 0, attention: 0 });
}
