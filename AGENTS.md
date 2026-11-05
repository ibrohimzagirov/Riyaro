# AGENTS.md — Автозапчасти

Самодостаточные правила проекта для любого исполнителя. Прочитай их перед работой; для основных правил не требуется
читать пользовательские конфигурации вне репозитория. Отвечай по-русски.

## Что это и канонические адреса

**Автозапчасти** — шаблон продуктов NurTech с сервером, веб-клиентом, авторизацией и правилами эксплуатации.

- Канонический репозиторий: **`NurTechKSA/autoparts`**, private, основная ветка `main`.
- Каноническая CRM: **https://crm.nurtech.dev**.
- `https://autoparts.nurtech.dev` — планируемый домен, а не подтверждённый прод. Наличие домена, DNS, репозитория или
  конфигурации выкладки не означает, что проект развёрнут.

## Проект в CRM от начала до конца

Порядок «шаблон → проект и репозиторий в CRM → паспорт → пуш → Telegram → карточка → люди → выкладка» и его
правила — в [`skills/nurtech-new-project/SKILL.md`](skills/nurtech-new-project/SKILL.md). Все шаги выполняет
`node scripts/nurtech-project.mjs` (на Маке владельца — команда `nurtech-project`); начинать с `status <slug>`.
На Маке владельца ничего вводить не нужно: вход в CRM выдаёт `crm-owner-session`.

## Организационная policy — источник истины

Назначение организации, репозитория и параметры проекта определяют действующая owner-only CRM policy
`GET https://crm.nurtech.dev/api/project-policy` и утверждённый паспорт `GET /api/projects/:id/passport`. Локальный
`.nurtech/project.json` — снимок паспорта для проверки, а не замена живой CRM policy перед внешней записью. При
несовпадении, отсутствии или непроверенности policy внешнюю операцию не выполнять.

Нельзя определять владельца по `gh viewer`, текущему GitHub-логину или существующему `origin`; personal fallback
запрещён. `GITHUB_ORG_TOKEN` хранится только в CRM и не передаётся клиентам, агентам и проектным окружениям.
Создание или восстановление CRM-проекта и приватного репозитория в организации выполняет только центральная CRM через
`POST /api/projects/provision`. Provision не пушит локальные исходники и не включает выкладку.

Генератор создаёт offline-паспорт без права push. Для локальной диагностики и штатного push wrapper:

```bash
node scripts/project-policy.mjs doctor [--dry-run]
CRM_OWNER_SESSION_TOKEN=<owner-session> node scripts/project-policy.mjs push --source-commit <полный-SHA> [--dry-run]
```

`doctor` после локальных проверок завершается nonzero как unverified. Push и его dry-run требуют свежую verified CRM
policy и live project passport с exact ID/slug/repository/immutable mapping; используются только fixed canonical CRM,
`redirect: error`, timeout и ограничение размера. `CRM_OWNER_SESSION_TOKEN` — отдельная owner session, не
`GITHUB_ORG_TOKEN`. Wrapper не меняет remote/git config и отклоняет `url.*.pushInsteadOf`/`insteadOf`. Он не заменяет
текущую авторизацию операции и не контролирует ручные git/gh-команды вне wrapper.

## Стек

Единый стек проектов NurTech — не менять без прямого решения владельца.

| Часть | Что |
|---|---|
| `server/` | Node 24, NestJS 12 (ESM, `"type": "module"`), TypeORM 1 + Postgres, JWT, Vitest |
| `web/` | Angular 22 (standalone, signals, zoneless), Taiga UI 5, Vitest (`ng test`) |
| Дизайн | Liquid Glass: токены в `web/src/styles.css`, тема на `<tui-root tuiTheme>`, светлая и тёмная; характер проекта (цвет, шрифты, форма) — пресет в `web/src/brand.css`, `node scripts/brand.mjs` |
| Языки | RU (основной), AR (RTL), EN — `web/src/app/core/i18n.ts` |
| Вход | Telegram Login Widget (redirect-режим) + одноразовая ссылка из CLI + dev-вход локально |
| Поставка | Один Docker-образ: Nest отдаёт API и собранный Angular; compose за nginx-proxy; общий выкладчик только после явного подключения |

## Локально

```bash
createdb autoparts
cd server && cp .env.example .env && npm ci && npm run build && npm start   # :3634, миграции сами
cd web && npm ci && npm start                                              # :4200, /api → :3634
```

Вход: кнопка «Войти как разработчик» (`ALLOW_DEV_LOGIN=1`) или одноразовая ссылка:
`cd server && node dist/cli.js login-link 1`. Без `ng serve`:
`cd web && npx ng build && cp -R dist/web/browser ../server/public`.

## Тесты

Новая логика требует нового `*.spec.ts` рядом с файлом. Сначала запускай точечные тесты изменённой области, затем
быстрый проектный набор `bash scripts/test.sh` (~10 с, без базы). Для doc-only правки достаточно `git diff --check`.
Указывай только реально запущенные проверки и их результат.

## Правила кода

- **Схема базы — только миграциями.** `synchronize` выключен навсегда. Правка: `server/src/entities.ts` →
  `npm run build` → `npm run migration:generate -- src/migrations/Имя` → `npm run build`. Миграции на проде
  **только добавляющие** (без DROP колонок с данными); проверяй сгенерированный SQL глазами.
- camelCase-колонки в сыром SQL — в двойных кавычках (`"tgId"`).
- Импорты в `server/` — с расширением `.js` (ESM, `nodenext`); `__dirname` нет — `import.meta.dirname`.
- Инжектируемые классы импортируй как значения, не `import type` (иначе ломается DI с `emitDecoratorMetadata`).
- Каждый эндпоинт, кроме входа, `config` и `health`, — под `JwtGuard` (`@UseGuards(JwtGuard)`).
- Секреты — только в `.env`, в git — только `.env.example`. Не читать, не копировать и не передавать секреты.
- **UI — сначала Taiga UI**, свои контролы — только когда в Taiga нет (см. `.icon-btn`, `.g-area` в `styles.css`).
  Цвета, радиусы, кегли — из токенов `styles.css`, не hex в компонентах. Внешние шрифты (Google Fonts) не подключать.
  Акцент заливкой — `--accent`, акцент текстом и иконками — `--accent-ink`; заголовки — `--font-display` бренда.
  Перед новым элементом интерфейса загляни в «Витрину» (`web/src/app/features/kit.page.ts`) и `web/src/app/shared/`:
  шапка экрана `app-page-header`, пустое состояние `app-empty-state` — бери готовое. Запросы — `Api` (`core/api.ts`),
  подтверждение и сообщения — `Ui` (`core/ui.ts`: `confirm`, `ok`, `error`), не системные `confirm()`/`alert()`.
  Страница без меню и входа (лендинг, публичная ссылка) — `data: { bare: true }` у маршрута.
- **Роли — `RolesGuard` + `@Roles(...)`** (`server/src/auth/roles.ts`), людей добавляет владелец на экране «Команда»
  (`server/src/team`, `/team`). Своя роль проекта — в `ROLES` (`config.ts`) и `TEAM_ROLES` (`team.service.ts`).
- **Telegram и фон** — `TelegramService` (`send`, `call`, `esc`) и `NotifyService` (`notifyUsers`, `notifyOwners`) из
  `server/src/telegram` инжектируются везде; без `BOT_TOKEN`/`AUTH_BOT_TOKEN` молчат. Фоновые задачи — `@Cron`/`@Interval`
  (`@nestjs/schedule`) в своих сервисах; `NO_BACKGROUND=1` выключает их. Свой клиент Bot API и свой `setInterval` не писать.
- **Обновления шаблона** — `node scripts/template-sync.mjs` (план) и `--apply`; общий код держи в отдельных файлах,
  чтобы обновления сливались без конфликтов (см. TEMPLATE.md в шаблоне).
- **Каждый текст — на трёх языках.** Ключ в `RU` и переводы в `AR`, `EN` (`core/i18n.ts`). Отступы и выравнивание —
  логическими свойствами (`margin-inline-start`, `inset-inline-end`), чтобы арабский зеркалился сам; иконки-стрелки —
  класс `flip-rtl`.
- Тёмная и светлая темы — обе первого класса: проверяй экран в обеих и на ширине телефона (375 px).

## Архитектура: что заложено и как строить

Каждый проект NurTech — один образ, одна база Postgres, один процесс. Без микросервисов, Redis и GraphQL; несколько
клиентов в одной базе — только когда продукт этого требует (club-saas).

1. **Каждая возможность — своя папка** `server/src/<модуль>/`: сущности (`*.entity.ts`), сервис, контроллер, модуль,
   `*.spec.ts`. `entities.ts` — только реестр (`ALL_ENTITIES`). Образец — `audit/`, `jobs/`, `team/`.
2. **Ошибки** — `throw new AppError(статус, 'модуль.код', 'Текст по-русски', params)` (`common/app-error.ts`);
   перевод — ключ `err.<код>` в `i18n.ts` на трёх языках. Голые `BadRequestException('…')` — только во внутренних
   проверках, которых пользователь не увидит.
3. **Ошибки сервера (5xx) приходят в Telegram сами** (`common/alerts.service.ts`): чат разработки `ALERT_CHAT_ID`
   или владельцы. У каждого запроса номер (`X-Request-Id`, `requestId` в теле ошибки, `[req …]` в журнале).
4. **Заметное действие — в журнал**: `audit.record(req.user, 'модуль.действие', { type, id }, { from, to })`
   (`audit/audit.service.ts`); деньги, доступы, удаление — обязательно, в транзакции — с её `manager`.
5. **Фоновая задача — только через** `jobs.run('имя', fn, { everySec })` внутри `@Cron`/`@Interval`
   (`jobs/jobs.service.ts`): замок Postgres не даёт второй копии приложения выполнить её дважды, последний запуск
   виден в `/api/health/deep`.
6. **Даты бизнеса** — `common/time.ts` (`today()`, `dayRange()`), пояс `BUSINESS_TZ`; в базе всё в UTC.
   `new Date().setHours(0)` для «сегодня» не использовать.
7. **Деньги** — целым числом в минимальных единицах (копейки, халалы) и код валюты рядом. Никаких float.
8. **Списки** — `{ items, next }` с курсором (образец — `AuditService.list`), фильтры в параметрах запроса.
9. **Настройки** проверяются при старте (`configProblems` в `config.ts`): новая переменная окружения — сразу и правило
   проверки, и строка в `.env.example`, и в `docker-compose.yml`.
10. **Миграции** только добавляющие; перед новыми миграциями `deploy/up.sh` снимает проверенную копию базы,
    восстановление — `deploy/restore.sh`.

## Связь с crm.nurtech.dev

CRM — пульт компании, проект — самостоятельный продукт: без ключа или при недоступной CRM проект работает сам.
С ключом `CRM_LINK_TOKEN` (выдаёт `nurtech-project link <slug>`) модуль `server/src/crm-link`:
- отвечает CRM на `GET /api/crm/status` (раз в 5 минут): версия, база, пользователи, ошибки за сутки, просроченные задачи;
- сообщает CRM о запуске (`boot`), ошибках сервера (CRM шлёт их в чат разработки своим ботом; не дошло — сами в
  Telegram) и отзывах пользователей (`/api/feedback`, форма в «Настройках»);
- раз в 10 минут берёт команду из CRM: product, tech и главный — владельцы, остальные — участники, с пометкой
  «из CRM» (`source = 'crm'`); их роль и доступ меняются только в CRM. Люди продукта, добавленные здесь, не трогаются.
  Свои роли проекта (всё в `ROLES`, кроме owner и member) участник CRM с ролью «member» не теряет. Убрали из CRM —
  `CRM_TEAM_REMOVE=disable` (по умолчанию: вход отключён) или `demote` (для открытой регистрации: снова местный member).

Проекты на других стеках подключают то же самое одним файлом из `adapters/` (Node, Python) — см. `adapters/README.md`.

Адрес CRM — константа `CRM_URL` в коде, не настройка. Ключ не выводить и не класть в git. Подробности — в CRM,
`docs/project-link.md`.

## Выкладка

Правила и границы — в [`deploy/README.md`](deploy/README.md). Автоматическая выкладка допустима только для проекта,
явно подключённого владельцем и отмеченного в проверенном паспорте как `deploymentEnabled: true`. Создание
репозитория, регистрация в CRM, пуш кода, прохождение проверок, включение выкладки и фактический deploy — разные факты.
Коммит, пуш и запуск выкладчика требуют соответствующей авторизации; сами правила её не дают.

## UpdateDesk

Заметное пользователю изменение — карточка в `.updatedesk/releases/` с `project: autoparts` в том же коммите и
телом коммита по [`.updatedesk/README.md`](.updatedesk/README.md). Внутренние правки — без карточки либо с
`public: false`, если они важны для истории. В `checks` записывать только реально выполненные проверки.

## Делегирование операций

Задание на любую делегированную организационную или внешнюю операцию должно содержать:

- точный destination `owner/repo`;
- абсолютный путь к source и точный commit;
- scope и конкретную авторизованную операцию;
- источник policy и паспорта, время и результат их проверки;
- обязательные проверки;
- evidence для отчёта: выполненные команды и их результаты, идентификаторы, timestamps и источники фактов;
- ограничения: запреты overwrite, дополнительных записей, смены назначения и других действий вне scope.

Пример в этих правилах не является авторизацией. Для каждого реального действия проверяй текущую авторизацию и её
scope, живую policy, права, назначение, дубли и защиту от перезаписи; не требуй повторного разрешения на уже разрешённое.

## Параллельная работа

Над проектом могут одновременно работать несколько исполнителей. `git add` — только своих файлов по путям, без `-A`;
чужой незакоммиченный код не трогать. Перед авторизованным пушем — `git pull --rebase`, не перетирая чужие изменения.
Hotspot-файлы (`entities.ts`, `migrations/*`, `app.module.ts`, `app.config.ts`, `styles.css`, `i18n.ts`) менять малыми
изолированными правками; коммит и пуш — только после проверок и при наличии авторизации.
