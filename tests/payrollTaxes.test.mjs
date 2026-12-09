import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateComplementTaxDifference, estimateMonthlyPayrollTaxes, hasMonthlyPayrollTaxTable, monthlyInss, monthlyIrrf } from '../src/payrollTaxes.js';
import { buildBatch, suggestBatchColumns } from '../src/payrollBatch.js';
import { payrollOutsideTotals, payrollTotals } from '../src/payrollModel.js';

const settings = {
  inssBase: '6000', fgtsBase: '6000', taxable: '6000', irrfBase: '', inssDeduction: '649.60',
  dependents: '0', otherDeductions: '0', fgtsRate: '8', employerRate: '20', otherEmployerRate: '',
};

test('calcula INSS por faixas truncadas, com teto da competência', () => {
  assert.equal(monthlyInss(162100), 12157);
  assert.equal(monthlyInss(290284), 23693);
  assert.equal(monthlyInss(847555), 98807);
  assert.equal(monthlyInss(1000000), 98807);
  assert.equal(hasMonthlyPayrollTaxTable('2026-11'), true);
  assert.equal(hasMonthlyPayrollTaxTable('2027-01'), false);
});

test('reproduz o exemplo mensal da Receita e calcula FGTS e encargos configurados', () => {
  const estimate = estimateMonthlyPayrollTaxes(settings);
  assert.equal(estimate.irrfBase, 535040);
  assert.equal(estimate.irrf, 38288);
  assert.equal(estimate.fgts, 48000);
  assert.equal(estimate.employerInss, 120000);
  assert.equal(estimate.otherEmployer, null);
  assert.equal(monthlyIrrf(450000, 389280), 0);
  assert.equal(estimateMonthlyPayrollTaxes({ ...settings, fgtsBase: '1650.19', fgtsRate: '2' }).fgts, 3300);
});

test('compara a incidência sobre o complemento mesmo quando o empregado atingiu o teto do INSS', () => {
  const extra = estimateComplementTaxDifference({
    ...settings, inssBase: '9000', taxable: '9000', fgtsBase: '9000', inssDeduction: '',
  }, 1000);
  assert.deepEqual(extra, { inss: 0, irrf: 27500, fgts: 8000, employerInss: 20000, otherEmployer: null });
});

test('lê o complemento efetivo da planilha sem somar a referência ou o espelho do adiantamento', () => {
  const header = ['NOME', 'SALÁRIO BASE POR FORA', 'SALÁRIO BASE', 'ADTO FORA',
    'EM MÃOS ADIANTAMENTO (FORA)', 'BRUTO2', 'COMPLEMENTO DE SALARIO QUE NÃO CONSTA NO CONTRACHEQUE'];
  const [entry] = buildBatch([header, ['Ana', 1100, 2200, 300, 300, 3200, 1000]], suggestBatchColumns(header),
    [{ id: 'ana', name: 'Ana' }], {}, '2026-11', {}, header, true);
  assert.deepEqual(entry.values, { outsideBase: '1100.00', base: '2200.00', outsideAdvance: '300.00', advanceOutsideCash: '300.00', outsidePay: '1000.00' });
  assert.equal(payrollTotals(entry.values).net, 2200);
  assert.deepEqual(payrollOutsideTotals(entry.values), {
    complement: 1000, advance: 300, deduction: 0, balance: 700, totalPayable: 2900, costWithComplement: 3200,
  });
});
