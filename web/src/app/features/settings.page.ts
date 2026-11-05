import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';
import { Api } from '../core/api';
import { AuthService } from '../core/auth';
import { Ui } from '../core/ui';
import { I18n } from '../core/i18n';
import { ModePref, Theme } from '../core/theme';
import { LangSwitch } from '../shared/lang-switch';
import { PageHeader } from '../shared/page-header';

const MODES: { key: ModePref; label: 'st.light' | 'st.dark' | 'st.system'; icon: string }[] = [
  { key: 'light', label: 'st.light', icon: '@tui.sun' },
  { key: 'dark', label: 'st.dark', icon: '@tui.moon' },
  { key: 'system', label: 'st.system', icon: '@tui.monitor' },
];

// Настройки: профиль из Telegram, тема (светлая / тёмная / как в системе), язык, выход.
@Component({
  selector: 'app-settings',
  imports: [FormsModule, TuiButton, TuiIcon, TuiSegmented, LangSwitch, PageHeader],
  template: `
    <section class="page">
      <app-page-header [title]="t('st.title')" [lead]="t('st.lead')" />

      <article class="glass-card box">
        <h2>{{ t('st.profile') }}</h2>
        <div class="who">
          @if (auth.me()?.photoUrl; as src) { <img class="av" [src]="src" alt="" width="56" height="56" /> }
          @else { <span class="av" aria-hidden="true">{{ auth.initials() }}</span> }
          <div>
            <b>{{ auth.displayName() || '—' }}</b>
            <dl>
              <div><dt>{{ t('st.role') }}</dt><dd>{{ t(auth.isOwner() ? 'me.owner' : 'me.member') }}</dd></div>
              @if (auth.me()?.username || auth.me()?.tgId) {
                <div><dt>{{ t('st.tg') }}</dt><dd dir="ltr">{{ auth.me()?.username ? '@' + auth.me()?.username : auth.me()?.tgId }}</dd></div>
              }
            </dl>
          </div>
        </div>
      </article>

      <article class="glass-card box">
        <h2>{{ t('st.look') }}</h2>
        <div class="row">
          <span>{{ t('st.theme') }}</span>
          <tui-segmented size="s" [activeItemIndex]="modeIndex()" (activeItemIndexChange)="theme.set(modes[$event].key)">
            @for (m of modes; track m.key) { <button type="button"><tui-icon [icon]="m.icon" />{{ t(m.label) }}</button> }
          </tui-segmented>
        </div>
        <div class="row">
          <span>{{ t('st.lang') }}</span>
          <app-lang-switch class="lang" />
        </div>
      </article>

      <form class="glass-card box" (ngSubmit)="sendFeedback()">
        <h2>{{ t('st.feedback') }}</h2>
        <p class="muted hint">{{ t('st.feedbackHint') }}</p>
        <textarea class="g-area" name="fb" rows="3" [(ngModel)]="feedback" [placeholder]="t('st.feedbackPh')" [attr.aria-label]="t('st.feedback')"></textarea>
        <div class="row end">
          <button tuiButton size="s" type="submit" [disabled]="sending() || feedback.trim().length < 3">{{ t('st.feedbackSend') }}</button>
        </div>
      </form>

      <article class="glass-card box">
        <h2>{{ t('st.session') }}</h2>
        <div class="row">
          <span class="muted">{{ t('st.logoutHint') }}</span>
          <button tuiButton size="s" appearance="secondary-destructive" type="button" (click)="logout()">
            <tui-icon icon="@tui.log-out" class="flip-rtl" />{{ t('logout') }}
          </button>
        </div>
      </article>
    </section>
  `,
  styles: [`
    .page { position: relative; z-index: 1; max-width: 720px; margin: 0 auto; padding: 32px 24px 40px; display: flex; flex-direction: column; gap: 16px; }
    app-page-header { margin-bottom: 8px; }
    .box { padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; }
    h2 { font-size: var(--fs-15); }
    .who { display: flex; align-items: center; gap: 14px; }
    .av { flex: none; width: 56px; height: 56px; border-radius: 50%; object-fit: cover; display: grid; place-items: center;
      font-size: var(--fs-18); font-weight: 650; color: var(--accent-ink); background: color-mix(in srgb, var(--accent) 16%, transparent); }
    .who b { font-size: var(--fs-17); font-weight: 650; }
    dl { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: var(--fs-13); }
    dl div { display: flex; gap: 6px; }
    dt { color: var(--faint-c); }
    dd { margin: 0; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; font-size: var(--fs-14); }
    tui-segmented button { gap: 6px; font-size: var(--fs-13); }
    tui-segmented tui-icon { font-size: 15px; }
    .lang { width: 200px; }
    .hint { font-size: var(--fs-13); margin-top: -6px; }
    .row.end { justify-content: flex-end; }
    @media (max-width: 599px) {
      .page { padding: 20px 16px 32px; }
      .row { flex-direction: column; align-items: stretch; }
      tui-segmented, .lang { width: 100%; }
    }
  `],
})
export class SettingsPage {
  protected auth = inject(AuthService);
  protected theme = inject(Theme);
  private router = inject(Router);
  protected t = inject(I18n).t;
  protected modes = MODES;
  protected modeIndex = () => MODES.findIndex((m) => m.key === this.theme.pref());

  private api = inject(Api);
  private ui = inject(Ui);
  protected feedback = '';
  protected sending = signal(false);

  logout() { this.auth.logout(); this.router.navigateByUrl('/login'); }

  async sendFeedback() {
    this.sending.set(true);
    try {
      await this.api.post('/api/feedback', { text: this.feedback.trim(), page: location.pathname });
      this.feedback = '';
      this.ui.ok(this.t('st.feedbackThanks'));
    } catch (e) { this.ui.error(e); } finally { this.sending.set(false); }
  }
}
