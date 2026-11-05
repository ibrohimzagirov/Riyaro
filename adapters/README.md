# Связь с crm.nurtech.dev для проектов не из шаблона

Проекты из шаблона уже связаны модулем `server/src/crm-link`. Для остальных стеков — один файл без зависимостей,
который копируется в проект как есть: `node/crm-link.mjs` (Express, чистый Node, Telegraf, Node 18+) и
`python/crm_link.py` (aiohttp, FastAPI, python-telegram-bot, Python 3.9+). Договор у всех один
(`docs/project-link.md` в nurtech-crm), обновлять файл — копией из шаблона, не правкой на месте.

## Что подключить в проекте

1. **Ручка статуса** `GET /api/crm/status` — CRM опрашивает её раз в 5 минут по ключу. Без ключа связи — 404,
   с чужим — 401. Передайте функции цифр: `users` → `{ total, active7d }`, `db` → жива ли база, `staleJobs` → имена
   зависших задач. Ничего из этого нет — ручка всё равно отдаёт версию и ошибки.
2. **Запуск** — `boot()` после старта: CRM видит выкладку и версию (`REVISION` или своя).
3. **Ошибки сервера** — `alert(err, where)` в общем обработчике ошибок и для необработанных исключений:
   CRM шлёт их в чат разработки проекта своим ботом; повторы за 10 минут склеиваются.
4. **Отзывы** (если есть интерфейс) — `feedback(text, { from, page })`.
5. **Ключ** — `CRM_LINK_TOKEN` в окружении (compose: `CRM_LINK_TOKEN: ${CRM_LINK_TOKEN:-}`). Выдаёт и кладёт в
   `/opt/<slug>/.env` команда `nurtech-project link <slug>`; папка другая — положите строку сами тем же способом.
6. **Прод в CRM** — `nurtech-project set <slug> --prod https://…`: CRM опрашивает только https и публичные адреса.
   Бот без входящего HTTP (long polling) — без ручки статуса: только `boot` и `alert`.

```js
// Express
import { createCrmLink } from './crm-link.mjs';
const crm = createCrmLink({ app: 'Azkar', revision: process.env.REVISION, users: async () => ({ total: await countUsers() }) });
app.get('/api/crm/status', crm.statusHandler);
app.use((err, req, res, next) => { void crm.alert(err, { where: `${req.method} ${req.path}` }); next(err); });
process.on('unhandledRejection', (e) => void crm.alert(e, { where: 'unhandledRejection' }));
app.listen(port, () => void crm.boot());
```

```python
# aiohttp / FastAPI
from crm_link import CrmLink
crm = CrmLink(app="Neurogate", revision=os.environ.get("REVISION"), users=lambda: {"total": count_users()})
app.router.add_get("/api/crm/status", crm.aiohttp_handler)            # aiohttp
# @app.get("/api/crm/status")                                           # FastAPI
# def crm_status(authorization: str = Header("")): return crm.fastapi_status(authorization)
crm.boot()
# в обработчике ошибок: crm.alert(exc, where=f"{request.method} {request.path}")
```

Готово, когда `nurtech-project status <slug>` показывает «связь: версия …». Тесты: `node --test adapters/node`,
`python3 -m unittest discover adapters/python`.
