---
project: autoparts
public: true
type: feature
audience: users
title: "Фотографии и маршрут к магазину"
summary: "Карточки показывают фотографии и описания; подтверждённый адрес открывается прямо в Google Maps."
user_impact:
  - "Галерея позволяет посмотреть изображения крупнее."
  - "Есть примеры с фото и без фото, с подтверждённой точкой и без неё."
screenshots:
  - .updatedesk/artifacts/2026-11-06-autoparts/store-location-photos.png
checks:
  - "apps/autoparts: npm test — 226 passed"
  - "apps/autoparts: npm run typecheck"
  - "Chrome: desktop 1440, mobile 390, RU/AR, Europe/Berlin timezone"
deploy_url: https://autoparts.nurtech.dev
---

Notes for editor:
- What changed: Карточки показывают фотографии и описания; подтверждённый адрес открывается прямо в Google Maps.
- Where to verify: https://autoparts.nurtech.dev; кнопка аккаунта и три учебных профиля.
- Risks: Фото иллюстративные. Учебные точки не являются адресами реальных автосервисов. Загрузка своих фото пока не реализована.
