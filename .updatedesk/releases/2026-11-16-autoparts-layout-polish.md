---
project: autoparts
public: false
type: design
audience: users
title: Более аккуратные карточки каталога и склада
summary: Цена, наличие и сведения магазина расположены в понятных блоках. Карточки подстраиваются под доступную ширину рабочей области.
user_impact:
  - Предложения перестраиваются по ширине области результатов с помощью container queries.
  - Карточки склада используют адаптивную сетку, ровные отступы и заметные цену и остаток.
  - Поиск и фильтр склада выровнены; дополнительные сведения раскрываются отдельно.
screenshots:
  - artifacts/screens/layout-polish-catalog-light.png
  - artifacts/screens/layout-polish-stock-light.png
  - artifacts/screens/layout-polish-stock-dark-rtl.png
checks:
  - npm test в apps/autoparts — 271 пройдено.
  - npm run typecheck в apps/autoparts — пройдено.
  - npm run build в apps/autoparts — пройдено.
  - bash scripts/test.sh — пройдено.
  - Встроенный браузер 706 px — поиск в каталоге и на складе, раскрытие сведений о позиции.
  - Светлая RU и тёмная AR/RTL — проверены.
  - Карточка каталога в области 375 px — без горизонтального переполнения, включая RTL.
deploy_url: null
---

Notes for editor:
- What changed: Только оформление режима магазина; все данные, условия и действия сохранены. Сетка предложений зависит от ширины results-area, а не всего окна. Склад использует auto-fit/grid. Поля склада и раскрывающиеся сведения имеют видимый фокус и достаточную высоту.
- Where to verify: http://127.0.0.1:3001/ — учебный магазин, «Мой склад» и «Другие магазины».
- Risks: 375 px проверены временным ограничением контейнера результатов в реальном приложении, затем ограничение удалено. Это проверка карточки, а не полного мобильного viewport. Нативный Safari и широкий экран отдельно не подтверждены. Ничего не выложено на сервер.
- Narrow evidence: artifacts/screens/layout-polish-catalog-container-375-rtl.png
