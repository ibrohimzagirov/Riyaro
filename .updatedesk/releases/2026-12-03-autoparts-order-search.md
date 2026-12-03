---
project: autoparts
public: false
type: fix
audience: team
title: Добавить поиск в простой список заказов
summary: Поиск по детали, клиенту и номеру, выбор ожидающих ответа и переход счётчика в ожидающие решения.
checks:
  - "npm run typecheck -- --incremental false — passed on combined working tree"
  - "bash scripts/test.sh — passed on combined working tree"
  - "git diff --check — passed"
  - "seller-queue-search.test.ts — 2 passed"
  - "Browser North: badge 4 opened exactly 4 pending documents; reply filter and empty search state verified"
deploy_url: null
---

F03 follows user override: no status tabs or branch selector on Orders. Pending confirmation/cancellation and seller-reply filters intentionally differ; existing badge meaning preserved. Filters only consume server-authorized rows; no new access endpoints.
