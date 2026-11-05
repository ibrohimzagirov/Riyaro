// Клиент Telegram и уведомления без сети: fetch подменён, репозиторий — массив.
import { CONFIG } from '../config.js';
import { NotifyService } from './notify.service.js';
import { esc, TelegramService } from './telegram.service.js';

const reply = (body: unknown) => ({ status: 200, statusText: 'OK', json: async () => body }) as any;

describe('TelegramService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); CONFIG.botToken = '123:abc'; });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('без токена молчит и не ходит в сеть', async () => {
    CONFIG.botToken = '';
    const tg = new TelegramService();
    expect(await tg.call('getMe')).toBeNull();
    expect(await tg.send(1, 'привет')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('send шлёт HTML и кнопки', async () => {
    fetchMock.mockResolvedValue(reply({ ok: true, result: { message_id: 5 } }));
    const r = await new TelegramService().send(42, '<b>Заявка</b>', { buttons: [[{ text: 'Открыть', url: 'https://x.dev' }]] });
    expect(r).toEqual({ message_id: 5 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.telegram.org/bot123:abc/sendMessage');
    expect(JSON.parse(init.body)).toMatchObject({ chat_id: 42, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'Открыть', url: 'https://x.dev' }]] } });
  });

  it('на 429 ждёт retry_after и повторяет один раз', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ ok: false, error_code: 429, parameters: { retry_after: 0 } }))
      .mockResolvedValueOnce(reply({ ok: true, result: 'ок' }));
    expect(await new TelegramService().call('getMe')).toBe('ок');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('send при ошибке Telegram возвращает null, call бросает', async () => {
    fetchMock.mockResolvedValue(reply({ ok: false, error_code: 403, description: 'bot was blocked by the user' }));
    const tg = new TelegramService();
    expect(await tg.send(1, 'x')).toBeNull();
    await expect(tg.call('sendMessage')).rejects.toThrow('403');
  });

  it('esc экранирует HTML', () => {
    expect(esc('<a&b>')).toBe('&lt;a&amp;b&gt;');
    expect(esc(null)).toBe('');
  });
});

describe('NotifyService', () => {
  beforeEach(() => { CONFIG.botToken = '123:abc'; });

  it('шлёт всем, кроме автора, и считает доставленные', async () => {
    const users = { find: vi.fn(async () => [{ id: 2, tgId: '20' }, { id: 3, tgId: '30' }]) };
    const tg = { enabled: true, send: vi.fn(async (chat: string) => (chat === '30' ? null : { ok: 1 })) };
    const n = new NotifyService(users as any, tg as any);
    expect(await n.notifyUsers([1, 2, 3, 2], 'текст', { exceptUserId: 1 })).toBe(1);
    expect(tg.send).toHaveBeenCalledTimes(2);
    expect(await n.notifyUsers([1], 'текст', { exceptUserId: 1 })).toBe(0);
  });
});
