// Ошибка с кодом для перевода в вебе: сервер отдаёт { code, params, message }, веб показывает t('err.<code>', params)
// на языке пользователя, а message (по-русски) — запасной текст и строка для журнала.
//   throw new AppError(409, 'team.exists', 'Этот человек уже в команде');
//   throw new AppError(400, 'order.minSum', `Минимальная сумма — ${min}`, { min });
import { HttpException } from '@nestjs/common';

export class AppError extends HttpException {
  constructor(status: number, readonly code: string, message: string, readonly params?: Record<string, string | number>) {
    super({ message, code, ...(params ? { params } : {}) }, status);
  }
}

// Код по статусу, если сервис его не задал: веб переводит хотя бы общий смысл.
export function defaultCode(status: number): string {
  if (status >= 500) return 'server';
  return ({ 400: 'validation', 401: 'auth', 403: 'forbidden', 404: 'notFound', 409: 'conflict', 413: 'tooLarge', 429: 'throttled' } as Record<number, string>)[status] ?? 'request';
}
