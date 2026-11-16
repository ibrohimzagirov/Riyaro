---
project: autoparts
public: false
type: design
audience: users
title: Аккуратный поиск других магазинов
summary: Из рабочего поиска убраны предложения перейти в личный кабинет. Выбор филиала, поиск и фильтры выровнены и оформлены единообразно.
user_impact:
  - В поиске магазинов больше нет лишних кнопок личного кабинета и возврата.
  - Выбор филиала показывает текущее значение в компактном поле высотой не менее 44 px.
  - Количество, состояние и тип детали выровнены; на узком экране поля располагаются вертикально.
screenshots:
  - artifacts/screens/store-layout-search-light.png
  - artifacts/screens/store-layout-search-dark.png
  - artifacts/screens/store-layout-search-dark-rtl.png
  - artifacts/screens/store-layout-filters-light.png
checks:
  - npm test в apps/autoparts — 271 пройдено.
  - npm run typecheck в apps/autoparts — пройдено.
  - npm run build в apps/autoparts — пройдено.
  - bash scripts/test.sh — пройдено.
  - Встроенный браузер 706 px — поиск DEMO-OIL-001, фильтры наличия, состояния и типа; сброс фильтров.
  - Светлая RU, тёмная RU и AR/RTL — нет горизонтального переполнения, поле филиала 44 px, лишний блок отсутствует.
deploy_url: null
---

Notes for editor:
- What changed: Нативный select сохранён для клавиатуры и мобильного выбора; appearance и стрелка оформлены явно для одинакового закрытого вида. Стили ограничены режимом магазина. Условия доступа и покупок не менялись.
- Where to verify: http://127.0.0.1:3001/?view=catalog под учебным магазином.
- Risks: Нативный Safari, ширина 375 px и широкий настольный экран в этой проверке не подтверждены. На сервер не выложено.
- Design reference: https://developer.apple.com/design/human-interface-guidelines/pop-up-buttons
