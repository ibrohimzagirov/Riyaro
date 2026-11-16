---
project: autoparts
public: false
type: feature
audience: users
title: Бронь выбранной детали до конца дня одним нажатием
summary: Магазин подтверждает бронь прямо в карточке заявки. Она действует до 23:59 текущего дня по времени Саудии, затем остаток автоматически освобождается.
user_impact:
  - Для уже выбранной детали убраны повторный выбор предложения, результат проверки и выбор срока.
  - Зарезервированное количество исключается из свободного остатка; повторное нажатие не создаёт ещё одну бронь.
  - Бронь можно снять в карточке; личные договорённости остаются в сообщениях.
  - Для заявки без конкретного товара оставлен только компактный выбор детали своего филиала.
screenshots:
  - artifacts/screens/day-reservation/desktop.png
  - artifacts/screens/day-reservation/mobile-ar.png
checks:
  - "npm test --prefix apps/autoparts — 295 passed"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Browser RU dark 1280x720: one-click reserve, cancel and re-reserve; free stock 7 → 6 → 7 → 6; no second dialog; document height 720"
  - "Browser AR light 375x812: RTL, readable actions, no horizontal overflow"
deploy_url: null
---

Notes for editor:
- What changed: Additive migration 021 stores per-request holds in sale packs with an exclusive next-midnight Asia/Riyadh expiry. Stock reads in catalog, fitment, seller inventory and trading subtract only live holds. Expiration does not require a worker. Advisory locking serializes concurrent reservations per offer; request version and idempotency key prevent duplicate effects. Existing request ACLs and branch permissions remain enforced. No VIN compatibility evidence is created by reserving stock.
- Where to verify: Local demo request 0a240a60-3082-47de-8456-3ea418e16470. Exact selected part reserves directly; missing target opens a minimal picker. Missing quantities, insufficient known stock and invalid pack quantities reject without silently guessing. Automated tests cover concurrent exhaustion, expiry, cancellation, replay, buyer/foreign-store denial, exact-target guard, search stock filter and local-midnight boundaries.
- Risks: This is local app reservation accounting, not a connected external CRM or a payment. Physical source quantity stays intact. Reserved requests use pickup/payment in store, not the old proposal acceptance that creates a separate trade order. Apply migration 021 before running this version. Mobile and unusually long content retain natural scrolling. No deployment or organizational policy changes.
