// Быстрые тесты входа без базы: репозитории подменены, JWT настоящий.
import { JwtService } from '@nestjs/jwt';
import { CONFIG } from '../config.js';
import { AuthService, telegramHash } from './auth.service.js';
import { issueLoginLink } from './login-link.js';

function setup() {
  const saved: any[] = [];
  const used = new Set<string>();
  const users = {
    findOne: vi.fn(async () => null),
    create: vi.fn((u: any) => ({ id: 1, active: true, ...u })),
    save: vi.fn(async (u: any) => { saved.push(u); return u; }),
  };
  const links = {
    query: vi.fn(async (_sql: string, [nonce]: string[]) => (used.has(nonce) ? [] : (used.add(nonce), [{ nonce }]))),
  };
  const jwt = new JwtService({ secret: 'test-secret' });
  return { auth: new AuthService(users as any, links as any, jwt), jwt, saved };
}

describe('AuthService', () => {
  beforeEach(() => {
    CONFIG.ownerTgIds = ['42'];
    CONFIG.authBotToken = '123:abc';
  });

  it('принимает подпись Telegram и отклоняет подделку', async () => {
    const { auth } = setup();
    const data = { id: '42', first_name: 'Ильнур', auth_date: String(Math.floor(Date.now() / 1000)) };
    const ok = await auth.loginWithTelegram({ ...data, hash: telegramHash(data, CONFIG.authBotToken) });
    expect(ok.user.role).toBe('owner');
    await expect(auth.loginWithTelegram({ ...data, hash: 'f'.repeat(64) })).rejects.toThrow('Подпись');
  });

  it('не пускает чужих', async () => {
    const { auth } = setup();
    const data = { id: '7', auth_date: String(Math.floor(Date.now() / 1000)) };
    await expect(auth.loginWithTelegram({ ...data, hash: telegramHash(data, CONFIG.authBotToken) })).rejects.toThrow('Нет доступа');
  });

  it('одноразовая ссылка работает ровно один раз', async () => {
    const { auth, jwt } = setup();
    const link = issueLoginLink(jwt, '42', 'http://x');
    const token = decodeURIComponent(link.split('magic=')[1]);
    expect((await auth.loginWithMagic(token)).token).toBeTruthy();
    await expect(auth.loginWithMagic(token)).rejects.toThrow('уже использована');
  });

  it('сессионный токен не годится как ссылка входа', async () => {
    const { auth, jwt } = setup();
    await expect(auth.loginWithMagic(jwt.sign({ sub: 1 }))).rejects.toThrow('Неверная ссылка');
  });
  it('приглашённый по @нику получает свой Telegram ID при первом входе', async () => {
    const invited: any = { id: 5, tgId: null, username: 'timur_g', role: 'member', active: true, name: null };
    const { auth, saved } = setup();
    (auth as any).users.findOne = vi.fn(async ({ where }: any) => (where.username === 'timur_g' ? invited : null));
    const data = { id: '77', username: 'Timur_G', auth_date: String(Math.floor(Date.now() / 1000)) };
    const r = await auth.loginWithTelegram({ ...data, hash: telegramHash(data, CONFIG.authBotToken) });
    expect(r.user).toMatchObject({ id: 5, tgId: '77', role: 'member' });
    expect(saved.at(-1).tgId).toBe('77');
  });
});
