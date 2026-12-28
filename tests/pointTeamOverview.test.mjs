import test from 'node:test';
import assert from 'node:assert/strict';
import {teamPresence} from '../src/pointTeamOverview.js';
const timestamp=value=>({toDate:()=>new Date(value)});
const shifts=[{id:'s',userId:'x',status:'Presencial',date:'2026-12-28',shiftStart:'08:00',breakStart:'12:00',breakEnd:'13:00',shiftEnd:'17:00'}];
const mark=(type,time)=>({id:type,kind:'punch',punchType:type,occurredAt:timestamp('2026-12-28T'+time+':00-03:00')});
const status=(time,rows=[],tolerance=0)=>teamPresence({employee:'x',rows,schedules:shifts,absences:[],holidays:[],now:Date.parse('2026-12-28T'+time+':00-03:00'),tolerance}).status;
test('distinguishes pending, missing, current, paused and ended shifts',()=>{
 assert.equal(status('07:55'),'waiting');assert.equal(status('08:10'),'missing');
 assert.equal(status('08:10',[mark('entry','08:06')],5),'late');
 assert.equal(status('08:10',[mark('entry','08:06')],10),'working');
 assert.equal(status('12:05',[mark('entry','08:00'),mark('breakStart','12:00')]),'break');
 assert.equal(status('17:05',[mark('entry','08:00'),mark('exit','17:00')]),'ended');
});
