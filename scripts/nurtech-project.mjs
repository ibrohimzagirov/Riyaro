#!/usr/bin/env node
// Проект NurTech в CRM (crm.nurtech.dev) от начала до конца — одна команда для любой нейросети на Маке владельца.
// Вход владельца в CRM берёт `crm-owner-session` (SSH, токен только в памяти): ничего не спрашивает.
//   nurtech-project status   <slug>                       что уже есть: проект, паспорт, канал, чат, команда
//   nurtech-project provision <slug> "<Название>" [--apply] проект в CRM + приватный репозиторий NurTechKSA/<slug>
//   nurtech-project passport <slug> [папка]                записать crmProjectId и id репозитория в .nurtech/project.json
//   nurtech-project telegram <slug>                        новостной канал + чат разработки (аккаунт владельца)
//   nurtech-project set      <slug> [--prod URL] [--description TEXT]
//   nurtech-project invite   <slug> <@ник|tgId> <роли через запятую> [--name Имя] [--github login]
//   nurtech-project link     <slug> [--local <папка проекта>] [--rotate]   ключ связи проекта с CRM → .env проекта
// Без --apply provision — только план. Роли: product, tech, team, dev, intern, mentor.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CRM = 'https://crm.nurtech.dev';
const SERVER = 'root@45.77.66.108';
const ROLES = ['product', 'tech', 'team', 'dev', 'intern', 'mentor'];

function relay() {
  if (String(process.env.CRM_OWNER_SESSION_TOKEN || '').trim()) return;
  if (process.env.NURTECH_OWNER_SESSION_TRIED) die('нет сессии владельца CRM');
  const found = spawnSync('sh', ['-c', 'command -v crm-owner-session'], { encoding: 'utf8' });
  if (found.status !== 0) die('нет crm-owner-session (nurtech-tg-manager/scripts/crm-owner-session.mjs) — запускать на Маке владельца');
  const run = spawnSync('crm-owner-session', ['--', process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, NURTECH_OWNER_SESSION_TRIED: '1' },
  });
  process.exit(run.status ?? 1);
}

function die(msg) { console.error(`✗ ${msg}`); process.exit(1); }

async function api(method, path, body) {
  const res = await fetch(CRM + path, {
    method, redirect: 'error', signal: AbortSignal.timeout(120_000),
    headers: { authorization: `Bearer ${process.env.CRM_OWNER_SESSION_TOKEN}`, accept: 'application/json', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
  if (!res.ok) die(`${method} ${path} → HTTP ${res.status}: ${data.message || data.raw || ''}`);
  return data;
}

async function project(slug) {
  const list = await api('GET', '/api/projects');
  const p = (Array.isArray(list) ? list : list.items || []).find((x) => x.slug === slug);
  if (!p) die(`в CRM нет проекта ${slug} — сначала: nurtech-project provision ${slug} "<Название>" --apply`);
  return p;
}

function flag(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}

const commands = {
  async status([slug]) {
    const p = await project(slug);
    const pass = await api('GET', `/api/projects/${p.id}/passport`);
    const soc = await api('GET', `/api/projects/${p.id}/socials`);
    const tg = (soc.channels || []).find((c) => c.network === 'telegram');
    console.log(`${p.slug} · ${p.title} · CRM #${p.id} · ${p.status}`);
    console.log(`  репозиторий:  ${p.repoUrl || '—'} (паспорт: ${pass.mappingVerification?.status || '—'}, id ${pass.immutableRepositoryId || '—'})`);
    console.log(`  прод:         ${p.prodUrl || '—'}`);
    console.log(`  описание:     ${p.description ? 'есть' : '—'}`);
    console.log(`  канал:        ${tg ? `${tg.url} (${tg.status}${tg.username ? '' : ', закрытый'})` : '—'}`);
    console.log(`  чат разработки: ${p.devChatInvite || (p.devChatId ? 'есть' : '—')}`);
    console.log(`  команда:      ${(p.members || []).length} чел.`);
    const l = await api('GET', `/api/projects/${p.id}/link`);
    const st = l.lastStatus;
    console.log(`  связь:        ${!l.linked ? '— (nurtech-project link ' + p.slug + ')'
      : l.lastError ? `нет ответа: ${l.lastError}` : st ? `версия ${st.revision || '?'}, пользователей ${st.users ?? '?'}, ошибок за сутки ${st.errors24h ?? '?'}`
      : l.revision ? `запуск ${l.revision}, опроса ещё не было` : 'ключ выдан, проект ещё не приходил'}`);
  },

  async provision([slug, title, ...rest]) {
    if (!slug || !title) die('provision <slug> "<Название>" [--apply]');
    const apply = rest.includes('--apply');
    const r = await api('POST', '/api/projects/provision', { slug, title, repoName: slug, mode: 'create', apply });
    console.log(`${apply ? 'применено' : 'план'}: ${r.status} · CRM #${r.crmProjectId ?? '—'} · ${r.repository} · id ${r.observedRepositoryId ?? '—'}`);
    for (const c of r.conflicts || []) console.log(`  конфликт: ${typeof c === 'string' ? c : JSON.stringify(c)}`);
    if (!apply) console.log('  чтобы выполнить — добавьте --apply');
  },

  async passport([slug, dir = '.']) {
    const p = await project(slug);
    const pass = await api('GET', `/api/projects/${p.id}/passport`);
    if (pass.mappingVerification?.status !== 'verified') die(`паспорт ${slug} не verified в CRM`);
    const file = join(resolve(dir), '.nurtech/project.json');
    const local = JSON.parse(readFileSync(file, 'utf8'));
    if (local.repository !== pass.repository) die(`в ${file} репозиторий ${local.repository}, в CRM — ${pass.repository}`);
    local.crmProjectId = pass.crmProjectId;
    local.immutableRepositoryId = pass.immutableRepositoryId;
    writeFileSync(file, JSON.stringify(local, null, 2) + '\n');
    console.log(`✓ ${file}: crmProjectId=${pass.crmProjectId}, immutableRepositoryId=${pass.immutableRepositoryId}`);
  },

  async telegram([slug]) {
    const p = await project(slug);
    const soc = await api('GET', `/api/projects/${p.id}/socials`);
    const tg = (soc.channels || []).find((c) => c.network === 'telegram' && c.status !== 'disconnected');
    if (tg) console.log(`канал уже есть: ${tg.url}`);
    else {
      const c = await api('POST', `/api/projects/${p.id}/socials/telegram`, {});
      console.log(`✓ канал: ${c.url} (${c.status})${c.lastError ? ` — ${c.lastError}` : ''}`);
    }
    const chat = await api('POST', `/api/development-team/projects/${p.id}/chat`);
    console.log(`✓ чат разработки: ${chat.devChatInvite || 'есть'}`);
  },

  async set([slug, ...rest]) {
    const prodUrl = flag(rest, '--prod');
    const description = flag(rest, '--description');
    const body = {};
    if (prodUrl !== undefined) body.prodUrl = prodUrl || null;
    if (description !== undefined) body.description = description || null;
    if (!Object.keys(body).length) die('set <slug> [--prod URL] [--description TEXT]');
    const p = await project(slug);
    if (body.prodUrl) {
      const list = await api('GET', '/api/projects');
      const other = (Array.isArray(list) ? list : list.items || []).find((x) => x.id !== p.id && x.prodUrl === body.prodUrl);
      if (other) die(`${body.prodUrl} уже записан у проекта ${other.slug} (#${other.id}) — решите, чей домен`);
    }
    await api('PATCH', `/api/projects/${p.id}`, body);
    console.log(`✓ ${slug}: ${Object.keys(body).join(', ')} сохранено`);
  },

  async invite([slug, handle, roles, ...rest]) {
    if (!slug || !handle || !roles) die('invite <slug> <@ник|tgId> <роли> [--name Имя] [--github login]');
    const list = roles.split(',').map((r) => r.trim()).filter(Boolean);
    const bad = list.filter((r) => !ROLES.includes(r));
    if (bad.length) die(`неизвестные роли: ${bad.join(', ')} (есть: ${ROLES.join(', ')})`);
    const name = flag(rest, '--name');
    const githubLogin = flag(rest, '--github');
    const p = await project(slug);
    const r = await api('POST', '/api/development-team/invite', { handle, name, githubLogin, projects: [{ projectId: p.id, roles: list }] });
    console.log(`✓ ${handle} → ${slug} (${list.join(', ')}). Дальше само: чат разработки, приветствие, команда GitHub.`);
    if (r && typeof r === 'object' && r.message) console.log(`  ${r.message}`);
  },

  // Ключ связи: CRM выдаёт его один раз, команда сразу кладёт его в .env проекта (на сервере — и перезапускает app).
  // Ключ идёт через stdin ssh: не попадает ни в аргументы команды, ни в вывод, ни в историю.
  async link([slug, ...rest]) {
    if (!slug) die('link <slug> [--local <папка проекта>] [--rotate]');
    const local = flag(rest, '--local');
    const rotate = rest.includes('--rotate');
    const p = await project(slug);
    const cur = await api('GET', `/api/projects/${p.id}/link`);
    if (cur.linked && !rotate) {
      console.log(`связь уже есть (ключ выдан${cur.rotatedAt ? `, заменён ${cur.rotatedAt}` : ''}); новый ключ — с --rotate`);
      return;
    }
    if (!local) {
      const probe = spawnSync('ssh', ['-o', 'BatchMode=yes', SERVER, `test -f /opt/${slug}/.env && test -f /opt/${slug}/docker-compose.yml`]);
      if (probe.status !== 0) die(`на сервере нет /opt/${slug}/.env — проект ещё не выложен; для локальной копии: --local <папка>`);
    }
    const { token } = await api('POST', `/api/projects/${p.id}/link`);
    if (local) {
      const file = join(resolve(local), 'server/.env');
      let env = ''; try { env = readFileSync(file, 'utf8'); } catch { /* нет файла — создадим */ }
      env = /^CRM_LINK_TOKEN=.*$/m.test(env) ? env.replace(/^CRM_LINK_TOKEN=.*$/m, `CRM_LINK_TOKEN=${token}`) : `${env.replace(/\n?$/, '\n')}CRM_LINK_TOKEN=${token}\n`;
      writeFileSync(file, env, { mode: 0o600 });
      console.log(`✓ ключ связи ${slug} → ${file}; перезапустите сервер проекта`);
      return;
    }
    const remote = `set -e; cd /opt/${slug}; read -r T; ` +
      `if grep -q '^CRM_LINK_TOKEN=' .env; then sed -i "s|^CRM_LINK_TOKEN=.*|CRM_LINK_TOKEN=$T|" .env; else printf 'CRM_LINK_TOKEN=%s\\n' "$T" >> .env; fi; ` +
      `chmod 600 .env; docker compose up -d --no-deps app >/dev/null`;
    const r = spawnSync('ssh', ['-o', 'BatchMode=yes', SERVER, remote], { input: `${token}\n`, encoding: 'utf8' });
    if (r.status !== 0) die(`ключ выдан, но не записан на сервер: ${(r.stderr || '').trim().slice(0, 300)} — повторите с --rotate`);
    console.log(`✓ ключ связи ${slug} записан в /opt/${slug}/.env, app перезапущен. Через 5 минут: nurtech-project status ${slug}`);
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (!commands[cmd]) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  process.exit(cmd ? 2 : 0);
}
relay();
await commands[cmd](args);
