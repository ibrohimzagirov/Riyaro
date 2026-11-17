---
project: autoparts
public: false
type: fix
audience: users
title: Наличие видно сразу в карточке заказа
summary: Сведения о наличии больше не скрыты в раскрывающемся блоке. Кнопки и остальные данные заказа сохранены.
user_impact:
  - Статус наличия и дата его проверки видны без дополнительного нажатия.
screenshots:
  - artifacts/screens/visible-order-stock/desktop.png
  - artifacts/screens/visible-order-stock/mobile-ar.png
checks:
  - npm test --prefix apps/autoparts — 298 passed
  - npm run typecheck --prefix apps/autoparts — passed
  - npm run build --prefix apps/autoparts — passed
  - bash scripts/test.sh — passed
  - Browser RU dark 1280x720 — availability visible, document height 720
  - Browser AR light 375x812 — availability visible without disclosure, no horizontal overflow
  - git diff --check — passed
deploy_url: null
---

Notes for editor:
- What changed: replaced the availability disclosure with an always-visible block, retaining existing status, article number and check timestamp.
- Where to verify: local seller order fb256198-d195-4b1b-86fb-3c27e5a5676d.
- Risks: existing availability is the saved order snapshot, not a new live stock lookup. No action, API, branch selection or order data changed. No deployment.
