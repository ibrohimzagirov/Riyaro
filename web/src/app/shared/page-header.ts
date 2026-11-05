import { Component, input } from '@angular/core';

// Шапка экрана: заголовок шрифтом бренда, подзаголовок и место под кнопки действий справа.
// <app-page-header [title]="t('x.title')" [lead]="t('x.lead')"><button tuiButton size="s">…</button></app-page-header>
@Component({
  selector: 'app-page-header',
  template: `
    <div class="txt">
      <h1>{{ title() }}</h1>
      @if (lead()) { <p class="muted">{{ lead() }}</p> }
    </div>
    <div class="act"><ng-content /></div>
  `,
  styles: [`
    :host { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .txt { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 62ch; }
    h1 { font-size: var(--fs-30); }
    p { font-size: var(--fs-15); line-height: 1.5; }
    .act { display: flex; gap: 8px; flex-wrap: wrap; }
    .act:empty { display: none; }
    @media (max-width: 599px) { h1 { font-size: var(--fs-26); } }
  `],
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly lead = input('');
}
