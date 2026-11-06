---
project: autoparts
public: true
type: feature
audience: users
title: "Отдельный тестовый кабинет автосервиса"
summary: "Рядом с покупателем и автомагазином появился вход в автосервис с записями клиентов и ремонтом."
user_impact:
  - "Можно создать запись и менять этап ремонта."
  - "700 учебных записей показывают диагностику, ожидание деталей и выдачу."
screenshots:
  - .updatedesk/artifacts/2026-11-06-autoparts/workshop-desktop.png
checks:
  - "apps/autoparts: npm test — 226 passed"
  - "apps/autoparts: npm run typecheck"
  - "Chrome: desktop 1440, mobile 390, RU/AR, Europe/Berlin timezone"
deploy_url: https://autoparts.nurtech.dev
---

Notes for editor:
- What changed: Рядом с покупателем и автомагазином появился вход в автосервис с записями клиентов и ремонтом.
- Where to verify: https://autoparts.nurtech.dev; кнопка аккаунта и три учебных профиля.
- Risks: Закупки от имени организации ещё не реализованы; доступен поиск деталей. Время записей — Эр-Рияд.
