// Журнал приложения: в проде — JSON (одна строка на событие, удобно искать), локально — цветной текст.
// Внутри запроса к каждой строке добавляется [req <номер>] — см. request-context.ts.
import { ConsoleLogger } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

export class AppLogger extends ConsoleLogger {
  private tag(message: unknown) {
    const id = currentRequestId();
    return id && typeof message === 'string' ? `[req ${id}] ${message}` : message;
  }
  override log(message: unknown, ...rest: unknown[]) { super.log(this.tag(message), ...(rest as [])); }
  override warn(message: unknown, ...rest: unknown[]) { super.warn(this.tag(message), ...(rest as [])); }
  override error(message: unknown, ...rest: unknown[]) { super.error(this.tag(message), ...(rest as [])); }
}
