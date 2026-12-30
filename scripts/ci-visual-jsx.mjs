// Classify presentation-only edits without executing candidate JSX.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const TAGS = new Set('div span p button label section header footer nav aside main article h1 h2 h3 h4 h5 h6 ul ol li table thead tbody tfoot tr th td strong em small figure figcaption a input img'.split(' '));
const ATTRS = new Set(['className', 'title', 'aria-label', 'alt']);
const NAVIGATION = 'src/ui/NavigationMenu.jsx';
// The navigation view receives only prefiltered display metadata and callbacks.
// Refuse additional imports or browser/network/storage access in the fast path.
const FORBIDDEN = new Set('fetch XMLHttpRequest WebSocket EventSource localStorage sessionStorage indexedDB document window globalThis navigator location history eval Function require process importScripts Worker SharedWorker serviceWorker open postMessage cookie constructor __proto__ prototype'.split(' '));

function parse(path, code) {
  const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX;
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, kind);
  return file.parseDiagnostics.length ? null : file;
}

function nativeTag(tag) {
  return ts.isIdentifier(tag) && TAGS.has(tag.text);
}

function visualFragments(file, code) {
  const spans = [];
  function visit(node) {
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && ATTRS.has(node.name.text)
        && node.initializer && ts.isStringLiteral(node.initializer)
        && nativeTag(node.parent.parent.tagName)) {
      spans.push([node.initializer.getStart(file) + 1, node.initializer.getEnd() - 1]);
    } else if (ts.isJsxText(node) && ts.isJsxElement(node.parent) && nativeTag(node.parent.openingElement.tagName)) {
      // Leave pure indentation alone; do not normalize expressions or custom component props.
      if (node.getText(file).trim()) spans.push([node.pos, node.end]);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  spans.sort((a, b) => a[0] - b[0]);
  const fragments = [];
  let offset = 0;
  for (const [start, end] of spans) {
    if (start < offset || end < start) return null;
    fragments.push(code.slice(offset, start));
    offset = end;
  }
  fragments.push(code.slice(offset));
  return fragments;
}

const SAFE_CALLS = new Set(['map', 'filter', 'some', 'every', 'includes', 'slice', 'onSelect', 'onToggleFleet']);

function isolatedNavigation(file) {
  let valid = true;
  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      if (!ts.isStringLiteral(node.moduleSpecifier) || !['react','lucide-react'].includes(node.moduleSpecifier.text)) valid = false;
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
      if (!SAFE_CALLS.has(name)) valid = false;
    }
    if (ts.isNewExpression(node) || ts.isElementAccessExpression(node) || ts.isTaggedTemplateExpression(node)
        || ts.isMetaProperty(node) || node.kind === ts.SyntaxKind.ThisKeyword) valid = false;
    if (ts.isImportEqualsDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)
        || (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
        || (ts.isIdentifier(node) && FORBIDDEN.has(node.text))
        || (ts.isJsxAttribute(node) && node.name.getText(file) === 'dangerouslySetInnerHTML')) valid = false;
    ts.forEachChild(node, visit);
  }
  visit(file);
  return valid;
}

export function isVisualJsxChange(path, before, after) {
  if (!/^src\/.+\.[jt]sx$/.test(path) || before === after) return false;
  const oldFile = parse(path, before);
  const newFile = parse(path, after);
  if (!oldFile || !newFile) return false;
  if (path === NAVIGATION) return isolatedNavigation(oldFile) && isolatedNavigation(newFile);
  const a = visualFragments(oldFile, before);
  const b = visualFragments(newFile, after);
  return a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [base, head, path] = process.argv.slice(2);
  try {
    if (!/^[a-f0-9]{40}$/.test(base) || !/^[a-f0-9]{40}$/.test(head)) process.exit(1);
    const read = revision => execFileSync('git', ['show', revision + ':' + path], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    process.exit(isVisualJsxChange(path, read(base), read(head)) ? 0 : 1);
  } catch {
    process.exit(1);
  }
}
