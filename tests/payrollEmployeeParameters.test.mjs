import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPayrollPresetEntries, mostRecentPayrollPresets, payrollClosedTime, payrollCompetenceEnd, payrollSchedulePatterns, preparePayrollParameterDraft, validatePayrollPreset } from '../src/payrollEmployeeParameters.js';
import { emptyPayroll, payrollTotals } from '../src/payrollModel.js';

const base = { field: 'transport', effective: '2026-11-01', unit: 'brl', value: '75', enabled: true };

test('recorrências respeitam vigência, desativação, unidades e salário individual', () => {
  const records = [base, { ...base, effective: '2026-11-20', enabled: false },
    { ...base, effective: '2026-12-27', enabled: true, value: '90' },
    { ...base, field: 'night', unit: 'percent', value: '20,5' },
    { ...base, field: 'attendance', unit: 'days', value: '2' },
    { ...base, field: 'cashBonus', unit: 'hours', value: '3' },
    { ...base, field: 'commission', unit: 'minutes', value: '15' },
    { ...base, field: 'inss', unit: 'brl', value: '200' }];
  const closureDate = payrollCompetenceEnd('2026-11');
  assert.equal(mostRecentPayrollPresets(records, closureDate).find(row => row.field === 'transport').enabled, false);
  const prepared = preparePayrollParameterDraft(records, closureDate, { amount: 2100, effective: '2026-11-01' });
  assert.deepEqual(prepared, { values: { base: '2100.00' }, referenceDrafts: { night: { unit: 'percent', value: '20.5' },
    attendance: { unit: 'days', value: '2' }, cashBonus: { unit: 'hours', value: '3' }, commission: { unit: 'minutes', value: '15' } } });
  assert.equal(payrollTotals({ ...emptyPayroll, ...prepared.values }).net, 2100);
  assert.deepEqual(preparePayrollParameterDraft(records, payrollCompetenceEnd('2026-12'), { amount: 2200, effective: '2027-01-01' }).values, {});
  assert.deepEqual(preparePayrollParameterDraft(records, closureDate, { amount: 2100, effective: '2026-11-01' }, true).values, {});
  assert.deepEqual(preparePayrollParameterDraft(records, '', null), { values: {}, referenceDrafts: {} });
});

test('parâmetros não aceitam tributos automáticos, rubrica desconhecida ou data inválida', () => {
  for (const patch of [{ field: 'inss' }, { field: 'union' }, { field: 'paymentCash' },
    { value: '-2' }, { value: '10000000.01' }, { unit: 'segmentos' }, { effective: '2026-02-30' }, { enabled: 'true' }]) {
    assert.equal(validatePayrollPreset({ ...base, ...patch }), null);
  }
  assert.equal(payrollCompetenceEnd('2028-02'), '2028-02-29');
  assert.equal(validatePayrollPreset({ ...base, value: '120,14' }).value, '120.14');
});

test('jornada mostra escala publicada separada da batida fechada e não soma horários duplicados', () => {
  const shift = { userId: 'p1', startDate: '2026-11-30', endDate: '2026-12-02', status: 'Presencial',
    shiftStart: '22:00', shiftEnd: '05:00', breakStart: '01:00', breakEnd: '02:00' };
  const patterns = payrollSchedulePatterns([shift, shift, { ...shift, userId: 'p2' }, { ...shift, status: 'Folga' }], 'p1', '2026-12');
  assert.deepEqual(patterns, [{ label: '22:00–05:00 (+1 dia)', pause: '01:00–02:00', count: 2 }]);
  const totals = { planned: 720, worked: 700, justified: 30, balance: 10 };
  assert.equal(payrollClosedTime({ status: 'open', totals }), null);
  assert.deepEqual(payrollClosedTime({ status: 'closed', totals }), totals);
});

test('atalho só preenche valores e referências vazios, preservando zero e lançamentos manuais', () => {
  const suggestions = { values: { purchases: '50', transport: '80', pharmacy: '20' },
    referenceDrafts: { sunday: { unit: 'days', value: '2' }, commission: { unit: 'percent', value: '5' } } };
  const values = { purchases: '0.00', transport: 0, pharmacy: '' };
  const references = { sunday: { unit: 'days', value: '0' }, commission: { unit: 'percent', value: '' } };
  assert.deepEqual(emptyPayrollPresetEntries(suggestions, values, references), {
    values: { pharmacy: '20' }, referenceDrafts: { commission: { unit: 'percent', value: '5' } },
  });
  assert.equal(values.purchases, '0.00');
});
