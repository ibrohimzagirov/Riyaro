# Закрытый демостенд Autoparts

Владелец 06.11.2026 разрешил закрытый стенд приложения из PR #1.
Docker собирает apps/autoparts; исходный Angular/Nest шаблон сохранён, но не обслуживает этот домен.

Режим closed-demo требует PREVIEW_USER, случайный PREVIEW_PASSWORD (не менее 24 символов),
PREVIEW_ORIGIN=https://autoparts.nurtech.dev. Секреты только в /opt/autoparts/.env.
Пароль запрашивается браузером для всех страниц, статических ресурсов и API. API повторно проверяет
пароль, Host и Origin изменяющих запросов. Cookie сессии — Secure, HttpOnly, SameSite=Strict.
Без конфигурации production закрыт. NURTECH_LOCAL_DEMO не используется на сервере.

Внутренний выбор учебной роли остаётся частью демо; тестировщики с общим паролем могут менять
синтетические данные. Не вводить реальные клиентские данные или пароли от других сервисов.
Это не рабочий магазин. Сервер использует отдельный том PostgreSQL 18 проекта autoparts.
Перед новыми миграциями deploy/up.sh сохраняет проверенный gzip-снимок существующей базы.

Проверки: npm test, npm run typecheck, npm run build в apps/autoparts.
Health внутри контейнера: docker exec autoparts-app node preview-health.mjs.
Снаружи / и /api/health/deep без пароля должны отвечать 401, с паролем — 200.
Пуш проверенного main через project-policy.mjs; выкладка только общим folder-app.sh.
CRM link шаблона не подключать: в этой версии Next-приложения адаптер CRM ещё не интегрирован.

Сеть autoparts_internal: 10.251.47.0/24; диапазон проверен по Docker IPAM и маршрутам сервера 06.11.2026. Общие address pools исчерпаны, daemon и чужие сети не меняются.
