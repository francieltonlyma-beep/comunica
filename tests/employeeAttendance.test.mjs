import assert from 'node:assert/strict';
import test from 'node:test';
import { activeRecordedUnavailability, createMedicalAttendance, createMissedWorkRecord, filterAttendanceRecords, filterMissedWork } from '../src/employeeAttendance.js';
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

test('the medical type stays private and the calendar covers the entire certificate period', () => {
  const { calendarRecord, privateRecord } = createMedicalAttendance({ ...input, kind: 'certificate',
    startDate: '2026-12-01', endDate: '2026-12-04' });
  assert.deepEqual(privateRecord, { kind: 'certificate' });
  assert.equal(calendarRecord.reason, 'Indisponível');
  assert.equal(calendarRecord.kind, undefined);
  assert.equal(isFullDayAbsence(calendarRecord, '2026-12-04'), true);
  assert.equal(activeRecordedUnavailability([calendarRecord], 'employee', '2026-12-04', '17:00'), calendarRecord);
  assert.equal(activeRecordedUnavailability([calendarRecord], 'employee', '2026-12-05', '09:00'), undefined);

  const identified = { ...calendarRecord, medicalKind: privateRecord.kind };
  assert.deepEqual(filterAttendanceRecords([calendarRecord, identified, createMissedWorkRecord(input)],
    { start: '2026-12-02', end: '2026-12-03', kind: 'certificate' }), [identified]);
});

test('a medical declaration affects only the registered hours and requires a valid interval', () => {
  const fields = { ...input, kind: 'declaration', startDate: date, startTime: '09:00', endTime: '11:00' };
  const { calendarRecord } = createMedicalAttendance(fields);
  assert.equal(isFullDayAbsence(calendarRecord, date), false);
  assert.equal(activeRecordedUnavailability([calendarRecord], 'employee', date, '08:59'), undefined);
  assert.equal(activeRecordedUnavailability([calendarRecord], 'employee', date, '09:00'), calendarRecord);
  assert.equal(activeRecordedUnavailability([calendarRecord], 'employee', date, '11:00'), undefined);
  assert.throws(() => createMedicalAttendance({ ...fields, endTime: '08:00' }), /horário final/);
  assert.throws(() => createMedicalAttendance({ ...fields, startDate: '2026-02-30' }), /data inicial válida/);
});
