import test from 'node:test'
import assert from 'node:assert/strict'
import {nextToday, prioritize, settlement} from '../src/dayReview.js'

test('central respeita módulos bloqueados e antecipa atrasos',()=>{
  const items=[null,{id:'interview',tone:'amber'},{id:'unread-messages',tone:'blue'},{id:'coverage',tone:'rose'},{id:'unknown'}]
  assert.deepEqual(prioritize(items,id=>id!=='careers').map(i=>i.id),['coverage','unread-messages'])
})
test('entrevista mais próxima usa hora de Brasília e ignora entrevistas passadas e canceladas',()=>{
  const candidates=['15:00','14:10','13:50','14:02'].map((time,id)=>({id,status:id===3?'withdrawn':'interview',interview:{time,date:'2026-12-17'}}))
  assert.deepEqual(nextToday(candidates,'2026-12-17',Date.parse('2026-12-17T17:00:00Z')),{id:1,time:'14:10'})
})
test('fechamento separa banco, horas extras, déficit e reabertura',()=>{
  const closure={status:'closed',treatment:'bank',totals:{planned:480,worked:400,justified:15,balance:-65}}
  assert.equal(settlement(closure),'Banco de horas · −1h 05min')
  closure.treatment='overtime'
  assert.equal(settlement(closure),'Déficit a conferir · 1h 05min')
  closure.totals.worked=555
  closure.totals.balance=90
  assert.equal(settlement(closure),'Extras a conferir · 1h 30min')
  assert.equal(settlement({...closure,status:'open'}),null)
  assert.equal(settlement(undefined),null)
})
