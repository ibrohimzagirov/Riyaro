import { CONFIG, configProblems } from '../config.js';
import { addDays, dayRange, startOfDay, today, tzOffsetMinutes } from './time.js';

describe('время в поясе бизнеса', () => {
  it('«сегодня» в Эр-Рияде наступает в 21:00 UTC', () => {
    expect(today(new Date('2026-11-04T20:59:00Z'), 'Asia/Riyadh')).toBe('2026-11-04');
    expect(today(new Date('2026-11-04T21:00:00Z'), 'Asia/Riyadh')).toBe('2026-11-05');
  });

  it('границы дня — моменты UTC, полуинтервал', () => {
    expect(tzOffsetMinutes(new Date('2026-11-04T00:00:00Z'), 'Asia/Riyadh')).toBe(180);
    expect(dayRange('2026-11-05', 1, 'Asia/Riyadh')).toEqual({ from: new Date('2026-11-04T21:00:00Z'), to: new Date('2026-11-05T21:00:00Z') });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('переход на летнее время учитывается (Москва без него, Берлин — с ним)', () => {
    expect(startOfDay('2026-03-29', 'Europe/Berlin')).toEqual(new Date('2026-03-28T23:00:00Z'));
    expect(startOfDay('2026-03-30', 'Europe/Berlin')).toEqual(new Date('2026-03-29T22:00:00Z'));
    expect(startOfDay('2026-03-30', 'Europe/Moscow')).toEqual(new Date('2026-03-29T21:00:00Z'));
  });
});

describe('configProblems', () => {
  const base = { ...CONFIG };
  it('локально с настройками из .env.example — без замечаний', () => {
    expect(configProblems({ ...base, production: false, port: 3077, databaseUrl: 'postgres://localhost/x', ownerTgIds: [], alertChatId: '', businessTz: 'Asia/Riyadh', authBotToken: '' })).toEqual([]);
  });
  it('в проде ловит слабый ключ, http, пустых владельцев, кривой пояс и чат', () => {
    const p = configProblems({ ...base, production: true, jwtSecret: 'change-me', publicUrl: 'http://x.dev', ownerTgIds: [], businessTz: 'Mars/Base', alertChatId: '@chat', authBotToken: '' });
    expect(p.map((x) => x.split(':')[0])).toEqual(['JWT_SECRET', 'PUBLIC_URL', 'OWNER_TG_IDS', 'ALERT_CHAT_ID', 'BUSINESS_TZ']);
  });
});
