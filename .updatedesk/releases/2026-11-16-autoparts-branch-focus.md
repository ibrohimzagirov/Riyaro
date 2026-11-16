---
project: autoparts
public: false
type: fix
audience: users
title: Рамка выбора филиала не перекрывает текст
summary: Фокус поля филиала расположен внутри поля, а подпись и пояснение отделены зазорами.
user_impact:
  - Синяя рамка не заходит на подпись и пояснение.
  - Выделение для клавиатуры сохраняется.
screenshots:
  - artifacts/screens/branch-focused-dark.png
  - artifacts/screens/branch-focused-dark-rtl.png
  - artifacts/screens/branch-focused-light.png
checks:
  - npm run typecheck, npm test (271), npm run build в apps/autoparts — пройдено.
  - bash scripts/test.sh — пройдено.
  - Встроенный браузер — поле в состоянии focus-visible; зазоры до текста сверху и снизу по 6 px.
  - Светлая RU, тёмная RU и тёмная AR/RTL — активное поле проверено.
deploy_url: null
---

Notes for editor:
- What changed: Внутренний outline 2 px с offset -2 px, зазоры 6 px и отступы текста внутри select. Выбор филиала не изменён.
- Where to verify: Учебный магазин, поле «Текущий филиал»; выделить с клавиатуры.
- Risks: Проверка выполнена во встроенном браузере при 706 px, не в нативном Safari. Выкладки нет.
