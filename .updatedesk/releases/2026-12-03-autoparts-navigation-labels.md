---
project: autoparts
public: false
type: fix
audience: team
title: Исправить переносы бокового меню
summary: Для названий разделов и счётчика выделено достаточно места без разрыва слов.
checks:
  - "npm run typecheck -- --incremental false — passed on combined working tree"
  - "bash scripts/test.sh — passed on combined working tree"
  - "git diff --check — passed"
  - "Browser 1280px RU: Сообщения + 27 occupies one line; no horizontal overflow"
  - "Browser AR navigation inspected"
deploy_url: null
---

F04: desktop rail 224px, labels wrap on word boundaries. Full badge 1/27/99+ × RU/EN/AR matrix and enlarged-font run remain pending; do not claim complete visual coverage.
