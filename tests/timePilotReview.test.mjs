import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPointDays } from '../src/timePilotReview.js';

test('conferência identifica dia escalado sem batida somente com dados sincronizados e jornada ocorrida', () => {
  const shift = {userId:'a', status:'Presencial', shiftStart:'08:00', shiftEnd:'17:00'};
  const record = (date, fields) => ({occurredAt:{toDate:() => new Date(date)}, ...fields});
  const settings = {
    employee:'a', month:'2026-11', today:'2026-11-07', confirmedMonth:true,
    schedules:[1, 2, 3, 4, 5, 7, 8].map(day => ({...shift, date:'2026-11-0' + day})).concat([
      {...shift, date:'2026-11-06', status:'Folga'},
      {...shift, date:'2026-11-09', userId:'b'},
    ]),
    absences:[{userId:'a', startDate:'2026-11-04', endDate:'2026-11-04'}],
    rows:[
      record('2026-11-02T09:00:00Z', {kind:'adjustment', status:'approved'}),
      record('2026-11-03T09:00:00Z', {kind:'adjustment', status:'pending'}),
      record('2026-11-06T02:30:00Z', {kind:'punch'}),
    ],
  };
  const days = buildPointDays(settings);
  assert.deepEqual(days.filter(day => day.missing).map(day => day.date), ['2026-11-03', '2026-11-01']);
  assert.equal(days.find(day => day.date === '2026-11-05').confirmed, 1);
  assert.equal(days.find(day => day.date === '2026-11-03').pending, 1);
  assert.equal(days.find(day => day.date === '2026-11-04').hasAbsence, true);
  assert.equal(days.some(day => day.date === '2026-11-09'), false);
  assert.equal(buildPointDays({...settings, confirmedMonth:false}).some(day => day.missing), false);
});
