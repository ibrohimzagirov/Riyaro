---
project: autoparts
public: false
type: design
audience: users
title: Сообщения вторым пунктом меню магазина
summary: После заказов идут сообщения, затем мой склад и другие магазины.
user_impact:
  - Переписка доступна вторым пунктом, склад — третьим в общей навигации магазина.
screenshots:
  - artifacts/screens/menu-order/menu.png
checks:
  - "apps/autoparts: npm run typecheck — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Браузер: боковая панель показывает Заказы → Сообщения → Мой склад → Другие магазины"
deploy_url: null
---

Notes for editor:
- What changed: Переставлены два элемента общего массива навигации магазина.
- Where to verify: http://127.0.0.1:3001/?view=store&tab=inventory
- Risks: Изменён только порядок пунктов. Отдельная проверка на физическом телефоне не выполнялась. Внешней выкладки нет.
