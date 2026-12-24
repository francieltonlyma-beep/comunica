import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
function loadTypedModule(path) {
  const file = new URL(path, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require, URLSearchParams }, { filename: file.pathname });
  return exports;
}

const { resolveEntryRoute } = loadTypedModule('../src/app/entryRoute.ts');
const { NotificationToast, CloudActivityIndicator, EnvironmentBadge, ModuleLoading } = loadTypedModule('../src/app/StatusIndicators.tsx');
const render = (component, props) => renderToStaticMarkup(createElement(component, props));

test('public routes and precedence remain compatible with existing entry links', () => {
  const cases = [
    ['/entrega', '', 'delivery'], ['/entrega/', '?pesquisa=1', 'delivery'],
    ['/ferramentas/', '', 'freeTools'], ['/pesquisa/123', '?entrar=1', 'survey'],
    ['/', '?pesquisa=1', 'survey'], ['/', '?pesquisa=1&entrar=1', 'app'],
    ['/conversa', '', 'conversation'], ['/conversa/', '', 'app'],
    ['/cotacao/token', '', 'purchaseQuote'], ['/privacidade', '', 'privacy'],
    ['/carreiras/empresa', '', 'careers'], ['/denuncias/form', '', 'whistleblowing'],
    ['/demo', '', 'app'], ['/', '', 'app'], ['/outra', '?entrar=1', 'app'],
    ['/carreiras/empresa', '?pesquisa=1', 'survey']
  ];
  for (const [pathname, search, expected] of cases) assert.equal(resolveEntryRoute(pathname, search), expected, pathname + search);
});

test('all public entry routes still use on-demand imports', () => {
  const source = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  for (const [route, component] of Object.entries({
    delivery: 'Delivery', freeTools: 'FreeTools', survey: 'PublicSurvey', conversation: 'GuestConversation',
    purchaseQuote: 'PublicPurchaseQuote', privacy: 'Privacy', careers: 'Careers', whistleblowing: 'PublicWhistleblowing', app: 'App'
  })) assert.ok(source.includes(route + ": () => import('./" + component + ".jsx')"), route);
  assert.match(source, /lazy\(entryLoaders\[resolveEntryRoute\(/);
});

test('status components preserve visible success, error, cloud and staging signals', () => {
  assert.equal(render(NotificationToast, { notification: null }), '');
  assert.match(render(NotificationToast, { notification: { type: 'success', message: 'Salvo' } }), /Salvo/);
  assert.match(render(NotificationToast, { notification: { type: 'error', message: 'Erro' } }), /bg-rose-50/);
  assert.match(render(NotificationToast, { notification: { type: 'error', message: 'Erro' } }), /role="status"/);
  assert.equal(render(CloudActivityIndicator, { activity: { count: 0 } }), '');
  assert.match(render(CloudActivityIndicator, { activity: { count: 1 } }), /Processando na nuvem/);
  assert.match(render(CloudActivityIndicator, { activity: { count: 2, label: 'Enviando' } }), /Enviando/);
  assert.equal(render(EnvironmentBadge, { isStaging: false }), '');
  assert.match(render(EnvironmentBadge, { isStaging: true }), /Ambiente de homologação/);
  assert.match(render(ModuleLoading, { label: 'o ponto e jornada' }), /Carregando o ponto e jornada/);
});

test('build checks typed frontend modules before generating production and staging bundles', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts.typecheck, 'tsc --noEmit');
  assert.match(pkg.scripts.build, /^npm run typecheck && /);
  assert.match(pkg.scripts['build:staging'], /^npm run typecheck && /);
});

test('typed schedule helpers preserve civil dates and inclusive counts', () => {
  const { civilDateShift, civilDateDaysInclusive } = loadTypedModule('../src/features/scheduleDates.ts');
  assert.equal(civilDateShift('2026-12-31', { days: 1 }), '2027-01-01');
  assert.equal(civilDateShift('2024-02-28', { days: 1 }), '2024-02-29');
  assert.equal(civilDateShift('invalid', { days: 1 }), 'invalid');
  assert.equal(civilDateDaysInclusive('2026-12-31', '2027-01-02'), 3);
  assert.equal(civilDateDaysInclusive('2027-01-02', '2026-12-31'), 0);
});

test('typed questionnaires keep distinct rating scales, copied options and validation', () => {
  const { createPollQuestion, createVacancyQuestion, normalizeVacancyQuiz } = loadTypedModule('../src/features/questionnaires.ts');
  const poll = createPollQuestion('scale');
  const vacancy = createVacancyQuestion('scale');
  assert.equal(poll.options[0], '1 — Muito baixo');
  assert.equal(vacancy.options[0], '1 — Discordo totalmente');
  poll.options.push('alterado');
  assert.equal(createPollQuestion('scale').options.length, 5);
  assert.throws(() => normalizeVacancyQuiz([{ type: 'single', question: '', options: ['a','b'] }]), /enunciado/);
  assert.throws(() => normalizeVacancyQuiz([{ type: 'single', question: 'Pergunta', options: ['a'] }]), /2 a 8 opções/);
  const result = normalizeVacancyQuiz([{ type: 'single', question: ' Pergunta ', options: [' A ', ' B ', ' '] }]);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [{ type: 'single', question: 'Pergunta', options: ['A','B'] }]);
});

test('typed keyboard navigation still uses enabled buttons and respects modifier keys', () => {
  const { handleMainNavigationKeys } = loadTypedModule('../src/app/navigationKeys.ts');
  let focused = null, prevented = false;
  const buttons = [0, 1, 2].map(index => ({ focus: () => { focused = index; } }));
  const event = { key: 'ArrowDown', target: buttons[0], currentTarget: { querySelectorAll: () => buttons }, preventDefault: () => { prevented = true; } };
  handleMainNavigationKeys(event);
  assert.equal(focused, 1);
  assert.equal(prevented, true);
  handleMainNavigationKeys({ ...event, key: 'End' });
  assert.equal(focused, 2);
  handleMainNavigationKeys({ ...event, key: 'Home', ctrlKey: true });
  assert.equal(focused, 2);
});

test('extracted components have matching explicit props and retain guarded mounts', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const src = ts.createSourceFile('App.jsx', app, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const calls = new Map();
  function inspect(n) {
    if (ts.isJsxSelfClosingElement(n) && ts.isIdentifier(n.tagName) && /^(Dashboard|Services|Productivity|Announcements|Polls|Careers|Documents|Sectors|Point|Schedule|TeamNavigation|AbsenceReport|MyDevelopment|TeamDevelopment|Personnel|SalaryAndDpi|TeamManagement)View$/.test(n.tagName.text)) {
      let guard = n.parent;
      while (guard && !(ts.isBinaryExpression(guard) && guard.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)) guard = guard.parent;
      assert.ok(guard, n.tagName.text);
      assert.match(guard.left.getText(src), /^activeTab === /);
      assert.ok(n.attributes.properties.every(ts.isJsxAttribute));
      const props = n.attributes.properties.map(prop => {
        assert.ok(prop.initializer && ts.isJsxExpression(prop.initializer) && ts.isIdentifier(prop.initializer.expression));
        assert.equal(prop.name.text, prop.initializer.expression.text);
        return prop.name.text;
      });
      assert.ok(!calls.has(n.tagName.text), n.tagName.text);
      calls.set(n.tagName.text, props.sort());
    }
    ts.forEachChild(n, inspect);
  }
  inspect(src);
  for (const module of ['dashboard','services','productivity','communication','careers','point','schedule','team','teamAdmin']) {
    const text = readFileSync(new URL('../src/features/' + module + 'Views.jsx', import.meta.url), 'utf8');
    const parsed = ts.createSourceFile(module + 'Views.jsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
    for (const node of parsed.statements.filter(ts.isFunctionDeclaration)) {
      const name = node.name.text;
      assert.ok(calls.has(name), name);
      assert.ok(ts.isObjectBindingPattern(node.parameters[0].name));
      assert.deepEqual(calls.get(name), node.parameters[0].name.elements.map(element => element.name.text).sort(), name);
      calls.delete(name);
    }
  }
  assert.equal(calls.size, 0);
});

test('typed data adapter constructs only the active tenant collection references', async () => {
  const { initializeApp, deleteApp } = require('firebase/app');
  const { getFirestore } = require('firebase/firestore');
  const { companyCollection, tenantCollection } = loadTypedModule('../src/data/tenantCollections.ts');
  const app = initializeApp({ projectId: 'demo-comunica-architecture' }, 'architecture-test');
  try {
    // Construct document references only: no network reads or writes.
    const db = getFirestore(app);
    assert.equal(companyCollection(db, 'app-fictitious').path, 'artifacts/app-fictitious/public/data/companies');
    assert.equal(tenantCollection(db, 'app-fictitious', null, 'employees'), null);
    assert.equal(tenantCollection(db, 'app-fictitious', { id: 'company-a' }, 'employees').path,
      'artifacts/app-fictitious/public/data/companies/company-a/employees');
    assert.equal(tenantCollection(db, 'app-fictitious', { id: 'company-b' }, 'employees').path,
      'artifacts/app-fictitious/public/data/companies/company-b/employees');
  } finally {
    await deleteApp(app);
  }
});

test('large view code is reached via lazy imports rather than the initial workspace bundle', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const registry = readFileSync(new URL('../src/features/lazyViews.jsx', import.meta.url), 'utf8');
  for (const [name, file] of [['DashboardView','dashboard'], ['ServicesView','services'], ['ProductivityView','productivity'], ['CareersView','careers'], ['TeamManagementView','teamAdmin'], ['AnnouncementsView','communication'], ['PollsView','communication'], ['DocumentsView','communication'], ['SectorsView','communication']]) {
    assert.ok(registry.includes("const " + name + " = lazy(() => import('./" + file + "Views.jsx')"));
    assert.ok(registry.includes("default: module." + name));
    assert.ok(!app.includes("from './features/" + file + "Views.jsx'"));
    assert.ok(app.includes('<' + name + '\n'));
  }
});
