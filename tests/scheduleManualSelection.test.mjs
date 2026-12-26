import test from 'node:test';
import assert from 'node:assert/strict';
import { applyManualSelection, manualSelection } from '../src/scheduleManualSelection.js';
import { isSameMissedWorkForUndo } from '../src/scheduleBulkAttendance.js';

const employees = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const dates = ['2026-12-22', '2026-12-23', '2026-12-24'];
const cell = (userId, date) => ({ userId, date });

test('arraste horizontal, vertical e diagonal seleciona somente o retângulo visível', () => {
  const a = cell('a', dates[0]), b = cell('b', dates[1]);
  const expected = [a, cell('a', dates[1]), cell('b', dates[0]), b];
  assert.deepEqual(manualSelection(employees, dates, { anchor: a, end: b }), expected);
  assert.deepEqual(manualSelection(employees, dates, { anchor: b, end: a }), expected);
  assert.deepEqual(manualSelection(employees, dates, { anchor: a, end: cell('a', dates[2]) }), dates.map(date => cell('a', date)));
  assert.deepEqual(manualSelection(employees, dates, { anchor: a, end: cell('c', dates[0]) }), employees.map(person => cell(person.id, dates[0])));
  assert.deepEqual(manualSelection(employees, dates, { anchor: a, end: a }), [a]);
});

test('uma seleção fora do mês ou de um colaborador oculto não altera ninguém', () => {
  assert.deepEqual(manualSelection(employees, dates, { anchor: cell('x', dates[0]), end: cell('a', dates[1]) }), []);
  assert.deepEqual(manualSelection(employees, dates, { anchor: cell('a', '2026-11-01'), end: cell('a', dates[1]) }), []);
});

test('aplicar e desfazer a seleção preserva outras alterações pendentes', () => {
  const selected = manualSelection(employees, dates, { anchor: cell('a', dates[0]), end: cell('b', dates[1]) });
  const existing = { 'c|2026-12-24': { ...cell('c', dates[2]), status: 'Folga' } };
  const next = applyManualSelection(existing, selected, 'Presencial');
  assert.equal(Object.keys(next).length, 5);
  assert.equal(next['b|2026-12-23'].status, 'Presencial');
  assert.deepEqual(applyManualSelection(next, selected, ''), existing);
  assert.equal(Object.keys(existing).length, 1);
});

test('desfazer falta só admite o registro individual correspondente à seleção', () => {
  const record = { id: 'abs-falta-a-2026-12-22', type: 'missed-work', userId: 'a', startDate: dates[0], endDate: dates[0], createdBy: 'rh' };
  assert.equal(isSameMissedWorkForUndo(record, { ...record }), true);
  for (const change of [{ type: 'unavailable' }, { type: undefined, reason: 'Férias' }, { userId: 'b' }, { endDate: dates[1] }, { createdBy: 'outro' }, { id: 'outro' }]) {
    assert.equal(isSameMissedWorkForUndo(record, { ...record, ...change }), false);
  }
  const period = { ...record, endDate: dates[1] };
  assert.equal(isSameMissedWorkForUndo(period, period), false);
});
