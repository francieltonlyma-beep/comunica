import test from 'node:test';
import assert from 'node:assert/strict';
import {previewJourney} from '../src/pointJourney.js';
import {planManualScheduleEdit} from '../src/scheduleManualEdit.js';

const today='2026-12-14';
const form={start:today,end:'2026-12-20',days:[1,2,3,4,5],entry:'08:00',exit:'17:00',pause:'12:00',resume:'13:00'};
test('Weekly hours, existing schedule, holiday and closed month',()=>{
  const result=previewJourney(form,today,[{startDate:today,endDate:'2026-12-15'}],['2026-12-16'],[]);
  assert.equal(result.daily,480);
  assert.equal(result.weekly,2400);
  assert.deepEqual(result.periods.map(d=>d.startDate),['2026-12-17','2026-12-18']);
  assert.equal(previewJourney(form,today,[],[],[{id:'2026-12',status:'closed'}]).periods.length,0);
});
test('Overnight shift and invalid breaks',()=>{
  assert.equal(previewJourney({...form,entry:'22:00',exit:'06:00',pause:'02:00',resume:'03:00'},today,[],[],[]).daily,420);
  for(const change of [{pause:''},{exit:'12:30'},{start:'2026-12-13'},{days:[]},{entry:'17:00'}]) assert.ok(previewJourney({...form,...change},today,[],[],[]).error);
});
test('Individual journey uses the published schedule and respects absences',()=>{
  const args={targets:[{id:'one',name:'Teste'}],periods:previewJourney(form,today,[],[],[]).periods,
    form:{pointJourney:true,status:'Presencial',shift:'Personalizado',customShiftStart:form.entry,customShiftEnd:form.exit,customBreakStart:form.pause,customBreakEnd:form.resume,repeatInterval:'semanal'},
    rules:{},history:[],publicationId:'check',now:1,actor:{name:'Teste',id:'admin'},getDepartment:()=> 'dept'};
  const plan=planManualScheduleEdit(args);
  assert.equal(plan.edited.length,5);
  assert.equal(plan.edited[0].breakMinutes,60);
  assert.equal(plan.edited[0].shiftStart,form.entry);
  assert.equal(plan.edited[0].plannedHours,8);
  assert.throws(()=>planManualScheduleEdit({...args,absences:[{userId:'one',startDate:today,endDate:today,status:'Férias'}]}),/indisponibilidade/);
});
