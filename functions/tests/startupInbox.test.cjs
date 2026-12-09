const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarizeStartupInbox, loadStartupInbox } = require('../lib/startupInbox.js');

test('counts distinct unread threads, excluding archive and including older conversations', () => {
  const result = summarizeStartupInbox([
    { threadId: 'archived', participants: ['me'], timestamp: 1 },
    { threadId: 'archived', participants: ['me'], timestamp: 2, archivedBy: ['me'] },
    { threadId: 'current', participants: ['me'], timestamp: 3, dueDate: '2026-12-08', serviceRequest: true },
    { threadId: 'current', participants: ['me'], timestamp: 4 },
    { senderId: 'other', receiverId: 'me', read: false },
    { senderId: 'me', receiverId: 'other', read: true },
  ], 'me', '2026-12-09', [{ status: 'pending', dueDate: '2026-12-09' }, { status: 'resolved' }]);
  assert.deepEqual(result, {
    unread: 2, open: 3, overdue: 1,
    activities: { active: 1, today: 1, overdue: 0 },
    services: { active: 1, overdue: 1, unassigned: 1 },
  });
});

test('anonymous, support and blocked accounts cannot query startup summaries', async () => {
  await assert.rejects(loadStartupInbox({}, undefined), { code: 'unauthenticated' });
  await assert.rejects(loadStartupInbox({}, { uid: 'me', token: { isDeveloper: true, companyId: 'tenant' } }),
    { code: 'permission-denied' });
  const company = { collection: () => ({ doc: () => ({}) }) };
  const db = { doc: () => company, getAll: async () => [{ exists: true, get: () => true }, { exists: true }] };
  await assert.rejects(loadStartupInbox(db, { uid: 'me', token: { companyId: 'tenant' } }), { code: 'permission-denied' });
});
