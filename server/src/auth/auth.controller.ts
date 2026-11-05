import { Body, Controller, Get, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService, publicUser } from './auth.service.js';
import type { TgLoginData } from './auth.service.js';
import { JwtGuard } from './jwt.guard.js';
import { CONFIG } from '../config.js';
import type { AuthedRequest } from '../common/authed-request.js';

@Controller('api')
export class AuthController {
  constructor(private auth: AuthService) {}

  // Публичные настройки для страницы входа.
  @Get('config')
  config() {
    return { appName: CONFIG.appName, authBotUsername: CONFIG.authBotUsername, devLoginEnabled: CONFIG.allowDevLogin };
  }

  @Post('auth/telegram')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  telegram(@Body() body: TgLoginData) {
    return this.auth.loginWithTelegram(body);
  }

  // Виджет в режиме redirect (data-auth-url): не зависит от колбэка из iframe, который
  // в части браузеров не срабатывает (урок funnel-saas). Токен отдаём в #hash — он не уходит в журналы.
  @Get('auth/telegram-redirect')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  async telegramRedirect(@Query() query: TgLoginData, @Res() res: Response) {
    try {
      const { token } = await this.auth.loginWithTelegram(query);
      return res.redirect(`/login#tg_token=${encodeURIComponent(token)}`);
    } catch (e: any) {
      return res.redirect(`/login#tg_error=${encodeURIComponent(e?.message || 'Telegram-вход не прошёл проверку')}`);
    }
  }

  @Post('auth/magic')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  magic(@Body() body: { token?: string }) {
    return this.auth.loginWithMagic(String(body?.token || ''));
  }

  @Post('auth/dev')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  dev(@Body() body: { tgId?: string; name?: string }) {
    return this.auth.devLogin(String(body?.tgId || '1'), body?.name || 'Разработчик');
  }

  @Get('me')
  @UseGuards(JwtGuard)
  me(@Req() req: AuthedRequest) {
    return publicUser(req.user);
  }
}
