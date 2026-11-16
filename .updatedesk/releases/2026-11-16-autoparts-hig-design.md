---
project: autoparts
public: true
type: design
audience: users
title: Единое оформление поиска и кабинетов NurTech
summary: Более спокойный интерфейс, светлая и тёмная темы, понятные формы и компактная мобильная навигация. Дизайн адаптирован к русскому, арабскому и английскому языкам.
user_impact:
  - Поиск, карточки, корзина и кабинеты используют единые цвета, кнопки и отступы.
  - Оформление можно выбрать вручную или использовать тему устройства.
  - Навигация на телефоне занимает меньше места; цены и рабочие формы остаются непрозрачными.
  - Исправлено дублирование панели партнёров при переключении кабинетов магазина.
screenshots:
  - .updatedesk/artifacts/2026-11-16-hig/catalog-desktop-light.png
  - .updatedesk/artifacts/2026-11-16-hig/catalog-ru-mobile-light.png
  - .updatedesk/artifacts/2026-11-16-hig/service-light.png
  - .updatedesk/artifacts/2026-11-16-hig/service-dark.png
  - .updatedesk/artifacts/2026-11-16-hig/service-ar-mobile-dark.png
  - .updatedesk/artifacts/2026-11-16-hig/store-light.png
  - .updatedesk/artifacts/2026-11-16-hig/registration-light.png
  - .updatedesk/artifacts/2026-11-16-hig/cart-ru-mobile-light.png
checks:
  - 'apps/autoparts: npm test — 246/246 passed'
  - 'apps/autoparts: npm run typecheck — passed'
  - 'apps/autoparts: npm run build — passed'
  - 'bash scripts/test.sh — passed'
  - 'git diff --check — passed'
  - 'Browser: 1440px desktop, 375px phone, RU/AR/EN; light/dark themes and persistence after reload'
  - 'Browser: search 04152 returns 3 offers; detail dialog opens and closes with Escape'
  - 'Browser: existing buyer cart renders quantity 2 and total 84 SAR without changing the order'
  - 'Browser: store overview and inventory; workshop overview, customers and customer form; keyboard focus visible'
  - 'Browser: registration type chooser and service registration form render without submitting data'
  - 'Browser: document width equals viewport width on tested desktop and mobile screens'
deploy_url: null
---

Notes for editor:
- What changed: Apple HIG-inspired hierarchy and typography with limited glass navigation; Taiga UI-inspired control hierarchy and data surfaces, implemented in the existing React application. Taiga Angular components are not installed into React. Product data, prices and backend rules were not redesigned.
- Where to verify: http://127.0.0.1:3001/; appearance selector in the header. Local demo Buyer → existing workshop organization; Store demo → Today / Inventory. All screenshots use synthetic local records.
- Risks: production browser check returns the expected 503 Preview unavailable because closed-demo credentials are not configured; protection remains enabled. Dedicated Workshop demo persona is unavailable in this database, so workshop checks used the buyer's existing workshop. Reduced motion/transparency fallbacks are implemented, but OS preference emulation and a full screen-reader audit were not run. No production publication.
- Design decision and sources: apps/autoparts/docs/DESIGN_HIG_TAIGA.md.
