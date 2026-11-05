// GET /api/crm/status — CRM раз в 5 минут спрашивает, как живёт проект: версия, база, пользователи, ошибки, задачи.
// Только с ключом связи этого проекта (Bearer CRM_LINK_TOKEN); без ключа связи — 404, как будто ручки нет.
import { Controller, Get, Headers, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import { timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
import { CONFIG } from '../config.js';
import { AlertService } from '../common/alerts.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { CrmLinkService } from './crm-link.service.js';

export function sameToken(given: string, want: string) {
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

@Controller('api/crm')
@SkipThrottle()
export class CrmStatusController {
  constructor(
    @InjectDataSource() private ds: DataSource,
    private link: CrmLinkService,
    @Optional() private alerts?: AlertService,
    @Optional() private jobs?: JobsService,
  ) {}

  @Get('status')
  async status(@Headers('authorization') auth = '') {
    if (!this.link.enabled) throw new NotFoundException();
    if (!sameToken(auth.replace(/^Bearer\s+/i, ''), CONFIG.crmLinkToken)) throw new UnauthorizedException('Ключ связи не подходит');
    let db = true;
    let total: number | null = null, active7d: number | null = null;
    try {
      const [row] = await this.ds.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE "lastLoginAt" > now() - interval '7 days')::int AS active FROM users WHERE active`);
      total = row.total; active7d = row.active;
    } catch { db = false; }
    const jobs = db ? ((await this.jobs?.status().catch(() => [])) ?? []) : [];
    return {
      schemaVersion: 1, app: CONFIG.appName, revision: CONFIG.revision, startedAt: this.link.startedAt.toISOString(), db,
      users: { total, active7d }, errors24h: this.alerts?.errors24h() ?? null,
      staleJobs: jobs.filter((j) => j.stale).map((j) => j.name), pendingEvents: this.link.pending(),
    };
  }
}
