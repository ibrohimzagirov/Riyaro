import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { TuiIcon, TuiRoot } from '@taiga-ui/core';
import { AuthService } from './core/auth';
import { I18n } from './core/i18n';
import { Theme } from './core/theme';

// Каркас: стеклянная боковая панель на десктопе, нижняя панель на телефоне. Новый раздел —
// маршрут в app.routes.ts + пункт в обеих навигациях ниже (на телефоне — не больше пяти).
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TuiRoot, TuiIcon],
  template: `
    <tui-root [attr.tuiTheme]="theme.mode()">
      @if (shell()) {
        <div class="layout">
          <aside class="side glass-nav edge-end">
            <a class="brand" routerLink="/home">
              <img src="icon.svg" alt="" width="24" height="24" />
              <span>{{ t('brand') }}</span>
            </a>
            <nav class="group">
              <h2>{{ t('nav.main') }}</h2>
              <a class="item" routerLink="/home" routerLinkActive="on"><tui-icon icon="@tui.house" /><span class="label">{{ t('nav.home') }}</span></a>
            </nav>
            @if (auth.isOwner()) {
              <nav class="group">
                <h2>{{ t('nav.admin') }}</h2>
                <a class="item" routerLink="/team" routerLinkActive="on"><tui-icon icon="@tui.users" /><span class="label">{{ t('nav.team') }}</span></a>
                <a class="item" routerLink="/audit" routerLinkActive="on"><tui-icon icon="@tui.history" /><span class="label">{{ t('nav.audit') }}</span></a>
              </nav>
              <nav class="group">
                <h2>{{ t('nav.dev') }}</h2>
                <a class="item" routerLink="/kit" routerLinkActive="on"><tui-icon icon="@tui.palette" /><span class="label">{{ t('nav.kit') }}</span></a>
              </nav>
            }
            <footer class="me">
              <div class="who">
                <a class="person" routerLink="/settings" routerLinkActive="on" [title]="t('nav.settings')">
                  @if (auth.me()?.photoUrl; as src) { <img class="av" [src]="src" alt="" width="30" height="30" /> }
                  @else { <span class="av" aria-hidden="true">{{ auth.initials() }}</span> }
                  <div><b>{{ auth.displayName() || '—' }}</b><small>{{ t(auth.isOwner() ? 'me.owner' : 'me.member') }}</small></div>
                </a>
                <button class="icon-btn ghost" type="button" (click)="theme.toggle()" [title]="t(theme.mode() === 'dark' ? 'theme.light' : 'theme.dark')">
                  <tui-icon [icon]="theme.mode() === 'dark' ? '@tui.sun' : '@tui.moon'" />
                </button>
                <a class="icon-btn ghost" routerLink="/settings" [title]="t('nav.settings')"><tui-icon icon="@tui.settings" /></a>
              </div>
            </footer>
          </aside>

          <main class="main"><router-outlet /></main>

          <nav class="tabbar glass-nav" [style.--tabs]="auth.isOwner() ? 5 : 2">
            <a routerLink="/home" routerLinkActive="on"><tui-icon icon="@tui.house" /><span>{{ t('nav.home') }}</span></a>
            @if (auth.isOwner()) {
              <a routerLink="/team" routerLinkActive="on"><tui-icon icon="@tui.users" /><span>{{ t('nav.team') }}</span></a>
              <a routerLink="/audit" routerLinkActive="on"><tui-icon icon="@tui.history" /><span>{{ t('nav.audit') }}</span></a>
              <a routerLink="/kit" routerLinkActive="on"><tui-icon icon="@tui.palette" /><span>{{ t('nav.kit') }}</span></a>
            }
            <a routerLink="/settings" routerLinkActive="on"><tui-icon icon="@tui.settings" /><span>{{ t('nav.settings') }}</span></a>
          </nav>
        </div>
      } @else {
        <router-outlet />
      }
    </tui-root>
  `,
  styles: [`
    :host { display: block; }
    .layout { position: relative; z-index: 1; display: grid; grid-template-columns: 236px minmax(0, 1fr); height: 100vh; height: 100dvh; }
    .side { display: flex; flex-direction: column; gap: 18px; padding: 14px 10px 12px; min-height: 0; overflow-y: auto; border-inline-end: 1px solid var(--hairline); }
    .brand { display: flex; align-items: center; gap: 9px; padding: 4px 8px; text-decoration: none; font-family: var(--font-display); font-size: var(--fs-15); font-weight: var(--brand-display-weight); letter-spacing: var(--brand-display-tracking); }
    .brand img { border-radius: 7px; box-shadow: var(--shadow-card); }
    .group { display: flex; flex-direction: column; gap: 1px; }
    .group h2 { font-size: var(--fs-11); font-weight: 650; color: var(--faint-c); padding: 0 10px 5px; letter-spacing: .01em; }
    .item { display: flex; align-items: center; gap: 9px; height: 30px; padding: 0 10px; border-radius: var(--radius-s);
      text-decoration: none; color: var(--text); font-size: var(--fs-13); font-weight: 500; transition: background var(--ease), color var(--ease); }
    .item:hover { background: color-mix(in srgb, var(--text) 6%, transparent); }
    .item.on { background: color-mix(in srgb, var(--accent) 20%, transparent); }
    .item.on tui-icon { color: var(--accent-ink); }
    .item tui-icon { font-size: 16px; color: var(--muted-c); }
    .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .me { margin-top: auto; display: flex; flex-direction: column; gap: 10px; padding: 10px 4px 0; border-top: 1px solid var(--hairline); }
    .who { display: flex; align-items: center; gap: 8px; }
    .person { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 4px; margin: -4px; border-radius: var(--radius-s);
      text-decoration: none; transition: background var(--ease); }
    .person:hover, .person.on { background: color-mix(in srgb, var(--text) 6%, transparent); }
    .person > div { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
    .who b { font-size: var(--fs-13); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .who small { font-size: var(--fs-11); color: var(--faint-c); }
    .av { flex: none; width: 30px; height: 30px; border-radius: 50%; object-fit: cover; display: grid; place-items: center; font-size: 11px; font-weight: 650;
      color: var(--accent-ink); background: color-mix(in srgb, var(--accent) 16%, transparent); }
    .main { min-width: 0; min-height: 0; overflow-y: auto; position: relative; }
    .tabbar { display: none; }
    @media (max-width: 899px) {
      .layout { grid-template-columns: 1fr; }
      .side { display: none; }
      .main { padding-bottom: calc(62px + env(safe-area-inset-bottom)); }
      .tabbar { position: fixed; z-index: 40; inset-inline: 0; bottom: 0; display: grid; grid-template-columns: repeat(var(--tabs, 2), 1fr); align-items: center;
        padding: 6px 6px calc(6px + env(safe-area-inset-bottom)); border-top: 1px solid var(--hairline); box-shadow: var(--glass-edge); }
      .tabbar a, .tabbar button { display: flex; flex-direction: column; align-items: center; gap: 2px; text-decoration: none; background: none; border: 0;
        font: inherit; color: var(--muted-c); font-size: 10.5px; font-weight: 600; padding: 4px 0; cursor: pointer; }
      .tabbar tui-icon { font-size: 21px; }
      .tabbar a.on { color: var(--accent-ink); }
    }
  `],
})
export class App {
  protected auth = inject(AuthService);
  protected theme = inject(Theme);
  private i18n = inject(I18n);
  private router = inject(Router);
  protected t = this.i18n.t;
  // Страница без каркаса — data: { bare: true } у маршрута (app.routes.ts), а не проверка адреса вручную.
  private bare = signal(true);
  protected shell = computed(() => this.auth.authed() && !this.bare());

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
      let bare = false;
      while (r) { if (r.data['bare']) bare = true; r = r.firstChild; }
      this.bare.set(bare);
    });
    effect(() => { if (this.auth.authed()) this.auth.refresh().catch(() => undefined); });
  }
}
