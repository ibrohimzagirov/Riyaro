---
project: autoparts
public: false
type: feature
audience: team
title: Демо-заказы от частных покупателей
summary: Добавлен набор из 45 заказов частных покупателей с VIN, переписками и сохранёнными магазинами. Пять сервисных примеров и прежняя история сохранены.
user_impact:
  - Покупки можно проверять через личный кабинет, включая повторную покупку из истории.
  - Новые имена и учебные сообщения отображаются на русском, арабском и английском.
screenshots:
  - artifacts/screens/private-buyers-unread/orders-dark.png
checks:
  - npm test --prefix apps/autoparts — 311 passed
  - npm run typecheck --prefix apps/autoparts
  - npm run build --prefix apps/autoparts
  - bash scripts/test.sh
  - npm run db:demo --prefix apps/autoparts
  - Browser — new private orders and RU/AR messages
  - git diff --check
deploy_url: null
---

Notes for editor:
- Additive seed under the existing setup lock and transaction. No old orders or manual operations overwritten.
- 90/10 refers to 45 new private orders plus 5 existing workshop examples; legacy history remains.
- New orders have owned VIN snapshots, stock/quantity/price snapshots and branch context. No payment or stock reservation is fabricated.
- Canned translation is restricted to exact unchanged seeded messages; old history and user messages remain original.
- Review details: apps/autoparts/docs/private-buyers-demo.md.
