---
project: autoparts
public: false
type: design
audience: users
title: Понятные карточки в списке заказов магазина
summary: В списке видны покупатель, деталь, количество, автомобиль и время. Небольшая иллюстрация категории помогает быстрее понять запрос.
user_impact:
  - Убраны технические номера заказов и повторяющиеся демонстрационные подписи из списка.
  - Весь заказ открывается нажатием на карточку или клавишей Enter.
  - Для нескольких позиций показана первая деталь и количество остальных.
screenshots:
  - artifacts/screens/order-list-cards/desktop-dark.png
  - artifacts/screens/order-list-cards/desktop-light.png
  - artifacts/screens/order-list-cards/mobile-ar.png
checks:
  - apps/autoparts npm test — 321 passed
  - apps/autoparts npm run typecheck
  - apps/autoparts npm run build
  - bash scripts/test.sh
  - Ручная проверка списка 1440px в светлой и тёмной теме, 375px Arabic RTL
  - Открытие правильного заказа клавишей Enter и возврат в список
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: Compact order list with local category illustrations. Names and quantities come from quote snapshots; legacy category lookup is scoped to the order organization and branch. No mutations to orders or inventory.
- Where to verify: Store → Orders. Details, stock display and confirmation/cancellation actions remain inside the order.
- Risks: Illustrations represent categories, not exact product photos. Older selection requests without an attached offer retain their query text; unknown categories use a neutral package illustration. Existing free-form demo organization names are unchanged. No production deployment.
