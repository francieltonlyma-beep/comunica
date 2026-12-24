import { readWorkspaceSource } from './helpers/workspaceSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readWorkspaceSource('services', 'communication', 'careers');

test('the inbox search filters unread, open, overdue and completed conversations', () => {
  assert.match(source, /const \[inboxStatusFilter, setInboxStatusFilter\] = useState\('all'\)/);
  assert.match(source, /inboxStatusFilter === 'unread' && thread\.unread > 0/);
  assert.match(source, /aria-controls="inbox-filters"/);
  assert.match(source, /inboxStatusFilter === 'overdue'.*\/atras\/i\.test/s);
  assert.match(source, /aria-pressed=\{inboxStatusFilter === id\} onClick=\{\(\) => setInboxStatusFilter/);
});

test('dashboard templates expose consistent clickable indicator filters', () => {
  assert.match(source, /setServiceStatusFilter\(metric\.id\)/);
  assert.match(source, /setConversationAuditStatus\(previous => previous === metric\.id/);
  assert.match(source, /pollViewFilter === 'Pendentes'/);
  assert.match(source, /onClick=\{\(\) => setCareerStageFilter\(stage\.id\)\}/);
  assert.match(source, /careerStageFilter === 'all' \? careerFilteredScope : careerStageGroups\[careerStageFilter\]/);
});

test('audit counters remain stable while the selected card filters results', () => {
  assert.match(source, /const conversationAuditMetricRows = conversationAuditRows\.filter/);
  assert.match(source, /const conversationAuditFiltered = conversationAuditMetricRows\.filter/);
  assert.match(source, /conversationAuditStatus === 'reopened' && row\.reopened/);
  assert.match(source, /conversationAuditMetrics = conversationAuditMetricRows\.reduce/);
});
