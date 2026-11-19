---
project: autoparts
public: false
type: design
audience: users
title: Иллюстрации деталей через ImageGen
summary: Семь цветных иллюстраций ImageGen заменили рисунки из кода в карточке заказа.
user_impact:
  - Детали легче узнать по реалистичным материалам и цветам.
  - Компактное превью и увеличение по нажатию сохранены.
screenshots:
  - artifacts/screens/imagegen-part-art/desktop-dark.png
  - artifacts/screens/imagegen-part-art/desktop-light.png
  - artifacts/screens/imagegen-part-art/brakes-enlarged.png
  - artifacts/screens/imagegen-part-art/mobile-ar.png
  - artifacts/screens/imagegen-part-art/mobile-enlarged.png
checks:
  - apps/autoparts npm test — 323 passed
  - apps/autoparts npm run typecheck
  - apps/autoparts npm run build
  - bash scripts/test.sh
  - Browser desktop 1440x900 light and dark; mobile 375x812 Arabic RTL
  - Brake illustration enlargement, Escape, close button and focus return
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: Seven transparent illustrations created with built-in ImageGen. Local WebP assets at 400 and 1024 pixels, approximately 864 KB total. Exact prompts are recorded in apps/autoparts/docs/design/part-imagegen-prompts.json. The user preference for ImageGen product illustrations is saved in apps/autoparts/AGENTS.md.
- Where to verify: Store → Orders → front brake pads → illustration.
- Risks: Educational generic illustrations, not images of the exact offered product or OEM/VIN fitment evidence. Existing mapping and unavailable-image fallback are preserved. No order logic, data or deployment changes.
