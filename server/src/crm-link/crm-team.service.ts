// Раз в 10 минут (и через 20 секунд после запуска) — команда проекта из CRM, под замком задачи (jobs.run).
import { Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CONFIG, ROLES } from '../config.js';
import { User } from '../entities.js';
import { AuditService } from '../audit/audit.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { CrmLinkService } from './crm-link.service.js';
import { CrmMember, planTeamSync } from './team-sync.js';

@Injectable()
export class CrmTeamService implements OnApplicationBootstrap {
  private log = new Logger('CrmTeam');

  constructor(
    @InjectRepository(User) private users: Repository<User>,
    private link: CrmLinkService,
    private jobs: JobsService,
    @Optional() private audit?: AuditService,
  ) {}

  onApplicationBootstrap() {
    if (!this.link.enabled || !CONFIG.background) return;
    setTimeout(() => void this.tick(), 20_000).unref?.();
  }

  @Interval(600_000)
  tick() {
    if (!this.link.enabled) return;
    return this.jobs.run('crm-team', () => this.sync(), { everySec: 600 });
  }

  async sync() {
    const { members } = await this.link.request<{ members: CrmMember[] }>('GET', '/api/link/team');
    const plan = planTeamSync(await this.users.find(), members, CONFIG.ownerTgIds);
    for (const row of plan.create) {
      const u = await this.users.save(this.users.create(row));
      await this.audit?.record(null, 'crm.team.add', { type: 'user', id: u.id }, { role: u.role, crmUserId: u.crmUserId });
    }
    for (const { user, patch } of plan.update) {
      await this.users.update({ id: user.id }, patch);
      await this.audit?.record(null, 'crm.team.update', { type: 'user', id: user.id }, patch as Record<string, unknown>);
    }
    for (const u of plan.disable) {
      // CRM_TEAM_REMOVE: disable — вход отключён; demote — снова местный участник (продукт с открытой регистрацией).
      const patch = CONFIG.crmTeamRemove === 'demote' ? { role: ROLES.MEMBER, source: 'local', crmUserId: null } : { active: false };
      await this.users.update({ id: u.id }, patch);
      await this.audit?.record(null, 'crm.team.remove', { type: 'user', id: u.id }, { mode: CONFIG.crmTeamRemove });
    }
    const n = plan.create.length + plan.update.length + plan.disable.length;
    if (n) this.log.log(`команда из CRM: +${plan.create.length}, изменено ${plan.update.length}, отключено ${plan.disable.length}`);
    return plan;
  }
}
