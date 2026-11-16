---
project: autoparts
public: false
type: feature
audience: users
title: Вопрос магазину прямо из карточки запчасти
summary: Покупатель отправляет вопрос с карточкой конкретного предложения и выбранным автомобилем. Магазин видит товар и сообщение вместе и отвечает в той же переписке.
user_impact:
  - Получателю не нужно заново выяснять артикул, филиал и автомобиль.
  - Вопросы о товарах доступны отдельно от переписки по заявкам.
  - Непрочитанные вопросы и ответы отмечаются в кабинетах.
screenshots:
  - artifacts/screens/product-messages-store-light.png
  - artifacts/screens/product-messages-store-ar-dark.png
checks:
  - npm test — 258 passed, including 9 product messaging integration tests
  - npm run typecheck
  - npm run build
  - bash scripts/test.sh
  - Browser — vehicle selection, offer question, exact seller receipt and reply
  - Browser — RU and EN text, Arabic RTL and dark theme, 706 px viewport
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: additive migration 018; personal buyer / exact store branch conversations with immutable product and vehicle snapshots, idempotent messages, pagination, read receipts and audit events. No order, payment or reservation is created by sending a question. Only vehicle details and last four VIN characters are attached, never full VIN.
- Where to verify: local review on port 3001. Buyer selects a vehicle and an offer, then Contact store. Seller opens Product questions in the receiving branch. Existing order conversations remain in their own tab.
- Risks: local preview only; product polling is 10–15 seconds, not push notifications. Drafts survive component navigation in memory but not page reloads. Installation and native iPhone behavior are separate work; no physical iPhone or 375 px viewport verification in this change. Real stock and licensed production fitment sources remain unconnected.
