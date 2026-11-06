import { existsSync } from 'node:fs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
async function main() {
  const { setupDatabase, pool } = await import('../src/lib/db');
  try { await setupDatabase(); console.log('Local database is ready. Existing records have been preserved.'); }
  catch { console.error('Database setup failed. Check that local PostgreSQL is running and the database is accessible.'); process.exitCode = 1; }
  finally { await pool.end(); }
}
void main();
