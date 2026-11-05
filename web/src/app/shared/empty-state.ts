import { Component, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';

// Пустой раздел: иконка, что здесь будет и кнопка первого действия (ng-content). Вместо пустой таблицы.
@Component({
  selector: 'app-empty-state',
  imports: [TuiIcon],
  template: `
    <span class="ic" aria-hidden="true"><tui-icon [icon]="icon()" /></span>
    <h3>{{ title() }}</h3>
    @if (text()) { <p class="muted">{{ text() }}</p> }
    <ng-content />
  `,
  styles: [`
    :host { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 32px 20px; }
    .ic { display: grid; place-items: center; width: 48px; height: 48px; margin-bottom: 4px; border-radius: var(--radius-md);
      color: var(--accent-ink); background: color-mix(in srgb, var(--accent) 14%, transparent); }
    .ic tui-icon { font-size: 22px; }
    h3 { font-size: var(--fs-17); }
    p { max-width: 38ch; font-size: var(--fs-14); line-height: 1.5; margin-bottom: 8px; }
  `],
})
export class EmptyState {
  readonly icon = input('@tui.inbox');
  readonly title = input.required<string>();
  readonly text = input('');
}
