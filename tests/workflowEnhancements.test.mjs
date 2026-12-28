import { readWorkspaceSource } from './helpers/workspaceSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = readWorkspaceSource('services', 'careers');
const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const firebaseConfig = fs.readFileSync(new URL('../firebase.json', import.meta.url), 'utf8');
const careers = fs.readFileSync(new URL('../src/Careers.jsx', import.meta.url), 'utf8');
const careerFunctions = fs.readFileSync(new URL('../functions/src/careers.ts', import.meta.url), 'utf8');
const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const publishWorkflow = fs.readFileSync(new URL('../.github/workflows/firebase-hosting-merge.yml', import.meta.url), 'utf8');

test('inbox exposes reply, reactions, saved messages and activity checklist', () => {
  for (const feature of ['replyTo', 'likedBy', 'savedBy', 'highlightedBy', 'activity', 'checklist']) assert.match(app, new RegExp(feature));
  for (const field of ['likedBy', 'savedBy', 'highlightedBy', 'activity']) assert.match(rules, new RegExp(`'${field}'`));
});

test('conversation and standalone activities share the service center', () => {
  for (const feature of ['serviceWorkspace', 'serviceActivityRows', 'filteredServiceActivities', 'serviceActivityMetrics', 'serviceActivityPeriodFilter', 'openActivityConversation']) assert.match(app, new RegExp(feature));
  assert.match(app, /Sincronizada com a Central de Serviços/);
  assert.match(app, /Atividades e checklists/);
  assert.match(app, /Nova atividade ou checklist avulso/);
  assert.match(app, /standaloneActivities/);
  assert.match(app, /activityTemplates/);
  assert.match(app, /serviceActivityProductivity/);
  assert.match(app, /Hoje/);
  assert.match(app, /Próximas/);
  assert.match(app, /Vencidas/);
  assert.match(app, /data-message-id=\{msg\.id\}/);
  for (const permission of ['canManageActivities', 'canManageActivityTemplates', 'canViewActivityInsights']) assert.match(app, new RegExp(permission));
  assert.match(rules, /kind == 'activities'/);
  assert.match(rules, /kind == 'activityTemplates'/);
  assert.match(publishWorkflow, /--only firestore:indexes/);
  assert.match(publishWorkflow, /releaseFirestoreRulesetFromSource\(source\)/);
  assert.match(publishWorkflow, /getFirestoreRuleset\(\)/);
  assert.match(publishWorkflow, /active\.source\[0\]\.content === source/);
  assert.match(publishWorkflow, /published\.name !== ruleset\.name/);
  assert.ok(publishWorkflow.indexOf('name: Deploy Firestore rules') < publishWorkflow.indexOf('name: Deploy Firebase Hosting'));
});

test('public careers always derives talent pool opportunities from company roles', () => {
  assert.match(careers, /talentPoolRoles/);
  assert.match(careers, /talent-pool--/);
  assert.match(careers, /Futuras oportunidades/);
  assert.match(careers, /scrollIntoView/);
  assert.match(careerFunctions, /collection\('roles'\)/);
  assert.match(careerFunctions, /source: 'talent_pool'/);
});

test('recruiting separates permanent talent pool profiles from open vacancies', () => {
  assert.match(app, /careerSourceFilter/);
  assert.match(app, /\['talent_pool', 'Futuras oportunidades'\]/);
  assert.match(app, /careerSourceFilter === 'talent_pool' \? 'Todos os cargos'/);
});

test('service flow separates configured SLA from assignee promise and progress', () => {
  for (const field of ['serviceSlaDays', 'servicePromisedDate', 'serviceProgress', 'serviceProgressNote']) assert.match(app, new RegExp(field));
  assert.match(app, /Responsável padrão definido pelo administrador/);
  assert.match(app, /Buscar por nome, cargo ou setor/);
});

test('service center launches the versioned guided tour on first access', () => {
  assert.match(app, /comunica_services_tour_20261023_v1_/);
  assert.match(app, /activeTab !== 'services'/);
  assert.match(app, /setActiveTutorial\(current => current \|\| 'services'\)/);
  assert.match(app, /if \(step\.workspace\) setServiceWorkspace\(step\.workspace\)/);
  assert.match(app, /if \(step\.activityView\) changeServiceActivityView\(step\.activityView\)/);
  for (const target of ['activity-metrics', 'activity-list', 'activity-kanban', 'activity-calendar', 'activity-insights']) {
    assert.match(app, new RegExp(`data-tour=["']${target}["']`));
  }
});


test('service activities ignore empty legacy records', () => {
  assert.match(app, /normMessages\.filter\(message => message\?\.activity\)/);
  assert.match(app, /standaloneActivities\.filter\(Boolean\)\.map\(record =>/);
  assert.match(app, /serviceManagementMessages\.filter\(message => message\?\.activity && message\.threadId\)/);
  assert.match(app, /messageContacts\.find\(user => user\?\.id === userId\)/);
});


test('hosting prevents stale deploys from leaving a blank page', () => {
  assert.match(main, /vite:preloadError/);
  assert.match(main, /window\.location\.replace/);
  assert.match(firebaseConfig, /no-cache, must-revalidate/);
});


test('service activity derivation tolerates session restoration before the user is available', () => {
  const start = app.indexOf('const conversationActivityRows');
  const end = app.indexOf('const handle', start);
  const activityDerivations = app.slice(start, end);
  assert.doesNotMatch(activityDerivations, /currentUser\.id/);
  assert.match(activityDerivations, /currentUser\?\.id/);
});


test('administrator management panel combines demands and resolutions without exposing unrelated conversations', () => {
  for (const feature of ['serviceManagementMessages', 'serviceManagementEmployeeRows', 'serviceManagementVisibleDemands', 'serviceManagementTotals', 'management-dashboard']) assert.match(app, new RegExp(feature));
  assert.match(app, /where\('serviceRequest', '==', true\)/);
  assert.match(app, /where\('activity\.status', 'in', \['pending', 'in_progress', 'resolved'\]\)/);
  assert.match(app, /Demandas e resoluções da equipe/);
  assert.match(app, /Leitura responsável dos indicadores/);
  assert.match(rules, /manages\(app, company\).*serviceRequest/s);
  assert.match(rules, /activity.*status.*pending.*in_progress.*resolved/s);
});
