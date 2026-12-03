---
project: autoparts
public: false
type: fix
audience: team
title: Сохранить поиск склада между филиалами
summary: Артикул сохраняется в рамках аккаунта и организации при смене разрешённого филиала.
checks:
  - "npm run typecheck -- --incremental false — passed on combined working tree"
  - "bash scripts/test.sh — passed on combined working tree"
  - "git diff --check — passed"
  - "Browser: DEMO-OIL-001 retained from Main to North; branch label and results changed"
deploy_url: null
---

F06 first acceptance slice only. Server branch permissions unchanged; component remount still clears stale data. Cross-branch combined inventory view and transfers are not implemented. No other organization data requested.
