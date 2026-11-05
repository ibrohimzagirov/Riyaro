import { Module } from '@nestjs/common';
import { TeamController } from './team.controller.js';
import { TeamService } from './team.service.js';

// TypeORM-репозиторий User и гварды приходят из глобального AuthModule.
@Module({ controllers: [TeamController], providers: [TeamService], exports: [TeamService] })
export class TeamModule {}
