---
project: autoparts
public: false
type: fix
audience: users
title: Ровное боковое меню
summary: Длинные названия пунктов меню выровнены с остальными подписями, значки имеют одинаковый размер.
user_impact:
  - Другие магазины и Сервисы-партнёры больше не центрируются отдельно от остальных названий.
  - Пункты бокового меню имеют одинаковую минимальную высоту и выровнены по направлению языка.
screenshots:
  - artifacts/screens/sidebar-alignment/sidebar.png
  - artifacts/screens/sidebar-alignment/sidebar-ar.png
  - artifacts/screens/sidebar-alignment/mobile.png
checks:
  - "npm test --prefix apps/autoparts — 288 passed"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Браузер 1440 px RU dark: все 6 подписей начинаются на x=73, высота кнопок 64 px, ширина значков 21 px"
  - "Браузер 1440 px AR light: все 6 подписей выровнены по правому краю x=1367"
  - "Браузер 375 px RU light: меню Ещё открывается, подписи видны, горизонтального переполнения нет"
deploy_url: null
---

Notes for editor:
- What changed: Scoped desktop sidebar alignment and fixed icon flex basis in app-frame.css. Mobile overflow menu labels use the same logical alignment; bottom navigation unchanged.
- Where to verify: Store workspace navigation, including Other stores and Partner workshops; mobile More menu.
- Risks: CSS only, no data or navigation changes. Current origin/main is an ancestor; previous local work preserved above 7600e28. Physical phone not tested. No deployment.
