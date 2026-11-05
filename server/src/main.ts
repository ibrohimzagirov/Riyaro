import 'reflect-metadata';
import compression from 'compression';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { AlertService } from './common/alerts.service.js';
import { AppLogger } from './common/app-logger.js';
import { requestContext } from './common/request-context.js';
import { CONFIG, configProblems } from './config.js';

async function bootstrap() {
  const problems = configProblems(CONFIG);
  if (problems.length) {
    console.error(`❌ Настройки не прошли проверку (server/.env):\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: new AppLogger({ json: CONFIG.production }) });
  const alerts = app.get(AlertService);
  // Ошибки вне запросов (таймеры, бот, забытый await) тоже доходят до Telegram, процесс не падает молча.
  process.on('unhandledRejection', (e) => { console.error('unhandledRejection', e); void alerts.report(e, { where: 'unhandledRejection' }); });
  app.use(requestContext);
  // За nginx-proxy: доверяем одному хопу — rate-limit и журналы видят настоящий IP.
  app.set('trust proxy', 1);
  app.use(compression());
  // CSP/frameguard выключены — ломают inline-стили Angular/Taiga и Telegram-виджет.
  // COOP same-origin-allow-popups — Telegram Login открывает OAuth-окно и должен вернуть результат.
  app.use(helmet({
    contentSecurityPolicy: false,
    frameguard: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
  }));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, transformOptions: { enableImplicitConversion: true } }));
  app.useGlobalFilters(new AllExceptionsFilter(alerts));
  // SIGTERM при выкладке: закрываем пул БД и доводим запросы.
  app.enableShutdownHooks();
  await app.listen(CONFIG.port);
  console.log(`✅ ${CONFIG.appName} на http://localhost:${CONFIG.port}`);
  if (CONFIG.allowDevLogin) console.log('⚠️  ALLOW_DEV_LOGIN=1 — вход без Telegram (только для разработки!)');
  if (!CONFIG.ownerTgIds.length) console.log('⚠️  OWNER_TG_IDS не задан — войти сможет только тот, кого уже добавили');
}
bootstrap();
