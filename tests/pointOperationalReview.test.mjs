import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePointReview } from '../src/pointOperationalReview.js';
import { buildPointDays, summarizePointDays } from '../src/timePilotReview.js';
import { pointOperationalReport } from '../src/pointOperationalReport.js';

const shift = (date, start, end, fields = {}) => ({ userId: 'x', date, status: 'Presencial', shiftStart: start, shiftEnd: end, ...fields });
const punch = (date, time, punchType, fields = {}) => ({
  id: date + time + punchType, kind: 'punch', punchType,
  occurredAt: { toDate: () => new Date(date + 'T' + time + ':00-03:00') }, ...fields,
});
const build = (schedules, rows, fields = {}) => buildPointDays({
  month: '2026-12', today: '2026-12-10', employee: 'x', schedules, rows,
  absences: [], confirmedMonth: true, ...fields,
});

test('virada do mês, descanso real e faixa noturna sem somar a pausa', () => {
  const dates = ['2026-11-30', '2026-12-01'];
  const shifts = [shift(dates[0], '22:00', '06:00'), shift(dates[1], '14:00', '23:00', {breakStart:'18:00', breakEnd:'19:00'})];
  const rows = [
    punch(dates[0], '22:00', 'entry'), punch(dates[1], '06:00', 'exit'),
    punch(dates[1], '14:00', 'entry'), punch(dates[1], '18:00', 'breakStart'),
    punch(dates[1], '19:00', 'breakEnd'), punch(dates[1], '23:00', 'exit'),
  ];
  const [dec] = build(shifts, rows);
  assert.deepEqual(dec.review.flags, ['rest', 'night']);
  assert.equal(dec.review.rest, 480);
  assert.equal(dec.review.night, 60);
  assert.equal(dec.review.longestPause, 60);
  assert.equal(dec.balance, 0);
  const [nov] = build(shifts, rows, {month:'2026-11'});
  assert.equal(nov.review.night, 420);
  assert.equal(nov.review.minimumPause, 60);
});

test('mais de duas horas sobre a escala não é automaticamente verba de folha', () => {
  const date = '2026-12-01';
  const [day] = build([shift(date, '08:00', '16:00')], [punch(date,'08:00','entry'), punch(date,'18:01','exit')]);
  assert.deepEqual(day.review.flags, ['meal', 'extra']);
  assert.equal(day.review.abovePlan, 121);
  assert.equal(day.review.longestPause, 0);
  assert.deepEqual(summarizePointReview([day]), {credits:121,debits:0,night:0,attention:1});
});

test('sem fechamento confiável não sinaliza noturno ou descanso, nem confirma saldo analítico', () => {
  const date = '2026-12-01';
  const next = '2026-12-02';
  const shifts = [shift(date,'08:00','17:00'), shift(next,'06:00','15:00')];
  const rows = [punch(date,'08:00','entry'), punch(date,'21:00','exit',{kind:'adjustment',status:'pending'}), punch(next,'06:00','entry'), punch(next,'15:00','exit')];
  const days = build(shifts, rows);
  assert.equal(days[0].review.rest,null);
  assert.equal(days[1].differenceReady,false);
  assert.equal(days[1].pending,1);
  assert.equal(summarizePointReview(days).debits,0);
  assert.equal(build(shifts, rows, {confirmedMonth:false}).every(day => day.review.flags.length === 0), true);
});

test('diagnóstico separa os créditos e débitos diários sem mudar o total líquido', () => {
  const dates = ['2026-12-01','2026-12-02'];
  const days = build(dates.map(date => shift(date,'08:00','13:00')), [
    punch(dates[0],'08:00','entry'),punch(dates[0],'13:30','exit'),
    punch(dates[1],'08:10','entry'),punch(dates[1],'12:40','exit'),
  ]);
  const review = summarizePointReview(days);
  assert.equal(review.credits,30);
  assert.equal(review.debits,30);
  assert.equal(summarizePointDays(days).balance,0);
});

test('espelho preserva originais e status, escapa dados e não revela justificativas ou localização', () => {
  const date = '2026-12-01';
  const days = build([shift(date,'08:00','12:00')], [
    punch(date,'08:00','entry',{position:{latitude:-25}}),
    punch(date,'12:00','exit',{kind:'adjustment',status:'approved',reason:'sigilo justificado'}),
    punch(date,'12:15','exit',{kind:'adjustment',status:'rejected',reviewReason:'segredo'}),
  ]);
  const html = pointOperationalReport({companyName:'<script>alert(1)</script>',employeeName:'João & Ana',month:'2026-12',
    status:'Mês aberto', days,totals:summarizePointDays(days),analysis:summarizePointReview(days)});
  assert.match(html,/Uso interno.*Modo piloto/);
  assert.match(html,/12\/2026/);
  assert.match(html,/João &amp; Ana/);
  assert.match(html,/Original/);
  assert.match(html,/Ajuste aprovado/);
  assert.match(html,/Ajuste recusado/);
  assert.doesNotMatch(html,/<script>|sigilo justificado|segredo|latitude|\-25/);
});
