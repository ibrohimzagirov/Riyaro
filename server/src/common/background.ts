// Фоновые задачи: @Cron('0 9 * * *') / @Interval(60_000) в своих сервисах (@nestjs/schedule).
// NO_BACKGROUND=1 — модуль не подключается и задачи не срабатывают (CLI, тесты, вторая копия приложения).
import { ScheduleModule } from '@nestjs/schedule';
import { CONFIG } from '../config.js';

export const BACKGROUND_MODULES = CONFIG.background ? [ScheduleModule.forRoot()] : [];
