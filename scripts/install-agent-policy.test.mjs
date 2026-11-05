import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonicalBlock, installAgentPolicy, TARGETS } from './install-agent-policy.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INSTALLER = join(ROOT, 'scripts', 'install-agent-policy.mjs');
const START = '<!-- nurtech:project-policy -->';
const END = '<!-- /nurtech:project-policy -->';

function tempDir(t) {
  const path = mkdtempSync(join(tmpdir(), 'nurtech-installer-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function write(home, relative, content, mode = 0o644) {
  const path = join(home, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode });
  chmodSync(path, mode);
  return path;
}

function backups(home, relative) {
  const path = join(home, relative);
  if (!existsSync(dirname(path))) return [];
  return readdirSync(dirname(path)).filter((name) => name.startsWith(`${relative.split('/').pop()}.backup-`));
}

function markedBlock(content) {
  return content.slice(content.indexOf(START), content.indexOf(END) + END.length);
}

test('CLI defaults to dry-run and does not create or modify files', (t) => {
  const home = tempDir(t);
  const target = write(home, TARGETS[0], 'Personal rules\n');
  const result = spawnSync(process.execPath, [INSTALLER, '--home', home], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /dry-run/);
  assert.match(result.stdout, /would-replace/);
  assert.equal(readFileSync(target, 'utf8'), 'Personal rules\n');
  assert.equal(existsSync(join(home, '.claude')), false);
  assert.deepEqual(backups(home, TARGETS[0]), []);
});

test('apply preserves content and mode, backs up existing files and is idempotent', (t) => {
  const home = tempDir(t);
  const first = write(home, TARGETS[0], '# Own rules\nKeep this text.\n', 0o640);
  const second = write(home, TARGETS[1], '', 0o600);
  const firstResult = installAgentPolicy({ home, apply: true });
  assert.deepEqual(firstResult.map(({ action }) => action), ['replace', 'replace', 'create']);

  const block = canonicalBlock();
  const contents = TARGETS.map((relative) => readFileSync(join(home, relative), 'utf8'));
  for (const content of contents) {
    assert.equal(markedBlock(content), block);
    assert.equal(content.split(START).length - 1, 1);
    assert.equal(content.split(END).length - 1, 1);
  }
  assert.ok(contents[0].startsWith('# Own rules\nKeep this text.\n'));
  assert.equal(statSync(first).mode & 0o777, 0o640);
  assert.equal(statSync(second).mode & 0o777, 0o600);
  assert.equal(backups(home, TARGETS[0]).length, 1);
  assert.equal(backups(home, TARGETS[1]).length, 1);
  assert.equal(backups(home, TARGETS[2]).length, 0);
  assert.match(backups(home, TARGETS[0])[0], /\.backup-\d{4}-\d{2}-\d{2}T/);
  assert.equal(readFileSync(second, 'utf8'), `${block}\n`);

  const before = TARGETS.map((relative) => readFileSync(join(home, relative), 'utf8'));
  const backupCounts = TARGETS.map((relative) => backups(home, relative).length);
  const secondResult = installAgentPolicy({ home, apply: true });
  assert.deepEqual(secondResult.map(({ action }) => action), ['unchanged', 'unchanged', 'unchanged']);
  assert.deepEqual(TARGETS.map((relative) => readFileSync(join(home, relative), 'utf8')), before);
  assert.deepEqual(TARGETS.map((relative) => backups(home, relative).length), backupCounts);
  for (const relative of TARGETS) {
    const directory = dirname(join(home, relative));
    assert.equal(readdirSync(directory).some((name) => name.endsWith('.tmp')), false);
  }
});

test('replacement preserves prefix and suffix and backup contains exact old bytes', (t) => {
  const home = tempDir(t);
  const original = `before\n${START}\nold project-specific text\n${END}\nafter\n`;
  const target = write(home, TARGETS[0], original);
  installAgentPolicy({ home, apply: true });
  const updated = readFileSync(target, 'utf8');
  assert.ok(updated.startsWith('before\n'));
  assert.ok(updated.endsWith('\nafter\n'));
  assert.doesNotMatch(updated, /old project-specific text/);
  const [backup] = backups(home, TARGETS[0]);
  assert.equal(readFileSync(join(dirname(target), backup), 'utf8'), original);
});

test('duplicate and malformed markers reject the whole apply before writes', async (t) => {
  const malformed = [
    `${START}\none\n${END}\n${START}\ntwo\n${END}\n`,
    `${END}\nreversed\n${START}\n`,
  ];
  for (const content of malformed) {
    await t.test(content.includes('reversed') ? 'reversed' : 'duplicate', (t) => {
      const home = tempDir(t);
      const untouched = write(home, TARGETS[0], 'keep me\n');
      write(home, TARGETS[1], content);
      assert.throws(() => installAgentPolicy({ home, apply: true }), /markers/);
      assert.equal(readFileSync(untouched, 'utf8'), 'keep me\n');
      assert.equal(readFileSync(join(home, TARGETS[1]), 'utf8'), content);
      assert.equal(existsSync(join(home, TARGETS[2])), false);
      assert.deepEqual(backups(home, TARGETS[0]), []);
    });
  }
});

test('symlink target is rejected without overwriting its destination', (t) => {
  const root = tempDir(t);
  const home = join(root, 'home');
  const external = join(root, 'external.md');
  mkdirSync(join(home, '.codex'), { recursive: true });
  writeFileSync(external, 'outside\n');
  symlinkSync(external, join(home, TARGETS[0]));
  assert.throws(() => installAgentPolicy({ home, apply: true }), /symlink/);
  assert.equal(readFileSync(external, 'utf8'), 'outside\n');
  assert.equal(existsSync(join(home, TARGETS[1])), false);
});

test('dangling symlink target and symlink parent are rejected', async (t) => {
  await t.test('dangling target', (t) => {
    const home = tempDir(t);
    mkdirSync(join(home, '.codex'), { recursive: true });
    symlinkSync(join(home, 'missing.md'), join(home, TARGETS[0]));
    assert.throws(() => installAgentPolicy({ home, apply: true }), /symlink/);
    assert.equal(existsSync(join(home, TARGETS[1])), false);
  });

  await t.test('parent', (t) => {
    const root = tempDir(t);
    const home = join(root, 'home');
    const external = join(root, 'external');
    mkdirSync(home, { recursive: true });
    mkdirSync(external, { recursive: true });
    writeFileSync(join(external, 'CLAUDE.md'), 'outside\n');
    symlinkSync(external, join(home, '.claude'));
    assert.throws(() => installAgentPolicy({ home, apply: true }), /symlink/);
    assert.equal(readFileSync(join(external, 'CLAUDE.md'), 'utf8'), 'outside\n');
    assert.equal(existsSync(join(home, TARGETS[0])), false);
  });
});

test('unknown CLI flag is nonzero and does not write', (t) => {
  const home = tempDir(t);
  const result = spawnSync(process.execPath, [INSTALLER, '--home', home, '--unknown'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.equal(existsSync(join(home, TARGETS[0])), false);
});
