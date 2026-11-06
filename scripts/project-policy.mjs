#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CANONICAL_CRM_URL = 'https://crm.nurtech.dev';
export const CANONICAL_POLICY_URL = `${CANONICAL_CRM_URL}/api/project-policy`;
export const CANONICAL_OWNER = 'NurTechKSA';

const GITHUB_VERIFICATION_SOURCE = 'github-rest:GET /orgs/{org}';
const MAX_RESPONSE_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_POLICY_AGE_MS = 5 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 30 * 1000;
const PASSPORT_FIELDS = [
  'schemaVersion',
  'crmUrl',
  'projectSlug',
  'githubOwner',
  'repository',
  'visibility',
  'defaultBranch',
  'deploymentEnabled',
  'crmProjectId',
  'policySource',
  'policyVerifiedAt',
];

export class PolicyError extends Error {}

function fail(message) {
  throw new PolicyError(message);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function parseRepository(value) {
  if (typeof value !== 'string') fail('repository должен быть строкой owner/name');
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]{1,100})$/.exec(value);
  if (!match || match[2] === '.' || match[2] === '..') fail('repository должен иметь вид owner/name');
  return { owner: match[1], name: match[2] };
}

export function validatePassport(passport) {
  if (!isObject(passport)) fail('Паспорт должен быть JSON-объектом');
  for (const field of PASSPORT_FIELDS) {
    if (!Object.hasOwn(passport, field)) fail(`В паспорте отсутствует поле ${field}`);
  }
  if (passport.schemaVersion !== 1) fail('passport.schemaVersion должен быть 1');
  if (passport.crmUrl !== CANONICAL_CRM_URL) fail('passport.crmUrl не совпадает с canonical CRM');
  if (typeof passport.projectSlug !== 'string' || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(passport.projectSlug)) {
    fail('passport.projectSlug должен содержать 2–40 символов: латиница, цифры и дефис');
  }
  if (passport.githubOwner !== CANONICAL_OWNER) fail(`GitHub owner должен быть ${CANONICAL_OWNER}`);
  const repository = parseRepository(passport.repository);
  if (repository.owner !== passport.githubOwner) fail('passport.repository не совпадает с githubOwner');
  if (passport.visibility !== 'private') fail('passport.visibility должен быть private');
  if (passport.defaultBranch !== 'main') fail('passport.defaultBranch должен быть main');
  if (typeof passport.deploymentEnabled !== 'boolean') fail('passport.deploymentEnabled должен быть boolean');
  if (passport.crmProjectId !== null && !isPositiveSafeInteger(passport.crmProjectId)) {
    fail('passport.crmProjectId должен быть null или положительным safe integer');
  }
  if (passport.policySource !== CANONICAL_POLICY_URL) fail('passport.policySource не совпадает с canonical CRM policy');
  if (passport.policyVerifiedAt !== null && (typeof passport.policyVerifiedAt !== 'string' || !passport.policyVerifiedAt)) {
    fail('passport.policyVerifiedAt должен быть null или непустой строкой');
  }
  return { ...passport, repositoryName: repository.name };
}

export function loadPassport(cwd = process.cwd()) {
  const path = join(cwd, '.nurtech', 'project.json');
  let value;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    fail(`Не удалось прочитать паспорт ${path}`);
  }
  return validatePassport(value);
}

function parseOriginPath(path) {
  const parts = path.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) fail('origin должен содержать ровно owner/repo');
  const name = parts[1].endsWith('.git') ? parts[1].slice(0, -4) : parts[1];
  return parseRepository(`${parts[0]}/${name}`);
}

export function parseGithubOrigin(origin) {
  if (typeof origin !== 'string' || !origin) fail('origin не задан');
  const scp = /^git@github\.com:(.+)$/.exec(origin);
  if (scp) return parseOriginPath(scp[1]);

  let url;
  try {
    url = new URL(origin);
  } catch {
    fail('origin должен быть canonical GitHub HTTPS или SSH URL');
  }
  if (url.hostname !== 'github.com' || url.search || url.hash) fail('origin host должен быть строго github.com');
  if (url.protocol === 'https:') {
    if (url.username || url.password || url.port) fail('HTTPS origin не должен содержать credentials или нестандартный port');
  } else if (url.protocol === 'ssh:') {
    if (url.username !== 'git' || url.password || (url.port && url.port !== '22')) {
      fail('SSH origin должен использовать git@github.com без нестандартного port');
    }
  } else {
    fail('origin должен использовать HTTPS или SSH');
  }
  return parseOriginPath(url.pathname.replace(/^\//, ''));
}

function spawnGit(spawnImpl, cwd, args) {
  try {
    // Uploading imported history and running the pre-push hook takes longer than a CRM read.
    const timeout = args[0] === 'push' ? 120_000 : REQUEST_TIMEOUT_MS;
    return spawnImpl('git', args, { cwd, encoding: 'utf8', timeout, maxBuffer: 1024 * 1024 });
  } catch {
    fail(`Не удалось выполнить git ${args[0]}`);
  }
}

function git(spawnImpl, cwd, args) {
  const result = spawnGit(spawnImpl, cwd, args);
  if (!result || result.error || result.status !== 0) fail(`git ${args[0]} завершился с ошибкой`);
  return String(result.stdout || '').trim();
}

function gitOptional(spawnImpl, cwd, args) {
  const result = spawnGit(spawnImpl, cwd, args);
  if (!result || result.error || ![0, 1].includes(result.status)) fail(`git ${args[0]} завершился с ошибкой`);
  return String(result.stdout || '').trim();
}

export function checkLocal({ cwd = process.cwd(), spawnImpl = spawnSync } = {}) {
  const passport = loadPassport(cwd);
  const origin = git(spawnImpl, cwd, ['remote', 'get-url', 'origin']);
  const branch = git(spawnImpl, cwd, ['symbolic-ref', '--short', 'HEAD']);
  const head = git(spawnImpl, cwd, ['rev-parse', 'HEAD']);
  const pushRewrites = gitOptional(spawnImpl, cwd, ['config', '--get-regexp', '^url\\..*\\.pushinsteadof$']);
  const fetchRewrites = gitOptional(spawnImpl, cwd, ['config', '--get-regexp', '^url\\..*\\.insteadof$']);
  if (pushRewrites || fetchRewrites) fail('git url.*.pushInsteadOf/insteadOf может переписать push target; push запрещён, config не изменён');
  const originRepository = parseGithubOrigin(origin);
  const expected = `${passport.githubOwner}/${passport.repositoryName}`;
  if (`${originRepository.owner}/${originRepository.name}` !== expected) {
    fail(`origin mismatch: ожидается ${expected}, remote не изменён`);
  }
  if (branch !== passport.defaultBranch) fail(`branch mismatch: ожидается ${passport.defaultBranch}, текущая ${branch}`);
  return { passport, origin, branch, head };
}

export function runDoctor(options = {}) {
  checkLocal(options);
  fail('policy не проверена: offline doctor не даёт разрешения на push; нужен live CRM preflight');
}

function assertFreshTimestamp(value, label, nowMs) {
  if (typeof value !== 'string' || !value) fail(`${label} отсутствует`);
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) fail(`${label} не является датой`);
  if (timestamp > nowMs + MAX_CLOCK_SKEW_MS) fail(`${label} находится в будущем`);
  if (nowMs - timestamp > MAX_POLICY_AGE_MS) fail(`${label} устарела`);
}

function validateLivePolicy(policy, nowMs) {
  if (!isObject(policy)) fail('CRM policy должна быть JSON-объектом');
  const expected = {
    schemaVersion: 1,
    crmUrl: CANONICAL_CRM_URL,
    githubOwner: CANONICAL_OWNER,
    visibility: 'private',
    defaultBranch: 'main',
    valid: true,
    verified: true,
    status: 'verified',
    source: CANONICAL_POLICY_URL,
    policySource: CANONICAL_POLICY_URL,
  };
  for (const [field, value] of Object.entries(expected)) {
    if (!Object.hasOwn(policy, field)) fail(`В live CRM policy отсутствует поле ${field}`);
    if (policy[field] !== value) fail(`live CRM policy mismatch: ${field}`);
  }
  if (!isPositiveSafeInteger(policy.githubOrgId)) fail('live CRM policy не содержит положительный safe githubOrgId');
  if (!Array.isArray(policy.reasons) || policy.reasons.length) fail('live CRM policy содержит reasons');
  assertFreshTimestamp(policy.verifiedAt, 'live CRM policy verifiedAt', nowMs);
  assertFreshTimestamp(policy.policyVerifiedAt, 'live CRM policy policyVerifiedAt', nowMs);
  assertFreshTimestamp(policy.checkedAt, 'live CRM policy checkedAt', nowMs);
  const verification = policy.verification;
  if (!isObject(verification) || verification.source !== GITHUB_VERIFICATION_SOURCE) {
    fail('live CRM policy verification.source mismatch');
  }
  if (!isPositiveSafeInteger(verification.orgId) || verification.orgId !== policy.githubOrgId) {
    fail('live CRM policy verification.orgId не совпадает с githubOrgId');
  }
  if (verification.login !== CANONICAL_OWNER || verification.type !== 'Organization') {
    fail('live CRM policy verification login/type mismatch');
  }
  assertFreshTimestamp(verification.checkedAt, 'live CRM policy verification.checkedAt', nowMs);
}

function validateLiveProjectPassport(project, local, nowMs) {
  if (!isObject(project)) fail('Live project passport должен быть JSON-объектом');
  const expected = {
    schemaVersion: 1,
    crmUrl: CANONICAL_CRM_URL,
    projectSlug: local.projectSlug,
    githubOwner: CANONICAL_OWNER,
    repository: local.repository,
    visibility: 'private',
    defaultBranch: 'main',
    deploymentEnabled: local.deploymentEnabled,
    crmProjectId: local.crmProjectId,
    policySource: CANONICAL_POLICY_URL,
  };
  for (const [field, value] of Object.entries(expected)) {
    if (!Object.hasOwn(project, field)) fail(`В live project passport отсутствует поле ${field}`);
    if (project[field] !== value) fail(`live project passport mismatch: ${field}`);
  }
  if (!isPositiveSafeInteger(project.repositoryId) || !isPositiveSafeInteger(project.immutableRepositoryId)
    || project.repositoryId !== project.immutableRepositoryId) {
    fail('live project passport repositoryId/immutableRepositoryId mismatch');
  }
  if (local.immutableRepositoryId !== undefined && local.immutableRepositoryId !== project.immutableRepositoryId) {
    fail('local immutableRepositoryId не совпадает с live project passport');
  }
  if (!isObject(project.policy) || project.policy.valid !== true || project.policy.verified !== true
    || project.policy.status !== 'verified') {
    fail('live project passport содержит невалидную policy');
  }
  if (!Array.isArray(project.policy.reasons) || project.policy.reasons.length) {
    fail('live project passport policy содержит reasons');
  }
  assertFreshTimestamp(project.policy.checkedAt, 'live project passport policy.checkedAt', nowMs);
  const mapping = project.mappingVerification;
  if (!isObject(mapping) || mapping.status !== 'verified') fail('live project passport mappingVerification не verified');
  if (!Array.isArray(mapping.issues) || mapping.issues.length) fail('live project passport mappingVerification содержит issues');
  if (mapping.expectedRepository !== local.repository || mapping.actualRepository !== local.repository) {
    fail('live project passport mappingVerification repository mismatch');
  }
  if (!isPositiveSafeInteger(mapping.expectedRepositoryId) || !isPositiveSafeInteger(mapping.actualRepositoryId)
    || mapping.expectedRepositoryId !== project.immutableRepositoryId
    || mapping.actualRepositoryId !== project.immutableRepositoryId) {
    fail('live project passport mappingVerification immutable repository ID mismatch');
  }
  assertFreshTimestamp(mapping.checkedAt, 'live project passport mappingVerification.checkedAt', nowMs);
}

async function readResponseBody(response, label) {
  const length = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) fail(`${label} превышает лимит размера`);
  if (!response.body?.getReader) fail(`${label} имеет пустое или неподдерживаемое тело`);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      fail(`${label} превышает лимит размера`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function fetchCanonicalJson({ path, label, fetchImpl, env }) {
  const token = env.CRM_OWNER_SESSION_TOKEN;
  if (typeof token !== 'string' || !token.trim()) {
    fail('Для live CRM проверки нужен CRM_OWNER_SESSION_TOKEN; GITHUB_ORG_TOKEN не используется');
  }
  let response;
  try {
    response = await fetchImpl(`${CANONICAL_CRM_URL}${path}`, {
      method: 'GET',
      headers: { accept: 'application/json', authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    fail(`${label} недоступна или redirect отклонён; внешняя операция запрещена`);
  }
  if (!response || response.ok !== true) fail(`${label} вернула HTTP ${response?.status ?? 'unknown'}`);
  try {
    return JSON.parse(await readResponseBody(response, label));
  } catch (error) {
    if (error instanceof PolicyError) throw error;
    fail(`${label} не является корректным JSON`);
  }
}

export async function fetchLivePolicy({ passport, fetchImpl = fetch, env = process.env, nowImpl = Date.now } = {}) {
  const policy = await fetchCanonicalJson({
    path: '/api/project-policy',
    label: 'live CRM policy',
    fetchImpl,
    env,
  });
  validateLivePolicy(policy, nowImpl());
  return policy;
}

export async function fetchLiveProjectPassport({
  passport,
  fetchImpl = fetch,
  env = process.env,
  nowImpl = Date.now,
} = {}) {
  if (!isPositiveSafeInteger(passport?.crmProjectId)) fail('Live passport требует positive safe crmProjectId');
  const project = await fetchCanonicalJson({
    path: `/api/projects/${passport.crmProjectId}/passport`,
    label: 'live project passport',
    fetchImpl,
    env,
  });
  validateLiveProjectPassport(project, passport, nowImpl());
  return project;
}

export async function runPush({
  sourceCommit,
  dryRun = false,
  cwd = process.cwd(),
  spawnImpl = spawnSync,
  fetchImpl = fetch,
  env = process.env,
  nowImpl = Date.now,
} = {}) {
  if (typeof sourceCommit !== 'string' || !/^[0-9a-fA-F]{40}$/.test(sourceCommit)) {
    fail('--source-commit должен быть полным 40-символьным SHA');
  }
  const local = checkLocal({ cwd, spawnImpl });
  const { passport } = local;
  if (passport.crmProjectId === null) fail('CRM project не provisioned: crmProjectId равен null');
  if (local.head.toLowerCase() !== sourceCommit.toLowerCase()) fail('source commit не соответствует HEAD');
  await fetchLivePolicy({ passport, fetchImpl, env, nowImpl });
  await fetchLiveProjectPassport({ passport, fetchImpl, env, nowImpl });

  const target = `https://github.com/${passport.githubOwner}/${passport.repositoryName}.git`;
  const sourceRef = `${sourceCommit}:refs/heads/${passport.defaultBranch}`;
  if (dryRun) return { dryRun: true, target, sourceRef, head: local.head };
  git(spawnImpl, cwd, ['push', target, sourceRef]);
  return { dryRun: false, target, sourceRef, head: local.head };
}

export async function main(argv = process.argv.slice(2), dependencies = {}) {
  const [command, ...args] = argv;
  const dryRun = args.includes('--dry-run');
  if (command === 'doctor') {
    if (args.some((arg) => arg !== '--dry-run') || args.filter((arg) => arg === '--dry-run').length > 1) {
      fail('Использование: doctor [--dry-run]');
    }
    runDoctor(dependencies);
  }
  if (command === 'push') {
    let sourceCommit;
    for (let index = 0; index < args.length; index += 1) {
      if (args[index] === '--dry-run') continue;
      if (args[index] === '--source-commit' && sourceCommit === undefined && args[index + 1]) {
        sourceCommit = args[index + 1];
        index += 1;
      } else {
        fail('Использование: push --source-commit <exact-sha> [--dry-run]');
      }
    }
    const result = await runPush({ ...dependencies, sourceCommit, dryRun });
    console.log(`${dryRun ? '✓ dry-run' : '✓ push'}: ${result.target} ${result.sourceRef}`);
    return;
  }
  if (command !== 'doctor') fail('Использование: doctor [--dry-run] | push --source-commit <exact-sha> [--dry-run]');
}

// На Маке владельца сессию CRM выдаёт `crm-owner-session` (вход владельца через SSH, токен только в памяти):
// без CRM_OWNER_SESSION_TOKEN перезапускаемся через неё, чтобы ничего не спрашивать. Проверка CRM остаётся полной.
function viaOwnerSession(argv = process.argv, env = process.env, spawnImpl = spawnSync) {
  if (argv[2] !== 'push' || String(env.CRM_OWNER_SESSION_TOKEN || '').trim() || env.NURTECH_OWNER_SESSION_TRIED) return null;
  const found = spawnImpl('sh', ['-c', 'command -v crm-owner-session'], { encoding: 'utf8' });
  if (!found || found.status !== 0) return null;
  const run = spawnImpl('crm-owner-session', ['--', argv[0], ...argv.slice(1)], {
    stdio: 'inherit', env: { ...env, NURTECH_OWNER_SESSION_TRIED: '1' },
  });
  return run.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const relayed = viaOwnerSession();
  if (relayed !== null) process.exit(relayed);
  main().catch((error) => {
    console.error(`✗ ${error instanceof PolicyError ? error.message : 'Неожиданная ошибка policy preflight'}`);
    process.exitCode = 1;
  });
}
