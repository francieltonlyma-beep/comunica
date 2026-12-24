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
