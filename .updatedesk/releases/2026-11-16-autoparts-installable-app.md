---
project: autoparts
public: false
type: feature
audience: users
title: NurTech в формате устанавливаемого приложения
summary: Подготовлена установка с адреса NurTech с собственной иконкой и отдельным окном. Телефон получает нижнее меню, компьютер — боковую навигацию.
user_impact:
  - Поиск, машины, сообщения и заявки доступны через постоянную навигацию.
  - Установка сопровождается подсказкой для устройства пользователя.
  - При отсутствии сети приложение не выдаёт старые цены за актуальные и не имитирует отправку сообщений.
screenshots:
  - artifacts/screens/installable-app.png
checks:
  - npm test — 262 passed
  - npm run typecheck
  - npm run build
  - bash scripts/test.sh
  - HTTP checks — manifest, PNG icons, service worker headers, Apple metadata, safe-area viewport
  - Browser — installation instructions, account language control and navigation
  - git diff --check
deploy_url: null
---

Notes for editor:
- What changed: standalone web manifest, installation control, Apple icon metadata, safe-area layout, role-aware mobile and desktop navigation, keyboard-friendly form sizing, and network-only offline fallback.
- Where to verify: port 3001, installation icon in header, bottom navigation; personal profile retains saved parts/cart/language. Desktop rail begins at 1100 px.
- Risks: not deployed; phone installation needs a reachable HTTPS origin. Physical iPhone installation and keyboard behavior are not verified. Safari 375 px attempt timed out and is not a passed check. Worker never caches private data or queues writes. No push notification integration or native store packages.
