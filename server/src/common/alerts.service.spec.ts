// Оповещения об ошибках: склейка повторов, адресат, выключатель.
import { CONFIG } from '../config.js';
import { AlertService } from './alerts.service.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { HttpException } from '@nestjs/common';

function setup() {
  const tg = { enabled: true, send: vi.fn(async () => ({ ok: 1 })) };
  const notify = { notifyOwners: vi.fn(async () => 1) };
  return { alerts: new AlertService(tg as any, notify as any), tg, notify };
}

describe('AlertService', () => {
  beforeEach(() => { CONFIG.alerts = true; CONFIG.alertChatId = ''; });

  it('шлёт владельцам, повтор за 10 минут склеивает и сообщает о нём со следующей', async () => {
    const { alerts, notify } = setup();
    const t0 = 1_000_000;
    expect(await alerts.report(new Error('нет заказа 15'), { where: 'GET /api/orders/15' }, t0)).toBe(true);
    expect(await alerts.report(new Error('нет заказа 16'), { where: 'GET /api/orders/16' }, t0 + 1000)).toBe(false);
    expect(await alerts.report(new Error('нет заказа 17'), { where: 'GET /api/orders/17' }, t0 + 11 * 60_000)).toBe(true);
    expect(notify.notifyOwners).toHaveBeenCalledTimes(2);
    expect((notify.notifyOwners.mock.calls[1] as any[])[0]).toContain('ещё 1 раз');
  });

  it('с ALERT_CHAT_ID шлёт в чат разработки, ALERTS=0 — молчит', async () => {
    const { alerts, tg, notify } = setup();
    CONFIG.alertChatId = '-100123';
    await alerts.report(new Error('x'), { where: 'POST /api/a', requestId: 'a7f3c2e1' });
    expect(tg.send).toHaveBeenCalledWith('-100123', expect.stringContaining('a7f3c2e1'));
    expect(notify.notifyOwners).not.toHaveBeenCalled();
    CONFIG.alerts = false;
    expect(await alerts.report(new Error('y'))).toBe(false);
  });

  it('экранирует текст ошибки', async () => {
    const { alerts, notify } = setup();
    await alerts.report(new Error('<script>'));
    expect((notify.notifyOwners.mock.calls[0] as any[])[0]).toContain('&lt;script&gt;');
  });
});

describe('AllExceptionsFilter', () => {
  function host(req: any) {
    const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
    return { res, host: { switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }) } as any };
  }

  it('кладёт requestId в ответ и оповещает только о 5xx', async () => {
    const report = vi.fn(async () => true);
    const filter = new AllExceptionsFilter({ report } as any);
    const a = host({ method: 'GET', url: '/api/x', id: 'r1' });
    filter.catch(new HttpException('нет', 404), a.host);
    expect(a.res.json).toHaveBeenCalledWith({ statusCode: 404, message: 'нет', code: 'notFound', requestId: 'r1' });
    expect(report).not.toHaveBeenCalled();
    const b = host({ method: 'POST', url: '/api/y', id: 'r2', user: { id: 7 } });
    filter.catch(new Error('сломалось'), b.host);
    expect(b.res.status).toHaveBeenCalledWith(500);
    expect(report).toHaveBeenCalledWith(expect.any(Error), { where: 'POST /api/y', requestId: 'r2', userId: 7 });
  });
});
