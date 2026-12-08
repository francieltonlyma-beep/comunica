import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPayroll, payrollTotals, validPayroll } from '../src/payrollModel.js';

test('apuração separa tributos da empresa do líquido e preserva centavos', () => {
  const values = { ...emptyPayroll, base: '2000.10', award: '100.20', pharmacy: '25.30',
    inss: '100', irrf: '20', fgts: '160.01', employerInss: '400.02' };
  assert.equal(validPayroll(values), true);
  assert.deepEqual(payrollTotals(values), { gross: 2100.3, deductions: 145.3, net: 1955,
    employer: 560.03, totalCost: 2660.33, taxes: 680.03 });
});

test('apuração rejeita valores negativos, inválidos e com mais de dois centavos', () => {
  for (const value of ['-1', '1.001', 'abc', '10000001']) {
    assert.equal(validPayroll({ ...emptyPayroll, base: value }), false);
  }
});

test('revisões registram mudanças reais e mantêm a compatibilidade com lançamentos anteriores', async () => {
  const { payrollRevisionChanges, payrollValuesForSave } = await import('../src/payrollModel.js');
  const previous = { ...emptyPayroll, base: '2000', inss: '200', fgts: '160' };
  delete previous.fgtsBase;
  const form = { ...emptyPayroll, ...previous, base: '2000.00', inss: '', fgts: '164.12' };
  const saved = payrollValuesForSave(previous, form);
  assert.equal(saved.base, '2000');
  assert.equal(Object.hasOwn(saved, 'fgtsBase'), false);
  assert.deepEqual(payrollRevisionChanges(previous, saved).map(({ key, before, after }) => [key, before, after]),
    [['inss', 20000, null], ['fgts', 16000, 16412]]);
});
