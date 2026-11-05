import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiButton } from '@taiga-ui/core';
import { I18n } from '../core/i18n';
import { EmptyState } from '../shared/empty-state';

// Неизвестный адрес: честное «нет такой страницы» вместо молчаливого переброса на главную.
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TuiButton, EmptyState],
  template: `
    <section class="page">
      <app-empty-state class="glass-card" icon="@tui.compass" [title]="t('nf.title')" [text]="t('nf.text')">
        <a tuiButton size="m" routerLink="/home">{{ t('nf.home') }}</a>
      </app-empty-state>
    </section>
  `,
  styles: [`.page { position: relative; z-index: 1; min-height: 70vh; display: grid; place-items: center; padding: 24px 16px; }
    app-empty-state { width: 100%; max-width: 440px; padding: 40px 24px; }`],
})
export class NotFoundPage {
  protected t = inject(I18n).t;
}
