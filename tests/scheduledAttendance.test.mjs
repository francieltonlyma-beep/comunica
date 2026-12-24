import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduledAttendanceFor } from '../src/useScheduledAttendance.js';

test('scheduled attendance preserves inclusive start, exclusive end, status and cross-day semantics', () => {
  const a = Object.freeze({ userId: 1, status: 'Folga', startDate: '2026-12-24', endDate: '2026-12-24', startTime: '09:00', endTime: '17:00' });
  const b = Object.freeze({ userId: 2, status: 'Ausente', startDate: '2026-12-23', endDate: '2026-12-25', startTime: '18:00', endTime: '06:00' });
  const ignored = Object.freeze({ ...a, userId: 3, status: 'Férias' });
  const rows = Object.freeze([a, b, ignored]);
  assert.deepEqual([...scheduledAttendanceFor(rows, '2026-12-24', '08:59').keys()], ['2']);
  assert.equal(scheduledAttendanceFor(rows, '2026-12-24', '09:00').get('1'), a);
  assert.deepEqual([...scheduledAttendanceFor(rows, '2026-12-24', '17:00').keys()], ['2']);
  assert.equal(scheduledAttendanceFor(rows, '2026-12-25', '06:00').size, 0);
});

test('overlapping records retain last record and incomplete times remain excluded', () => {
  const row = { userId: 'user', status: 'Folga', startDate: '2026-12-24', endDate: '2026-12-24', startTime: '09:00', endTime: '17:00' };
  const newer = { ...row, status: 'Ausente' };
  const incomplete = { ...row, userId: 'incomplete', startTime: '' };
  const result = scheduledAttendanceFor([row, newer, incomplete], '2026-12-24', '10:00');
  assert.equal(result.size, 1);
  assert.equal(result.get('user'), newer);
});
