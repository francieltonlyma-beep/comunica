import test from 'node:test';
import assert from 'node:assert/strict';
import { allowsCompanyTab, confirmedCompanyTabPolicy } from '../src/companyTabAccess.js';

function snapshot(data, metadata = {}) {
  return { data: () => data, metadata: { fromCache: false, hasPendingWrites: false, ...metadata } };
}

test('local snapshots never supply a company tab policy', () => {
  assert.equal(confirmedCompanyTabPolicy(snapshot(undefined, { fromCache: true })), null);
  assert.equal(confirmedCompanyTabPolicy(snapshot({ defaultEnabled: true }, { hasPendingWrites: true })), null);
});

test('only a confirmed missing policy uses the default tab releases', () => {
  assert.equal(allowsCompanyTab(confirmedCompanyTabPolicy(snapshot(undefined)), 'dashboard'), true);
  const policy = confirmedCompanyTabPolicy(snapshot({ defaultEnabled: true, tabs: { dashboard: false } }));
  assert.equal(allowsCompanyTab(policy, 'dashboard'), false);
  assert.equal(allowsCompanyTab(policy, 'inbox'), true);
});
