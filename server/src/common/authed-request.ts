import type { Request } from 'express';
import type { User } from '../entities.js';

// Запрос после JwtGuard: в req.user — актуальная запись пользователя из БД.
export interface AuthedRequest extends Request {
  user: User;
}
