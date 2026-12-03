---
project: autoparts
public: false
type: fix
audience: team
title: Уплотнить мобильный склад и свернуть вторичные фильтры
summary: Компактнее контекст и отступы, ассортимент раскрывается отдельно; поиск и выбор автомобиля сохраняются.
checks:
  - "npm run typecheck -- --incremental false — passed on combined working tree"
  - "bash scripts/test.sh — passed on combined working tree"
  - "git diff --check — passed"
  - "Browser 375×812 stock: first card y468 vs y565; price/stock y608, no horizontal overflow; filter expands"
deploy_url: null
---

F05 PARTIAL: stock acceptance visually met. Buyer search still measured first offer below fold; further density work and AR/dark/enlarged-font/keyboard matrix remain open. Browser transport failed before further inspection. No claim that all mobile criteria are met.
