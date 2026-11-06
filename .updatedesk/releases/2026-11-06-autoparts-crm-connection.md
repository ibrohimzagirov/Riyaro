---
project: autoparts
public: false
type: feature
audience: team
title: Связь приложения Автозапчасти с CRM
summary: CRM получает уведомление о запуске приложения, его версию и состояние базы данных.
user_impact:
  - Команда видит состояние подключённого приложения в карточке проекта.
  - Закрытый демонстрационный стенд сохраняет пароль на страницы и рабочие API.
screenshots: []
checks:
  - npm --prefix apps/autoparts run typecheck
  - npm --prefix apps/autoparts run build -- --webpack
  - cmp adapters/node/crm-link.mjs apps/autoparts/src/lib/crm-link.mjs
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: добавлен штатный адаптер CRM, уведомление при запуске и отдельный защищённый GET /api/crm/status. Ключ устанавливается только на сервере штатной командой nurtech-project link autoparts.
- Where to verify: CRM → Автозапчасти → связь приложения: текущая версия, последнее событие запуска, состояние базы. Без bearer-ключа служебный адрес закрыт; обычные страницы по-прежнему требуют пароль.
- Risks: это подключение состояния приложения, не авторизация клиентов через CRM. Сборка не отправляет события. Без ключа и при недоступной CRM приложение продолжает работать. Тестовые наборы пропущены по просьбе владельца. На отдельном dev-стенде этот ключ должен оставаться пустым.
