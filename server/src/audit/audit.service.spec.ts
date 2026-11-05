// Журнал действий без базы: репозиторий подменён.
import { AuditService } from './audit.service.js';

function setup(rows: any[] = []) {
  const repo = {
    save: vi.fn(async (r: any) => ({ id: 1, ...r })),
    find: vi.fn(async ({ take }: any) => rows.slice(0, take)),
  };
  const alerts = { report: vi.fn(async () => true) };
  return { audit: new AuditService(repo as any, alerts as any), repo, alerts };
}

describe('AuditService', () => {
  it('пишет кто, что, с чем и снимок имени', async () => {
    const { audit, repo } = setup();
    await audit.record({ id: 7, name: null, username: 'ilnur', tgId: '1' } as any, 'team.role', { type: 'user', id: 5 }, { from: 'member', to: 'owner' });
    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 7, actorName: '@ilnur', action: 'team.role', targetType: 'user', targetId: '5', data: { from: 'member', to: 'owner' },
    }));
  });

  it('сбой записи не роняет операцию и уходит в оповещение', async () => {
    const { audit, repo, alerts } = setup();
    repo.save.mockRejectedValueOnce(new Error('нет таблицы'));
    expect(await audit.record(null, 'x.y')).toBeNull();
    expect(alerts.report).toHaveBeenCalled();
  });

  it('в транзакции пишет через её manager и не глотает ошибку', async () => {
    const { audit, repo } = setup();
    const save = vi.fn(async () => { throw new Error('откат'); });
    const manager = { getRepository: () => ({ save }) } as any;
    await expect(audit.record(null, 'order.paid', null, null, manager)).rejects.toThrow('откат');
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('list отдаёт страницу и курсор next', async () => {
    const rows = [5, 4, 3].map((id) => ({ id }));
    const { audit } = setup(rows);
    expect(await audit.list({ limit: 2 })).toEqual({ items: [{ id: 5 }, { id: 4 }], next: 4 });
    expect(await audit.list({ limit: 5 })).toEqual({ items: rows, next: null });
  });
});
