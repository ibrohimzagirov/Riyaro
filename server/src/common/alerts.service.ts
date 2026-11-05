// Серверные ошибки — сразу в Telegram, а не в журнал, который никто не читает. Есть связь с CRM — через CRM
// (её бот — админ чата разработки проекта); CRM не ответила или связи нет — сами: ALERT_CHAT_ID или владельцы. Одинаковые ошибки склеиваются: первая — сразу, повторы за 10 минут —
// одной строкой «ещё N раз» со следующей. Сам никогда не бросает: оповещение не должно ронять запрос.
import { Injectable, Logger, Optional } from '@nestjs/common';
import { CONFIG } from '../config.js';
import { NotifyService } from '../telegram/notify.service.js';
import { esc, TelegramService } from '../telegram/telegram.service.js';
import { CrmLinkService } from '../crm-link/crm-link.service.js';

export type AlertWhere = { where?: string; requestId?: string; userId?: number };
const WINDOW_MS = 10 * 60 * 1000;

@Injectable()
export class AlertService {
  private log = new Logger('Alerts');
  private seen = new Map<string, { until: number; repeats: number }>();
  private times: number[] = [];

  constructor(private tg: TelegramService, private notify: NotifyService, @Optional() private crm?: CrmLinkService) {}

  // Сколько серверных ошибок было за сутки (с запуска процесса) — для /api/crm/status.
  errors24h(now = Date.now()) {
    this.times = this.times.filter((t) => now - t < 86_400_000);
    return this.times.length;
  }

  // Ключ склейки: место + первая строка ошибки без чисел (id, суммы, время меняются от раза к разу).
  static key(error: unknown, where = '') {
    const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    return `${where.replace(/\/\d+(?=\/|$)/g, '/:id')}|${msg.split('\n')[0].replace(/\d+/g, '#').slice(0, 200)}`;
  }

  async report(error: unknown, ctx: AlertWhere = {}, now = Date.now()): Promise<boolean> {
    try {
      this.times.push(now);
      if (this.times.length > 10_000) this.times.splice(0, 5_000);
      const viaCrm = !!this.crm?.enabled;
      if (!CONFIG.alerts || (!this.tg.enabled && !viaCrm)) return false;
      const key = AlertService.key(error, ctx.where);
      const prev = this.seen.get(key);
      if (prev && prev.until > now) { prev.repeats++; return false; }
      const repeats = prev?.repeats ?? 0;
      this.seen.set(key, { until: now + WINDOW_MS, repeats: 0 });
      if (this.seen.size > 500) this.seen.delete(this.seen.keys().next().value!);

      const e = error instanceof Error ? error : new Error(String(error));
      const stack = (e.stack || '').split('\n').slice(1, 4).map((l) => l.trim()).join('\n');
      if (viaCrm && await this.crm!.send('alert', {
        where: ctx.where, name: e.name, message: e.message, stack, requestId: ctx.requestId, userId: ctx.userId, revision: CONFIG.revision, repeats,
      })) return true;
      if (!this.tg.enabled) return false;
      const text = [
        `<b>Ошибка сервера</b> · ${esc(CONFIG.appName)}`,
        ctx.where ? `<code>${esc(ctx.where)}</code>` : '',
        `${esc(e.name)}: ${esc(e.message).slice(0, 600)}`,
        stack ? `<pre>${esc(stack)}</pre>` : '',
        [ctx.requestId && `запрос ${esc(ctx.requestId)}`, ctx.userId && `пользователь #${ctx.userId}`, `версия ${esc(CONFIG.revision)}`]
          .filter(Boolean).join(', '),
        repeats ? `Перед этим такая же ошибка повторилась ещё ${repeats} раз.` : '',
      ].filter(Boolean).join('\n');
      if (CONFIG.alertChatId) return !!(await this.tg.send(CONFIG.alertChatId, text));
      return (await this.notify.notifyOwners(text)) > 0;
    } catch (err: any) {
      this.log.warn(`оповещение не ушло: ${err?.message || err}`);
      return false;
    }
  }
}
