---
project: autoparts
public: false
type: design
audience: users
title: Компактная карточка заявки на одном экране
summary: Данные заявки и основные действия помещаются на обычном экране ноутбука без прокрутки.
user_impact:
  - Уменьшены промежутки, характеристики автомобиля собраны в строку.
  - Возврат и обновление находятся в одной верхней строке; повторный видимый заголовок убран.
  - Покупатель, филиал, количество, VIN, складской остаток и цена сохранены.
screenshots:
  - artifacts/screens/compact-request/desktop.png
  - artifacts/screens/compact-request/desktop-ar-light.png
  - artifacts/screens/compact-request/mobile.png
checks:
  - "npm test --prefix apps/autoparts — 290 passed"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Browser 1280x720 RU dark and AR light: document height 720 px, no vertical scroll; all three actions visible"
  - "Browser 375x812 RU light: document width 375 px, no horizontal overflow"
deploy_url: null
---

Notes for editor:
- What changed: Compact layout scoped to seller selection details; vehicle attributes wrap inline, inventory and price share a row. Semantic page heading remains available to screen readers. No fixed-height clipping or hidden data.
- Where to verify: Local demo request 0a240a60-3082-47de-8456-3ea418e16470, store workspace.
- Risks: One-screen fit verified for the filled demo at 1280x720. Longer content, larger text and narrow/mobile screens may require natural scrolling so information remains readable and accessible. No data, API or deployment changes. Previous local work preserved above fa7e97c; current origin/main verified as ancestor.
