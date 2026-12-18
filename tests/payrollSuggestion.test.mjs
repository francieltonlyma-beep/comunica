import test from 'node:test';
import assert from 'node:assert/strict';
import { payrollSuggestion as suggest } from '../src/payrollSuggestion.js';

test('referência informativa e fórmula incompleta não sugerem valor', () => {
  assert.equal(suggest({ value:'2', unit:'days' }), null);
  assert.equal(suggest({ value:'2', unit:'days', mode:'unit', rate:'' }), null);
  assert.equal(suggest({ value:'2', unit:'percent', mode:'percent', base:'' }), null);
});
test('diária e percentual com arredondamento em centavos', () => {
  assert.equal(suggest({ value:'2', unit:'days', mode:'unit', rate:'100,50' }), '201.00');
  assert.equal(suggest({ value:'10', unit:'percent', mode:'percent', base:'1234.55' }), '123.46');
});
test('horas e minutos convertem com adicional e rejeitam unidades incompatíveis', () => {
  const data = {mode:'hours', rate:'20', extra:'50'};
  assert.equal(suggest({...data, unit:'hours', value:'1,5'}), '45.00');
  assert.equal(suggest({...data, unit:'minutes', value:'90'}), '45.00');
  assert.equal(suggest({...data, unit:'days', value:'1'}), null);
});

import { salarySuggestion } from '../src/payrollSuggestion.js';
import { payrollTotals } from '../src/payrollModel.js';
test('salário proporcional arredonda só no final e não altera a folha sem confirmação', () => {
  const values = {base: '1200.00'};
  const amount = salarySuggestion('3000,00', '15', '30');
  assert.equal(amount, '1500.00');
  assert.equal(payrollTotals(values).net, 1200);
  assert.equal(payrollTotals({ ...values, base: amount }).net, 1500);
  assert.equal(salarySuggestion(2000, '15', '31'), '967.74');
  assert.equal(salarySuggestion(3000, '28', '28'), '3000.00');
  for (const divisor of ['', '0', '-1', '14', '32']) assert.equal(salarySuggestion(3000, '15', divisor), null);
});
