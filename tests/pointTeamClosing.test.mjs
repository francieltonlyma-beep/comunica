import test from 'node:test';
import assert from 'node:assert/strict';
import {teamClosingPreview} from '../src/pointTeamClosing.js';
const stamp=value=>({toDate:()=>new Date(value)});
const day='2026-11-30';
const mark=(type,time)=>({id:type,kind:'punch',punchType:type,occurredAt:stamp(`${day}T${time}:00-03:00`)});
const params={employee:'x',month:'2026-11',today:'2026-12-01',now:Date.parse('2026-12-01T10:00:00-03:00'),rows:[mark('entry','08:00'),mark('exit','17:00')],schedules:[{id:'s',userId:'x',date:day,status:'Presencial',shiftStart:'08:00',shiftEnd:'17:00'}],absences:[],holidays:[],config:{changes:{'2026-11':'bank'},revision:1}};
test('only complete matching past periods are ready or exportable',async()=>{
 const preview=await teamClosingPreview(params);assert.equal(preview.status,'ready');assert.equal(preview.treatment,'bank');
 const closure={status:'closed',revision:1,treatment:'bank',fingerprint:preview.fingerprint};
 assert.equal((await teamClosingPreview({...params,closure})).status,'closed');
 assert.equal((await teamClosingPreview({...params,closure,rows:[mark('entry','08:00'),mark('exit','17:05')]})).status,'changed');
 assert.equal((await teamClosingPreview({...params,rows:[mark('entry','08:00')]})).status,'blocked');
 assert.equal((await teamClosingPreview({...params,today:day})).status,'current');
});
