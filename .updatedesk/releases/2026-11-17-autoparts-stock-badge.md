---
project: autoparts
public: false
type: design
audience: users
title: Компактная цветная отметка наличия
summary: Наличие и количество показаны одной отметкой без повторного артикула и заголовка.
user_impact:
  - Зелёная отметка показывает наличие и количество; красная — отсутствие и ноль.
  - Неизвестный остаток не выдаётся за нулевой.
screenshots:
  - artifacts/screens/stock-badge/desktop.png
  - artifacts/screens/stock-badge/mobile-ar.png
checks:
  - npm test --prefix apps/autoparts — 298 passed
  - npm run typecheck --prefix apps/autoparts — passed
  - npm run build --prefix apps/autoparts — passed
  - bash scripts/test.sh — passed
  - Ad hoc server rendering — positive stock, out of stock, zero quantity, unknown quantity passed
  - Browser RU dark 1280x720 — green badge, document height 720
  - Browser AR light 375x812 — badge visible, no horizontal overflow
  - git diff --check — passed
deploy_url: null
---

Notes for editor:
- What changed: compact status/quantity badge replaces stock heading and repeated SKU. Uses existing success/danger theme tokens; text carries meaning independently of color. Unknown/preorder statuses remain neutral. Zero quantity or explicit out-of-stock status renders red zero.
- Where to verify: local seller order fb256198-d195-4b1b-86fb-3c27e5a5676d.
- Risks: data remains the saved order snapshot. No order actions, stock mutations, API changes or deployment.
