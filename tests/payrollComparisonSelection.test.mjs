import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBatch } from '../src/payrollBatch.js';
import { comparePayrollTotals, comparisonValues, excludedTotals } from '../src/payrollImport.js';

const employee = {id:'a',name:'Ana'};
const month = '2026-12';
const values = {base:'2000', award:'300', absence:'100'};
const records = {['a_' + month]: {values, references:{absence:'days:2'}}};
const excluded = new Set(['award','absence']);
test('pagamentos internos ficam intactos e fora da conferência em lote', () => {
  const [row] = buildBatch([['Ana',2000,80,1,1920]], ['name','base','absence','ref:days:absence','net'],
    [employee], records, month, {}, [], false, [], undefined, excluded);
  assert.equal(row.saved.net, 2000);
  assert.equal(row.official.net, 200000);
  assert.equal(row.calculated.net, 2000);
  assert.deepEqual(row.differences, []);
  assert.deepEqual(row.issues, []);
  assert.equal(values.award, '300');
});
test('excluir rubrica do PDF mantém diferença real no líquido', () => {
  const rows = comparePayrollTotals(comparisonValues(values, excluded),
    [{field:'net',amountIndex:0,amounts:[{value:'2299'}]}], excludedTotals({award:300}, excluded));
  assert.equal(rows[0].difference, -100);
});
