/** Only the runner owns creation/removal. Never fall back to a persistent test DB. */
export function testDatabase(base: string, runId = process.env.NURTECH_TEST_RUN_ID): string {
  if (!/^nurtech_autoparts_[a-z0-9_]*test[a-z0-9_]*$/.test(base) || !/^[a-f0-9]{12}$/.test(runId ?? '')) throw new Error('Use npm test: a valid isolated test run is required');
  const name = `${base}_${runId}`;
  if (name.length > 63) throw new Error('Test database name too long');
  return name;
}
export const testHost = process.env.NURTECH_TEST_HOST ?? '/tmp';
if (!['/tmp', '127.0.0.1', 'localhost', '::1'].includes(testHost)) throw new Error('Tests require a local PostgreSQL instance');
