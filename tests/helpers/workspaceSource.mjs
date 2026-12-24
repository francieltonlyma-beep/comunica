import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Source-based regression tests now follow the view modules from the workspace.
// Require that each read module is actually imported and each view component
// is mounted; a detached file cannot satisfy the existing UI assertions.
export function readWorkspaceSource(...modules) {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  return [app, ...modules.map(module => {
    const path = '../../src/features/' + module + 'Views.jsx';
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    const lazyRegistry = readFileSync(new URL('../../src/features/lazyViews.jsx', import.meta.url), 'utf8');
    assert.ok(app.includes("from './features/" + module + "Views.jsx'") || (app.includes("from './features/lazyViews.jsx'") && lazyRegistry.includes("import('./" + module + "Views.jsx')")));
    for (const [, name] of source.matchAll(/export function (\w+View)\(/g)) assert.match(app, new RegExp('<' + name + '\\s'));
    return source;
  })].join('\n');
}
