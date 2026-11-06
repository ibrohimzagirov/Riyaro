---
project: autoparts
public: false
type: release
audience: team
title: "Закрытый демостенд автозапчастей"
summary: "Приложение Ибрагима подготовлено для совместной проверки по отдельному адресу с паролем перед входом."
user_impact:
  - "Команда проверяет поиск, учебные кабинеты покупателя и магазина через браузер."
  - "Страницы, файлы и API доступны только с паролем стенда."
  - "Данные учебные; это ещё не рабочий магазин."
screenshots: []
checks:
  - "apps/autoparts: PGPORT=55447 npm test — 215/215, изолированный PostgreSQL 15.18"
  - "apps/autoparts: npm run typecheck && npm run build"
  - "bash scripts/test.sh scripts — 15 Node + 4 Python"
  - "production smoke: 401 без пароля, доступ с паролем, учебный вход, Secure cookie, Origin protection"
  - "git diff --check; bash -n deploy/up.sh deploy/init-env.sh"
deploy_url: null
---

Notes for editor:
- What changed: PR #1 сохранён с историей; Docker собирает apps/autoparts. Добавлен явно включаемый closed-demo, пароль на все маршруты и повторная проверка в API. База и ресурсы контейнеров изолированы; сети назначен свободный 10.251.47.0/24 после исчерпания общих Docker pools. Таймаут git push увеличен до 120 секунд, без изменения policy preflight.
- Where to verify: адрес после подтверждения выкладки — https://autoparts.nurtech.dev; инструкция deploy/PREVIEW.md. Шаблон Nest/Angular не обслуживает стенд.
- Risks: общий пароль даёт доступ к учебным ролям; не использовать реальные данные. Полноценная авторизация клиентов и CRM heartbeat не входят в демо. Локальные тесты используют PostgreSQL 15, контейнер стенда — 18; после выкладки проверить миграции и health.
