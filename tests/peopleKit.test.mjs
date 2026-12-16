import test from 'node:test'
import assert from 'node:assert/strict'
import {headcount,dayAfter,ranges,readPDF} from '../src/peopleKit.js'
import {leavePlan} from '../src/hrPlanning.js'

test('turnover usa média dos efetivos e ignora vínculos futuros e sem data',()=>{
  const stats=headcount([{hireDate:'2025-03-01',terminationDate:'2026-12-04'},{hireDate:'2026-12-15'},{hireDate:'2026-12-16'},{}],'2026-12','2026-12-15')
  assert.deepEqual(stats,{initial:1,hires:1,exits:1,final:1,missing:1,turnover:'100,0%'})
  assert.equal(headcount([],'2026-12','2026-12-15').turnover,'—')
})
test('férias incluem último dia, admitem período adjacente e impedem duplicação',()=>{
  assert.equal(dayAfter('2028-02-28',1),'2028-02-29')
  assert.equal(ranges('2026-12-20','2027-01-03'),15)
  assert.equal(ranges('2026-12-20','2026-12-19'),0)
  const row={kind:'leave',employeeId:'a',planned:'2026-12-20',nextDate:dayAfter('2027-01-03',1)}
  assert.equal(leavePlan(row,[row]).duplicate,true)
  assert.equal(leavePlan(row,[{...row,planned:'2027-01-04'}]).duplicate,false)
  assert.equal(leavePlan(row,[{...row,status:'Cancelado'}]).duplicate,false)
})
test('entregas rejeitam arquivos comuns e arquivos acima de 700 KB',async()=>{
  await assert.rejects(readPDF(new Blob(['arquivo'])),/válido/)
  await assert.rejects(readPDF(new Blob([new Uint8Array(716801)])),/700 KB/)
  assert.equal((await readPDF(new Blob(['%PDF-1.4']))).length,8)
})