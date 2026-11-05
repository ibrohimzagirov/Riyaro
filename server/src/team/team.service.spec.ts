// Команда без базы: репозиторий User подменён массивом.
import { CONFIG } from '../config.js';
import { parseInvite, TeamService } from './team.service.js';

function setup(rows: any[] = []) {
  let nextId = rows.length + 1;
  const users = {
    find: vi.fn(async () => rows),
    findOne: vi.fn(async ({ where }: any) => rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null),
    create: vi.fn((u: any) => ({ id: nextId++, active: true, tgId: null, username: null, name: null, ...u })),
    save: vi.fn(async (u: any) => { if (!rows.includes(u)) rows.push(u); return u; }),
  };
  const audit = { record: vi.fn(async () => null) };
  return { team: new TeamService(users as any, audit as any), rows, audit };
}

describe('TeamService', () => {
  beforeEach(() => { CONFIG.ownerTgIds = ['42']; });

  it('разбирает Telegram ID, @ник и ссылку t.me', () => {
    expect(parseInvite('123456789')).toEqual({ tgId: '123456789', username: null });
    expect(parseInvite('@Ilnur_R')).toEqual({ tgId: null, username: 'ilnur_r' });
    expect(parseInvite('https://t.me/ilnur_r')).toEqual({ tgId: null, username: 'ilnur_r' });
    expect(() => parseInvite('Ильнур')).toThrow('Telegram ID');
  });

  it('приглашает, не дублирует активного и возвращает отключённого', async () => {
    const { team, rows } = setup();
    const a = await team.invite(null, '@timur_g', 'member');
    expect(a).toMatchObject({ username: 'timur_g', role: 'member', active: true });
    await expect(team.invite(null, 'timur_g')).rejects.toThrow('уже в команде');
    rows[0].active = false;
    expect(await team.invite(null, '@timur_g', 'owner')).toMatchObject({ active: true, role: 'owner' });
    await expect(team.invite(null, '@timur_g', 'boss')).rejects.toThrow('Неизвестная роль');
  });

  it('не даёт поменять себе роль, отключить себя и владельца из OWNER_TG_IDS', async () => {
    const me = { id: 1, tgId: '7', role: 'owner', active: true };
    const fixed = { id: 2, tgId: '42', role: 'owner', active: true };
    const other = { id: 3, tgId: '9', role: 'member', active: true };
    const { team, audit } = setup([me, fixed, other]);
    await expect(team.update(me as any, 1, { role: 'member' })).rejects.toThrow('Свою роль');
    await expect(team.update(me as any, 1, { active: false })).rejects.toThrow('Себя отключить');
    await expect(team.update(me as any, 2, { active: false })).rejects.toThrow('OWNER_TG_IDS');
    expect(await team.update(me as any, 3, { role: 'owner', active: false })).toMatchObject({ role: 'owner', active: false });
    expect(audit.record).toHaveBeenCalledWith(me, 'team.role', { type: 'user', id: 3 }, { from: 'member', to: 'owner' });
    expect(audit.record).toHaveBeenCalledWith(me, 'team.disable', { type: 'user', id: 3 });
  });
});
