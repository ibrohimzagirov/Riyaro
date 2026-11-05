// Задачи под замком без базы: DataSource и QueryRunner подменены.
import { JobsService } from './jobs.service.js';

function setup(locked = true) {
  const repo = { upsert: vi.fn(async () => undefined), update: vi.fn(async () => undefined), find: vi.fn(async () => [] as any[]) };
  const qr = {
    connect: vi.fn(async () => undefined), release: vi.fn(async () => undefined),
    query: vi.fn(async (sql: string) => (sql.includes('try_advisory') ? [{ locked }] : [])),
  };
  const ds = { createQueryRunner: () => qr, getRepository: () => repo };
  const alerts = { report: vi.fn(async () => true) };
  return { jobs: new JobsService(ds as any, alerts as any), repo, qr, alerts };
}

describe('JobsService', () => {
  it('под замком выполняет, отмечает успех и отпускает замок', async () => {
    const { jobs, repo, qr } = setup();
    const fn = vi.fn(async () => 1);
    expect(await jobs.run('digest', fn, { everySec: 3600 })).toBe('ok');
    expect(fn).toHaveBeenCalledOnce();
    expect(repo.upsert).toHaveBeenCalledWith(expect.objectContaining({ name: 'digest', everySec: 3600 }), ['name']);
    expect(repo.update).toHaveBeenCalledWith({ name: 'digest' }, expect.objectContaining({ error: null }));
    expect(qr.query).toHaveBeenCalledWith('SELECT pg_advisory_unlock(hashtext($1))', ['job:digest']);
    expect(qr.release).toHaveBeenCalled();
  });

  it('замок у другой копии — пропускает, не выполняя', async () => {
    const { jobs, qr } = setup(false);
    const fn = vi.fn();
    expect(await jobs.run('digest', fn)).toBe('skipped');
    expect(fn).not.toHaveBeenCalled();
    expect(qr.release).toHaveBeenCalled();
  });

  it('ошибка задачи: не бросает, пишет error, оповещает, замок отпущен', async () => {
    const { jobs, repo, qr, alerts } = setup();
    expect(await jobs.run('sync', async () => { throw new Error('API лёг'); })).toBe('failed');
    expect(repo.update).toHaveBeenCalledWith({ name: 'sync' }, expect.objectContaining({ error: 'API лёг' }));
    expect(alerts.report).toHaveBeenCalled();
    expect(qr.query).toHaveBeenCalledWith('SELECT pg_advisory_unlock(hashtext($1))', ['job:sync']);
  });

  it('status: просрочена, если нет успеха дольше трёх интервалов', async () => {
    const { jobs, repo } = setup();
    const now = Date.parse('2026-11-04T12:00:00Z');
    repo.find.mockResolvedValue([
      { name: 'a', everySec: 3600, okAt: new Date(now - 2 * 3600_000) },
      { name: 'b', everySec: 3600, okAt: new Date(now - 4 * 3600_000) },
      { name: 'c', everySec: null, okAt: null },
    ]);
    expect((await jobs.status(now)).map((j) => [j.name, j.stale])).toEqual([['a', false], ['b', true], ['c', false]]);
  });
});
