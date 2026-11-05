import { Controller, Get, Optional } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CONFIG } from '../config.js';
import { JobsService } from '../jobs/jobs.service.js';

// /api/health — процесс жив; /api/health/deep — ещё и база отвечает (её проверяют выкладчик и HEALTHCHECK образа)
// и как прошли фоновые задачи. Просроченная задача health не валит: иначе выкладчик откатит исправную версию.
@Controller('api/health')
@SkipThrottle()
export class HealthController {
  constructor(@InjectDataSource() private ds: DataSource, @Optional() private jobs?: JobsService) {}

  @Get()
  health() {
    return { ok: true, app: CONFIG.appName, revision: CONFIG.revision };
  }

  @Get('deep')
  async deep() {
    await this.ds.query('SELECT 1');
    const jobs = (await this.jobs?.status().catch(() => [])) ?? [];
    return { ok: true, db: true, revision: CONFIG.revision, jobs, staleJobs: jobs.filter((j) => j.stale).map((j) => j.name) };
  }
}
