---
project: autoparts
public: false
type: design
audience: users
title: Цветные иллюстрации деталей в заказе
summary: Учебные детали теперь показаны цветными объёмными иллюстрациями, чтобы их было легче узнать в маленьком превью.
user_impact:
  - Колодки имеют графитовую поверхность, диск — металлическую, фильтры — заметные складки и цветную рамку.
  - Размер, положение изображения и увеличение по нажатию сохранены.
screenshots:
  - artifacts/screens/color-part-diagrams/desktop-dark.png
  - artifacts/screens/color-part-diagrams/desktop-light.png
  - artifacts/screens/color-part-diagrams/mobile-ar.png
  - artifacts/screens/color-part-diagrams/brakes-enlarged.png
  - artifacts/screens/color-part-diagrams/filter-enlarged.png
checks:
  - apps/autoparts npm test — 323 passed
  - apps/autoparts npm run typecheck
  - apps/autoparts npm run build
  - bash scripts/test.sh
  - Browser desktop 1440x900 light and dark, mobile 375x812 Arabic RTL
  - Brake and filter previews enlarge; Escape and close button return to order
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: Original local SVG artwork with material colours, gradients and shadows for the seven existing synthetic diagram families. Unique React IDs prevent gradient collisions across thumbnails and the dialog. Seller order logic and data are unchanged.
- Where to verify: Store → Orders → front brake pads or cabin filter → illustration.
- Risks: Educational illustrations only, not OEM geometry or VIN fitment evidence. Existing unmapped-part fallback remains. No external image requests or new dependencies. No deployment.
