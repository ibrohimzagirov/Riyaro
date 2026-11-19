---
project: autoparts
public: false
type: feature
audience: users
title: Характеристики товара и место хранения
summary: Общая карточка показывает категорию, состояние и единицу продажи. В моём складе можно указать внутренний склад и полку без изменения цены и остатка.
user_impact:
  - Продавец видит характеристики и сохранённое место хранения в привычной карточке.
  - Отсутствующие сведения отображаются как неуказанные.
  - Внутренние места хранения доступны только сотрудникам с правом на ассортимент.
screenshots: []
checks:
  - "npm test — 329 passed"
  - "npm run typecheck — passed"
  - "npm run build — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
deploy_url: null
---

Notes for editor:
- What changed: Existing shared card extended; internal offer placement has branch checks, optimistic versioning, foreign keys and transactional history. Source identifiers, prices and quantities are preserved.
- Where to verify: Local preview :3001, Мой склад → товар → Указать место хранения. See apps/autoparts/docs/PRODUCT_RECORD.md.
- Risks: Browser verification and screenshots pending because Mac is locked and browser control unavailable. No production deployment. Push blocked by the existing main-only policy wrapper; policy has not been bypassed.
