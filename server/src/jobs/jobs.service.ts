// Фоновая задача под замком: при выкладке и откате живут две копии приложения, и без замка каждая
// @Cron-задача выполнилась бы дважды (два дайджеста, два списания). Замок — advisory lock Postgres на имя задачи:
// кто взял, тот выполняет, остальные пропускают. Ошибка задачи не роняет процесс: журнал + Telegram + job_runs.
//   @Cron('0 9 * * *', { timeZone: CONFIG.businessTz })
//   digest() { return this.jobs.run('digest', () => this.sendDigest(), { everySec: 86400 }); }
import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AlertService } from '../common/alerts.service.js';
import { JobRun } from './job-run.entity.js';

export type JobResult = 'ok' | 'failed' | 'skipped';

@Injectable()
export class JobsService {
  private log = new Logger('Jobs');

  constructor(@InjectDataSource() private ds: DataSource, @Optional() private alerts?: AlertService) {}

  async run(name: string, fn: () => Promise<unknown> | unknown, opts: { everySec?: number } = {}): Promise<JobResult> {
    const qr = this.ds.createQueryRunner();
    await qr.connect();
    try {
      const [{ locked }] = await qr.query('SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [`job:${name}`]);
      if (!locked) { this.log.log(`${name}: выполняется в другой копии, пропускаю`); return 'skipped'; }
      const repo = this.ds.getRepository(JobRun);
      const started = new Date();
      await repo.upsert({ name, startedAt: started, everySec: opts.everySec ?? null }, ['name']);
      try {
        await fn();
        await repo.update({ name }, { okAt: new Date(), error: null, durationMs: Date.now() - started.getTime(), runs: () => 'runs + 1' });
        return 'ok';
      } catch (e) {
        const msg = (e as Error)?.message || String(e);
        this.log.error(`${name}: ${msg}`, (e as Error)?.stack);
        await repo.update({ name }, { failedAt: new Date(), error: msg.slice(0, 500), durationMs: Date.now() - started.getTime(), runs: () => 'runs + 1' });
        void this.alerts?.report(e, { where: `задача ${name}` });
        return 'failed';
      } finally {
        await qr.query('SELECT pg_advisory_unlock(hashtext($1))', [`job:${name}`]);
      }
    } finally {
      await qr.release();
    }
  }

  // Для /api/health/deep: просроченные задачи видны, но health не валят — по нему выкладчик откатывает версию.
  async status(now = Date.now()) {
    const rows = await this.ds.getRepository(JobRun).find({ order: { name: 'ASC' } });
    return rows.map((r) => ({
      name: r.name, okAt: r.okAt, failedAt: r.failedAt, error: r.error,
      stale: !!r.everySec && (!r.okAt || now - new Date(r.okAt).getTime() > r.everySec * 3000),
    }));
  }
}
