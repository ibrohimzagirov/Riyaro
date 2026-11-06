---
project: autoparts
public: true
type: feature
audience: users
title: "Тестовые запчасти для поиска по VIN"
summary: "VIN LGWDCF192RJ619187 теперь возвращает четыре связанные учебные детали."
user_impact:
  - "VIN распознаётся в обычной строке поиска."
  - "Показано пояснение об учебном подборе."
screenshots:
  - .updatedesk/artifacts/2026-11-06-autoparts/vin-search.png
checks:
  - "apps/autoparts: npm test — 226 passed"
  - "apps/autoparts: npm run typecheck"
  - "Chrome: desktop 1440, mobile 390, RU/AR, Europe/Berlin timezone"
deploy_url: https://autoparts.nurtech.dev
---

Notes for editor:
- What changed: VIN LGWDCF192RJ619187 теперь возвращает четыре связанные учебные детали.
- Where to verify: https://autoparts.nurtech.dev; кнопка аккаунта и три учебных профиля.
- Risks: Это синтетическое соответствие, не подтверждение реальной совместимости.
