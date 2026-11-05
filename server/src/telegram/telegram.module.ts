import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities.js';
import { AlertService } from '../common/alerts.service.js';
import { NotifyService } from './notify.service.js';
import { TelegramService } from './telegram.service.js';

// Глобальный: TelegramService, NotifyService и AlertService (ошибки сервера в Telegram) инжектируются везде.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [TelegramService, NotifyService, AlertService],
  exports: [TelegramService, NotifyService, AlertService],
})
export class TelegramModule {}
