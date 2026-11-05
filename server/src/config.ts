// Конфигурация из .env с проверкой обязательных полей.
import 'dotenv/config';

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`❌ Не задана переменная окружения ${name} (см. .env.example)`);
    process.exit(1);
  }
  return v;
}

const list = (v?: string) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

export const CONFIG = {
  appName: 'Автозапчасти',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  port: Number(process.env.PORT || 3000),
  // Публичный адрес — для одноразовых ссылок входа.
  publicUrl: (process.env.PUBLIC_URL || 'http://localhost:3634').replace(/\/$/, ''),
  // Бот для Telegram Login Widget. Домен прописывается боту через /setdomain в BotFather.
  authBotToken: process.env.AUTH_BOT_TOKEN || '',
  authBotUsername: (process.env.AUTH_BOT_USERNAME || '').replace(/^@/, ''),
  // Telegram ID владельцев: входят всегда. Остальных добавляет владелец (или правило проекта).
  ownerTgIds: list(process.env.OWNER_TG_IDS),
  // Вход без Telegram — только локально. В проде принудительно выключен.
  allowDevLogin: process.env.ALLOW_DEV_LOGIN === '1' && process.env.NODE_ENV !== 'production',
  // Бот уведомлений (TelegramService). Пусто — тот же бот, что для входа; нет обоих — уведомления молча выключены.
  botToken: process.env.BOT_TOKEN || process.env.AUTH_BOT_TOKEN || '',
  // Фоновые задачи (@Cron). NO_BACKGROUND=1 — выключить: CLI, тесты, вторая копия приложения.
  background: process.env.NO_BACKGROUND !== '1',
  production: process.env.NODE_ENV === 'production',
  // Часовой пояс бизнеса: «сегодня», «за неделю», время @Cron. В базе всё равно UTC (см. common/time.ts).
  businessTz: process.env.BUSINESS_TZ || 'Asia/Riyadh',
  // Серверные ошибки (5xx) — в Telegram: в чат разработки проекта (ALERT_CHAT_ID), иначе владельцам. ALERTS=0 — выключить.
  alerts: process.env.ALERTS !== '0',
  alertChatId: process.env.ALERT_CHAT_ID || '',
  // Ключ связи с crm.nurtech.dev (ntl_…): выдаёт `nurtech-project link <slug>`. Пусто — связь выключена, проект работает сам.
  crmLinkToken: process.env.CRM_LINK_TOKEN || '',
  // Убрали человека из команды проекта в CRM: disable — отключить вход (продукт по приглашениям, по умолчанию);
  // demote — вернуть в местные участники с ролью member (продукт с открытой регистрацией, как academy).
  crmTeamRemove: (process.env.CRM_TEAM_REMOVE === 'demote' ? 'demote' : 'disable') as 'disable' | 'demote',
  // Коммит, из которого собран образ (Dockerfile ARG REVISION) — виден в /api/health.
  revision: process.env.REVISION || 'dev',
};

export const ROLES = { OWNER: 'owner', MEMBER: 'member' } as const;

// Проверка настроек при запуске: всё, что не так, — списком, и сервер не стартует (main.ts).
// Лучше упасть на выкладке с понятной причиной, чем работать в проде с вводом без Telegram или слабым ключом.
export function configProblems(c: typeof CONFIG): string[] {
  const p: string[] = [];
  if (c.production) {
    if (c.jwtSecret.length < 32 || /change|secret|example/i.test(c.jwtSecret)) p.push('JWT_SECRET: в проде нужен случайный ключ от 32 символов (openssl rand -hex 32)');
    if (!c.publicUrl.startsWith('https://')) p.push(`PUBLIC_URL: в проде нужен https-адрес, сейчас ${c.publicUrl}`);
    if (!c.ownerTgIds.length) p.push('OWNER_TG_IDS: в проде нужен хотя бы один Telegram ID владельца');
  }
  if (!Number.isInteger(c.port) || c.port < 1 || c.port > 65535) p.push(`PORT: число 1–65535, сейчас ${process.env.PORT}`);
  if (!/^postgres(ql)?:\/\//.test(c.databaseUrl)) p.push('DATABASE_URL: строка вида postgres://user:pass@host/db');
  const badOwner = c.ownerTgIds.find((id) => !/^\d{1,20}$/.test(id));
  if (badOwner) p.push(`OWNER_TG_IDS: только числовые Telegram ID через запятую, «${badOwner}» не подходит`);
  if (c.alertChatId && !/^-?\d{5,20}$/.test(c.alertChatId)) p.push('ALERT_CHAT_ID: числовой ID чата (-100…)');
  try { new Intl.DateTimeFormat('en', { timeZone: c.businessTz }); } catch { p.push(`BUSINESS_TZ: неизвестный часовой пояс «${c.businessTz}» (пример: Asia/Riyadh)`); }
  if (c.crmLinkToken && !/^ntl_[0-9a-f]{64}$/.test(c.crmLinkToken)) p.push('CRM_LINK_TOKEN: ключ из `nurtech-project link <slug>` вида ntl_…');
  if (c.authBotToken && !/^\d+:[\w-]{30,}$/.test(c.authBotToken)) p.push('AUTH_BOT_TOKEN: токен из @BotFather вида 123456:ABC…');
  return p;
}
