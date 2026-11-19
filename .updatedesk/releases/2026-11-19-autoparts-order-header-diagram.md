---
project: autoparts
public: false
type: design
audience: users
title: Компактная схема детали в заказе магазина
summary: Вместо номера заказа, заголовка и даты сверху показана небольшая учебная схема детали, которую можно увеличить.
user_impact:
  - Иллюстрация помогает быстро увидеть деталь в заказе магазина.
  - Наличие, остаток, цена и три кнопки заказа сохранены.
  - Увеличение открывается по нажатию или Enter, закрывается кнопкой или Escape.
screenshots:
  - artifacts/screens/order-header-diagram/desktop-dark.png
  - artifacts/screens/order-header-diagram/desktop-light.png
  - artifacts/screens/order-header-diagram/mobile-ar.png
  - artifacts/screens/order-header-diagram/enlarged.png
checks:
  - apps/autoparts npm test — 323 passed
  - apps/autoparts npm run typecheck
  - apps/autoparts npm run build
  - bash scripts/test.sh — 41 server and 7 web tests passed
  - Browser 1440x900 light/dark seller order fits on screen
  - Browser 375x812 Arabic RTL
  - Enter opens diagram, Escape closes and returns keyboard focus
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: Only SellerOrderSheet header. Local SVG illustrations for explicitly mapped synthetic filter, brake pad, battery, fluid, spark plug and shock absorber parts. Each quote item has its own preview. No external images or catalog data copied.
- Where to verify: Store → Orders → demo front brake pads → diagram thumbnail. Buyer and service order headers and cancelled-order terminal view are unchanged.
- Risks: These are clearly marked illustrative examples, not OEM diagrams or fitment evidence. Unknown and real parts show an unavailable-diagram placeholder; factory catalog integration is not part of this change. Multiple-item orders can be taller. No deployment.
