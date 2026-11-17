---
project: autoparts
public: false
type: feature
audience: users
title: Постоянная отметка ожидающих заказов и счётчик сообщений
summary: В меню магазина видны заказы, ожидающие решения, и отдельное число непрочитанных сообщений. Просмотр заказа не снимает его отметку.
user_impact:
  - Заказ учитывается до подтверждения или отмены, независимо от чтения переписки.
  - Сообщения по товарам, заявкам и заказам считаются отдельно; прочитанная переписка уменьшает только счётчик сообщений.
  - Счётчики доступны в меню компьютера и телефона, в личном кабинете и автосервисе учитываются свои сообщения.
screenshots:
  - artifacts/screens/order-message-badges/desktop-dark.png
  - artifacts/screens/order-message-badges/desktop-light.png
  - artifacts/screens/order-message-badges/mobile-ar.png
checks:
  - npm test --prefix apps/autoparts — 307 passed
  - npm run typecheck --prefix apps/autoparts — passed
  - npm run build --prefix apps/autoparts — passed
  - bash scripts/test.sh — passed
  - npm run db:setup --prefix apps/autoparts — additive migration applied, existing records preserved
  - Browser RU desktop 1280x800 — opening pending order keeps count 3; reading selection conversation reduces unread messages 5 to 4, orders stay 3
  - Browser RU light/dark and AR light 375x812 — separate visible badges in sidebar and mobile navigation
  - git diff --check — passed
deploy_url: null
---

Notes for editor:
- Approved scope: persistent pending-order badge and a separate unread-message badge. No SMS, push permission, sound, new order actions or redesign of order details.
- Orders aggregate all accessible records, without list pagination: trade submitted/awaiting_customer and unconverted selection submitted/need_info. Confirmed/rejected/cancelled/unavailable records remain in history but are not pending. A converted selection is counted once through its order.
- Read positions are per participant and context. Migration 023 adds selection receipts for ordinary chat and historical request/reply text. Viewing an order/request or fetching a message list does not acknowledge it; the opened conversation sends a separate read receipt. Workshop conversations use the existing order-message receipt mechanism.
- One authenticated aggregate endpoint replaces the previous personal/store boolean polling. Counts follow the active account, workspace, branch and permissions. Successful message/order changes refresh counters; incoming changes are polled every 15 seconds while visible and on return to the tab. Connection failures retain the last successful count; access or identity errors clear it.
- Regression checks cover order reads, confirmation, seller/buyer cancellation, per-employee receipts, confirmed-order chat, selection read positions and conversion, messages beyond page limits, organization/branch/permission isolation and workshop receipts.
- Local demo only; existing synthetic no-VIN historical records were not deleted or rewritten. No deployment.
