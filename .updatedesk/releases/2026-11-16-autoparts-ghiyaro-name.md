---
project: autoparts
public: false
type: design
audience: users
title: Название приложения Ghiyaro — غيارو
summary: Приложение получило выбранное название Ghiyaro. NurTech остаётся названием компании.
user_impact:
  - Новое имя отображается в шапке, навигации, регистрации и установке приложения.
  - В арабском интерфейсе используется название غيارو.
screenshots:
  - artifacts/screens/ghiyaro-name-ru.png
  - artifacts/screens/ghiyaro-name-ar.png
checks:
  - npm test — 262 passed
  - npm run typecheck
  - npm run build
  - bash scripts/test.sh
  - Browser — RU and EN names, Arabic RTL name, dark and light themes
  - HTTP — page title, manifest, application-name and Apple installation title
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: user-facing project name, installation copy, workshop purchase-source labels, page metadata and manifest. NurTech company attribution retained. Technical slug, passport, environment names and existing demo data preserved.
- Where to verify: local port 3001, header, language switch, installation dialog and manifest.webmanifest.
- Risks: trademark registration is not confirmed. Existing icon is temporary pending a separate logo decision. No deployment or physical-device installation verified; existing installations may retain the old name until the browser updates it. No new 375 px browser check performed for this text-only change.
