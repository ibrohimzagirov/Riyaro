// Отзыв пользователя из интерфейса: в CRM к проекту (оттуда — в чат разработки), без связи — владельцам в Telegram.
import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtGuard } from '../auth/jwt.guard.js';
import type { AuthedRequest } from '../common/authed-request.js';
import { NotifyService } from '../telegram/notify.service.js';
import { esc } from '../telegram/telegram.service.js';
import { CONFIG } from '../config.js';
import { CrmLinkService } from './crm-link.service.js';

class FeedbackDto {
  @IsString() @MinLength(3) @MaxLength(2000) text: string;
  @IsOptional() @IsString() @MaxLength(200) page?: string;
}

@Controller('api/feedback')
@UseGuards(JwtGuard)
export class FeedbackController {
  constructor(private link: CrmLinkService, private notify: NotifyService) {}

  @Post()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async send(@Req() req: AuthedRequest, @Body() dto: FeedbackDto) {
    const u = req.user;
    const from = u.name || (u.username ? '@' + u.username : `ID ${u.tgId}`);
    if (this.link.enabled) {
      // Не дошло сейчас — CrmLinkService повторит сам.
      await this.link.send('feedback', { text: dto.text, page: dto.page, from, userId: u.id });
      return { ok: true, via: 'crm' };
    }
    await this.notify.notifyOwners(`<b>Отзыв</b> · ${esc(CONFIG.appName)}\n${esc(dto.text)}\nот ${esc(from)}${dto.page ? `, страница ${esc(dto.page)}` : ''}`);
    return { ok: true, via: 'telegram' };
  }
}
