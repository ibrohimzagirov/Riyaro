import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities.js';
import { CrmLinkService } from './crm-link.service.js';
import { CrmStatusController } from './crm-status.controller.js';
import { CrmTeamService } from './crm-team.service.js';
import { FeedbackController } from './feedback.controller.js';

// Связь с crm.nurtech.dev. Глобальный: CrmLinkService нужен AlertService (ошибки — через CRM).
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [CrmStatusController, FeedbackController],
  providers: [CrmLinkService, CrmTeamService],
  exports: [CrmLinkService],
})
export class CrmLinkModule {}
