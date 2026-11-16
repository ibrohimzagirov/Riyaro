---
project: autoparts
public: false
type: feature
audience: users
title: Компактная карточка заявки в переписке
summary: Вместо текстовой подписи в чате появилась небольшая карточка с переходом к полной заявке и обратно в тот же диалог.
user_impact:
  - Видны название детали, запрошенное количество, цена предложения, филиал и срок брони.
  - Карточка остаётся над сообщениями при прокрутке переписки.
  - При переходе в заявку и обратно сохраняется набранный черновик.
screenshots:
  - artifacts/screens/chat-request-card/desktop.png
  - artifacts/screens/chat-request-card/mobile-ar.png
checks:
  - "npm test --prefix apps/autoparts — 297 passed"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm run build --prefix apps/autoparts — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Browser RU dark 1440x900: chat → request → same chat, unsent draft preserved and test draft removed"
  - "Browser AR light 375x812: preview fully visible, no horizontal overflow, composer visible"
deploy_url: null
---

Notes for editor:
- What changed: Accessible button preview uses the existing request and latest saved offer. Missing quantity/price are not invented. Price distinguishes pieces and packs. Existing permission checks and conversation/request IDs remain unchanged; no new messages or conversations are created by navigation.
- Where to verify: Local store selection conversation for request 0a240a60-3082-47de-8456-3ea418e16470. Click the preview, then «Перейти в сообщения».
- Risks: Preview is for selection-request conversations; product and trade-order conversations retain their existing layouts. Price is the saved proposal, not a new live quote. No deployment or API/database changes.
