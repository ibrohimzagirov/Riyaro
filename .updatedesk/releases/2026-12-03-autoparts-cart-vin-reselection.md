---
project: autoparts
public: false
type: fix
audience: team
title: Добавить повторный подбор старой корзины с VIN
summary: У позиции без автомобиля появился понятный переход в подбор с сохранением артикула и количества.
checks:
  - "npm run typecheck -- --incremental false — passed on combined working tree"
  - "bash scripts/test.sh — passed on combined working tree"
  - "git diff --check — passed"
  - "cart-reselection.test.ts — passed"
  - "Browser: old cart item 04152-YZZA6 → new search, quantity 2 preserved"
deploy_url: null
---

F02 uses the explicitly allowed re-selection option. Old cart row is retained; instructions explain adding the reviewed new offer and removing the old row. VIN/fitment/stock/price checks are unchanged. No order created. Final guard avoids reopening garage when a valid car is already selected; that small guard was typechecked, browser rerun pending.
