import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmedPunchResult, punchConfirmationCopy, punchConfirmationTime } from '../src/timePunchConfirmation.js';

test('only a confirmed identified punch produces the celebration; enrollment is not a punch', () => {
  assert.equal(confirmedPunchResult({ registered: true }), null);
  assert.equal(confirmedPunchResult({ punchType: 'entry' }), null);
  assert.equal(confirmedPunchResult({ recordId: 'id', punchType: 'unknown' }), null);
  for (const type of ['entry', 'breakStart', 'breakEnd', 'exit']) {
    const confirmed = confirmedPunchResult({ recordId: 'id', punchType: type });
    assert.equal(confirmed.punchType, type);
    assert.ok(punchConfirmationCopy(confirmed).title.endsWith('!'));
  }
  assert.equal(confirmedPunchResult({ recordId: 'id', punchType: 'entry', contingency: true }).contingency, true);
});

test('celebration time comes only from the corresponding server-confirmed original record', () => {
  const confirmation = confirmedPunchResult({ recordId: 'correct', punchType: 'entry' });
  const date = new Date('2026-12-22T19:29:57Z');
  const row = { id: 'correct', kind: 'punch', occurredAt: { toDate: () => date } };
  assert.equal(punchConfirmationTime(confirmation, [row], false), null);
  assert.equal(punchConfirmationTime(confirmation, [{...row, id: 'different'}], true), null);
  assert.equal(punchConfirmationTime(confirmation, [{...row, kind: 'adjustment'}], true), null);
  assert.equal(punchConfirmationTime(confirmation, [row], true), date);
});
