// Запись в журнал действий одной строкой из любого сервиса:
//   await audit.record(req.user, 'team.role', { type: 'user', id: u.id }, { from: 'member', to: 'owner' });
// В транзакции — передайте её manager последним аргументом: запись и изменение лягут вместе или не лягут оба.
// Без транзакции запись не роняет основную операцию: сбой уходит в журнал сервера и оповещение.
import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, LessThan, Repository } from 'typeorm';
import type { User } from '../entities.js';
import { AlertService } from '../common/alerts.service.js';
import { currentRequestId } from '../common/request-context.js';
import { AuditEvent } from './audit.entity.js';

export type AuditTarget = { type: string; id: string | number } | null;
export type AuditQuery = { action?: string; actorId?: number; targetType?: string; targetId?: string; before?: number; limit?: number };

const who = (u: Pick<User, 'name' | 'username' | 'tgId'>) => u.name || (u.username ? '@' + u.username : u.tgId ? 'ID ' + u.tgId : null);

@Injectable()
export class AuditService {
  private log = new Logger('Audit');

  constructor(@InjectRepository(AuditEvent) private events: Repository<AuditEvent>, @Optional() private alerts?: AlertService) {}

  async record(actor: User | null, action: string, target: AuditTarget = null, data: Record<string, unknown> | null = null, manager?: EntityManager) {
    const row = {
      actorId: actor?.id ?? null, actorName: actor ? who(actor) : null, action,
      targetType: target?.type ?? null, targetId: target ? String(target.id) : null, data, requestId: currentRequestId() ?? null,
    };
    if (manager) return manager.getRepository(AuditEvent).save(row);
    try {
      return await this.events.save(row);
    } catch (e) {
      this.log.error(`не записалось ${action}: ${(e as Error).message}`);
      void this.alerts?.report(e, { where: `audit ${action}` });
      return null;
    }
  }

  // Новые сверху, курсор — id последней показанной записи: { items, next } (next = null — дальше пусто).
  async list(q: AuditQuery = {}) {
    const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200);
    const where: Record<string, unknown> = {};
    if (q.action) where.action = q.action;
    if (q.actorId) where.actorId = Number(q.actorId);
    if (q.targetType) where.targetType = q.targetType;
    if (q.targetId) where.targetId = String(q.targetId);
    if (q.before) where.id = LessThan(Number(q.before));
    const rows = await this.events.find({ where, order: { id: 'DESC' }, take: limit + 1 });
    const items = rows.slice(0, limit);
    return { items, next: rows.length > limit ? items[items.length - 1].id : null };
  }
}
