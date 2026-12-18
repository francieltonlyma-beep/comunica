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
