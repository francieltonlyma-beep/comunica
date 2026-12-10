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

test('rubricas personalizadas somam pelo seu tipo sem usar referências no valor da folha', async () => {
  const { emptyPayroll, payrollTotals, payrollPaymentTotals, payrollValuesForSave, validPayroll } = await import('../src/payrollModel.js');
  const { buildPayrollReferences } = await import('../src/payrollReferences.js');
  const extra = 'custom_earning_' + 'f'.repeat(32);
  const discount = 'custom_deduction_' + 'd'.repeat(32);
  const charge = 'custom_employer_' + 'e'.repeat(32);
  const values = { ...emptyPayroll, base: '1000', [extra]: '150.01', [discount]: '40.10', [charge]: '25' };
  const { references, invalid } = buildPayrollReferences({ [extra]: { unit: 'days', value: '2' } });
  assert.deepEqual(references, { [extra]: 'days:2' });
  assert.deepEqual(invalid, []);
  assert.equal(validPayroll(values), true);
  assert.equal(validPayroll({ ...values, [extra]: '-1' }), false);
  assert.deepEqual(payrollTotals(values), { gross: 1150.01, deductions: 40.1, net: 1109.91, employer: 25, totalCost: 1175.01, taxes: 0 });
  assert.equal(payrollPaymentTotals(values).sections.find(row => row.key === 'paymentInside').due, 110991);
  assert.equal(payrollValuesForSave(values, { ...emptyPayroll, base: '1000' })[extra], '150.01');
  assert.equal(payrollValuesForSave(values, { ...values, [extra]: '' })[extra], undefined);
});
