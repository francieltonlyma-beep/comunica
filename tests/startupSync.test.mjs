import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleStartupRange, startupSources, startupStatus } from '../src/startupSync.js';
import { scopedScheduleSources } from '../src/scheduleScope.js';

test('the dashboard does not subscribe to conversation or activity history at startup', () => {
  assert.deepEqual(startupSources('dashboard'), ['events', 'absences', 'presence', 'announcements', 'posts', 'polls']);
  assert.deepEqual(startupSources('inbox'), ['messages']);
  assert.deepEqual(startupSources('my-development'), []);
  assert.ok(startupSources('dashboard', { notifications: true }).includes('messages'));
  assert.ok(startupSources('dashboard', { sectorLink: true }).includes('posts'));
});

test('unconfirmed indicators cannot be interpreted as confirmed empty results', () => {
  assert.equal(startupStatus({ users: 'ready', events: 'cache' }, ['users', 'events']), 'loading');
  assert.equal(startupStatus({ users: 'ready', events: 'error' }, ['users', 'events']), 'error');
  assert.equal(startupStatus({ users: 'ready', events: 'ready' }, ['users', 'events']), 'ready');
});

test('calendar range includes adjacent days and keeps planning history available', () => {
  assert.deepEqual(scheduleStartupRange('dashboard', '2026-12-09', '2027-01-01', true), ['2026-12-09', '2026-12-09']);
  assert.deepEqual(scheduleStartupRange('scale', '2026-12-09', '2027-01-01', false), ['2026-12-25', '2027-02-07']);
  assert.deepEqual(scheduleStartupRange('scale', '2026-12-09', '2027-01-01', true), ['', '']);
});

test('scoped schedule reads retain department filters for current and older records', () => {
  const query = (reference, ...filters) => [reference, ...filters];
  const where = (...filter) => filter;
  const range = { start: '2026-12-01', end: '2026-12-31' };
  const sources = scopedScheduleSources('schedules', { departmentIds: ['sales'] }, { query, where }, range);
  assert.equal(sources.length, 3);
  assert.ok(sources.every(source => source[1][0] === 'dept' && source[1][2][0] === 'sales'));
  assert.deepEqual(sources[0].slice(2), [['endDate', '>=', range.start], ['startDate', '<=', range.end]]);
  assert.equal(sources[1][2][0], 'date');
});
