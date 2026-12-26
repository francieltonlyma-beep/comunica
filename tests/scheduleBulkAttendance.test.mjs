import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceMarkForDay, createVacationRecord, planBulkAttendance } from '../src/scheduleBulkAttendance.js';
import { createMissedWorkRecord } from '../src/employeeAttendance.js';
import { isFullDayAbsence } from '../src/scheduleAbsences.js';

const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }];
const actor = { id: 'rh', name: 'RH' };
const base = { employees: people, actor, startDate: '2026-12-22', endDate: '2026-12-24', today: '2026-12-25', records: [], departmentFor: () => 'sales' };

test('registra uma falta por pessoa e dia usando o mesmo ID do status individual', () => {
  const result = planBulkAttendance({ ...base, kind: 'Falta' });
  assert.equal(result.records.length, 6);
  assert.deepEqual(result.records[0], createMissedWorkRecord({ employee: people[0], actor, date: base.startDate, today: base.today, department: 'sales' }));
  assert.equal(new Set(result.records.map(record => record.id)).size, 6);
  const retry = planBulkAttendance({ ...base, kind: 'Falta', records: result.records });
  assert.equal(retry.records.length, 0);
  assert.equal(retry.skipped, 6);
  assert.equal(attendanceMarkForDay(result.records, people[1], base.endDate).status, 'Falta');
});

test('férias são um único registro de dia inteiro por pessoa e aparecem na grade', () => {
  const result = planBulkAttendance({ ...base, kind: 'Férias', endDate: '2027-01-03' });
  assert.equal(result.records.length, 2);
  assert.deepEqual(result.records[0], createVacationRecord({ employee: people[0], actor, startDate: base.startDate, endDate: '2027-01-03' }));
  assert.equal(isFullDayAbsence(result.records[0], '2026-12-25'), true);
  assert.equal(attendanceMarkForDay(result.records, people[0], '2027-01-03').status, 'Férias');
  assert.equal(attendanceMarkForDay(result.records, people[0], '2027-01-04'), null);
  assert.equal(attendanceMarkForDay([], people[0], '2026-12-25'), null);
});

test('respeita férias anteriores, não duplica período idêntico e recusa sobreposição', () => {
  const old = { id: 'legacy', userId: 'a', reason: 'Férias', startDate: base.startDate, endDate: base.endDate, startTime: '08:00', endTime: '18:00' };
  const result = planBulkAttendance({ ...base, kind: 'Férias', records: [old] });
  assert.equal(result.skipped, 1);
  assert.equal(result.records.length, 1);
  assert.equal(attendanceMarkForDay([old], people[0], base.endDate).status, 'Férias');
  assert.throws(() => planBulkAttendance({ ...base, kind: 'Férias', records: [old], endDate: '2026-12-30' }), /já existe/);
  assert.throws(() => planBulkAttendance({ ...base, kind: 'Falta', records: [old] }), /já existe/);
});

test('recusa faltas futuras, períodos invertidos e datas impossíveis', () => {
  assert.throws(() => planBulkAttendance({ ...base, kind: 'Falta', endDate: '2026-12-26' }), /até hoje/);
  assert.throws(() => planBulkAttendance({ ...base, kind: 'Férias', startDate: '2026-12-31' }), /período válido/);
  assert.throws(() => planBulkAttendance({ ...base, kind: 'Férias', startDate: '2026-02-30' }), /período válido/);
});

test('identidade prevalece sobre nomes iguais e duplicação de seleção não duplica eventos', () => {
  const sameName = { id: 'c', name: 'Ana' };
  const old = createVacationRecord({ employee: people[0], actor, startDate: base.startDate, endDate: base.endDate });
  assert.equal(attendanceMarkForDay([old], sameName, base.startDate), null);
  assert.equal(planBulkAttendance({ ...base, employees: [sameName, sameName], records: [old], kind: 'Férias' }).records.length, 1);
});

test('não permite uma nova falta durante afastamento de dia inteiro', () => {
  const absence = { userId: 'a', startDate: base.startDate, endDate: base.endDate, reason: 'Indisponível' };
  assert.throws(() => planBulkAttendance({ ...base, kind: 'Falta', records: [absence] }), /já existe/);
});

test('férias anteriores de 08h a 18h são exibidas e consideradas como dia inteiro', async () => {
  const { teamDaySummary } = await import('../src/scheduleTeamMonth.js');
  const { absenceOverlapsShift } = await import('../src/scheduleAbsences.js');
  const { coverageForDay } = await import('../functions/src/scheduleCoverageCore.mjs');
  const date = '2026-12-22';
  const legacy = { id: 'vacation', userId: 'a', reason: 'Férias', startDate: date, endDate: date, startTime: '08:00', endTime: '18:00' };
  const shift = { userId: 'a', status: 'Presencial', dept: 'sales', startDate: date, endDate: date, shiftStart: '19:00', shiftEnd: '22:00', breakStart: '', breakEnd: '' };
  assert.equal(isFullDayAbsence(legacy, date), true);
  assert.equal(absenceOverlapsShift(legacy, date, '19:00', '22:00'), true);
  assert.equal(teamDaySummary({ absences: [legacy], schedules: [shift] }).code, 'V');
  const coverage = coverageForDay(date, [{ department: 'sales', start: '19:00', end: '22:00', date, minimum: 1 }], { schedules: [shift], absences: [legacy], employees: [people[0]] });
  assert.equal(coverage.status, 'shortage');
});
