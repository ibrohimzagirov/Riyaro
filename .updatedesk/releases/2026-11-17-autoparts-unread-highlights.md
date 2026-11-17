---
project: autoparts
public: false
type: design
audience: users
title: Зелёные отметки заказов и непрочитанных сообщений
summary: Ожидающие решения заказы выделены целиком. В переписках ярко-зелёный счётчик снимается после прочтения.
user_impact:
  - Открытие переписки не снимает отметку неподтверждённого заказа.
  - Переписки показывают число непрочитанных сообщений без зелёной заливки всей строки.
screenshots:
  - artifacts/screens/private-buyers-unread/orders-dark.png
  - artifacts/screens/private-buyers-unread/messages-dark.png
  - artifacts/screens/private-buyers-unread/messages-light.png
  - artifacts/screens/private-buyers-unread/messages-mobile-ar.png
checks:
  - npm test --prefix apps/autoparts — 311 passed
  - npm run typecheck --prefix apps/autoparts
  - npm run build --prefix apps/autoparts
  - bash scripts/test.sh
  - Browser — unread count removed on opening DEMO-P-02; pending order count unchanged
  - Browser — desktop light/dark and mobile Arabic 375px
  - git diff --check
deploy_url: null
---

Notes for editor:
- Order highlight follows pending status, not chat unread state; confirmed/cancelled orders are not highlighted.
- Inbox receipt updates its matching row immediately after successful read acknowledgement.
- Read operations preserve message contents. No new SMS transport or external notifications.
