import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtGuard } from '../auth/jwt.guard.js';
import { Roles, RolesGuard } from '../auth/roles.js';
import { ROLES } from '../config.js';
import type { AuthedRequest } from '../common/authed-request.js';
import { TEAM_ROLES, TeamService } from './team.service.js';

class InviteDto {
  @IsString() @MaxLength(80) who: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
}

class UpdateDto {
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
}

@Controller('api/team')
@UseGuards(JwtGuard, RolesGuard)
@Roles(ROLES.OWNER)
export class TeamController {
  constructor(private team: TeamService) {}

  @Get()
  async list() {
    return { roles: TEAM_ROLES, users: await this.team.list() };
  }

  @Post()
  invite(@Req() req: AuthedRequest, @Body() dto: InviteDto) {
    return this.team.invite(req.user, dto.who, dto.role, dto.name);
  }

  @Patch(':id')
  update(@Req() req: AuthedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDto) {
    return this.team.update(req.user, id, dto);
  }
}
