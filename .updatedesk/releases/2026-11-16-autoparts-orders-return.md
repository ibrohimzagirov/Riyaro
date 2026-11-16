---
project: autoparts
public: false
type: fix
audience: users
title: Возврат из заявки в общий список заказов
summary: Кнопка «Ко всем заказам» возвращает магазин в раздел «Заказы» вместо отдельного списка подбора.
user_impact:
  - Из подробной заявки можно вернуться туда же, откуда её открыли через общий раздел заказов.
  - Отдельный список подбора также содержит понятный выход к заказам.
screenshots:
  - artifacts/screens/orders-return/orders.png
checks:
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm test --prefix apps/autoparts — 288 passed"
  - "bash scripts/test.sh — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "git diff --check — passed"
  - "Браузер: Заказы → заявка Воздушный фильтр → Ко всем заказам; URL вернулся к view=store&tab=work без request"
deploy_url: null
---

Notes for editor:
- What changed: Seller return action invokes the shared store work navigation instead of clearing only the selected fitment request. Personal buyer navigation remains unchanged. Return label translated into RU, EN and AR.
- Where to verify: Local store workspace, Orders, open a selection request, Back to all orders.
- Risks: No data changes or deployment. Current origin/main verified as ancestor; preceding local implementation preserved above b3c9dd4. GitHub delivery still requires the project policy to allow task branches.
