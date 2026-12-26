import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPointDays } from '../src/timePilotReview.js';
import { calendarRecordsForDay, officialHolidayDates, holidaysWithScheduledWork } from '../src/scheduleCalendarModel.js';
import { filterEmployeeDays } from '../src/employeeManagementFilter.js';

const date = '2026-12-25';
const shift = { userId: 'u', startDate: date, endDate: date, status: 'Presencial', shiftStart: '08:00', shiftEnd: '12:00' };
const point = { month: '2026-12', today: '2026-12-26', rows: [], schedules: [], absences: [], employee: 'u', confirmedMonth: true, holidays: [date] };

test('dia de feriado oficial aparece no espelho sem carga nem batida esperada', () => {
  const [day] = buildPointDays(point);
  assert.equal(day.date, date);
  assert.equal(day.holiday, true);
  assert.equal(day.plannedMinutes, 0);
  assert.deepEqual(day.issues, []);
});

test('escala de trabalho no feriado mantém a carga e as batidas esperadas', () => {
  const [day] = buildPointDays({ ...point, schedules: [shift] });
  assert.equal(day.holiday, true);
  assert.equal(day.plannedMinutes, 240);
  assert.equal(day.missing, true);
});

test('alerta de escala só identifica trabalho nas datas oficiais, inclusive em períodos', () => {
  const holidays = officialHolidayDates([{ type: 'Feriado', title: 'Natal', date }, { type: 'Evento', title: 'Reunião', date: '2026-12-26' }, { title: 'Feriado municipal', date }]);
  assert.deepEqual(holidays, [date]);
  assert.deepEqual(holidaysWithScheduledWork(holidays, [{ ...shift, startDate: '2026-12-24' }]), [date]);
  assert.deepEqual(holidaysWithScheduledWork(holidays, [{ ...shift, status: 'Folga' }]), []);
});

test('filtro de falta não inclui férias nem ausências genéricas', () => {
  const entries = { schedules: [shift], absences: [
    { userId: 'u', startDate: date, type: 'missed-work', reason: 'Falta' },
    { userId: 'v', startDate: date, reason: 'Férias' },
  ] };
  const filtered = calendarRecordsForDay(date, entries, { status: 'missed-work' });
  assert.deepEqual(filtered.schedules, []);
  assert.deepEqual(filtered.absences.map(row => row.userId), ['u']);
  const days = [calendarRecordsForDay(date, entries, { employee: 'v' }), filtered];
  assert.deepEqual(filterEmployeeDays(days, { status: 'missed-work' }), [filtered]);
});
