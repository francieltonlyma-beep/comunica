import test from 'node:test';
import assert from 'node:assert/strict';
import { payrollFields } from '../src/payrollModel.js';
import { buildBatch } from '../src/payrollBatch.js';
import { namedKey, resolveNames } from '../src/payrollNamedColumns.js';
import { mapPayrollTemplate } from '../src/payrollTemplates.js';

test('13º integral separa bruto, desconto e total líquido pelo nome', () => {
  const { resolved, additions } = resolveNames(['name','ignore',namedKey('earning','13° SALÁRIO VALOR BRUTO'),
    namedKey('deduction','13° SALARIO ADIANTAMENTO'),namedKey('deduction','INSS'),'net'], payrollFields, true);
  assert.deepEqual(additions, []);
  const [entry] = buildBatch([['Teste',3500,3506.3,1753.45,309.34,1443.51]], resolved,
    [{ id:'1',name:'Teste' }], {}, '2026-12', {}, [], true);
  assert.equal(entry.calculated.net, 1443.51);
  assert.deepEqual(resolveNames([namedKey('deduction','299 DESCONTO 13O SALÁRIO ADIANTAMENTO'),
    namedKey('deduction','1951 INSS S/13O SALÁRIO')],payrollFields,false).resolved, ['advance','inss']);
});

test('eventos de nome diferente ficam separados e o modelo mantém o nome editado', () => {
  const { additions, resolved } = resolveNames([namedKey('earning','952 MED.HRS.ADIC. NOT.13O SAL.INTEGRAL'),
    namedKey('earning','282 MED.HRS. INTEGRAL DIURNO')],payrollFields,false);
  assert.equal(additions.length,2);
  assert.notEqual(resolved[0],resolved[1]);
  const key = namedKey('earning','Prêmio regional');
  const { mapping } = mapPayrollTemplate([[0,'bonus',key]],['Nome','Bônus'],()=>true);
  const id = 'custom_earning_' + 'b'.repeat(32);
  assert.equal(resolveNames(mapping,[...payrollFields,[id,'PREMIO REGIONAL','earning']],false).resolved[1],id);
});

test('referência e texto não somam e a comparação mostra diferenças de unidade', () => {
  const {resolved} = resolveNames(['name',namedKey('ref','Domingos','days'),namedKey('note','Texto')],payrollFields,false);
  const [entry] = buildBatch([['Teste',2,500]],resolved,[{id:'1',name:'Teste'}],
    {'1_2026-12':{values:{},references:{sunday:'hours:2'}}},'2026-12',{},['Nome','Domingos','Texto']);
  assert.equal(entry.calculated.net,0);
  assert.equal(entry.references.sunday,'days:2');
  assert.ok(entry.issues.some(issue=>issue.includes('2 horas') && issue.includes('2 dias')));
  assert.deepEqual(entry.notes,['Texto: 500']);
});
