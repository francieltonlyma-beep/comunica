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

const employee = 'elton';
const dayShift = (date, extra) => ({ userId: employee, date, status: 'Presencial', shiftStart: '08:00', shiftEnd: '17:00', ...extra });
const mark = (when, punchType, extra) => ({
  id: when + punchType, kind: 'punch', punchType, occurredAt: { toDate: () => new Date(when + ':00-03:00') }, ...extra,
});
const monthSettings = { employee, month: '2026-11', today: '2026-12-02', confirmedMonth: true, absences: [] };

test('identifica saída e intervalo faltantes sem descartar batidas existentes', () => {
  const [day] = buildPointDays({
    ...monthSettings,
    schedules: [dayShift('2026-11-10', { breakStart: '12:00', breakEnd: '13:00' })],
    rows: [mark('2026-11-10T08:15', 'entry'), mark('2026-11-10T12:00', 'breakStart')],
  });
  assert.deepEqual(day.issues, ['exit', 'break', 'late']);
  assert.deepEqual(day.missingMarks.map(item => item.type), ['breakEnd', 'exit']);
  assert.equal(day.worked, 225);
  assert.equal(day.plannedMinutes, 480);
});

test('uma declaração abate só o tempo em jornada e uma falta permanece como débito', () => {
  const [absence, partial] = buildPointDays({
    ...monthSettings,
    schedules: [dayShift('2026-11-10', { breakStart: '12:00', breakEnd: '13:00' }), dayShift('2026-11-11')],
    rows: [
      mark('2026-11-10T10:00', 'entry'), mark('2026-11-10T12:00', 'breakStart'),
      mark('2026-11-10T13:00', 'breakEnd'), mark('2026-11-10T17:00', 'exit'),
    ],
    absences: [
      { userId: employee, type: 'unavailable', startDate: '2026-11-10', endDate: '2026-11-10', startTime: '07:00', endTime: '10:00' },
      { userId: employee, type: 'missed-work', startDate: '2026-11-11', endDate: '2026-11-11' },
    ],
  });
  assert.deepEqual(partial.issues, []);
  assert.equal(partial.justified, 120);
  assert.equal(partial.worked, 360);
  assert.equal(partial.balance, 0);
  assert.equal(absence.justified, 0);
  assert.equal(absence.balance, -540);
  assert.deepEqual(absence.issues, []);
});

test('saída aprovada depois da meia-noite pertence à jornada do mês anterior', () => {
  const rows = [
    mark('2026-11-30T22:00', 'entry'),
    mark('2026-12-01T06:00', 'exit', {
      kind: 'adjustment', status: 'approved',
      workStart: { toDate: () => new Date('2026-11-30T00:00:00-03:00') },
    }),
    mark('2026-12-01T08:00', 'entry'), mark('2026-12-01T17:00', 'exit'),
  ];
  const schedules = [dayShift('2026-11-30', { shiftStart: '22:00', shiftEnd: '06:00' }), dayShift('2026-12-01')];
  const [november] = buildPointDays({ ...monthSettings, schedules, rows });
  assert.deepEqual(november.issues, []);
  assert.equal(november.worked, 480);
  assert.equal(november.records.length, 2);
  const [december] = buildPointDays({ ...monthSettings, month: '2026-12', schedules, rows });
  assert.equal(december.worked, 540);
  assert.equal(december.records.length, 2);
  const [nightInProgress] = buildPointDays({ ...monthSettings, today: '2026-12-01', schedules, rows: rows.slice(0, 1) });
  assert.equal(nightInProgress.past, false);
  assert.deepEqual(nightInProgress.issues, []);
});

test('marca atraso, saída antecipada e batida em folga somente após sincronização', () => {
  const rows = ['10', '11'].flatMap(date => [
    mark('2026-11-' + date + 'T08:05', 'entry'), mark('2026-11-' + date + 'T16:30', 'exit'),
  ]);
  const settings = { ...monthSettings, schedules: [dayShift('2026-11-10'), dayShift('2026-11-11', { status: 'Folga' })], rows };
  assert.deepEqual(buildPointDays(settings).map(day => day.issues), [['off'], ['late', 'early']]);
  assert.deepEqual(buildPointDays({ ...settings, scheduleReady: false }).map(day => day.issues), [[], []]);
});

test('declaração no meio do turno divide a duração sem duplicar horas', () => {
  const [day] = buildPointDays({
    ...monthSettings,
    schedules: [dayShift('2026-11-10')],
    rows: [mark('2026-11-10T08:00', 'entry'), mark('2026-11-10T17:00', 'exit')],
    absences: [{ userId: employee, type: 'unavailable', startDate: '2026-11-10', endDate: '2026-11-10', startTime: '09:00', endTime: '11:00' }],
  });
  assert.deepEqual(day.issues, []);
  assert.equal(day.worked, 420);
  assert.equal(day.justified, 120);
  assert.equal(day.balance, 0);
});

test('marca de contingência preserva horas originais e é sinalizada para revisão', () => {
  const [day] = buildPointDays({
    ...monthSettings,
    schedules: [dayShift('2026-11-10')],
    rows: [
      mark('2026-11-10T08:00', 'entry', { verification: 'contingency', contingencyReason: 'device' }),
      mark('2026-11-10T17:00', 'exit', { verification: 'webauthn' }),
    ],
  });
  assert.equal(day.worked, 540);
  assert.equal(day.confirmed, 2);
  assert.equal(day.differenceReady, true);
  assert.deepEqual(day.issues, ['contingency']);
  assert.equal(day.records.find(row => row.punchType === 'entry').verification, 'contingency');
});

test('alteração preserva original e só o último pedido aprovado entra no saldo', () => {
  const date = '2026-11-10';
  const original = mark(date + 'T08:00', 'entry');
  const adjustment = (hour, status, id, reviewedAt) => mark(date + 'T' + hour, 'entry', {
    id, kind:'adjustment', status, replacesId: original.id, reviewedAt: { toDate: () => new Date(reviewedAt) },
  });
  const rows = [original, mark(date + 'T17:00', 'exit'),
    adjustment('08:15', 'approved', 'old', '2026-11-11'),
    adjustment('08:30', 'approved', 'new', '2026-11-12'),
    adjustment('09:00', 'pending', 'pending', '2026-11-13'),
    adjustment('10:00', 'rejected', 'rejected', '2026-11-14')];
  const [result] = buildPointDays({...monthSettings, schedules:[dayShift(date)], rows});
  assert.equal(result.confirmed, 2);
  assert.equal(result.worked, 510);
  assert.equal(result.records.length, 6);
  assert.equal(result.records.find(row=>row.id===original.id).superseded,true);
  assert.equal(result.records.find(row=>row.id==='old').superseded,true);
  assert.equal(result.pending,1);
  const [waiting] = buildPointDays({...monthSettings, schedules:[dayShift(date)], rows:rows.filter(row=>row.status!=='approved')});
  assert.equal(waiting.worked,540);
  assert.equal(waiting.records.find(row=>row.id===original.id).superseded,undefined);
});

test('conferência imutável de contingência resolve alerta sem alterar batida ou saldo', () => {
  const date='2026-11-10';
  const original=mark(date+'T08:00','entry',{verification:'contingency',contingencyReason:'device'});
  const exit=mark(date+'T17:00','exit');
  const audit={id:'contingencyReview_'+original.id,kind:'contingencyReview',status:'reviewed',originalId:original.id,occurredAt:original.occurredAt,reviewReason:'Verificado pelo gestor'};
  const settings={...monthSettings,schedules:[dayShift(date)]};
  const [before]=buildPointDays({...settings,rows:[original,exit]});
  const [after]=buildPointDays({...settings,rows:[original,exit,audit]});
  assert.equal(before.contingencyPending,1);
  assert.equal(after.contingencyPending,0);
  assert.equal(before.worked,after.worked);
  assert.equal(after.confirmed,2);
  assert.equal(after.records.length,2);
  assert.equal(after.records.find(row=>row.id===original.id).contingencyReview.id,audit.id);
  assert.ok(!after.issues.includes('contingency'));
  assert.equal(original.verification,'contingency');
});
