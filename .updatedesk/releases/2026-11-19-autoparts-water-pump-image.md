---
project: autoparts
public: false
type: fix
audience: users
title: Изображение водяного насоса в заказах
summary: Пропущенный значок коробки заменён иллюстрацией водяного насоса ImageGen.
user_impact:
  - Изображение насоса видно в списке и внутри заказа.
screenshots:
  - artifacts/screens/water-pump-image/list-dark.png
  - artifacts/screens/water-pump-image/list-light.png
  - artifacts/screens/water-pump-image/order.png
  - artifacts/screens/water-pump-image/mobile.png
checks:
  - apps/autoparts npm test — 324 passed
  - apps/autoparts npm run typecheck
  - apps/autoparts npm run build
  - bash scripts/test.sh
  - Browser desktop light and dark; mobile 375x812; open pump order
  - WebP alpha channel verified
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: One new transparent built-in ImageGen asset, saved as 400 and 1024 pixel WebP. Exact prompt recorded in apps/autoparts/docs/design/part-imagegen-prompts.json. Shared DEMO-PUMP-001 mapping now serves the list and order detail.
- Where to verify: Orders → Mariam → Water pump.
- Risks: Generic educational illustration, not an exact product photograph or fitment evidence. No order logic or data changes. No deployment.
