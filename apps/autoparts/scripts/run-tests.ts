import {randomBytes} from 'node:crypto';
import {readdir, readFile, statfs} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {userInfo} from 'node:os';
import {Client} from 'pg';
import {testDatabase, testHost} from '../tests/test-database';

async function main() {
const runId = randomBytes(6).toString('hex');
const marker = `autoparts-test-run:${runId}`;
const args = process.argv.slice(2);
const repeat = args.includes('--repeat') ? 2 : 1;
const files = args.filter(a => a !== '--repeat');
if (files.some(f => !/^tests\/[a-z0-9-]+\.test\.ts$/.test(f))) throw new Error('Expected tests/<name>.test.ts or --repeat');
const tests = files.length ? files : (await readdir('tests')).filter(n => n.endsWith('.test.ts')).sort().map(n => `tests/${n}`);
const names = new Set<string>();
for (const file of tests) {
  const source = await readFile(file, 'utf8');
  for (const match of source.matchAll(/testDatabase\(['"](nurtech_autoparts_[a-z0-9_]*test[a-z0-9_]*)['"]\)/g)) names.add(testDatabase(match[1], runId));
}
if (names.size) {
  const disk = await statfs(process.cwd());
  if (disk.bavail * disk.bsize < 1024 ** 3) throw new Error('Tests need at least 1 GiB of free disk space before creating databases. No databases were created.');
}
const admin = new Client({host:testHost, port:Number(process.env.PGPORT ?? 5432), user:process.env.PGUSER ?? userInfo().username, database:'postgres', connectionTimeoutMillis:5000});
admin.on('error', error => { console.error('Test database connection lost:', error.message); child?.kill('SIGTERM'); });
const created: string[] = [];
let child: ReturnType<typeof spawn> | undefined;
let stopped = false;
for (const signal of ['SIGINT','SIGTERM'] as const) process.on(signal, () => { stopped = true; child?.kill(signal); });
const environment: NodeJS.ProcessEnv = {...process.env, NURTECH_TEST_RUN_ID:runId, NURTECH_TEST_HOST:testHost, NODE_ENV:'test'};
delete environment.DATABASE_URL;
let exitCode = 0;
try {
  if (names.size) await admin.connect();
  for (const name of names) {
    if (stopped) throw new Error('Test run interrupted');
    await admin.query(`CREATE DATABASE "${name}"`);
    created.push(name);
    await admin.query(`COMMENT ON DATABASE "${name}" IS '${marker}'`);
  }
  console.log(`Isolated test run ${runId}: ${created.length} new databases; ${repeat} pass(es)`);
  for (let i=0; i<repeat && !stopped; i++) {
    console.log(`Test pass ${i+1}/${repeat}`);
    const code = await new Promise<number>((resolve, reject) => {
      child=spawn(process.execPath, ['--import','tsx','--test','--test-concurrency=4',...tests], {stdio:'inherit',env:environment});
      child.on('error',reject); child.on('exit',code=>resolve(code ?? 1));
    });
    if (code) { exitCode=code; break; }
  }
  if (stopped) exitCode=1;
} catch (error) { exitCode=1; console.error(error instanceof Error ? error.message : 'Test runner failed'); }
finally {
  for (const name of created.reverse()) {
    try {
      const row=(await admin.query("SELECT shobj_description(oid,'pg_database') AS owner FROM pg_database WHERE datname=$1",[name])).rows[0];
      if (row?.owner !== marker || !name.endsWith(`_${runId}`)) throw new Error(`Refusing cleanup of unowned database ${name}`);
      // No FORCE, no session termination, no wildcard database deletion.
      await admin.query(`DROP DATABASE "${name}"`);
    } catch (error) { exitCode=1; console.error(error instanceof Error ? error.message : 'Cleanup failed'); }
  }
  if (names.size) await admin.end();
}
process.exitCode=exitCode;

}
void main().catch(error => { console.error(error instanceof Error ? error.message : "Test runner failed"); process.exitCode=1; });
