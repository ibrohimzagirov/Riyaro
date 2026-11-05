// Тонкий клиент Telegram Bot API для уведомлений и бота проекта. Без токена (BOT_TOKEN / AUTH_BOT_TOKEN) — молчит.
//   await tg.send(user.tgId, `Новая заявка: <b>${esc(name)}</b>`, { buttons: [[{ text: 'Открыть', url }]] });
import { Injectable, Logger } from '@nestjs/common';
import { CONFIG } from '../config.js';

export type TgButton = { text: string; url: string };

export class TelegramError extends Error {
  constructor(readonly code: number, readonly description: string) { super(`Telegram ${code}: ${description}`); }
}

// Текст для parse_mode HTML: всё, что пришло от людей, — только через esc().
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

@Injectable()
export class TelegramService {
  private log = new Logger('Telegram');
  private warned = false;

  get enabled() { return !!CONFIG.botToken; }

  // Вызов метода Bot API. Лимит Telegram (429) с коротким retry_after — ждём и повторяем один раз.
  async call<T = any>(method: string, params: Record<string, unknown> = {}, timeoutMs = 10000): Promise<T | null> {
    if (!this.enabled) {
      if (!this.warned) { this.warned = true; this.log.warn('Нет BOT_TOKEN — сообщения в Telegram не отправляются'); }
      return null;
    }
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(`https://api.telegram.org/bot${CONFIG.botToken}/${method}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(timeoutMs),
      });
      const j: any = await r.json().catch(() => ({ ok: false, error_code: r.status, description: r.statusText }));
      if (j.ok) return j.result as T;
      const wait = Number(j.parameters?.retry_after);
      if (j.error_code === 429 && attempt === 0 && wait <= 30) { await sleep(wait * 1000); continue; }
      throw new TelegramError(Number(j.error_code) || r.status, String(j.description || 'ошибка'));
    }
  }

  // Сообщение не должно ломать основную операцию: ошибку пишем в журнал и возвращаем null.
  async send(chatId: string | number, text: string, opts: { buttons?: TgButton[][]; silent?: boolean } = {}) {
    try {
      return await this.call('sendMessage', {
        chat_id: chatId, text: text.slice(0, 4096), parse_mode: 'HTML', link_preview_options: { is_disabled: true },
        disable_notification: !!opts.silent,
        ...(opts.buttons?.length ? { reply_markup: { inline_keyboard: opts.buttons } } : {}),
      });
    } catch (e: any) {
      this.log.warn(`send ${chatId}: ${e?.message || e}`);
      return null;
    }
  }
}
