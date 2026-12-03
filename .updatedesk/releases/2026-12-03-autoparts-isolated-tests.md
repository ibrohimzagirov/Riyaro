---
project: autoparts
public: false
type: fix
audience: team
title: Изолировать базы каждого запуска тестов
summary: Каждый прогон получает уникальные базы с безопасной очисткой и проверкой свободного диска.
checks:
  - "npm run typecheck -- --incremental false — passed on combined working tree"
  - "bash scripts/test.sh — passed on combined working tree"
  - "git diff --check — passed"
  - "tests/test-database.test.ts — passed"
  - "test:repeat disk preflight — refused before database creation"
deploy_url: null
---

F01: draft implementation. Full repeat run interrupted by ENOSPC, PostgreSQL recovered, exactly 21 owned databases for run 2003fd68bf0c removed after marker verification. Old audit and working DBs preserved. Full suite, date-shift repeat and CI remain pending disk space; no green full-suite claim.
