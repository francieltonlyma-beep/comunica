import assert from 'node:assert/strict';
import test from 'node:test';
import { payrollWorkbook } from '../src/payrollExcel.js';
import { emptyPayroll, payrollTotals } from '../src/payrollModel.js';
import { buildPayrollReferences, payrollReferenceChanges, payrollReferenceDrafts } from '../src/payrollReferences.js';

test('referências não entram na soma e são exportadas separadamente com natureza', () => {
  const values = { ...emptyPayroll, base: '2000', sunday: '75' };
  const { references, invalid } = buildPayrollReferences({
    sunday: { unit: 'days', value: '2' },
    holiday: { unit: 'hours', value: '7,20' },
    absence: { unit: 'minutes', value: '15' },
    night: { unit: 'percent', value: '20' },
    weeklyRest: { unit: 'money', value: '25' },
  });
  assert.deepEqual(invalid, []);
  assert.equal(payrollTotals(values).gross, 2075);
  assert.deepEqual(payrollReferenceDrafts(references).holiday, { unit: 'hours', value: '7.20' });
  assert.equal(payrollReferenceChanges({}, references).length, 5);
  const workbook = payrollWorkbook('2026-12', [{ id: 'p', name: 'Pessoa fictícia' }], { 'p_2026-12': { values, references } }, { accountingOnly: true });
  const report = workbook.find(sheet => sheet.sheet === 'Referências' || sheet.name === 'Referências');
  assert.ok(report);
  assert.match(JSON.stringify(report), /Pessoa fictícia.*Domingos.*"C".*"dias"/);
  assert.match(JSON.stringify(report), /Faltas.*"D".*"minutos"/);
});

test('referências vazias ou inválidas não viram valores monetários', () => {
  const result = buildPayrollReferences({
    sunday: { unit: 'days', value: '' }, absence: { unit: 'minutes', value: '-4' },
    holiday: { unit: 'invalid', value: '2' }, paymentCash: { unit: 'money', value: '50' },
  });
  assert.deepEqual(result.references, {});
  assert.equal(result.invalid.length, 3);
});
