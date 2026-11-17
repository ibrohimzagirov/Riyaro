---
project: autoparts
public: false
type: design
audience: users
title: Торговый заказ на одном экране ноутбука
summary: Карточка торгового заказа стала компактнее: данные покупателя, автомобиль, товар, итог и основные действия видны вместе.
user_impact:
  - На настольном экране сведения покупателя, филиала, автомобиля и VIN расположены в одну строку.
  - Убраны лишние промежутки в товаре; количество, цена, сумма и НДС сохранены.
  - Переписка и подготовка заказа находятся в одной строке действий.
  - История и подробности наличия раскрываются по запросу без обрезания содержимого.
screenshots:
  - artifacts/screens/compact-order-sheet/desktop.png
  - artifacts/screens/compact-order-sheet/desktop-ar.png
  - artifacts/screens/compact-order-sheet/mobile-ar.png
checks:
  - "npm test --prefix apps/autoparts — 297 passed"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Browser RU dark 1280x720 including reload: document 1280x720, order bottom 703 px, action buttons bottom 633 px"
  - "Browser AR light 1280x720: no vertical/horizontal overflow; mobile 375x812: no horizontal overflow"
deploy_url: null
---

Notes for editor:
- What changed: Desktop seller trade-order layout, separate from the previously compacted fitment-request sheet. A neutral wrapper groups existing actions; action handlers and order data are unchanged. Layout overrides apply at desktop width >=1100px. The terms heading remains accessible while redundant visual heading is removed.
- Where to verify: Local order fb256198-d195-4b1b-86fb-3c27e5a5676d, view=seller. Initial state with collapsed history and stock disclosure fits 1280x720 in RU and AR, including after reload.
- Risks: Narrow windows, mobile, longer multi-item orders, expanded details or larger text can still scroll naturally. No overflow clipping, fixed card height, hidden prices or altered fulfillment state. No API/database/deployment changes.
