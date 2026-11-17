---
project: autoparts
public: false
type: fix
audience: users
title: Товар из переписки открывается без потери чата
summary: Покупатель и магазин видят карточку товара перед сообщением. Из неё можно открыть актуальное наличие, остаток и цену, затем вернуться к тому же разговору с сохранённым черновиком.
user_impact:
  - Чтобы спросить о товаре, не нужны заказ, бронь или VIN.
  - Продавец проверяет остаток нужного филиала прямо из переписки.
  - Карточка сохраняется в истории, даже если предложение снято с публикации.
screenshots:
  - artifacts/screens/product-chat-card/seller-chat-dark.png
  - artifacts/screens/product-chat-card/seller-product-light.png
  - artifacts/screens/product-chat-card/product-mobile-ar.png
checks:
  - npm test --prefix apps/autoparts — 314 passed
  - npm run typecheck --prefix apps/autoparts
  - npm run build --prefix apps/autoparts
  - bash scripts/test.sh
  - Browser — buyer without vehicle sends product question; seller sees same card before greeting
  - Browser — current price and stock, buyer and seller draft retained after returning to chat
  - Browser — Escape returns focus to card; light/dark desktop and Arabic at 375px
  - git diff --check
deploy_url: null
---

Notes for editor:
- Existing first-message transaction and immutable product snapshot remain authoritative. Opening the card now uses a native dialog instead of navigating away to a potentially filtered catalog.
- Current product endpoint requires membership in the exact conversation and seller branch scope. It uses reservation-aware available stock. Unpublished or moved offers return an unavailable state, not a false zero.
- No order or reservation is created by messaging. Tests cover no-VIN questions, shared snapshots, current/zero/unknown stock, unpublished products, unrelated users, wrong branch and revoked membership.
- Verification uses synthetic local data. No external messages or deployment.
