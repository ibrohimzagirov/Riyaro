---
project: autoparts
public: false
type: design
audience: users
title: Карточка заявки без переписки
summary: Данные заявки и действия по наличию остаются в карточке, обсуждение перенесено в Сообщения.
user_impact:
  - В карточке видны покупатель, город, филиал, автомобиль и предложенная деталь.
  - Есть в наличии, Нет в наличии и Перейти в сообщения оформлены тремя кнопками в одном ряду.
  - Старые сообщения сохранены в общей переписке; новые сообщения не изменяют решение по заявке.
screenshots:
  - artifacts/screens/order-chat/request-desktop.png
  - artifacts/screens/order-chat/request-mobile-light.png
  - artifacts/screens/order-chat/request-mobile-ar.png
  - artifacts/screens/order-chat/chat-desktop.png
  - artifacts/screens/order-chat/chat-mobile.png
checks:
  - "npm test --prefix apps/autoparts — 288 passed"
  - "apps/autoparts: npx tsx --test tests/selection-sheet.test.ts — 3 passed после изменения кнопок"
  - "npm run typecheck --prefix apps/autoparts — passed"
  - "npm run build --prefix apps/autoparts — passed, повторно после изменения кнопок"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Браузер: переход из карточки в соответствующий чат, старые сообщения и отправка нового учебного сообщения"
  - "Браузер: форма наличия открывается без поля переписки; действие закрыто без изменения предложения"
  - "375 px: RU dark/light, AR light; три кнопки на одной высоте, ширина документа 375 px"
deploy_url: null
---

Notes for editor:
- What changed: Убраны сообщение покупателя, последний ответ и история из SellerSelectionSheet и обзорных карточек FitmentWorkspace. UnifiedMessages включает заявки на подбор; SelectionMessages показывает сохранённые исходные сообщения и новую переписку. Добавлена миграция 019_selection_messages.sql. Запись сообщений проверяет участника, кабинет, организацию, права и филиал, обрабатывает повторную отправку по idempotencyKey. Сообщение обновляет время активности, но не версию решения. Выбор предложения и ограничения создания заказа сохранены.
- Where to verify: http://127.0.0.1:3001/?view=fitment&request=0a240a60-3082-47de-8456-3ea418e16470&vehicle=none ; локальный учебный магазин Demo Auto Service 001, North. Кнопка Перейти в сообщения открывает обсуждение этой заявки.
- Demo data: Через интерфейс отправлено одно синтетическое сообщение для проверки в существующую локальную учебную заявку. Внешних сообщений и заказов нет; дамп базы не включён.
- Risks: Для новой переписки по подбору пока нет счётчика непрочитанных и отметок прочтения. Обновление сообщений выполняется при открытии и раз в 15 секунд. Физический телефон не проверялся. Для запуска требуется штатное применение миграций. Информация о магазине на стороне покупателя отложена по указанию пользователя. Работа сохранена поверх предыдущего локального коммита 0cd4b3e; выкладки нет.
