// Связь проекта с crm.nurtech.dev (пульт компании). Проект работает и без неё: нет ключа или CRM недоступна — молчим.
// Проект → CRM: события boot (запуск и версия), alert (ошибка сервера — CRM шлёт её в чат разработки своим ботом),
// feedback (отзыв пользователя). CRM → проект: опрос GET /api/crm/status (crm-status.controller.ts) с тем же ключом.
// Адрес CRM — константа в коде: проект нельзя перенаправить на чужой сервер настройкой. Без перенаправлений, 10 с, 64 КБ.
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { CONFIG } from '../config.js';

export const CRM_URL = 'https://crm.nurtech.dev';
// Только для локальной проверки связки с CRM на этом же Маке: в проде не действует.
const crmUrl = () => (!CONFIG.production && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.CRM_URL_DEV || '') ? process.env.CRM_URL_DEV! : CRM_URL);

export type CrmEventKind = 'boot' | 'alert' | 'feedback' | 'metric';
type Queued = { kind: CrmEventKind; data: Record<string, unknown>; tries: number };

const MAX_QUEUE = 50;
const MAX_BYTES = 64 * 1024;

@Injectable()
export class CrmLinkService implements OnApplicationBootstrap, OnModuleDestroy {
  private log = new Logger('CrmLink');
  private queue: Queued[] = [];
  private timer: NodeJS.Timeout | null = null;
  readonly startedAt = new Date();

  get enabled() { return !!CONFIG.crmLinkToken; }

  onApplicationBootstrap() {
    if (!this.enabled) return;
    void this.send('boot', { revision: CONFIG.revision, startedAt: this.startedAt.toISOString(), app: CONFIG.appName });
  }

  onModuleDestroy() { if (this.timer) clearTimeout(this.timer); }

  // Запрос к CRM с ключом проекта. Бросает при ошибке — для событий есть send() с очередью.
  async request<T = any>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    if (!this.enabled) throw new Error('нет CRM_LINK_TOKEN');
    const r = await fetch(crmUrl() + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { authorization: `Bearer ${CONFIG.crmLinkToken}`, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    if (text.length > MAX_BYTES) throw new Error('ответ CRM больше 64 КБ');
    if (!r.ok) throw new Error(`CRM ${r.status}: ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  // Событие в CRM. true — CRM приняла сейчас. Не дошло — в очередь с повтором (до 50 событий, старые вытесняются);
  // ошибку сервера при этом AlertService отправит в Telegram сам, не дожидаясь CRM.
  async send(kind: CrmEventKind, data: Record<string, unknown>): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      await this.request('POST', '/api/link/events', { kind, data });
      return true;
    } catch (e: any) {
      this.log.warn(`событие ${kind} не дошло до CRM: ${e?.message || e}`);
      if (kind !== 'alert') this.enqueue({ kind, data, tries: 1 });
      return false;
    }
  }

  private enqueue(item: Queued) {
    this.queue.push(item);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
    if (!this.timer) this.schedule(item.tries);
  }

  // Повтор: 30 с, 1, 2, 4… до 10 минут.
  private schedule(tries: number) {
    const ms = Math.min(30_000 * 2 ** (tries - 1), 600_000);
    this.timer = setTimeout(() => void this.flush(), ms);
    this.timer.unref?.();
  }

  async flush() {
    this.timer = null;
    while (this.queue.length) {
      const item = this.queue[0];
      try {
        await this.request('POST', '/api/link/events', { kind: item.kind, data: item.data });
        this.queue.shift();
      } catch {
        item.tries++;
        this.schedule(item.tries);
        return;
      }
    }
  }

  pending() { return this.queue.length; }
}
