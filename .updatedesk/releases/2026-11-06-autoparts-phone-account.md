---
project: autoparts
public: true
type: fix
audience: users
title: "Регистрация по телефону и пароль от восьми символов"
summary: "Новый аккаунт создаётся по номеру телефона. Вход на закрытый сайт отделён от входа в аккаунт."
user_impact:
  - "Форма просит телефон, пароль от 8 символов."
  - "Ранее созданные аккаунты по email продолжают работать."
screenshots:
  - .updatedesk/artifacts/2026-11-06-autoparts/registration-mobile.png
checks:
  - "apps/autoparts: npm test — 226 passed"
  - "apps/autoparts: npm run typecheck"
  - "Chrome: desktop 1440, mobile 390, RU/AR, Europe/Berlin timezone"
deploy_url: https://autoparts.nurtech.dev
---

Notes for editor:
- What changed: Новый аккаунт создаётся по номеру телефона. Вход на закрытый сайт отделён от входа в аккаунт.
- Where to verify: https://autoparts.nurtech.dev; кнопка аккаунта и три учебных профиля.
- Risks: Сервис SMS и восстановление пароля пока не подключены.
