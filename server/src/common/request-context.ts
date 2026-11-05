// Номер запроса: приходит в X-Request-Id от nginx/клиента или создаётся здесь, уходит в заголовок ответа,
// в каждую строку журнала по этому запросу и в тело ошибки. Человек пишет «ошибка a7f3c2e1» —
// `docker logs <app> | grep a7f3c2e1` показывает всё, что было с этим запросом.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

type Ctx = { id: string };
const store = new AsyncLocalStorage<Ctx>();

export const currentRequestId = (): string | undefined => store.getStore()?.id;

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const given = String(req.headers['x-request-id'] || '');
  const id = /^[\w-]{6,64}$/.test(given) ? given : randomBytes(4).toString('hex');
  (req as any).id = id;
  res.setHeader('X-Request-Id', id);
  store.run({ id }, next);
}
