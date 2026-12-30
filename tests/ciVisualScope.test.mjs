import test from 'node:test';
import assert from 'node:assert/strict';
import { isVisualJsxChange } from '../scripts/ci-visual-jsx.mjs';

const app = 'src/App.jsx';
const sample = 'export default function App({ allowed, save }) { return allowed ? <button className="old" aria-label="Abrir" onClick={save}>Salvar</button> : null; }';
test('JSX static visual text, classes and accessibility labels are eligible', () => {
  assert.equal(isVisualJsxChange(app, sample, sample.replace('old', 'new').replace('Abrir', 'Consultar').replace('Salvar', 'Confirmar')), true);
});
test('permission expressions, route callbacks, imports and custom props require full validation', () => {
  for (const change of [
    sample.replace('allowed ?', '!allowed ?'),
    sample.replace('onClick={save}', 'onClick={() => save(true)}'),
    sample.replace('return allowed', 'fetch("/api"); return allowed'),
    sample.replace('<button', '<Widget').replace('</button>', '</Widget>'),
    sample.replace('className="old"', 'className={save()}'),
    sample.replace('Salvar', '{save()}'),
  ]) assert.equal(isVisualJsxChange(app, sample, change), false);
  const custom = 'export default () => <Widget className="old" />;';
  assert.equal(isVisualJsxChange(app, custom, custom.replace('old', 'new')), false);
  const option = 'export default () => <option>old</option>;';
  assert.equal(isVisualJsxChange(app, option, option.replace('old', 'new')), false);
  assert.equal(isVisualJsxChange('functions/src/App.jsx', sample, sample.replace('old', 'new')), false);
});
test('only the audited isolated navigation view may change presentation structure', () => {
  const path = 'src/ui/NavigationMenu.jsx';
  const old = 'import { Truck } from "lucide-react"; export default function Menu({ onSelect }) { return <button onClick={() => onSelect("fleet")}>Frota</button>; }';
  const next = old.replace('<button', '<section><button').replace('</button>', '</button></section>');
  assert.equal(isVisualJsxChange(path, old, next), true);
  assert.equal(isVisualJsxChange('src/OtherMenu.jsx', old, next), false);
  for (const change of [
    'import { db } from "../firebase"; ' + next,
    next.replace('return <section>', 'fetch("/api"); return <section>'),
    next.replace('return <section>', 'import("../firebase"); return <section>'),
    next.replace('return <section>', 'setTimeout(() => {}, 0); return <section>'),
    next.replace('return <section>', 'localStorage.setItem("x", "y"); return <section>'),
    next.replace('<section>', '<section dangerouslySetInnerHTML={{ __html: "x" }}>'),
  ]) assert.equal(isVisualJsxChange(path, old, change), false);
  assert.equal(isVisualJsxChange(path, old, next + '<'), false);
});

test('the real navigation component meets the guarded presentation contract', async () => {
  const { readFile } = await import('node:fs/promises');
  const code = await readFile(new URL('../src/ui/NavigationMenu.jsx', import.meta.url), 'utf8');
  assert.equal(isVisualJsxChange('src/ui/NavigationMenu.jsx', code, code.replace('Operação e gestão da frota', 'Operação da frota')), true);
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(appSource, /if \(!item \|\| !\(item\.action \? tabReleased\(item\.id\) : canOpenModule\(item\.id\)\)\) return;/);
});
