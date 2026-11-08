---
project: autoparts
public: false
type: feature
audience: team
title: Кабинет автосервиса с клиентами, машинами и закупками
summary: Сервис ведёт клиентов и обслуживание, заказывает запчасти от своей организации и проверяет учебные взаиморасчёты с магазинами.
user_impact:
  - Клиенты, машины, посещения и выполненные работы сохраняются в кабинете сервиса.
  - Закупки, частичное получение и возвраты отделены от фактического обслуживания.
  - Магазин предлагает условия партнёрства; сервис видит общий учебный реестр и остатки выплат.
screenshots:
  - .updatedesk/artifacts/2026-11-08-workshop/ru-390.png
  - .updatedesk/artifacts/2026-11-08-workshop/ar-360.png
  - .updatedesk/artifacts/2026-11-08-workshop/desktop.png
checks:
  - npm run test:autoparts — 246 passed
  - npm run typecheck:autoparts — passed
  - npm run build:autoparts — passed
  - bash scripts/test.sh — passed
  - npm run db:setup — existing local records preserved
  - Browser — customer, vehicle, visit, manual service, reload, RU/AR/EN responsive views
deploy_url: null
---

Notes for editor:
- Основание: 2.zip, уточнение 4.zip. Подробная карта и ограничения: apps/autoparts/docs/WORKSHOP_CABINET.md.
- Сохранены новые изменения main baad60d и прежний журнал ремонта; данные не объединяются автоматически.
- Только локальная проверка. Реальные расчёты, провайдер входа и внешние торговые интеграции не подключены этим изменением.
- Не публиковать как запуск продукта. Карточка внутренней проверки, public: false.
