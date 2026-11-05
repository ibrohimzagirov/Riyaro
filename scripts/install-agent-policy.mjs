#!/usr/bin/env node

import { randomUUID } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const START = '<!-- nurtech:project-policy -->';
const END = '<!-- /nurtech:project-policy -->';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const POLICY_PATH = join(ROOT, 'docs', 'agent-project-policy.md');
export const TARGETS = ['.codex/AGENTS.md', '.claude/CLAUDE.md', '.claude/rules/new-project.md'];

export class InstallError extends Error {}

function fail(message) {
  throw new InstallError(message);
}

function count(value, needle) {
  return value.split(needle).length - 1;
}

function validateMarkers(value, label) {
  const starts = count(value, START);
  const ends = count(value, END);
  if (starts > 1 || ends > 1 || starts !== ends) fail(`${label}: duplicate или malformed markers`);
  if (starts === 1 && value.indexOf(END) < value.indexOf(START)) fail(`${label}: malformed markers`);
  return starts === 1;
}

export function canonicalBlock() {
  const source = readFileSync(POLICY_PATH, 'utf8');
  if (!validateMarkers(source, POLICY_PATH)) fail(`${POLICY_PATH}: отсутствует marked block`);
  if (source.trim() !== source.slice(source.indexOf(START), source.indexOf(END) + END.length).trim()) {
    fail(`${POLICY_PATH}: допустим только один canonical marked block`);
  }
  return source.slice(source.indexOf(START), source.indexOf(END) + END.length);
}

function lstatIfExists(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function assertSafePath(home, relative) {
  const target = join(home, relative);
  const relativeParent = dirname(relative);
  let current = home;
  const homeStat = lstatIfExists(current);
  if (homeStat?.isSymbolicLink()) fail(`${current}: symlink запрещён`);
  if (homeStat && !homeStat.isDirectory()) fail(`${current}: не является каталогом`);
  for (const part of relativeParent.split('/').filter((part) => part && part !== '.')) {
    current = join(current, part);
    const stat = lstatIfExists(current);
    if (!stat) continue;
    if (stat.isSymbolicLink()) fail(`${current}: symlink запрещён`);
    if (!stat.isDirectory()) fail(`${current}: не является каталогом`);
  }
  const targetStat = lstatIfExists(target);
  if (targetStat?.isSymbolicLink()) fail(`${target}: symlink запрещён`);
  if (targetStat && !targetStat.isFile()) fail(`${target}: не является обычным файлом`);
  return target;
}

function updatedContent(original, block, label) {
  const hasBlock = validateMarkers(original, label);
  if (!hasBlock) {
    if (!original) return `${block}\n`;
    return `${original}${original.endsWith('\n') ? '\n' : '\n\n'}${block}\n`;
  }
  const start = original.indexOf(START);
  const end = original.indexOf(END) + END.length;
  return `${original.slice(0, start)}${block}${original.slice(end)}`;
}

function planTarget(home, relative, block) {
  const target = assertSafePath(home, relative);
  const exists = existsSync(target);
  const original = exists ? readFileSync(target, 'utf8') : '';
  const updated = updatedContent(original, block, target);
  const mode = exists ? statSync(target).mode & 0o777 : 0o644;
  return {
    target,
    exists,
    original,
    updated,
    mode,
    changed: updated !== original,
    action: updated === original ? 'unchanged' : exists ? 'replace' : 'create',
  };
}

function backupPath(target) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${target}.backup-${timestamp}`;
}

function applyPlan(plan) {
  if (!plan.changed) return null;
  mkdirSync(dirname(plan.target), { recursive: true });
  let backup = null;
  if (plan.exists) {
    backup = backupPath(plan.target);
    writeFileSync(backup, plan.original, { flag: 'wx', mode: plan.mode });
    chmodSync(backup, plan.mode);
  }
  const temporary = join(dirname(plan.target), `.${basename(plan.target)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, plan.updated, { flag: 'wx', mode: plan.mode });
    chmodSync(temporary, plan.mode);
    renameSync(temporary, plan.target);
  } finally {
    rmSync(temporary, { force: true });
  }
  return backup;
}

export function installAgentPolicy({ home = homedir(), apply = false } = {}) {
  const root = resolve(home);
  const block = canonicalBlock();
  const plans = TARGETS.map((relative) => planTarget(root, relative, block));
  return plans.map((plan) => ({
    target: plan.target,
    action: apply ? plan.action : plan.changed ? `would-${plan.action}` : 'unchanged',
    backup: apply ? applyPlan(plan) : null,
  }));
}

export function main(argv = process.argv.slice(2)) {
  let home = homedir();
  let apply = false;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--apply' && !apply) apply = true;
    else if (argv[index] === '--home' && argv[index + 1]) {
      home = argv[index + 1];
      index += 1;
    } else fail('Использование: install-agent-policy.mjs [--home <path>] [--apply]');
  }
  const results = installAgentPolicy({ home, apply });
  for (const result of results) {
    console.log(`${result.action}: ${result.target}${result.backup ? `\nbackup: ${result.backup}` : ''}`);
  }
  if (!apply) console.log('dry-run: файлы не изменены; для записи нужен явный --apply');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof InstallError ? error.message : 'Неожиданная ошибка installer');
    process.exitCode = 1;
  }
}
