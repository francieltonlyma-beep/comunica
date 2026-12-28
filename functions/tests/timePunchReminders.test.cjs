const { test } = require('node:test');
const { deepEqual } = require('node:assert/strict');
const { duePunchSlots, reminderMinutes, reminderPhases } = require('../lib/timePunchReminders.js');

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

 test('recovers missed minutes across midnight and bounds the optional follow-up', () => {
  const minutes = reminderMinutes(new Date('2026-12-10T00:02:41-03:00'));
  deepEqual(minutes.slice(0,4).map(x=>x.toISOString()), ['2026-12-10T03:02:00.000Z','2026-12-10T03:01:00.000Z','2026-12-10T03:00:00.000Z','2026-12-10T02:59:00.000Z']);
  deepEqual(reminderPhases(3, 0), ['initial']);
  deepEqual(reminderPhases(4, 0), []);
  deepEqual(reminderPhases(5, 5), ['followup']);
  deepEqual(reminderPhases(13, 10), ['followup']);
  deepEqual(reminderPhases(14, 10), []);
});
