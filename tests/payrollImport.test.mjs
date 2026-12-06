import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePayrollAmount, suggestPayrollLines } from '../src/payrollImport.js';

test('sugere rubricas e valores de folha com colunas de referência e valor', () => {
  const lines = suggestPayrollLines([
    ['Código', 'Descrição', 'Referência', 'Proventos', 'Descontos'],
    [100, 'Salário contratual', 30, '2.500,00', null],
    [200, 'Desconto INSS', 9, null, '225,10'],
    [300, 'Líquido a receber', null, '2.274,90', null],
    [400, 'Rubrica desconhecida', null, '70,00', null],
  ]);
  assert.deepEqual(lines.map(line => line.field), ['base', 'inss', '']);
  assert.equal(lines[0].amounts[lines[0].amountIndex].value, '2500.00');
  assert.equal(lines[1].amounts[lines[1].amountIndex].value, '225.10');
});

test('rejeita montantes negativos e textos não monetários', () => {
  assert.equal(parsePayrollAmount('-5,00'), '');
  assert.equal(parsePayrollAmount('R$ 1.234,56'), '1234.56');
  assert.equal(parsePayrollAmount('setembro'), '');
});
