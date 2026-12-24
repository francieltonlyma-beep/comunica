import { readWorkspaceSource } from './helpers/workspaceSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const appSource = readWorkspaceSource('dashboard');

test('central de gestão reúne prioridades e atalhos por perfil', () => {
  assert.match(appSource, /data-tour="dashboard-overview" aria-label="Visão geral"/);
  assert.match(appSource, /dashboardAttentionItems/);
  assert.match(appSource, /dashboardQuickActions/);
  assert.match(appSource, /Acesso rápido/);
});

test('indicadores levam diretamente à área correspondente', () => {
  assert.match(appSource, /setDocumentReadingFilter\('Pendentes'\)/);
  assert.match(appSource, /setServiceStatusFilter\('overdue'\)/);
  assert.match(appSource, /setServiceAssigneeFilter\('unassigned'\)/);
  assert.match(appSource, /setPollViewFilter\('Pendentes'\)/);
});

test('eventos do painel consideram somente datas futuras', () => {
  assert.match(appSource, /event\.date >= todayStr/);
  assert.match(appSource, /dashboardUpcomingEvents\.slice\(0, 3\)/);
});
