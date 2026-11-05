import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton, TuiCheckbox, TuiIcon, TuiInput, TuiLabel, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import { TuiBadge, TuiChip, TuiSkeleton, TuiSwitch } from '@taiga-ui/kit';
import { I18n, I18nKey } from '../core/i18n';
import { Ui } from '../core/ui';
import { EmptyState } from '../shared/empty-state';
import { PageHeader } from '../shared/page-header';

const SWATCHES: { v: string; label: I18nKey }[] = [
  { v: '--accent', label: 'kit.accent' }, { v: '--bg', label: 'kit.bg' }, { v: '--panel', label: 'kit.panel' },
  { v: '--panel-2', label: 'kit.panel2' }, { v: '--text', label: 'kit.text' }, { v: '--muted-c', label: 'kit.muted' },
  { v: '--good', label: 'kit.good' }, { v: '--mid', label: 'kit.mid' }, { v: '--low', label: 'kit.low' },
];

// Витрина бренда: все детали интерфейса в цветах, шрифтах и форме проекта. Смотреть после смены бренда
// (обе темы, телефон) и собирать новые экраны из этих же деталей. Видна владельцу в разделе «Разработка».
@Component({
  selector: 'app-kit',
  imports: [FormsModule, TuiButton, TuiCheckbox, TuiIcon, TuiInput, TuiLabel, TuiNotification, TuiTextfield,
    TuiBadge, TuiChip, TuiSkeleton, TuiSwitch, EmptyState, PageHeader],
  template: `
    <section class="page">
      <app-page-header [title]="t('kit.title')" [lead]="t('kit.lead')">
        <span class="brand-id"><span class="faint">{{ t('kit.brand') }}</span> <code dir="ltr">{{ brand }}</code></span>
      </app-page-header>
      <p class="faint hint" dir="ltr">{{ t('kit.change') }}</p>

      <div class="grid">
        <article class="glass-card box wide">
          <h2>{{ t('kit.palette') }}</h2>
          <ul class="swatches">
            @for (s of swatches; track s.v) {
              <li><span class="chip-c" [style.background]="'var(' + s.v + ')'"></span><span>{{ t(s.label) }}</span></li>
            }
          </ul>
        </article>

        <article class="glass-card box wide">
          <h2>{{ t('kit.type') }}</h2>
          <div class="type">
            <h1>{{ t('kit.h1') }}</h1>
            <h2 class="h2">{{ t('kit.h2') }}</h2>
            <h3>{{ t('kit.h3') }}</h3>
            <p>{{ t('kit.body') }}</p>
            <p class="muted small">{{ t('kit.muted') }}, 13 px</p>
          </div>
        </article>

        <article class="glass-card box">
          <h2>{{ t('kit.buttons') }}</h2>
          <div class="btns">
            <button tuiButton size="m" type="button">{{ t('kit.primary') }}</button>
            <button tuiButton size="m" appearance="secondary" type="button">{{ t('kit.secondary') }}</button>
          </div>
          <div class="btns">
            <button tuiButton size="s" type="button"><tui-icon icon="@tui.plus" />{{ t('kit.add') }}</button>
            <button tuiButton size="s" appearance="flat" type="button">{{ t('kit.flat') }}<tui-icon icon="@tui.chevron-right" class="flip-rtl" /></button>
            <button tuiButton size="s" appearance="secondary-destructive" type="button">{{ t('kit.danger') }}</button>
            <button class="icon-btn" type="button" [title]="t('kit.flat')"><tui-icon icon="@tui.ellipsis" /></button>
          </div>
          <div class="btns">
            <button tuiButton size="s" appearance="secondary" type="button" (click)="ask()">{{ t('kit.confirm') }}</button>
            <button tuiButton size="s" appearance="secondary" type="button" (click)="ui.ok()">{{ t('kit.toast') }}</button>
            <button tuiButton size="s" appearance="secondary" type="button" (click)="ui.error(null)">{{ t('kit.toastErr') }}</button>
          </div>
        </article>

        <article class="glass-card box">
          <h2>{{ t('kit.fields') }}</h2>
          <tui-textfield><label tuiLabel>{{ t('kit.name') }}</label><input tuiInput name="name" [(ngModel)]="name" /></tui-textfield>
          <textarea class="g-area" rows="2" [placeholder]="t('kit.notePh')" [attr.aria-label]="t('kit.note')"></textarea>
          <label class="opt"><input tuiCheckbox type="checkbox" [(ngModel)]="remind" />{{ t('kit.check') }}</label>
          <label class="opt"><input tuiSwitch type="checkbox" [(ngModel)]="notify" />{{ t('kit.switch') }}</label>
        </article>

        <article class="glass-card box">
          <h2>{{ t('kit.marks') }}</h2>
          <div class="marks">
            <span tuiBadge appearance="accent">{{ t('kit.new') }}</span>
            <span tuiBadge appearance="positive">{{ t('kit.paid') }}</span>
            <span tuiBadge appearance="warning">{{ t('kit.wait') }}</span>
            <span tuiBadge appearance="negative">{{ t('kit.late') }}</span>
          </div>
          <div class="marks">
            <span tuiChip size="s">{{ t('kit.wait') }}</span>
            <span tuiChip size="s" appearance="accent">{{ t('kit.new') }}</span>
          </div>
          <div tuiNotification size="s" appearance="info">{{ t('kit.notice') }}</div>
        </article>

        <article class="glass-card box">
          <h2>{{ t('kit.list') }}</h2>
          <ul class="list">
            <li><span class="av">АС</span><div><b>{{ t('kit.row1') }}</b><small>{{ t('kit.row1s') }}</small></div><span tuiBadge appearance="accent" size="s">{{ t('kit.new') }}</span></li>
            <li><span class="av">ТГ</span><div><b>{{ t('kit.row2') }}</b><small>{{ t('kit.row2s') }}</small></div><span tuiBadge appearance="warning" size="s">{{ t('kit.wait') }}</span></li>
            <li [attr.aria-label]="t('kit.loading')"><span class="av" [tuiSkeleton]="true"></span><div><b [tuiSkeleton]="true">{{ t('kit.row1') }}</b><small [tuiSkeleton]="true">{{ t('kit.row2s') }}</small></div></li>
          </ul>
        </article>

        <article class="glass-card box">
          <h2>{{ t('kit.empty') }}</h2>
          <app-empty-state icon="@tui.calendar" [title]="t('kit.emptyTitle')" [text]="t('kit.emptyText')">
            <button tuiButton size="s" type="button"><tui-icon icon="@tui.plus" />{{ t('kit.add') }}</button>
          </app-empty-state>
        </article>
      </div>
    </section>
  `,
  styles: [`
    .page { position: relative; z-index: 1; max-width: 1080px; margin: 0 auto; padding: 32px 24px 48px; display: flex; flex-direction: column; gap: 12px; }
    .brand-id { font-size: var(--fs-13); }
    .brand-id code { font-size: var(--fs-13); color: var(--accent-ink); }
    .hint { font-size: var(--fs-12); margin-bottom: 8px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .box { padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
    .wide { grid-column: 1 / -1; }
    .box > h2 { font-size: var(--fs-13); font-family: var(--font-text); font-weight: 650; letter-spacing: 0; color: var(--muted-c); }
    .swatches { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 12px; }
    .swatches li { display: flex; flex-direction: column; gap: 6px; font-size: var(--fs-12); color: var(--muted-c); }
    .chip-c { height: 44px; border-radius: var(--radius-md); border: 1px solid var(--hairline); }
    .type { display: flex; flex-direction: column; gap: 10px; }
    .type h1 { font-size: var(--fs-38); }
    .type .h2 { font-size: var(--fs-23); }
    .type h3 { font-size: var(--fs-17); }
    .type p { max-width: 64ch; font-size: var(--fs-15); line-height: 1.55; }
    .small { font-size: var(--fs-13) !important; }
    .btns, .marks { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .opt { display: flex; align-items: center; gap: 10px; font-size: var(--fs-14); cursor: pointer; }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    .list li { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--hairline); }
    .list li:first-child { border-top: 0; padding-top: 0; }
    .list div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .list b { font-size: var(--fs-14); font-weight: 600; }
    .list small { font-size: var(--fs-12); color: var(--muted-c); }
    .av { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-size: var(--fs-12); font-weight: 650;
      color: var(--accent-ink); background: color-mix(in srgb, var(--accent) 16%, transparent); }
    app-empty-state { padding: 12px 0 4px; }
    @media (max-width: 799px) { .grid { grid-template-columns: 1fr; } .page { padding: 20px 16px 32px; } .type h1 { font-size: var(--fs-30); } }
  `],
})
export class KitPage {
  protected t = inject(I18n).t;
  protected ui = inject(Ui);
  protected swatches = SWATCHES;
  protected brand = getComputedStyle(document.documentElement).getPropertyValue('--brand-id').replace(/['"\s]/g, '') || '—';
  protected name = '';
  protected remind = true;
  protected notify = false;

  async ask() {
    if (await this.ui.confirm({ title: this.t('kit.confirmQ'), text: this.t('kit.confirmWhy'), yes: this.t('kit.danger'), danger: true })) this.ui.ok();
  }
}
