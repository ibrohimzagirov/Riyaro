---
project: autoparts
public: false
type: design
audience: users
title: Контурный логотип Ghiyaro
summary: Утверждённый знак G с гаечным ключом появился в приложении на светло-мятном фоне.
user_impact:
  - Один знак используется в шапке, боковом меню, вкладке браузера и при установке.
  - Векторный контур сохраняет чёткость при изменении размера.
screenshots:
  - artifacts/screens/ghiyaro-logo-light.png
  - artifacts/screens/ghiyaro-logo-dark.png
  - artifacts/screens/ghiyaro-logo-arabic.png
checks:
  - npm test — 262 passed
  - npm run typecheck
  - npm run build
  - bash scripts/test.sh
  - Browser — light and dark header, Arabic RTL, installation dialog
  - HTTP — SVG logo, manifest PNG sizes, Apple icon metadata
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: approved concept 03 converted to an outline SVG; thicker favicon contour; PNG installation icons including maskable safe-area version. New icon URLs avoid reusing old cached assets. Existing old files retained for compatibility.
- Where to verify: local port 3001, app header, installation dialog and manifest. Source and reference are documented in apps/autoparts/docs/design/ghiyaro-brand.md.
- Risks: no deployment or physical-device installation test. Already installed apps may refresh icons later. Brand registration remains unverified. No new 375 px browser test; logo observed in the available browser viewport.
