// Подтверждение и короткие сообщения в стиле приложения (Taiga), а не системные confirm()/alert().
//   if (await ui.confirm({ title: t('x.q'), text: t('x.why'), yes: t('x.do'), danger: true })) …
//   ui.ok(t('x.saved'));  ui.error(e);   // текст ошибки — перевод кода сервера (err.<code>) на языке пользователя
import { Injectable, inject } from '@angular/core';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { TUI_CONFIRM } from '@taiga-ui/kit';
import { firstValueFrom } from 'rxjs';
import { errText } from './auth';
import { I18n } from './i18n';

// TUI_CONFIRM вставляет текст как HTML — экранируем, чтобы имя пользователя не стало разметкой.
export const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// Текст ошибки на языке пользователя: перевод кода сервера (err.<code>), иначе текст сервера, иначе запасной.
// У ошибки сервера (5xx) — номер запроса в скобках: по нему её находят в журнале и в оповещении.
export function errMessage(e: any, i18n: Pick<I18n, 't' | 'has'>, fallback?: string): string {
  if (e?.status === 0) return i18n.t('err.offline');
  const body = e?.error ?? {};
  const key = typeof body.code === 'string' ? `err.${body.code}` : '';
  // Свой текст сервера точнее общего перевода «Не найдено»: общий код — только если сервер ничего не сказал.
  const generic = ['err.validation', 'err.notFound', 'err.conflict', 'err.request', 'err.forbidden'].includes(key);
  let text = key && i18n.has(key) && !(generic && body.message) ? i18n.t(key, body.params) : errText(e, fallback ?? i18n.t('ui.error'));
  if (e?.status >= 500 && typeof body.requestId === 'string' && !text.includes(body.requestId)) text += ` (${body.requestId})`;
  return text;
}

@Injectable({ providedIn: 'root' })
export class Ui {
  private dialogs = inject(TuiDialogService);
  private notes = inject(TuiNotificationService);
  private i18n = inject(I18n);
  private t = this.i18n.t;

  confirm(o: { title: string; text?: string; yes?: string; no?: string; danger?: boolean }): Promise<boolean> {
    return firstValueFrom(this.dialogs.open<boolean>(TUI_CONFIRM, {
      label: o.title,
      size: 's',
      data: {
        content: o.text ? escHtml(o.text) : '',
        yes: o.yes || this.t('ui.yes'),
        no: o.no || this.t('ui.cancel'),
        appearance: o.danger ? 'primary-destructive' : 'primary',
      },
    }), { defaultValue: false });
  }

  ok(text: string = this.t('ui.saved')) {
    this.notes.open(text, { appearance: 'positive', autoClose: 3000 }).subscribe();
  }

  error(e: unknown, fallback?: string) {
    this.notes.open(errMessage(e, this.i18n, fallback), { appearance: 'negative', autoClose: 6000 }).subscribe();
  }
}
