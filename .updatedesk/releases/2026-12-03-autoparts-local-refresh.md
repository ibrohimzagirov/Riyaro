---
project: autoparts
public: false
type: fix
audience: team
title: Стабильный локальный просмотр
summary: Локальный просмотр переведён на Webpack после воспроизводимого цикла пересборки Turbopack. Серверный импорт запуска CRM ограничен явной веткой Node.js.
user_impact:
  - Страница перестала непрерывно перезагружаться при локальном просмотре.
checks:
  - "npm run build — passed"
  - "npm run typecheck — passed"
  - "node --import tsx --test tests/preview-access.test.ts — 1 passed"
  - "bash scripts/test.sh — passed"
  - "Browser: typed search text persisted for more than 60 seconds; no repeated rebuild cycle"
  - "npm test — 299 passed, 30 failed; full suite is not green"
  - "git diff --check — passed"
deploy_url: null
---

The existing local implementation is preserved on task-local-refresh-fix, based on task-product-record. No production deployment, permission changes, or preview-gate bypass. Production startup was checked and correctly refused an unconfigured private preview; local development uses its existing access rules.

Full-suite failures cover ordering, reservations, branch access and fixture expectations; not repaired in this narrow startup fix. Do not treat these failures as verified baseline failures or claim all business flows passed. The Turbopack rebuild loop was observed; its underlying file-watcher trigger remains undetermined. The reproducible workaround is the supported Webpack dev mode. CRM runtime import must remain inside a compile-time Node.js condition so Webpack does not bundle pg/fs into the Edge instrumentation target.
