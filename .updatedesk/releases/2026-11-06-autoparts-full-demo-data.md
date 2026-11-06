---
project: autoparts
public: true
type: feature
audience: users
title: "Полный набор данных для проверки магазина и покупателя"
summary: "100 учебных организаций, 200 филиалов и 2400 предложений позволяют пройти рабочие сценарии."
user_impact:
  - "Заявки, переписка, история импорта и обращения уже заполнены."
  - "Сотрудники ограничены своим филиалом; повторное наполнение сохраняет изменения."
screenshots:
  - .updatedesk/artifacts/2026-11-06-autoparts/store-desktop.png
checks:
  - "apps/autoparts: npm test — 226 passed"
  - "apps/autoparts: npm run typecheck"
  - "Chrome: desktop 1440, mobile 390, RU/AR, Europe/Berlin timezone"
deploy_url: https://autoparts.nurtech.dev
---

Notes for editor:
- What changed: 100 учебных организаций, 200 филиалов и 2400 предложений позволяют пройти рабочие сценарии.
- Where to verify: https://autoparts.nurtech.dev; кнопка аккаунта и три учебных профиля.
- Risks: Данные и логины только для закрытого демостенда. Реальных оплат и резервов нет.
