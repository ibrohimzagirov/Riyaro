import { Component, computed, inject, resource } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { TuiIcon, TuiLink } from '@taiga-ui/core';
import { AuthService } from '../core/auth';
import { I18n } from '../core/i18n';
import { PageHeader } from '../shared/page-header';

type Health = { ok: boolean; db?: boolean; revision?: string };

// Стартовый экран нового проекта: приветствие и живое состояние API/БД. Замените своим.
@Component({
  selector: 'app-home',
  imports: [RouterLink, TuiIcon, TuiLink, PageHeader],
  template: `
    <section class="page">
      <app-page-header [title]="t('home.hello', { name: auth.displayName() })" [lead]="t('home.lead')" />

      <div class="grid">
        <article class="glass-card box">
          <h2>{{ t('home.status') }}</h2>
          <ul class="rows">
            <li><span>{{ t('home.api') }}</span><b [class]="api() ? 'ok' : 'bad'">{{ t(api() ? 'home.ok' : 'home.down') }}</b></li>
            <li><span>{{ t('home.db') }}</span><b [class]="db() ? 'ok' : 'bad'">{{ t(db() ? 'home.ok' : 'home.down') }}</b></li>
            <li><span>{{ t('home.revision') }}</span><code dir="ltr">{{ health.value()?.revision || '—' }}</code></li>
          </ul>
        </article>

        <article class="glass-card box">
          <h2>{{ t('home.next') }}</h2>
          <ol class="steps">
            <li><tui-icon icon="@tui.palette" /><span>{{ t('home.step0') }}
              @if (auth.isOwner()) { <a tuiLink routerLink="/kit">{{ t('nav.kit') }}</a> }</span></li>
            <li><tui-icon icon="@tui.file-text" />{{ t('home.step1') }}</li>
            <li><tui-icon icon="@tui.database" />{{ t('home.step2') }}</li>
            <li><tui-icon icon="@tui.rocket" />{{ t('home.step3') }}</li>
          </ol>
        </article>
      </div>
    </section>
  `,
  styles: [`
    .page { position: relative; z-index: 1; max-width: 960px; margin: 0 auto; padding: 32px 24px; display: flex; flex-direction: column; gap: 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
    .box { padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; }
    h2 { font-size: var(--fs-15); font-family: var(--font-text); letter-spacing: 0; }
    .rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; font-size: var(--fs-14); }
    .rows li { display: flex; justify-content: space-between; gap: 12px; }
    .ok { color: var(--good); } .bad { color: var(--low); }
    code { font-size: var(--fs-12); color: var(--muted-c); }
    .steps { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; font-size: var(--fs-14); }
    .steps li { display: flex; gap: 10px; align-items: flex-start; line-height: 1.45; }
    .steps tui-icon { flex: none; font-size: 18px; color: var(--accent-ink); margin-top: 1px; }
    .steps a { margin-inline-start: 4px; }
    @media (max-width: 599px) { .page { padding: 20px 16px; } }
  `],
})
export class HomePage {
  private http = inject(HttpClient);
  protected auth = inject(AuthService);
  private i18n = inject(I18n);
  protected t = this.i18n.t;
  protected health = resource({ loader: () => firstValueFrom(this.http.get<Health>('/api/health/deep')) });
  protected api = computed(() => !!this.health.value()?.ok);
  protected db = computed(() => !!this.health.value()?.db);
}
