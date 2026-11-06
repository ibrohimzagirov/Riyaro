# Автозапчасти

Шаблон продуктов NurTech: NestJS 12 + TypeORM + Postgres (`server/`), Angular 22 + Taiga UI 5 (`web/`), RU / AR / EN,
Liquid Glass.

- Канонический репозиторий: **`NurTechKSA/autoparts`**, private, ветка `main`.
- Каноническая CRM: **https://crm.nurtech.dev**.
- `https://autoparts.nurtech.dev` — планируемый домен, а не подтверждённый прод.

Правила работы, источники организационной policy и запуск описаны в [AGENTS.md](AGENTS.md). Подключение и границы
выкладки — в [deploy/README.md](deploy/README.md). Создание репозитория, регистрация в CRM и включение deploy не
считать одним действием.

Offline-паспорт не разрешает push. Штатный wrapper проверяет local HEAD/origin и свежие live policy + project passport:

```bash
node scripts/project-policy.mjs doctor [--dry-run]
CRM_OWNER_SESSION_TOKEN=<owner-session> node scripts/project-policy.mjs push --source-commit <полный-SHA> [--dry-run]
```

## Локальный запуск

```bash
createdb autoparts
(cd server && cp .env.example .env && npm ci && npm run build && npm start)   # http://localhost:3634
(cd web && npm ci && npm start)                                               # http://localhost:4200
bash scripts/test.sh                                                          # быстрые тесты
```

## Готовое приложение автозапчастей

По решению заказчика от06.11.2026 готовая реализация Next.js/React импортирована отдельно в [`apps/autoparts`](apps/autoparts/README.md). Существующие `server/` и `web/`, паспорт CRM, правила и поставка шаблона сохранены. Шаблон и импортированное приложение не имеют общего входа, модели данных или производственной поставки; это перенос для проверки кода, не переключение сайта на сервере.

```bash
npm run setup:autoparts
npm run dev:autoparts        # http://127.0.0.1:3001
npm run test:autoparts
npm run typecheck:autoparts
npm run build:autoparts
bash scripts/test.sh        # сохранённые проверки шаблона
```

Для обеих частей используйте Node24.15+ (при переносе проверено на24.22.2). Приложение использует PostgreSQL18, отдельную локальную базу `nurtech_autoparts_review`, учебные данные и прослушивает только loopback. Настройки находятся в `apps/autoparts/.env.example`; реальные `.env` и базы не переносятся в Git. Порт3000 оставлен исходному локальному проекту.

Состав переноса, проверки и ограничения: [docs/AUTOPARTS_IMPORT.md](docs/AUTOPARTS_IMPORT.md). Действующие правила отправки: [AGENTS.md](AGENTS.md), паспорт [.nurtech/project.json](.nurtech/project.json), [scripts/project-policy.mjs](scripts/project-policy.mjs). Не отправлять напрямую в main и не обходить проверку CRM.
