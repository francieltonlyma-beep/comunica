import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageDayFocus, rowsForCoverageFocus } from '../src/scheduleDayFocus.js';
import { confirmedDailyPresence } from '../src/scheduleDailyPresence.js';
import { coverageForDay } from '../src/scheduleCoverage.js';

const date = '2026-12-09';
const dayRule = (department, start, end) => ({
  id: department + start, date, department, start, end, minimum: 1,
});
const row = (dept, shiftStart, shiftEnd, userId, status = 'Presencial') => ({ date, dept, shiftStart, shiftEnd, userId, status });
const pres = (userId, dept, status) => ({ id: `pres-day-${userId}-${date}`, userId, date, dept, status, notes: 'privado' });

test('pendências no mesmo dia mantêm setor e faixa exatos; folgas são candidatas, outro turno não', () => {
  const morning = dayRule('vendas', '08:00', '16:00');
  const evening = dayRule('estoque', '14:00', '19:00');
  const rows = [row('vendas', '08:00', '12:00', 'a'), row('vendas', '13:00', '18:00', 'b'),
    row('vendas', '', '', 'c', 'Folga'), row('estoque', '15:00', '20:00', 'd'), row('estoque', '07:00', '14:00', 'e')];
  const a = coverageDayFocus(date, morning, { start: '09:00', end: '11:00' });
  const b = coverageDayFocus(date, evening, { start: '17:00', end: '19:00' });
  assert.deepEqual(a, { date, department: 'vendas', start: '09:00', end: '11:00' });
  assert.deepEqual(b, { date, department: 'estoque', start: '17:00', end: '19:00' });
  assert.deepEqual(rowsForCoverageFocus(rows, a).map(item => item.userId), ['a', 'c']);
  assert.deepEqual(rowsForCoverageFocus(rows, b).map(item => item.userId), ['d']);
});

test('somente status diário no escopo é projetado, sem notas, legados ou dados médicos', () => {
  const rows = [pres('u', 'vendas', 'Folga'), pres('x', 'estoque', 'Folga'), pres('g', 'vendas', 'Presencial'),
    pres('doc', 'vendas', 'Atestado médico'), { ...pres('legacy', 'vendas', 'Presencial'), id: 'pres-legacy' }];
  assert.deepEqual(confirmedDailyPresence(rows, { visibleEmployeeIds: ['u', 'x', 'doc', 'legacy'], allowedDepartmentIds: ['vendas'] }),
    [{ userId: 'u', date, dept: 'vendas', status: 'Folga' }]);
});

test('folga presença registrada desconta somente a escala de origem, não cria jornadas nem altera o planejamento', () => {
  const requirements = [dayRule('vendas', '08:00', '13:00'), dayRule('estoque', '13:00', '19:00')];
  const data = { schedules: [row('vendas', '08:00', '13:00', 'u'), row('estoque', '13:00', '19:00', 'u')] };
  const dailyPresence = confirmedDailyPresence([pres('u', 'vendas', 'Folga'), pres('sem-jornada', 'vendas', 'Presencial')]);
  assert.deepEqual(coverageForDay(date, requirements, data).rules.map(rule => rule.segments[0].available), [1, 1]);
  assert.deepEqual(coverageForDay(date, requirements, { ...data, dailyPresence }).rules.map(rule => rule.segments[0].available), [0, 1]);
  assert.equal(data.schedules[0].status, 'Presencial');
});

test('status de presença não sobrepõe ausência parcial aprovada nem duplica colaboradores', () => {
  const requirements = [dayRule('vendas', '08:00', '10:00')];
  const shift = row('vendas', '08:00', '10:00', 'u', 'Home Office');
  const dailyPresence = confirmedDailyPresence([pres('u', 'vendas', 'Presencial')]);
  const absences = [{ userId: 'u', date, startTime: '09:00', endTime: '09:30', type: 'unavailable' }];
  const { rules } = coverageForDay(date, requirements, { schedules: [shift, { ...shift }], dailyPresence, absences });
  assert.deepEqual(rules[0].segments.map(segment => [segment.start, segment.end, segment.available]),
    [['08:00', '09:00', 1], ['09:00', '09:30', 0], ['09:30', '10:00', 1]]);
});
