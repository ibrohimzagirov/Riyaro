#!/usr/bin/env node
// Обновление проекта из шаблона nurtech-starter: улучшения шаблона приезжают в уже созданный проект.
//   node scripts/template-sync.mjs [--from ~/Desktop/code_src/nurtech-starter] [--to <commit>]   — что изменится
//   node scripts/template-sync.mjs --apply                                                       — применить
// Трёхстороннее слияние по каждому файлу: шаблон на коммите, из которого вырос проект (база), шаблон сейчас и файл
// проекта. Файл проект не трогал — берётся новый; правки не пересеклись — сливаются; пересеклись — пометки
// <<<<<<< как в git, их разбирают руками. Чего нет в изменениях шаблона, не трогается. package-lock.json не сливается:
// после применения — npm install там, где поменялся package.json. Нужен чистый git в проекте (--apply), чтобы всё
// было видно в git diff и откатывалось одним git checkout.
// База и имена проекта — из .nurtech/template.json, а у старых проектов — из первого коммита «init: … из шаблона».
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE_ONLY = [/^TEMPLATE\.md$/, /^scripts\/new-project\.sh$/, /^scripts\/project-policy\.test\.mjs$/,
  /^\.updatedesk\/releases\//, /^\.nurtech\//, /^work\//];
const NO_MERGE = [/(^|\/)package-lock\.json$/];
// Как в new-project.sh: имена шаблона заменяются на имена проекта, кроме общих правил политики.
// Файлы, где nurtech-starter — сам шаблон (путь к нему, его репозиторий), а не имя проекта: не переименовывать.
const NO_RENAME = [/agent-project-policy\.md$/, /install-agent-policy(\.test)?\.mjs$/, /^scripts\/template-sync(\.test)?\.mjs$/,
  /^skills\/nurtech-new-project\/SKILL\.md$/];
// До 04.11.2026 эти файлы переименовывались по ошибке: такая копия в проекте считается нетронутой и заменяется.
const renameAll = (text, id) => rename(text, '', id);
const PORT_FILES = ['server/.env.example', 'server/src/config.ts', 'web/proxy.conf.json', 'AGENTS.md', 'README.md'];

const git = (cwd, args, opts = {}) => execFileSync('git', ['-C', cwd, ...args], { encoding: opts.buffer ? undefined : 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });

export function rename(text, path, id) {
  if (NO_RENAME.some((r) => r.test(path))) return text;
  let s = text.replaceAll('NurTech Starter', id.title).replaceAll('starter.nurtech.dev', id.domain)
    .replaceAll('nurtech-starter', id.name).replaceAll('nurtech_starter', id.db).replaceAll('RYAZHAPOVILNUR', 'NurTechKSA');
  if (PORT_FILES.includes(path)) s = s.replace(/\b3077\b/g, String(id.port));
  return s;
}

// Идентичность проекта: имя, база, порт, домен, название, коммит шаблона.
export function identity(project) {
  const saved = join(project, '.nurtech/template.json');
  if (existsSync(saved)) return JSON.parse(readFileSync(saved, 'utf8'));
  const root = git(project, ['rev-list', '--max-parents=0', 'HEAD']).trim().split('\n').pop();
  const msg = git(project, ['log', '-1', '--format=%B', root]);
  const name = /^init: (\S+) из шаблона/m.exec(msg)?.[1];
  const commit = /nurtech-starter ([0-9a-f]{7,40})/.exec(msg)?.[1];
  if (!name || !commit) throw new Error('Не нашёл, из какого коммита шаблона вырос проект: нет .nurtech/template.json и первый коммит не «init: … из шаблона nurtech-starter <sha>». Укажите --base <sha>.');
  const db = /база ([a-z0-9_]+)/.exec(msg)?.[1] ?? name.replaceAll('-', '_');
  const port = Number(/порт (\d+)/.exec(msg)?.[1] ?? 3077);
  const domain = /домен ([a-z0-9.-]+\.[a-z]{2,})/.exec(msg)?.[1] ?? `${name}.nurtech.dev`;
  let title = name;
  try { title = /<title>([^<]*)<\/title>/.exec(git(project, ['show', `${root}:web/src/index.html`]))?.[1].trim() || name; } catch { /* нет файла */ }
  return { source: 'NurTechKSA/nurtech-starter', commit, name, db, port, domain, title };
}

function show(repo, rev, path) {
  try { return execFileSync('git', ['-C', repo, 'show', `${rev}:${path}`], { maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
}
const isText = (buf) => !buf.includes(0);

function merge3(ours, base, theirs) {
  const dir = mkdtempSync(join(tmpdir(), 'tsync-'));
  try {
    const [o, b, t] = ['ours', 'base', 'theirs'].map((n) => join(dir, n));
    writeFileSync(o, ours); writeFileSync(b, base); writeFileSync(t, theirs);
    const r = spawnSync('git', ['merge-file', '-p', '-L', 'проект', '-L', 'шаблон было', '-L', 'шаблон стало', o, b, t], { encoding: 'utf8', maxBuffer: 64 << 20 });
    if (r.status < 0 || r.status === null || r.error) throw new Error(`git merge-file: ${r.stderr || r.error}`);
    return { text: r.stdout, conflicts: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// План: что сделать с каждым файлом, изменённым в шаблоне между базой и целью.
export function plan({ project, template, base, to = 'HEAD', id }) {
  const target = git(template, ['rev-parse', to]).trim();
  const changed = git(template, ['diff', '--no-renames', '--name-status', base, target]).trim().split('\n').filter(Boolean);
  const steps = [];
  for (const line of changed) {
    const [st, path] = line.split('\t');
    if (TEMPLATE_ONLY.some((r) => r.test(path))) continue;
    const dest = join(project, path);
    const ours = existsSync(dest) ? readFileSync(dest) : null;
    const b = show(template, base, path);
    const t = st === 'D' ? null : show(template, target, path);
    const ren = (buf) => (buf && isText(buf) ? Buffer.from(rename(buf.toString('utf8'), path, id)) : buf);
    const [B, T] = [ren(b), ren(t)];
    const same = (x, y) => (x === null && y === null) || (x && y && Buffer.compare(x, y) === 0);
    if (NO_MERGE.some((r) => r.test(path))) { steps.push({ path, kind: 'lock' }); continue; }
    if (same(ours, T)) continue;                                                     // уже как в шаблоне
    if (T === null) { steps.push({ path, kind: same(ours, B) ? 'delete' : 'keep-deleted-upstream' }); continue; }
    if (ours === null) { steps.push({ path, kind: B === null ? 'add' : 'skip-removed-locally', content: T }); continue; }
    if (same(ours, B)) { steps.push({ path, kind: 'update', content: T }); continue; }    // проект не трогал
    if (b && isText(b) && NO_RENAME.some((r) => r.test(path)) && ours && isText(ours)
      && ours.toString('utf8') === renameAll(b.toString('utf8'), id)) {
      steps.push({ path, kind: 'update', content: T }); continue;                           // починка старого переименования
    }
    if (!isText(ours) || !isText(T) || (B && !isText(B))) { steps.push({ path, kind: 'conflict-binary' }); continue; }
    const m = merge3(ours, B ?? Buffer.alloc(0), T);                                  // B нет — файл появился в обоих
    steps.push({ path, kind: m.conflicts ? 'conflict' : 'merge', content: Buffer.from(m.text), conflicts: m.conflicts });
  }
  return { target, steps };
}

const LABEL = {
  add: 'новый файл', update: 'обновлён (проект его не менял)', merge: 'слит с правками проекта', delete: 'удалён (в шаблоне убран)',
  conflict: 'КОНФЛИКТ — пометки <<<<<<< в файле', 'conflict-binary': 'КОНФЛИКТ — двоичный файл, не трогаю',
  'keep-deleted-upstream': 'в шаблоне удалён, но проект его менял — оставлен', 'skip-removed-locally': 'проект удалил файл — не возвращаю',
  lock: 'lock-файл — после применения npm install',
};

export function apply(project, steps) {
  for (const s of steps) {
    const dest = join(project, s.path);
    if (s.kind === 'delete') rmSync(dest, { force: true });
    else if (s.content && ['add', 'update', 'merge', 'conflict'].includes(s.kind)) { mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, s.content); }
  }
}

function flag(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function main(argv) {
  const project = resolve(flag(argv, '--project') ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
  const template = resolve((flag(argv, '--from') ?? join(homedir(), 'Desktop/code_src/nurtech-starter')).replace(/^~(?=\/)/, homedir()));
  if (!existsSync(join(template, '.git'))) throw new Error(`Нет клона шаблона: ${template}. Укажите --from <папка nurtech-starter>.`);
  if (resolve(template) === project) throw new Error('Это сам шаблон — обновлять нечего. Запускайте в проекте, созданном из него.');
  const id = identity(project);
  if (flag(argv, '--base')) id.commit = flag(argv, '--base');
  const base = git(template, ['rev-parse', id.commit]).trim();
  const { target, steps } = plan({ project, template, base, to: flag(argv, '--to') ?? 'HEAD', id });

  console.log(`Шаблон ${base.slice(0, 7)} → ${target.slice(0, 7)} для «${id.title}» (${id.name}, база ${id.db}, порт ${id.port})`);
  if (!steps.length) console.log('Проект уже на этой версии шаблона.');
  for (const s of steps) console.log(`  ${s.kind.startsWith('conflict') ? '✖' : '•'} ${s.path} — ${LABEL[s.kind]}`);
  const conflicts = steps.filter((s) => s.kind.startsWith('conflict')).length;

  if (!argv.includes('--apply')) {
    console.log(`\nЭто план. Применить: node scripts/template-sync.mjs --apply${conflicts ? ` (конфликтов: ${conflicts})` : ''}`);
    return;
  }
  if (git(project, ['status', '--porcelain']).trim()) throw new Error('В проекте есть незакоммиченные изменения — закоммитьте или уберите их, потом --apply.');
  apply(project, steps);
  mkdirSync(join(project, '.nurtech'), { recursive: true });
  writeFileSync(join(project, '.nurtech/template.json'), JSON.stringify({ ...id, commit: target }, null, 2) + '\n');
  const pkgs = [...new Set(steps.filter((s) => /package\.json$/.test(s.path)).map((s) => dirname(s.path)))];
  console.log(`\n✓ применено. Дальше:${pkgs.length ? `\n  npm install в: ${pkgs.join(', ')}` : ''}` +
    `${conflicts ? `\n  разберите конфликты (${conflicts}): grep -rn '^<<<<<<< проект' .` : ''}` +
    `\n  тесты своей области, git diff, коммит «chore: шаблон nurtech-starter ${target.slice(0, 7)}»`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
