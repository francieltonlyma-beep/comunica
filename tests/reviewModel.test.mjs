import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexAttendance, payrollReview, stageEntry } from '../src/reviewModel.js';

test('preserva registros legados por nome sem misturar homônimos com ID', () => {
  const rows = [{userId:'2',userName:'Ana'}, {userId:'1'}, {userName:'ANA'}];
  const find = indexAttendance(rows, value => value.toLowerCase());
  assert.deepEqual(find({id:1,name:'Ana'}), rows.slice(1));
  assert.deepEqual(find({id:3,name:'Maria'}), []);
});
test('confere dias e distingue previsão de falta e feriado sem escala', () => {
  const day = {date:'2026-12-25',past:true,attendance:[true,true],holiday:true,planned:[1,2]};
  assert.deepEqual(payrollReview([day,{...day,date:'2026-12-26',past:false,planned:[]}], Boolean),
    {absences:[day.date], holidays:[day.date]});
});
test('prioriza entrada na etapa e posiciona datas ausentes ao final', () => {
  const list = [{}, {createdAt:1,stageStart:{at:8}}, {createdAt:5}];
  assert.deepEqual(list.map(row=>stageEntry(row,Number)).sort((a,b)=>a-b), [5,8,Number.MAX_SAFE_INTEGER]);
});
