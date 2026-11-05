import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { apply, identity, plan, rename } from './template-sync.mjs';

const sh = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
const put = (root, files) => { for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), c); } };
const read = (root, p) => readFileSync(join(root, p), 'utf8');
const lines = (n, tag = '') => Array.from({ length: n }, (_, i) => `строка ${i + 1}${tag}`).join('\n') + '\n';

function repo(dir) {
  mkdirSync(dir, { recursive: true });
  sh(dir, 'init', '-q', '-b', 'main');
  sh(dir, 'config', 'user.email', 't@t'); sh(dir, 'config', 'user.name', 't');
  return dir;
}
const commit = (dir, msg) => { sh(dir, 'add', '-A'); sh(dir, 'commit', '-q', '-m', msg); return sh(dir, 'rev-parse', 'HEAD').trim(); };

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'tsync-test-'));
  const tpl = repo(join(root, 'tpl'));
  put(tpl, {
    'README.md': '# NurTech Starter\nhttp://localhost:3077\n',
    'web/src/app.ts': lines(12),
    'web/src/old.ts': 'уйдёт\n',
    'web/src/shared.ts': lines(6),
    'TEMPLATE.md': 'только шаблон\n',
    'web/package-lock.json': '{}\n',
  });
  const base = commit(tpl, 'база');

  // Проект «как из new-project.sh»: имена заменены, первый коммит записал базу.
  const prj = repo(join(root, 'farm-shop'));
  const id = { name: 'farm-shop', db: 'farm_shop', port: 3295, domain: 'shop.nurtech.dev', title: 'Фермерская лавка' };
  for (const p of ['README.md', 'web/src/app.ts', 'web/src/old.ts', 'web/src/shared.ts', 'web/package-lock.json']) put(prj, { [p]: rename(read(tpl, p), p, id) });
  commit(prj, `init: farm-shop из шаблона nurtech-starter\n\nШаблон: NurTechKSA/nurtech-starter ${base.slice(0, 7)}. Планируемый домен shop.nurtech.dev, база farm_shop, локальный порт 3295.`);
  // Проект правит конец app.ts и первую строку shared.ts.
  put(prj, { 'web/src/app.ts': lines(12).replace('строка 12', 'строка 12 проекта'), 'web/src/shared.ts': lines(6).replace('строка 1\n', 'строка 1 проекта\n') });
  commit(prj, 'свои правки');

  // Шаблон: правит начало app.ts, ту же строку shared.ts, удаляет old.ts, добавляет новый файл, меняет README и lock.
  put(tpl, {
    'web/src/app.ts': lines(12).replace('строка 1\n', 'строка 1 шаблона\n'),
    'web/src/shared.ts': lines(6).replace('строка 1\n', 'строка 1 шаблона\n'),
    'web/src/brand.css': '/* NurTech Starter */\n',
    'README.md': '# NurTech Starter\nhttp://localhost:3077\nНовое в шаблоне.\n',
    'TEMPLATE.md': 'другое\n',
    'web/package-lock.json': '{"v":2}\n',
  });
  rmSync(join(tpl, 'web/src/old.ts'));
  commit(tpl, 'улучшения');
  return { root, tpl, prj, base };
}

test('identity у старого проекта берётся из первого коммита', () => {
  const { root, prj, base } = setup();
  try {
    assert.deepEqual(identity(prj), { source: 'NurTechKSA/nurtech-starter', commit: base.slice(0, 7), name: 'farm-shop', db: 'farm_shop', port: 3295, domain: 'shop.nurtech.dev', title: 'farm-shop' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('план и применение: обновить, слить, удалить, добавить, конфликт, lock и файлы только шаблона', () => {
  const { root, tpl, prj } = setup();
  try {
    const id = { ...identity(prj), title: 'Фермерская лавка' };
    const { steps } = plan({ project: prj, template: tpl, base: id.commit, id });
    const kind = Object.fromEntries(steps.map((s) => [s.path, s.kind]));
    assert.deepEqual(kind, {
      'README.md': 'update', 'web/package-lock.json': 'lock', 'web/src/app.ts': 'merge', 'web/src/brand.css': 'add',
      'web/src/old.ts': 'delete', 'web/src/shared.ts': 'conflict',
    });
    apply(prj, steps);
    assert.equal(read(prj, 'README.md'), '# Фермерская лавка\nhttp://localhost:3295\nНовое в шаблоне.\n');
    assert.match(read(prj, 'web/src/app.ts'), /строка 1 шаблона[\s\S]*строка 12 проекта/);
    assert.equal(read(prj, 'web/src/brand.css'), '/* Фермерская лавка */\n');
    assert.ok(!existsSync(join(prj, 'web/src/old.ts')));
    assert.match(read(prj, 'web/src/shared.ts'), /<<<<<<< проект[\s\S]*>>>>>>> шаблон стало/);
    assert.equal(read(prj, 'web/package-lock.json'), '{}\n');
    assert.ok(!existsSync(join(prj, 'TEMPLATE.md')));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('rename не трогает общие правила политики и меняет порт только в своих файлах', () => {
  const id = { name: 'x-y', db: 'x_y', port: 3111, domain: 'x.nurtech.dev', title: 'Икс' };
  assert.equal(rename('nurtech-starter 3077', 'scripts/agent-project-policy.md', id), 'nurtech-starter 3077');
  assert.equal(rename('nurtech-starter 3077', 'web/src/app.ts', id), 'x-y 3077');
  assert.equal(rename('nurtech_starter 3077', 'server/.env.example', id), 'x_y 3111');
});

test('файлы самого шаблона не переименовываются, а испорченная старым переименованием копия заменяется', () => {
  const root = mkdtempSync(join(tmpdir(), 'tsync-self-'));
  try {
    const tpl = repo(join(root, 'tpl'));
    const own = "const T = '~/Desktop/code_src/nurtech-starter'; // NurTechKSA/nurtech-starter\n";
    put(tpl, { 'scripts/template-sync.mjs': own, 'skills/nurtech-new-project/SKILL.md': '# шаблон nurtech-starter\n' });
    const base = commit(tpl, 'база');
    const prj = repo(join(root, 'p'));
    const id = { name: 'p', db: 'p', port: 3100, domain: 'p.nurtech.dev', title: 'P' };
    // Так их раньше записывали new-project.sh и template-sync (с переименованием).
    put(prj, { 'scripts/template-sync.mjs': rename(own, '', id), 'skills/nurtech-new-project/SKILL.md': rename('# шаблон nurtech-starter\n', '', id) });
    commit(prj, `init: p из шаблона nurtech-starter\n\nШаблон: NurTechKSA/nurtech-starter ${base.slice(0, 7)}.`);
    put(tpl, { 'scripts/template-sync.mjs': own + '// новое\n' });
    commit(tpl, 'улучшение');
    assert.equal(rename(own, 'scripts/template-sync.mjs', id), own);
    const { steps } = plan({ project: prj, template: tpl, base, id: { ...identity(prj), title: 'P' } });
    const s = steps.find((x) => x.path === 'scripts/template-sync.mjs');
    assert.equal(s.kind, 'update');
    assert.equal(s.content.toString(), own + '// новое\n');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
