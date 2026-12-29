import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('../scripts/ci-visual-only.sh', import.meta.url));

test('CI scopes only existing visual/documentation changes against verified history', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'comunica-ci-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const write = (path, value) => writeFileSync(join(cwd, path), value);
    const commit = () => {
      git('add', '-A');
      git('commit', '-m', 'fixture');
      return git('rev-parse', 'HEAD');
    };
    const safe = (base, head) => spawnSync('bash', [script, base, head], { cwd }).status === 0;
    git('init');
    git('config', 'user.email', 'ci@example.test');
    git('config', 'user.name', 'CI fixture');
    mkdirSync(join(cwd, 'src'));
    mkdirSync(join(cwd, 'docs'));
    write('src/style.css', 'a {}');
    write('docs/guide.md', 'old');
    write('src/App.jsx', 'old');
    write('firestore.rules', 'old');
    const base = commit();
    write('src/style.css', 'b {}');
    write('docs/guide.md', 'new');
    const visual = commit();
    assert.equal(safe(base, visual), true);
    assert.equal(safe(visual, visual), false);
    assert.equal(safe('missing', visual), false);
    assert.equal(safe(visual, base), false);
    write('src/App.jsx', 'new');
    const mixed = commit();
    assert.equal(safe(base, mixed), false);
    assert.equal(safe(visual, mixed), false);
    write('firestore.rules', 'new');
    const security = commit();
    assert.equal(safe(mixed, security), false);
    write('src/new.css', 'a {}');
    const added = commit();
    assert.equal(safe(security, added), false);
    rmSync(join(cwd, 'src/new.css'));
    const deleted = commit();
    assert.equal(safe(added, deleted), false);
    rmSync(join(cwd, 'src/style.css'));
    symlinkSync('App.jsx', join(cwd, 'src/style.css'));
    const link = commit();
    assert.equal(safe(deleted, link), false);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
