import { Component, inject } from '@angular/core';
import { TuiSegmented } from '@taiga-ui/kit';
import { I18n, LANGS } from '../core/i18n';

// RU · AR · EN — сегменты Taiga, выбор сохраняется и сразу зеркалит раскладку для арабского.
@Component({
  selector: 'app-lang-switch',
  imports: [TuiSegmented],
  template: `
    <tui-segmented size="s" [activeItemIndex]="index()" (activeItemIndexChange)="set($event)" [attr.aria-label]="i18n.t('lang')">
      @for (l of langs; track l.key) { <button type="button" [attr.lang]="l.key" [title]="l.label">{{ l.short }}</button> }
    </tui-segmented>
  `,
  styles: [`:host { display: block; } tui-segmented { width: 100%; } button { flex: 1; font-weight: 600; font-size: 12px; }`],
})
export class LangSwitch {
  protected i18n = inject(I18n);
  protected langs = LANGS;
  index = () => LANGS.findIndex((l) => l.key === this.i18n.lang());
  set(i: number) { this.i18n.lang.set(LANGS[i].key); }
}
