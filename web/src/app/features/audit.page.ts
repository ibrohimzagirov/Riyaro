import { Component, inject, signal } from '@angular/core';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { Api } from '../core/api';
import { I18n, I18nKey } from '../core/i18n';
import { Ui } from '../core/ui';
import { EmptyState } from '../shared/empty-state';
import { PageHeader } from '../shared/page-header';

type Event = {
  id: number; createdAt: string; actorId: number | null; actorName: string | null; action: string;
  targetType: string | null; targetId: string | null; data: Record<string, unknown> | null; requestId: string | null;
};
type Page = { items: Event[]; next: number | null };

// Журнал действий (владельцу): кто, что и когда сделал. Новое действие проекта — ключ au.<действие> в i18n,
// иначе покажется его код (order.paid).
@Component({
  selector: 'app-audit',
  imports: [TuiButton, TuiIcon, EmptyState, PageHeader],
  template: `
    <section class="page">
      <app-page-header [title]="t('au.title')" [lead]="t('au.lead')" />
      <article class="glass-card list">
        @for (e of items(); track e.id) {
          <div class="row">
            <time class="num" [attr.datetime]="e.createdAt">{{ when(e.createdAt) }}</time>
            <div class="what">
              <b>{{ label(e.action) }}</b>
              <small>{{ e.actorName || t('au.system') }}@if (e.targetType) {, {{ e.targetType }} #{{ e.targetId }}}@if (details(e); as d) {, {{ d }}}</small>
            </div>
          </div>
        }
        @if (!loading() && !items().length) { <app-empty-state icon="@tui.history" [title]="t('au.emptyTitle')" [text]="t('au.emptyText')" /> }
      </article>
      @if (next()) {
        <button tuiButton size="s" appearance="secondary" type="button" class="more" [disabled]="loading()" (click)="load()">
          <tui-icon icon="@tui.chevron-down" />{{ t('au.more') }}
        </button>
      }
    </section>
  `,
  styles: [`
    .page { position: relative; z-index: 1; max-width: 860px; margin: 0 auto; padding: 32px 24px 40px; display: flex; flex-direction: column; gap: 16px; }
    app-page-header { margin-bottom: 8px; }
    .list { padding: 6px 20px; }
    .row { display: flex; gap: 16px; padding: 11px 0; border-top: 1px solid var(--hairline); align-items: baseline; }
    .row:first-child { border-top: 0; }
    time { flex: none; width: 112px; font-size: var(--fs-12); color: var(--faint-c); }
    .what { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .what b { font-size: var(--fs-14); font-weight: 600; }
    .what small { font-size: var(--fs-12); color: var(--muted-c); overflow-wrap: anywhere; }
    .more { align-self: center; }
    @media (max-width: 599px) { .page { padding: 20px 16px 32px; } .row { flex-direction: column; gap: 2px; } time { width: auto; } }
  `],
})
export class AuditPage {
  private api = inject(Api);
  private ui = inject(Ui);
  private i18n = inject(I18n);
  protected t = this.i18n.t;
  protected items = signal<Event[]>([]);
  protected next = signal<number | null>(null);
  protected loading = signal(false);

  constructor() { this.load(); }

  async load() {
    this.loading.set(true);
    try {
      const p = await this.api.get<Page>('/api/audit', { before: this.next(), limit: 50 });
      this.items.update((x) => [...x, ...p.items]);
      this.next.set(p.next);
    } catch (e) { this.ui.error(e); } finally { this.loading.set(false); }
  }

  protected label(action: string) {
    const key = `au.${action}` as I18nKey;
    const s = this.t(key);
    return s === key ? action : s;
  }

  protected when(iso: string) {
    return this.i18n.date(iso, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  // { from, to } → «member → owner»; остальное — коротко ключ: значение.
  protected details(e: Event) {
    const d = e.data;
    if (!d) return '';
    if ('from' in d && 'to' in d) return `${d['from']} → ${d['to']}`;
    return Object.entries(d).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ').slice(0, 160);
  }
}
