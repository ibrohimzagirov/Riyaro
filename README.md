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
