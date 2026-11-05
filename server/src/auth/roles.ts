// Доступ по ролям: @UseGuards(JwtGuard, RolesGuard) + @Roles(ROLES.OWNER, 'admin') на контроллере или методе.
// Роли проекта — в ROLES (config.ts); добавили роль — добавьте её и в TEAM_ROLES, если её выдаёт экран «Команда».
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { User } from '../entities.js';

const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const need = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!need?.length) return true;
    const user: User | undefined = ctx.switchToHttp().getRequest().user;
    if (!user || !need.includes(user.role)) throw new ForbiddenException('Недостаточно прав');
    return true;
  }
}
