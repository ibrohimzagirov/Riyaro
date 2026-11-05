import { TestBed } from '@angular/core/testing';
import { tuiLanguageSwitcher } from '@taiga-ui/i18n';
import { I18n } from './i18n';

describe('I18n', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [tuiLanguageSwitcher(async () => import('@taiga-ui/i18n/languages/russian'))] });
  });

  it('переводит, подставляет параметры и зеркалит раскладку для арабского', () => {
    const i18n = TestBed.inject(I18n);
    i18n.lang.set('ru');
    TestBed.tick();
    expect(i18n.t('home.hello', { name: 'Ильнур' })).toBe('Здравствуйте, Ильнур!');
    expect(document.documentElement.dir).toBe('ltr');

    i18n.lang.set('ar');
    TestBed.tick();
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(localStorage.getItem('lang')).toBe('ar');
    expect(i18n.t('logout')).toBe('تسجيل الخروج');
  });

  it('без перевода показывает русский текст', () => {
    const i18n = TestBed.inject(I18n);
    i18n.lang.set('en');
    expect(i18n.t('brand')).toBe('Автозапчасти');
  });
});
