---
project: autoparts
public: false
type: feature
audience: users
title: Количество и остаток в карточке заявки
summary: Продавец видит запрошенное количество и складской остаток нужного филиала, а карточка в общем списке открывается целиком по нажатию.
user_impact:
  - В заявке отдельно показано количество покупателя, наличие и остаток выбранной детали, цена и дата проверки склада.
  - Остатки другого филиала и старые снимки предложения не выдаются за текущий складской остаток.
  - При создании заявки покупатель указывает количество; в старых заявках без этих данных отображается Не указано.
  - В общем списке убрана отдельная видимая кнопка Открыть; вся карточка доступна для нажатия и клавиатуры.
screenshots:
  - artifacts/screens/order-stock/card.png
  - artifacts/screens/order-stock/orders.png
  - artifacts/screens/order-stock/card-mobile-ar.png
checks:
  - "npm run db:setup --prefix apps/autoparts — passed, additive migration 020"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm test --prefix apps/autoparts — 290 passed"
  - "bash scripts/test.sh — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "git diff --check — passed"
  - "Browser: request shows requested 1 piece, North branch stock 7 pieces, 59 SAR and stock checked time"
  - "Browser: list card opens with Enter and click; clickable area covers card interior"
  - "Browser: 375 px AR light, document width 375 px; desktop RU dark"
deploy_url: null
---

Notes for editor:
- What changed: Nullable requested_quantity stored on fitment_requests through additive migration 020. New request form sends explicit quantity, API validates integer 1..999 and includes it in idempotency hash only if supplied, retaining legacy replay payload compatibility. Seller sheet uses exact offer ID and matching branch from already authorized sellerOffers; current stock and per-pack pricing are distinguished from requested pieces. Unknown quantities are not inferred. Stored offer price is labelled as an offer price if current inventory is unavailable. Seller list uses a stretched accessible button with unique label, focus ring and no nested interactive controls.
- Also fixed: Existing selection message pagination sorted a text alias of numeric IDs. The test exposed lexicographic ordering across digit lengths; SQL now orders by the numeric table column. Regression test uses IDs of different lengths and checks cursor pagination.
- Where to verify: http://127.0.0.1:3001/?view=fitment&request=0a240a60-3082-47de-8456-3ea418e16470&vehicle=none ; Demo Auto Service 001, North. Return to Orders and click any card.
- Demo data: Set requested_quantity=1 only on the existing local synthetic example whose title explicitly specifies 1 piece. Other historical records stay unknown; no inferred batch updates or database dump.
- Risks: Inventory is refreshed when opening or refreshing the request and displays the checked time; it is not an automatic reservation or live external warehouse connection. Unselected/unavailable offers show unconfirmed stock. Old requests without structured quantities require clarification in Messages. Physical devices not tested. New quantity creation validated by API tests; browser verification covered seller display and navigation. No deployment. Previous local work preserved above f45562b; current origin/main verified as ancestor.
