import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overtimeDraft } from '../src/overtimeDraft.js';
import { nextAttendanceChange } from '../src/attendanceClock.js';

const closed = {status:'closed', treatment:'overtime', totals:{balance:90}};
const empty = {values:{},referenceDrafts:{},archived:new Set()};
const split = {overtime50:'60', overtime100:'30', rate:'20,00'};
test('distribui o saldo, calcula em centavos e preserva referências',()=>{
  const result = overtimeDraft(closed, split, empty);
  assert.deepEqual(result.values,{overtime50:'30.00', overtime100:'20.00'});
  assert.deepEqual(result.referenceDrafts.overtime100,{unit:'minutes',value:'30'});
  assert.deepEqual(overtimeDraft(closed,{overtimeOther:'90'},empty).values,{});
  assert.equal(overtimeDraft(closed,{overtimeOther:'90',rate:'10',extra:'25'},empty).values.overtimeOther,'18.75');
});
test('ignora banco, déficit e reabertura',()=>{
  for (const patch of [{status:'open'},{treatment:'bank'},{totals:{balance:-1}}, {treatment:null}])
    assert.equal(overtimeDraft({...closed,...patch},split,empty),null);
});
test('bloqueia saldo incompleto, excedente ou inválido',()=>{
  for(const change of [{overtime50:'61'},{overtime50:'59'},{overtime50:'-1'},{rate:'abc'},{rate:'0'}])
    assert.ok(overtimeDraft(closed,{...split,...change},empty).error);
});
test('protege lançamentos, referências e rubricas arquivadas',()=>{
  for (const patch of [{values:{overtimeOther:'0'}},{referenceDrafts:{overtime50:{value:'30'}}},{archived:new Set(['overtime100'])}])
    assert.ok(overtimeDraft(closed,split,{...empty,...patch}).error);
});
test('relógio avança até início, fim e virada do dia',()=>{
  const records=[{startDate:'2027-01-01',endDate:'2027-01-01',startTime:'08:30',endTime:'10:00'}];
  const at=(h,m=0)=>new Date(2027,0,1,h,m);
  assert.equal(nextAttendanceChange(records,at(8)),+at(8,30));
  assert.equal(nextAttendanceChange(records,at(8,30)),+at(10));
  assert.equal(nextAttendanceChange(records,at(10)),+at(24));
  assert.equal(nextAttendanceChange([],at(0)),+at(24));
});
