---
project: autoparts
public: false
type: feature
audience: users
title: Заказы с VIN и сохранённые магазины
summary: Покупатель и автосервис оформляют новые заявки только с VIN и могут возвращаться к сохранённым магазинам и прежним покупкам.
user_impact:
  - Для новой заявки, заказа и брони обязателен автомобиль с VIN. Общий поиск и обычная переписка не требуют заказа.
  - Сохранённые магазины доступны в поиске личного кабинета и автосервиса; списки разделены по аккаунту и кабинету.
  - Из истории можно снова выбрать товар того же филиала с актуальными ценой и наличием.
screenshots:
  - artifacts/screens/vin-saved-stores/desktop.png
  - artifacts/screens/vin-saved-stores/mobile-ar.png
  - artifacts/screens/vin-saved-stores/workshop-choice.png
checks:
  - npm test --prefix apps/autoparts — 301 passed
  - npm run typecheck --prefix apps/autoparts — passed
  - npm run build --prefix apps/autoparts — passed
  - bash scripts/test.sh — passed
  - npm run db:setup --prefix apps/autoparts — additive migration applied, existing records preserved
  - Browser buyer — save store, open saved store, choose exact product, repeat product from purchase history
  - Browser workshop — no-VIN selection blocked, choose VIN vehicle and product from saved store, order form displayed
  - Browser RU dark 1280x720 and AR light 375x812 — saved stores displayed, mobile width 375 with no horizontal overflow
  - git diff --check — passed
deploy_url: null
---

Notes for editor:
- Approved scope: new personal/workshop orders and selection reservations require VIN; ordinary browsing and existing chat stay available. No seller order-sheet design or action changes.
- Implementation: server guards use an owned vehicle snapshot; requests cannot supply a forged VIN snapshot. Migration 022 adds saved_stores without changing old documents. Stores are saved per account + workspace, with live membership and origin checks; hidden/closed branches cannot be newly saved. Existing bookmarks to closed branches cannot be opened through the saved list.
- Repeat purchase reopens each chosen line of a historical order at the same branch; it does not copy an old price, silently submit an order or borrow a historic vehicle. The current vehicle must satisfy VIN and existing fitment checks. Pack quantities are recalculated from current terms. Historical documents remain unchanged.
- Tests with previously permitted no-VIN checkout were updated to select actual API-created VIN fixtures; dedicated negative tests verify that new no-VIN requests, checkout and reservations leave no new orders/holds, and that no-VIN chat remains usable. Saved-store tests cover account/workspace isolation, stale headers, duplicate saves, unavailable branches and removal.
- Limits: local demo only, no deployment or real payment. Saved lists are personal within each workspace, not shared company-wide. Reorder is per selected product. Existing workshop order discussions remain in their existing messages area; this change does not add a new independent workshop messaging channel.
- Local verification: http://127.0.0.1:3001/ . Production build verified; local demo runs in development because production demo access is deliberately disabled by existing policy.
