---
project: autoparts
public: false
type: fix
audience: users
title: Аккуратные рамки полей и порядок меню магазина
summary: Выделение полей остаётся внутри их границ. Сообщения расположены вторыми после склада.
user_impact:
  - Рамки полей не перекрывают подписи и соседние элементы.
  - В общем поиске и составных списках отображается одна рамка.
  - В меню магазина сообщения идут сразу после склада, другие магазины — третьими.
screenshots:
  - artifacts/screens/control-layout-warehouse-focus-dark.png
  - artifacts/screens/control-layout-catalog-focus-dark.png
  - artifacts/screens/control-layout-workshop-textarea.png
  - artifacts/screens/control-layout-personal-search-light.png
  - artifacts/screens/control-layout-personal-search-rtl.png
  - artifacts/screens/control-layout-navigation-order.png
checks:
  - npm run typecheck, npm test (271), npm run build в apps/autoparts — пройдено.
  - bash scripts/test.sh — пройдено.
  - git diff --check — пройдено.
  - Встроенный браузер 706 px — склад, поиск, фильтр города, окно аккаунта, форма посещения сервиса; активный outline 2 px с offset -2 px.
  - Поиск личного кабинета — светлая тема RU и AR/RTL, визуальная проверка фокуса.
  - Порядок меню магазина подтверждён в интерфейсе; второй пункт открывает раздел сообщений.
deploy_url: null
---

Notes for editor:
- What changed: Единый controls.css для полей, кнопок и ссылок. Составные контролы выделяют оболочку вместо двойного контура. Поля могут сжиматься в сетке; подписи отделены зазором. Меню магазина переставлено по просьбе пользователя.
- Where to verify: Выделить поиск на складе, фильтры каталога и поля формы посещения; проверить меню магазина.
- Risks: Нативный Safari, отдельный viewport 375 px и forced-colors вручную не проверены. При переключении учебных профилей встречались сообщения о смене доступа/ошибке загрузки профиля магазина и переписки; успешная загрузка этих данных здесь не заявляется. Данные форм не сохранялись. Выкладки нет.
