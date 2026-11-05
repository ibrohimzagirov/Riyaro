import { errMessage } from './ui';

const dict: Record<string, string> = {
  'err.team.exists': 'Already on the team', 'err.server': 'Server error', 'err.notFound': 'Not found',
  'err.offline': 'Offline', 'ui.error': 'Something went wrong', 'err.order.min': 'Minimum {min}',
};
const i18n = { has: (k: string) => k in dict, t: (k: string, p?: Record<string, unknown>) => (dict[k] ?? k).replace('{min}', String(p?.['min'] ?? '')) } as any;

describe('errMessage', () => {
  it('переводит код сервера с параметрами', () => {
    expect(errMessage({ status: 409, error: { code: 'team.exists', message: 'Этот человек уже в команде' } }, i18n)).toBe('Already on the team');
    expect(errMessage({ status: 400, error: { code: 'order.min', params: { min: 50 }, message: 'x' } }, i18n)).toBe('Minimum 50');
  });
  it('у общего кода предпочитает конкретный текст сервера', () => {
    expect(errMessage({ status: 404, error: { code: 'notFound', message: 'Нет такого заказа' } }, i18n)).toBe('Нет такого заказа');
    expect(errMessage({ status: 404, error: { code: 'notFound' } }, i18n)).toBe('Not found');
  });
  it('5xx — с номером запроса, нет сети — отдельный текст', () => {
    expect(errMessage({ status: 500, error: { code: 'server', requestId: 'a7f3c2e1' } }, i18n)).toBe('Server error (a7f3c2e1)');
    expect(errMessage({ status: 0 }, i18n)).toBe('Offline');
  });
});
