import { ApplicationConfig, provideBrowserGlobalErrorListeners, signal } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { NG_EVENT_PLUGINS } from '@taiga-ui/event-plugins';
import { provideTaiga, tuiTextfieldOptionsProvider } from '@taiga-ui/core';
import { tuiLanguageSwitcher } from '@taiga-ui/i18n';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideTaiga(),
    // Канон funnel-saas: поля размера m, без крестика очистки в каждом поле.
    tuiTextfieldOptionsProvider({ size: signal('m'), cleaner: signal(false) }),
    // Язык компонентов Taiga (календарь, «Ничего не найдено»…) переключает I18n.
    tuiLanguageSwitcher(async (language) => {
      switch (language) {
        case 'arabic': return import('@taiga-ui/i18n/languages/arabic');
        case 'english': return import('@taiga-ui/i18n/languages/english');
        default: return import('@taiga-ui/i18n/languages/russian');
      }
    }),
    NG_EVENT_PLUGINS,
  ],
};
