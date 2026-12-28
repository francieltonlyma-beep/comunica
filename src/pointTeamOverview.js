import { buildPointDays, pointDay } from './timePilotReview.js';
import { shiftCalendarDate } from './scheduleCalendarModel.js';

export const presenceLabels = { working: 'Em jornada', late: 'Atraso', break: 'Em intervalo', ended: 'Jornada encerrada', missing: 'Sem entrada', waiting: 'Aguardando horário', away: 'Ausência registrada', unscheduled: 'Sem jornada', unknown: 'Não consultado' };

// Use the same grouping and effective records as the monthly mirror, including
// overnight shifts and approved corrections. Never infer absence from a failed read.
export function teamPresence({ employee, rows, schedules, absences, holidays, now, tolerance = 0 }) {
  const today = pointDay.format(now);
  const previous = shiftCalendarDate(today, -1);
  const dayFor = date => buildPointDays({ month: date.slice(0,7), today, now, rows, schedules, absences, holidays, employee, confirmedMonth: true }).find(item=>item.date===date);
  const yesterday = dayFor(previous);
  const day = yesterday?.end >= now && yesterday?.planned?.length ? yesterday : dayFor(today);
  const marks = (day?.records || []).filter(row=>!row.superseded && (row.kind==='punch'||row.kind==='adjustment'&&row.status==='approved')).sort((a,b)=>a.at-b.at);
  const last = marks.at(-1);
  const type = last?.punchType || last?.inferredType;
  const start = day?.planned?.[0]?.at;
  const entry = marks.find(row=>(row.punchType||row.inferredType)==='entry');
  const late = Boolean(entry && start && entry.at > start + tolerance*60000);
  const status = type==='exit' ? 'ended' : type==='breakStart' ? 'break' : type==='entry'||type==='breakEnd' ? (late?'late':'working') :
    day?.hasAbsence && !day?.attendance?.some(row=>row.startTime && row.endTime) ? 'away' : !start ? 'unscheduled' : now < start+tolerance*60000 ? 'waiting' : 'missing';
  return { status, late, lastAt:last?.at || null, plannedAt:start || null, date:day?.date || today };
}
