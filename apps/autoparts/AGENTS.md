# Область импортированного приложения

Корневой [AGENTS.md](../../AGENTS.md) остаётся источником организационных правил, CRM policy, паспорта и отправки. Заказчик06.11.2026 явно разрешил сохранить готовую реализацию отдельным Next.js/React-приложением в этой папке без переписывания на Angular/NestJS. Это исключение ограничено `apps/autoparts`; стек `server/` и `web/` не меняется. Здесь применяются существующие TypeScript/Next.js и PostgreSQL миграции, проверки `npm test`, `npm run typecheck`, `npm run build`. Исторические задания в docs фиксируют контекст продукта и не отменяют текущие правила отправки.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Изображения деталей — предпочтение пользователя от 19.11.2026

По прямому указанию пользователя картинки деталей и подобные товарные иллюстрации создавать и редактировать через встроенный ImageGen. Не заменять их самодельными SVG, CSS-рисунками или схемами из кода. Это правило относится к иллюстрациям, а не к обычным иконкам интерфейса. Сохранять итоговые изображения в проекте, записывать промпты и проверять читаемость превью в обеих темах. Учебные изображения не выдавать за фотографии конкретного товара или точные заводские схемы по VIN. Если ImageGen недоступен, сообщить об этом, а не молча менять способ создания изображений.
