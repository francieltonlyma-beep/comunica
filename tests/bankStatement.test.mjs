import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bankStatement } from '../src/bankStatement.js';

const row = (id, balance) => ({id, status:'closed', treatment:'bank', totals:{balance}});
const config = { policies: { '2026-11': {months:2, order:'oldest', negative:'carry', limit:3} } };
test('compensa primeiro o crédito mais antigo e separa excesso e vencimento', () => {
  const rows = [row('2027-01',-70),row('2026-11',120),row('2026-12',90)];
  const jan = bankStatement(rows,config,'2027-01');
  assert.deepEqual(jan.open.map(x=>x.amount),[50,60]);
  assert.equal(jan.excess,30);
  assert.equal(jan.offset,70);
  const feb = bankStatement(rows,config,'2027-02');
  assert.equal(feb.expired,50);
  assert.equal(feb.credit,60);
});
test('respeita vigência, ordem inversa, débitos em análise e meses fora do banco', () => {
  const changes = {policies:{...config.policies,'2027-01':{order:'newest',negative:'review',months:0,limit:0}}};
  const rows = [row('2026-11',60),row('2026-12',60),row('2027-01',-60),{...row('2027-02',90),treatment:'overtime'},row('2027-02',-20)];
  const feb = bankStatement(rows,changes,'2027-02');
  assert.equal(feb.expired,60);
  assert.equal(feb.pendingDebit,20);
  assert.equal(feb.credit,0);
});
test('sem abatimento mantém créditos e débitos separados', () => {
  const result = bankStatement([row('2026-01',-30),row('2026-02',70)],{policies:{'2026-01':{order:'manual'}}},'2026-02');
  assert.equal(result.credit,70);
  assert.equal(result.debt,30);
});
