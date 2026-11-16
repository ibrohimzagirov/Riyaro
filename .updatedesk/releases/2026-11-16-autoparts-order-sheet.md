---
project: autoparts
public: false
type: design
audience: users
title: Заказ одним понятным листом
summary: Заказы стали первым разделом магазина. Список показывает заявки без переключателя филиала и полосы фильтров; все действия доступны внутри выбранного заказа.
user_impact:
  - В заказе собраны покупатель, филиал, машина и VIN, детали, количество, цены и итог с НДС.
  - Основные действия — принять заказ, сообщить об отсутствии товара и открыть переписку именно по этому заказу.
  - Для закрытых заявок показан один итог «Заказ отменён» без панелей обработки.
  - Подготовка и выдача перенесены из списка внутрь принятого заказа. Оплата обозначена как оплата в магазине при получении.
screenshots:
  - artifacts/screens/order-sheet/list-desktop.png
  - artifacts/screens/order-sheet/detail-desktop.png
  - artifacts/screens/order-sheet/cancelled-desktop.png
  - artifacts/screens/order-sheet/actions-mobile.png
  - artifacts/screens/order-sheet/detail-ar-mobile.png
checks:
  - "apps/autoparts: npm run typecheck — passed"
  - "apps/autoparts: npm test — 284 passed, 0 failed"
  - "apps/autoparts: npx tsx --test tests/order-sheet.test.ts tests/seller.test.ts — 12 passed"
  - "apps/autoparts: npx tsx --test tests/order-sheet.test.ts — 3 passed after final refresh-control change"
  - "apps/autoparts: npm run build — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Браузер: учебный DEMO-001-O1 принят, начата подготовка; переписка открылась с тем же ID заказа"
  - "Браузер: существующий отказ DEMO-001-O7 показал единый экран отмены; окно «Нет в наличии» содержит причину и закрывается без отправки"
  - "1440×900 RU dark; 375×812 RU dark и AR light — нет горизонтального переполнения; кнопки доступны"
deploy_url: null
---

Notes for editor:
- What changed: Единый SellerOrderSheet для магазина заменяет набор заголовков, панели поддержки, историю сбоку и карточки автомобиля. История активного заказа свёрнута. Филиал заказа — сохранённые сведения, а не переключатель рабочего контекста. Пустой VIN предлагается уточнить в переписке. Названия учебных покупателей/организаций сохранены как данные, а не заголовки разделов.
- Where to verify: http://127.0.0.1:3001/?view=store&tab=work ; открыть новую/принятую/закрытую заявку, перейти в переписку, вернуться через «Все заказы».
- Rules preserved: API, права, branch scope, optimistic versions и финансовые расчёты не изменены. При изменённых условиях магазин не принимает решение за покупателя. Принятие не создаёт складской резерв и не отмечает оплату. Отказ доступен до согласования, как в существующем сервере; отмена уже согласованного заказа этой правкой не добавлена. Закрытие скрывает обработку в UI, но не удаляет историю и данные. Подборы продолжают открываться в существующем разделе.
- Data changes: Только локальный учебный DEMO-001-O1 переведён из submitted в confirmed и awaiting_preparation в preparing. Сообщения, реальные заказы и деньги не отправлялись. Окно отказа проверено без подтверждения; существующий отказ проверен чтением.
- Risks: Физические iOS/Android и экранная клавиатура не проверялись. Внешняя публикация и deployment не выполнялись. Ветка основана на fe5b31e с полученным актуальным origin/main в истории; предыдущая работа сохранена.
