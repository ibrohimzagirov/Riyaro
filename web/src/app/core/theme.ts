import { Injectable, computed, effect, signal } from '@angular/core';

export type Mode = 'light' | 'dark';
export type ModePref = Mode | 'system';

// Тема: выбор пользователя (светлая, тёмная или как в системе). Тёмная — первого класса (канон funnel-saas).
@Injectable({ providedIn: 'root' })
export class Theme {
  private media = window.matchMedia?.('(prefers-color-scheme: light)');
  private systemLight = signal(!!this.media?.matches);
  readonly pref = signal<ModePref>(this.initial());
  readonly mode = computed<Mode>(() => {
    const p = this.pref();
    return p === 'system' ? (this.systemLight() ? 'light' : 'dark') : p;
  });

  constructor() {
    this.media?.addEventListener?.('change', (e) => this.systemLight.set(e.matches));
    effect(() => {
      this.mode();
      // Цвет панели браузера — фон бренда после перерисовки темы, без hex в коде.
      requestAnimationFrame(() => {
        const root = document.querySelector('tui-root');
        const bg = root ? getComputedStyle(root).backgroundColor : '';
        if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
      });
    });
  }

  private initial(): ModePref {
    let saved: string | null = null;
    try { saved = localStorage.getItem('mode'); } catch { /* ignore */ }
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  }

  set(p: ModePref) {
    this.pref.set(p);
    try { localStorage.setItem('mode', p); } catch { /* ignore */ }
  }

  toggle() { this.set(this.mode() === 'dark' ? 'light' : 'dark'); }
}
