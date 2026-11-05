// Команда проекта: кого пускать и с какой ролью. Добавляет владелец — по Telegram ID или @нику.
import { Injectable, Optional } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities.js';
import { CONFIG, ROLES } from '../config.js';
import { teamUser } from '../auth/auth.service.js';
import { AuditService } from '../audit/audit.service.js';

// Роли, которые выдаёт экран «Команда». Своя роль проекта — сюда и в ROLES.
export const TEAM_ROLES: string[] = [ROLES.OWNER, ROLES.MEMBER];

export type Invite = { tgId: string | null; username: string | null };

// «123456789» → Telegram ID, «@name» / «name» / «t.me/name» → ник. Остальное — ошибка с подсказкой.
export function parseInvite(raw: string): Invite {
  const v = String(raw || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '');
  if (/^\d{3,20}$/.test(v)) return { tgId: v, username: null };
  if (/^[a-z][a-z0-9_]{4,31}$/i.test(v)) return { tgId: null, username: v.toLowerCase() };
  throw new AppError(400, 'team.badInvite', 'Укажите Telegram ID (только цифры) или @ник');
}

@Injectable()
export class TeamService {
  constructor(@InjectRepository(User) private users: Repository<User>, @Optional() private audit?: AuditService) {}

  async list() {
    const rows = await this.users.find({ order: { active: 'DESC', createdAt: 'ASC' } });
    return rows.map(teamUser);
  }

  async invite(actor: User | null, who: string, role: string = ROLES.MEMBER, name?: string) {
    if (!TEAM_ROLES.includes(role)) throw new AppError(400, 'team.badRole', 'Неизвестная роль');
    const inv = parseInvite(who);
    const existing = await this.users.findOne({ where: inv.tgId ? { tgId: inv.tgId } : { username: inv.username! } });
    if (existing?.active) throw new AppError(409, 'team.exists', 'Этот человек уже в команде');
    const user = existing ?? this.users.create({ ...inv, role });
    user.active = true;
    user.role = role;
    if (name?.trim() && !user.name) user.name = name.trim().slice(0, 120);
    const saved = await this.users.save(user);
    await this.audit?.record(actor, existing ? 'team.restore' : 'team.invite', { type: 'user', id: saved.id }, { who: inv.username ? '@' + inv.username : inv.tgId, role });
    return teamUser(saved);
  }

  async update(actor: User, id: number, patch: { role?: string; active?: boolean; name?: string }) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new AppError(404, 'team.notFound', 'Нет такого участника');
    const fixed = !!user.tgId && CONFIG.ownerTgIds.includes(user.tgId);
    if (user.source === 'crm' && (patch.role !== undefined || patch.active !== undefined)) {
      throw new AppError(400, 'team.fromCrm', 'Участник из crm.nurtech.dev: роль и доступ меняются там');
    }
    if (patch.role !== undefined && patch.role !== user.role) {
      if (!TEAM_ROLES.includes(patch.role)) throw new AppError(400, 'team.badRole', 'Неизвестная роль');
      if (user.id === actor.id) throw new AppError(400, 'team.selfRole', 'Свою роль менять нельзя: попросите другого владельца');
      if (fixed) throw new AppError(400, 'team.fixedOwner', 'Владелец из OWNER_TG_IDS: роль задаётся в настройках сервера');
      await this.audit?.record(actor, 'team.role', { type: 'user', id: user.id }, { from: user.role, to: patch.role });
      user.role = patch.role;
    }
    if (patch.active !== undefined && patch.active !== user.active) {
      if (!patch.active && user.id === actor.id) throw new AppError(400, 'team.selfDisable', 'Себя отключить нельзя');
      if (!patch.active && fixed) throw new AppError(400, 'team.fixedOwner', 'Владелец из OWNER_TG_IDS: отключается в настройках сервера');
      await this.audit?.record(actor, patch.active ? 'team.enable' : 'team.disable', { type: 'user', id: user.id });
      user.active = patch.active;
    }
    if (patch.name !== undefined) user.name = patch.name.trim().slice(0, 120) || null;
    return teamUser(await this.users.save(user));
  }
}
