---
project: autoparts
public: false
type: feature
audience: users
title: Карточка товара открывается из моего склада
summary: Нажатие на позицию склада открывает ту же карточку товара, что используется в переписке. После закрытия сохраняются поиск и место в списке.
user_impact:
  - Цена, наличие, остаток, филиал и упаковка доступны прямо из строки товара.
  - Карточка доступна с клавиатуры и на телефоне.
screenshots:
  - artifacts/screens/inventory-card/light.png
  - artifacts/screens/inventory-card/dark.png
  - artifacts/screens/inventory-card/mobile-ar.png
checks:
  - "apps/autoparts: npx tsx --test tests/seller.test.ts — 11 passed"
  - "apps/autoparts: npm test — 318 passed"
  - "apps/autoparts: npm run typecheck"
  - "apps/autoparts: npm run build"
  - "bash scripts/test.sh"
  - "git diff --check"
  - "IAB 1440x900: светлая и тёмная темы, открытие нажатием на цену в строке и клавишей Enter"
  - "Закрытие кнопкой и Escape: поиск сохранён, фокус возвращён, scrollY 127 до и после"
  - "IAB 375x812: арабская карточка, без горизонтального переполнения"
deploy_url: null
---

Notes for editor:
- What changed: SellerWorkspace открывает общий ConversationProduct с подписями склада. Новый read-only seller/inventory/:id выдаёт актуальные данные только своего магазина и разрешённого выбранного филиала, включая собственные неопубликованные позиции. Публикация и остатки не изменяются.
- Where to verify: Мой склад → нажать на позицию или её цену → Карточка товара → Вернуться на склад. В учебном примере DEMO-OIL-001: 39 SAR, остаток 6.
- Risks: фотографии показываются при наличии в источнике, иначе значок детали. Проверены учебные данные; реальная CRM не подключалась. Проверка Safari прервана пользовательским управлением окном, успешной проверкой не считается. Push и deploy не выполнены.
