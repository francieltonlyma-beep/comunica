import assert from 'node:assert/strict';
import test from 'node:test';
import { duplicatePayrollDisplayNames, sortPayrollFields, findPayrollFields, hasPayrollFieldEntry, isPayrollFieldKey, normalizePayrollFieldLabel, payrollFieldGroups, payrollFieldLabel } from '../src/payrollFieldFilters.js';
import { payrollDisplayLabel, payrollTotals } from '../src/payrollModel.js';

test('busca entre grupos e rubricas opcionais por termo, identificador e natureza', () => {
  const find = (query, aliases) => findPayrollFields({ query, aliases }).map(([key]) => key);
  assert.deepEqual(find('FARMACIA D'), ['pharmacy']);
  assert.deepEqual(find('holiday credito'), ['holiday']);
  assert.ok(find('contracheque').includes('outsideDeduction'));
  assert.deepEqual(find('Plantão feriado', { holiday: 'Plantão especial' }), ['holiday']);
  assert.deepEqual(find('FGTS D'), []);
  assert.deepEqual(findPayrollFields({ query: 'fgts', fieldGroup: 'employer' }).map(([key]) => key), ['fgts', 'fgtsBase']);
  assert.ok(!payrollFieldGroups.some(([group]) => group === 'reference'));
  assert.equal(payrollTotals({ inssBase: '3000', fgtsBase: '3000', irrfBase: '2800' }).employer, 0);
});

test('filtro de preenchimento inclui valor zero e referência sem lançamento em reais', () => {
  const values = { base: '  ', holiday: '0.00', inss: 0, night: null };
  const references = { sunday: { unit: 'days', value: '2' }, absence: { unit: 'days', value: '' } };
  const filled = findPayrollFields({ completion: 'filled', values, references }).map(([key]) => key);
  assert.deepEqual(filled, ['sunday', 'holiday', 'inss']);
  assert.equal(hasPayrollFieldEntry('absence', values, references), false);
  assert.deepEqual(findPayrollFields({ query: 'farmacia', completion: 'empty', values, references }).map(([key]) => key), ['pharmacy']);
});

test('nome alternativo é apenas visual e não muda a identidade e classificação', () => {
  const alias = normalizePayrollFieldLabel('  Plantão   especial ');
  const [[key, original, group]] = findPayrollFields({ query: alias, aliases: { holiday: alias } });
  assert.deepEqual([key, original, group], ['holiday', 'Feriado', 'earning']);
  assert.equal(payrollDisplayLabel(key, payrollFieldLabel(key, original, { holiday: alias }), group), 'Plantão especial · Crédito (C)');
  assert.equal(payrollFieldLabel(key, original, { holiday: '' }), original);
  assert.equal(payrollTotals({ [key]: '20' }).gross, 20);
  assert.equal(isPayrollFieldKey('__proto__'), false);
});

test('exibe rubricas em ordem de exibição e sinaliza nomes iguais sem perder campos', () => {
  const fields = [['purchases', 'Vale compras', 'deduction'], ['base', 'Salário-base', 'earning'],
    ['pharmacy', 'Farmácia', 'deduction'], ['custom_1', 'Abono', 'earning']];
  const aliases = { purchases: 'ABONO' };
  assert.deepEqual(sortPayrollFields(fields, aliases).map(([key]) => key), ['custom_1', 'purchases', 'pharmacy', 'base']);
  assert.deepEqual(fields.map(([key]) => key), ['purchases', 'base', 'pharmacy', 'custom_1']);
  assert.deepEqual([...duplicatePayrollDisplayNames(fields, aliases)].sort(), ['custom_1', 'purchases']);
  assert.deepEqual(findPayrollFields({ fields, query: 'salario contratual' }).map(([key]) => key), ['base']);
  assert.deepEqual(findPayrollFields({ fields, query: 'vale compras', aliases }).map(([key]) => key), ['purchases']);
});
