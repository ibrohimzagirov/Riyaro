---
project: autoparts
public: false
type: fix
audience: team
title: Исправления по аудиту 6 — импорт, машина и рабочие кабинеты
summary: Мастер импорта сохраняет шаг, выбранная машина восстанавливается после обновления. Кабинеты магазина и сервиса получили понятное меню и более компактные рабочие экраны.
user_impact:
  - Заказы магазина открываются отдельно после пункта «Другие магазины»; сообщения остаются вторыми.
  - Ошибки формы сервиса показывают конкретное поле и сохраняют введённый текст.
  - На телефоне шапка не переносит кнопки, на компьютере склад представлен таблицей.
  - В сервисе суммы обозначены в SAR; номера заказов различаются.
screenshots:
  - artifacts/screens/audit-six/store-desktop-1440.png
  - artifacts/screens/audit-six/store-mobile-375.png
  - artifacts/screens/audit-six/buyer-en-dark-430.png
  - artifacts/screens/audit-six/buyer-ar-dark-430.png
checks:
  - "apps/autoparts: npm test — 281 passed, 0 failed"
  - "apps/autoparts: npm run typecheck — passed"
  - "apps/autoparts: npm run build — passed"
  - "bash scripts/test.sh — passed"
  - "git diff --check — passed"
  - "Локальный браузер: импорт с ошибкой и успешным применением, восстановление машины, корзина 84→126→84 SAR, форма обслуживания, отдельные заказы"
  - "Шапка покупателя: 320/375/390/430 px, RU/EN/AR, светлая/тёмная темы — 24 проверки без горизонтального переполнения"
deploy_url: null
---

Notes for editor:
- What changed: Реализация A01–A17 с границами проверки в docs/audit-six.md. Сохранён выбранный пользователем порядок меню.
- Where to verify: Локальная версия на http://127.0.0.1:3001; учебные кабинеты покупателя, магазина и сервиса.
- Risks: Физический iOS/Android, 200% масштаб, полный WCAG и внешние интеграции не проверены. Проверки интерфейса ручные. Изменение не выложено на сервер; карточка не для публичного поста.
