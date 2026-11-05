import { AfterViewInit, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TuiButton, TuiInput, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { AuthService, errText } from '../core/auth';
import { I18n } from '../core/i18n';
import { LangSwitch } from '../shared/lang-switch';

// Три пути входа: Telegram-виджет (redirect-режим), одноразовая ссылка с сервера (?magic=…),
// dev-вход (только локально, ALLOW_DEV_LOGIN=1).
@Component({
  selector: 'app-login',
  imports: [FormsModule, TuiButton, TuiInput, TuiTextfield, TuiLabel, LangSwitch],
  template: `
    <div class="wrap">
      <div class="card glass-card">
        <img src="icon.svg" alt="" class="logo" width="56" height="56" />
        <h1>{{ t('brand') }}</h1>
        <p class="muted">{{ t('lg.tagline') }}</p>
        <div #widget class="tg"></div>
        @if (!loading() && !bot()) { <p class="faint small">{{ t('lg.noBot') }}</p> }
        @if (dev()) {
          <form class="dev" (ngSubmit)="devLogin()">
            <tui-textfield tuiTextfieldSize="s"><label tuiLabel>Telegram ID</label><input tuiInput name="tg" dir="ltr" [(ngModel)]="devTgId" /></tui-textfield>
            <button tuiButton size="s" appearance="secondary" type="submit">{{ t('lg.dev') }}</button>
          </form>
        }
        @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
        <app-lang-switch class="lang" />
      </div>
    </div>
  `,
  styles: [`
    .wrap { position: relative; z-index: 1; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 16px; }
    .card { width: 100%; max-width: 400px; padding: 36px 28px 22px; text-align: center; display: flex; flex-direction: column; gap: 12px; align-items: center; }
    .logo { border-radius: 14px; box-shadow: var(--glass-edge), var(--shadow-pop); }
    h1 { font-size: var(--fs-26); letter-spacing: -.02em; }
    p { line-height: 1.5; }
    .small { font-size: var(--fs-12); }
    .tg { min-height: 44px; display: flex; justify-content: center; margin-top: 6px; }
    .tg:empty { min-height: 0; }
    .dev { display: flex; gap: 8px; width: 100%; align-items: center; }
    .lang { width: 180px; margin-top: 10px; }
  `],
})
export class LoginPage implements AfterViewInit {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private router = inject(Router);
  private i18n = inject(I18n);
  protected t = this.i18n.t;
  private widget = viewChild<ElementRef<HTMLDivElement>>('widget');
  loading = signal(true);
  bot = signal('');
  dev = signal(false);
  error = signal('');
  devTgId = '1';

  async ngAfterViewInit() {
    const magic = new URLSearchParams(location.search).get('magic');
    const hash = new URLSearchParams(location.hash.slice(1));
    if (magic || hash.size) history.replaceState(null, '', '/login');
    if (magic) await this.done(() => this.auth.loginMagic(magic));
    else if (hash.get('tg_token')) await this.done(() => this.auth.loginToken(hash.get('tg_token')!));
    else if (hash.get('tg_error')) this.error.set(hash.get('tg_error')!);
    if (this.auth.authed()) { this.router.navigateByUrl('/home'); return; }
    try {
      const cfg = await firstValueFrom(this.http.get<{ authBotUsername: string; devLoginEnabled: boolean }>('/api/config'));
      this.bot.set(cfg.authBotUsername); this.dev.set(cfg.devLoginEnabled);
      if (cfg.authBotUsername) this.mountWidget(cfg.authBotUsername);
    } catch (e) {
      this.error.set(errText(e, this.t('lg.server')));
    } finally { this.loading.set(false); }
  }

  // Redirect-режим: Telegram сам ведёт на /api/auth/telegram-redirect, сервер проверяет подпись и
  // возвращает на /login#tg_token=… (надёжнее колбэка из iframe — урок funnel-saas).
  private mountWidget(username: string) {
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-widget.js?22';
    s.async = true;
    s.setAttribute('data-telegram-login', username);
    s.setAttribute('data-size', 'large');
    s.setAttribute('data-radius', '12');
    s.setAttribute('data-auth-url', `${location.origin}/api/auth/telegram-redirect`);
    s.setAttribute('data-request-access', 'write');
    this.widget()?.nativeElement.appendChild(s);
  }

  devLogin() { this.done(() => this.auth.loginDev(this.devTgId)); }

  private async done(fn: () => Promise<void>) {
    this.error.set('');
    try { await fn(); this.router.navigateByUrl('/home'); } catch (e) { this.error.set(errText(e, this.t('lg.failed'))); }
  }
}
