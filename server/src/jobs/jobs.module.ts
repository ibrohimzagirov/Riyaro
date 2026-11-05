import { Global, Module } from '@nestjs/common';
import { JobsService } from './jobs.service.js';

// Глобальный: JobsService.run() в любом сервисе с @Cron / @Interval.
@Global()
@Module({ providers: [JobsService], exports: [JobsService] })
export class JobsModule {}
