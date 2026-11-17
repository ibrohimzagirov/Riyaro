---
project: autoparts
public: false
type: fix
audience: users
title: Остаток на складе в карточке заказа
summary: Вместо даты проверки рядом с наличием отображается количество на складе из данных заявки.
user_impact:
  - Продавец видит наличие и остаток без дополнительного нажатия.
screenshots:
  - artifacts/screens/order-stock-quantity/desktop.png
  - artifacts/screens/order-stock-quantity/mobile-ar.png
checks:
  - npm test --prefix apps/autoparts — 298 passed
  - npm run typecheck --prefix apps/autoparts — passed
  - npm run build --prefix apps/autoparts — passed
  - bash scripts/test.sh — passed
  - Browser RU dark 1280x720 — stock 14 visible without timestamp; document height 720
  - Browser AR light 375x812 — stock visible, no horizontal overflow
  - git diff --check — passed
deploy_url: null
---

Notes for editor:
- What changed: the availability line renders saved availableQuantity instead of checkedAt; a missing quantity retains the existing unknown-amount translation. Buttons, branch and other order details are unchanged.
- Where to verify: local seller order fb256198-d195-4b1b-86fb-3c27e5a5676d.
- Risks: quantity remains the order snapshot, not a live inventory lookup. No API change or deployment.
