---
project: autoparts
public: false
type: design
audience: users
title: Картинки ImageGen в списке заказов
summary: В списке заказов используются те же цветные изображения деталей, что и внутри заказа.
user_impact:
  - Масляный и салонный фильтры различаются по изображениям.
  - Подсветка, размер карточек и открытие заказа сохранены.
screenshots:
  - artifacts/screens/order-list-imagegen/dark.png
  - artifacts/screens/order-list-imagegen/light.png
  - artifacts/screens/order-list-imagegen/mobile.png
checks:
  - apps/autoparts npm test — 324 passed
  - apps/autoparts npm run typecheck
  - apps/autoparts npm run build
  - bash scripts/test.sh
  - Browser desktop 1440x900 light and dark; mobile 375x812
  - Opening cabin-filter order from list
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: Reused existing local ImageGen assets. Queue preview now includes first-item part identity to distinguish synthetic oil filters, cabin filters and spark plugs. Category images remain illustrative; unsupported categories use a neutral package icon. Small thumbnails request the smaller existing WebP resource.
- Where to verify: Store → Orders, compare oil filter and cabin filter; click the card.
- Risks: Illustrative category images are not exact product photos or evidence of VIN compatibility. No generation, order writes, status changes or deployment.
