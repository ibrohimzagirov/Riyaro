// Связь с CRM без сети: fetch подменён.
import { CONFIG } from '../config.js';
import { AlertService } from '../common/alerts.service.js';
import { CrmLinkService } from './crm-link.service.js';
import { sameToken } from './crm-status.controller.js';
import { planTeamSync } from './team-sync.js';

const TOKEN = 'ntl_' + 'a'.repeat(64);
const ok = (body: unknown = { ok: true }) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) }) as any;
const fail = (status = 502) => ({ ok: false, status, text: async () => 'bad gateway' }) as any;

describe('CrmLinkService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); CONFIG.crmLinkToken = TOKEN; CONFIG.production = true; });
  afterEach(() => { vi.unstubAllGlobals(); CONFIG.crmLinkToken = ''; CONFIG.production = false; });

  it('без ключа молчит и не ходит в сеть', async () => {
    CONFIG.crmLinkToken = '';
    expect(await new CrmLinkService().send('boot', {})).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('шлёт событие в канонический адрес CRM с ключом и без перенаправлений', async () => {
    fetchMock.mockResolvedValue(ok());
    process.env.CRM_URL_DEV = 'http://localhost:9999';
    expect(await new CrmLinkService().send('boot', { revision: 'r1' })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://crm.nurtech.dev/api/link/events'); // в проде CRM_URL_DEV не действует
    expect(init.redirect).toBe('error');
    expect(init.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(init.body)).toEqual({ kind: 'boot', data: { revision: 'r1' } });
    delete process.env.CRM_URL_DEV;
  });

  it('не дошло — в очередь и уходит при повторе; ошибки сервера не копит', async () => {
    fetchMock.mockResolvedValueOnce(fail()).mockResolvedValueOnce(fail()).mockResolvedValue(ok());
    const link = new CrmLinkService();
    expect(await link.send('feedback', { text: 'привет' })).toBe(false);
    expect(await link.send('alert', { message: 'x' })).toBe(false);
    expect(link.pending()).toBe(1);
    await link.flush();
    expect(link.pending()).toBe(0);
    link.onModuleDestroy();
  });
});

describe('AlertService через CRM', () => {
  beforeEach(() => { CONFIG.alerts = true; CONFIG.alertChatId = ''; });

  it('CRM приняла — в Telegram сам не шлёт; не приняла — шлёт владельцам', async () => {
    const tg = { enabled: true, send: vi.fn(async () => ({ ok: 1 })) };
    const notify = { notifyOwners: vi.fn(async () => 1) };
    const crm = { enabled: true, send: vi.fn(async () => true) };
    const alerts = new AlertService(tg as any, notify as any, crm as any);
    expect(await alerts.report(new Error('a'), { where: 'GET /a' })).toBe(true);
    expect(crm.send).toHaveBeenCalledWith('alert', expect.objectContaining({ message: 'a', where: 'GET /a' }));
    expect(notify.notifyOwners).not.toHaveBeenCalled();
    crm.send.mockResolvedValueOnce(false);
    expect(await alerts.report(new Error('b'), { where: 'GET /b' })).toBe(true);
    expect(notify.notifyOwners).toHaveBeenCalledOnce();
    expect(alerts.errors24h()).toBe(2);
  });
});

describe('ключ в /api/crm/status', () => {
  it('сравнение за постоянное время, пустой не проходит', () => {
    expect(sameToken(TOKEN, TOKEN)).toBe(true);
    expect(sameToken(TOKEN.slice(0, -1) + 'b', TOKEN)).toBe(false);
    expect(sameToken('', '')).toBe(false);
    expect(sameToken('short', TOKEN)).toBe(false);
  });
});

describe('planTeamSync — свои роли проекта', () => {
  it('участник CRM «dev» не понижает admin проекта, а product повышает до owner', async () => {
    const { ROLES } = await import('../config.js');
    (ROLES as any).ADMIN = 'admin';
    try {
      const rows = [{ id: 1, tgId: '101', username: null, name: 'А', role: 'admin', active: true, source: 'local', crmUserId: null }] as any;
      const keep = planTeamSync(rows, [{ crmUserId: 1, tgId: '101', username: null, name: 'А', roles: ['dev'] }], []);
      expect(keep.update[0].patch.role).toBeUndefined();
      const up = planTeamSync(rows, [{ crmUserId: 1, tgId: '101', username: null, name: 'А', roles: ['product'] }], []);
      expect(up.update[0].patch.role).toBe('owner');
    } finally { delete (ROLES as any).ADMIN; }
  });
});

describe('planTeamSync', () => {
  const crm = (id: number, roles: string[], tgId: string | null = String(100 + id), username: string | null = null) => ({ crmUserId: id, tgId, username, name: `Человек ${id}`, roles });
  const local = (o: any) => ({ id: 1, tgId: null, username: null, name: null, role: 'member', active: true, source: 'local', crmUserId: null, ...o });

  it('новые из CRM создаются с ролью по ролям проекта; product, tech и главный — владельцы', () => {
    const p = planTeamSync([], [crm(1, ['dev']), crm(2, ['tech']), crm(3, ['team', 'lead']), crm(4, ['dev'], null, null)], []);
    expect(p.create.map((u) => [u.crmUserId, u.role, u.source])).toEqual([[1, 'member', 'crm'], [2, 'owner', 'crm'], [3, 'owner', 'crm']]);
  });

  it('местный с тем же Telegram ID становится участником из CRM; лишний из CRM отключается; местные не трогаются', () => {
    const rows = [
      local({ id: 1, tgId: '101' }),
      local({ id: 2, tgId: '555', source: 'crm', crmUserId: 9 }),
      local({ id: 3, tgId: '777' }),
    ];
    const p = planTeamSync(rows, [crm(1, ['product'])], []);
    expect(p.update).toEqual([{ user: rows[0], patch: { source: 'crm', crmUserId: 1, role: 'owner', name: 'Человек 1' } }]);
    expect(p.disable.map((u) => u.id)).toEqual([2]);
    expect(p.create).toEqual([]);
  });

  it('владельца из OWNER_TG_IDS не понижает и не отключает; приглашённого по нику находит', () => {
    const rows = [local({ id: 1, tgId: '42', role: 'owner' }), local({ id: 2, username: 'timur_g' }), local({ id: 3, tgId: '42x', source: 'crm', crmUserId: 5 })];
    const p = planTeamSync(rows, [crm(1, ['dev'], '42'), crm(2, ['dev'], null, '@Timur_G')], ['42']);
    expect(p.update.map((x) => [x.user.id, x.patch.role])).toEqual([[1, undefined], [2, undefined]]);
    expect(p.update[1].patch).toMatchObject({ source: 'crm', crmUserId: 2 });
    expect(p.disable.map((u) => u.id)).toEqual([3]);
  });
});
