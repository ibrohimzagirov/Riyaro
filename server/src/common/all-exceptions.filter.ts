// Единый перехватчик ошибок: нормализует тело ответа к
// { statusCode, message, code, ... } и пишет структурный лог. 5xx — со
// стектрейсом (это наши баги), 4xx — короткой строкой (это ввод клиента).
// Сохраняет кастомные поля HttpException (например code:'PROOF_REQUIRED'),
// чтобы фронт продолжал их читать. В каждом ответе-ошибке — requestId; 5xx уходят в Telegram (AlertService).
import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AlertService } from './alerts.service.js';
import { defaultCode } from './app-error.js';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  constructor(private readonly alerts?: AlertService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let resp: any = { message: 'Внутренняя ошибка сервера' };
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      resp = typeof r === 'string' ? { message: r } : { ...(r as object) };
    }
    const requestId: string | undefined = (req as any).id;
    const payload = { statusCode: status, ...resp, code: resp.code ?? defaultCode(status), ...(requestId ? { requestId } : {}) };

    const where = `${req.method} ${req.originalUrl || req.url}`;
    if (status >= 500) {
      // Серверная ошибка — наш баг: стектрейс в журнал и оповещение в Telegram.
      this.logger.error(`${where} → ${status}`, exception instanceof Error ? exception.stack : String(exception));
      void this.alerts?.report(exception, { where, requestId, userId: (req as any).user?.id });
    } else {
      this.logger.warn(`${where} → ${status}: ${JSON.stringify(payload.message ?? payload)}`);
    }
    res.status(status).json(payload);
  }
}
