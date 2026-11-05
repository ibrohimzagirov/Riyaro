import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'node:path';
import { CONFIG } from './config.js';
import { ALL_ENTITIES } from './entities.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthController } from './health/health.controller.js';
import { TeamModule } from './team/team.module.js';
import { AuditModule } from './audit/audit.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { CrmLinkModule } from './crm-link/crm-link.module.js';
import { TelegramModule } from './telegram/telegram.module.js';
import { BACKGROUND_MODULES } from './common/background.js';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: CONFIG.databaseUrl,
      entities: ALL_ENTITIES,
      synchronize: false,
      migrations: [join(import.meta.dirname, 'migrations', '*.js')],
      migrationsRun: true,
      extra: { max: 10, options: '-c timezone=UTC' },
      logging: ['error', 'warn'],
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 600 }]),
    // Собранный Angular из ../public (в образе — /app/public). index.html без кеша, хешированные ассеты — навсегда.
    ServeStaticModule.forRoot({
      rootPath: join(import.meta.dirname, '..', 'public'),
      exclude: ['/api/{*path}'],
      serveStaticOptions: {
        setHeaders: (res: any, path: string) => {
          if (path.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          else if (/-[0-9A-Z]{8,}\.(js|css)$/i.test(path)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        },
      },
    }),
    AuthModule,
    TelegramModule,
    AuditModule,
    JobsModule,
    CrmLinkModule,
    TeamModule,
    ...BACKGROUND_MODULES,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
