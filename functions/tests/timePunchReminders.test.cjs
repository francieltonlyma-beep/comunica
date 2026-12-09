const { test } = require('node:test');
const { deepEqual } = require('node:assert/strict');
const { duePunchSlots } = require('../lib/timePunchReminders.js');

const schedule = {
  userId: 'employee', status: 'Presencial', startDate: '2026-12-09', endDate: '2026-12-10',
  shiftStart: '08:00', breakStart: '12:00', breakEnd: '13:00', shiftEnd: '17:00',
};
const due = (record, time, date = '2026-12-09') => duePunchSlots(record, new Date(date + 'T' + time + ':00-03:00'))
  .map(item => [item.uid, item.type, item.workDate]);

test('reminds at the published shift times on each scheduled workday', () => {
  deepEqual(due(schedule, '08:00'), [['employee', 'entry', '2026-12-09']]);
  deepEqual(due({...schedule, status: 'Home Office'}, '12:00'), [['employee', 'breakStart', '2026-12-09']]);
  deepEqual(due(schedule, '13:00'), [['employee', 'breakEnd', '2026-12-09']]);
  deepEqual(due(schedule, '17:00', '2026-12-10'), [['employee', 'exit', '2026-12-10']]);
  deepEqual(due(schedule, '08:00', '2026-12-11'), []);
  deepEqual(due({...schedule, status: 'Folga'}, '08:00'), []);
  deepEqual(due({...schedule, breakEnd: ''}, '12:00'), []);
});

test('uses the prior workday for the part of a night shift after midnight', () => {
  const night = {userId: 'employee', status: 'Presencial', date: '2026-12-09',
    shiftStart: '22:00', breakStart: '02:00', breakEnd: '03:00', shiftEnd: '06:00'};
  deepEqual(due(night, '22:00'), [['employee', 'entry', '2026-12-09']]);
  deepEqual(due(night, '02:00', '2026-12-10'), [['employee', 'breakStart', '2026-12-09']]);
  deepEqual(due(night, '06:00', '2026-12-10'), [['employee', 'exit', '2026-12-09']]);
  deepEqual(due(night, '06:00'), []);
});
