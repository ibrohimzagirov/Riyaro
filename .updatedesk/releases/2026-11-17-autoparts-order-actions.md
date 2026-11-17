---
project: autoparts
public: false
type: fix
audience: users
title: Три понятных действия в карточке заказа
summary: В карточке магазина снова три кнопки в ряд — подтвердить заказ, отменить заказ и начать переписку. Лишние этапы подготовки убраны с экрана.
user_impact:
  - Подтверждённый заказ показывает кнопку «Заказ подтверждён» без повторного подтверждения.
  - Подтверждённый заказ можно отменить с указанием причины до выдачи; уже выданный заказ отменить нельзя.
  - Компактная карточка сохраняется на компьютере, кнопки доступны и на телефоне.
screenshots:
  - artifacts/screens/order-actions/desktop.png
  - artifacts/screens/order-actions/mobile-ar.png
checks:
  - bash scripts/test.sh — passed
  - npm test --prefix apps/autoparts — 298 passed
  - npm run typecheck --prefix apps/autoparts — passed
  - npm run build --prefix apps/autoparts — passed
  - Browser RU dark 1280x720 — three buttons, document height 720, cancellation dialog opens without cancelling fixture, conversation opens for same order
  - Browser AR light 375x812 — three buttons in one row, no horizontal overflow
  - git diff --check — passed
deploy_url: null
---

Notes for editor:
- What changed: removed preparation controls from the seller order sheet; retained existing confirmation/fitment guards, history and quote editing. Seller cancellation now supports confirmed unfulfilled orders with existing authorization and order locking. Completed fulfillment blocks cancellation on the server and disables its button.
- Where to verify: local seller order fb256198-d195-4b1b-86fb-3c27e5a5676d. Test pending, confirmed and completed order cancellation in seller.test.ts.
- Risks: no production deployment, no migration. Long orders and expanded history can scroll. Confirmation is not payment or an automatic stock reservation. Fulfillment API remains for existing consumers; preparation controls are no longer shown in this sheet.
