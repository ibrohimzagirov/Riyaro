// Пускает только с валидным JWT активного пользователя и кладёт запись User в req.user —
// отключённый владельцем человек теряет доступ сразу, а не когда истечёт токен.
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities.js';
import { ROLES } from '../config.js';

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private jwt: JwtService, @InjectRepository(User) private users: Repository<User>) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('Нет токена');
    let payload: { sub?: number };
    try { payload = await this.jwt.verifyAsync(token); } catch { throw new UnauthorizedException('Токен недействителен'); }
    // Только сессионный токен: у ссылки входа (magic) нет sub — без проверки findOne({ id: undefined }) вернул бы кого попало.
    if (!Number.isInteger(payload?.sub)) throw new UnauthorizedException('Токен недействителен');
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || !user.active) throw new UnauthorizedException('Доступ отключён');
    req.user = user;
    return true;
  }
}

@Injectable()
export class OwnerGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const user: User | undefined = ctx.switchToHttp().getRequest().user;
    if (user?.role !== ROLES.OWNER) throw new ForbiddenException('Только для владельца');
    return true;
  }
}
