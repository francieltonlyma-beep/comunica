import test from 'node:test';
import assert from 'node:assert/strict';
import { latestPriorPayroll, priorPayrollEntries, selectedPriorPayrollEntries } from '../src/payrollPriorCycle.js';
import { payrollFields } from '../src/payrollModel.js';

test('cópia usa apenas a última apuração ativa anterior do mesmo colaborador', () => {
  const records = { 'a_2026-08': { revision: 1 }, 'a_2026-11': { removed: true },
    'a_2026-09': { revision: 2 }, 'a_2026-12': { revision: 3 }, 'a_2027-01': { revision: 4 },
    'a_b_2026-11': { revision: 5 }, 'b_2026-11': { revision: 6 } };
  assert.equal(latestPriorPayroll(records, 'a', '2026-12').period, '2026-09');
  assert.equal(latestPriorPayroll(records, 'missing', '2026-12'), null);
  assert.equal(latestPriorPayroll(records, 'a', '2026-08'), null);
});

test('cópia preserva lançamentos e zero, exclui pagamentos e só usa campos selecionados ativos', () => {
  const record = { values: { base: '2000', transport: '80', health: '0', absence: '100', paymentBank: '1600', credit: '-5' },
    references: { base: 'days:30', transport: 'percent:6', absence: 'days:1', health: 'money:0' } };
  const activeFields = payrollFields.filter(([key]) => key !== 'absence');
  const entries = priorPayrollEntries(record, activeFields, { base: '2100', transport: '0' }, { base: { unit: 'days', value: '0' } });
  assert.deepEqual(entries.map(x => x.key).sort(), ['health', 'transport']);
  assert.deepEqual(selectedPriorPayrollEntries(entries, ['transport']), {
    values: {}, referenceDrafts: { transport: { unit: 'percent', value: '6' } },
  });
  assert.deepEqual(selectedPriorPayrollEntries(entries, ['health']), {
    values: { health: '0' }, referenceDrafts: { health: { unit: 'money', value: '0' } },
  });
  assert.deepEqual(selectedPriorPayrollEntries(entries, []), { values: {}, referenceDrafts: {} });
});
