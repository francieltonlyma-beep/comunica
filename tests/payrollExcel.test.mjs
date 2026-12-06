import test from 'node:test';
import assert from 'node:assert/strict';
import { payrollWorkbook } from '../src/payrollExcel.js';
import { emptyPayroll } from '../src/payrollModel.js';

test('exporta somente apurações salvas da competência, com totais e rubricas', () => {
  const employees = [{ id: 'one', name: 'Ana' }, { id: 'two', name: 'Bia' }];
  const records = {
    'one_2026-10': { values: { ...emptyPayroll, base: '2000.10', pharmacy: '20.05', fgts: '160.01' }, revision: 2, note: 'Conferido' },
    'two_2026-11': { values: { ...emptyPayroll, base: '3000' }, revision: 1 },
  };
  const [summary, details] = payrollWorkbook('2026-10', employees, records);
  assert.equal(summary.sheet, 'Resumo');
  assert.equal(summary.data.length, 2);
  assert.equal(summary.data[1][0].value, 'Ana');
  assert.equal(summary.data[1][3].value, 2000.1);
  assert.equal(summary.data[1][5].value, 1980.05);
  assert.equal(summary.data[1][7].value, 2160.11);
  assert.deepEqual(details.data.slice(1).map(row => row[4].value), ['Salário-base', 'Farmácia', 'FGTS']);
});
