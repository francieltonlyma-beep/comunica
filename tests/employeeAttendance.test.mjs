import assert from 'node:assert/strict';
import test from 'node:test';
import { createMissedWorkRecord, filterMissedWork } from '../src/employeeAttendance.js';
import { isFullDayAbsence } from '../src/scheduleAbsences.js';
import { teamDaySummary } from '../src/scheduleTeamMonth.js';

const date = '2026-12-02';
const input = { employee: { id: 'employee', name: 'João Silva' }, actor: { id: 'admin', name: 'Gestora' }, date, today: date, department: 'sales' };

test('a registered absence is keyed by employee and day and takes precedence over the planned shift', () => {
  const record = createMissedWorkRecord(input);
  assert.equal(record.id, createMissedWorkRecord({ ...input, actor: { id: 'other' } }).id);
  assert.equal(isFullDayAbsence(record, date), true);
  assert.equal(isFullDayAbsence(record, '2026-12-03'), false);
  assert.equal(teamDaySummary({ absences: [record], schedules: [{ status: 'Presencial' }] }).code, 'FA');
});

test('report filters recorded absences by period, sector and name across diacritics', () => {
  const missed = createMissedWorkRecord(input);
  const old = createMissedWorkRecord({ ...input, date: '2026-11-27' });
  assert.deepEqual(filterMissedWork([missed, old, { ...missed, type: '', reason: 'Falta' }, { ...missed, dept: 'other' }], {
    start: '2026-12-01', end: date, department: 'sales', search: 'joao',
  }), [missed]);
});

test('recording refuses impossible and future dates', () => {
  assert.throws(() => createMissedWorkRecord({ ...input, date: '2026-02-30' }), /data válida/);
  assert.throws(() => createMissedWorkRecord({ ...input, date: '2026-12-03' }), /data válida/);
});
