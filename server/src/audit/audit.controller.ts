import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JwtGuard } from '../auth/jwt.guard.js';
import { Roles, RolesGuard } from '../auth/roles.js';
import { ROLES } from '../config.js';
import { AuditService } from './audit.service.js';

class AuditQueryDto {
  @IsOptional() @IsString() @MaxLength(64) action?: string;
  @IsOptional() @IsInt() actorId?: number;
  @IsOptional() @IsString() @MaxLength(32) targetType?: string;
  @IsOptional() @IsString() @MaxLength(64) targetId?: string;
  @IsOptional() @IsInt() before?: number;
  @IsOptional() @IsInt() @Min(1) @Max(200) limit?: number;
}

@Controller('api/audit')
@UseGuards(JwtGuard, RolesGuard)
@Roles(ROLES.OWNER)
export class AuditController {
  constructor(private audit: AuditService) {}

  @Get()
  list(@Query() q: AuditQueryDto) {
    return this.audit.list(q);
  }
}
