// =============================================================
// Вход через Telegram (Login Widget) или одноразовую ссылку из CLI + JWT сессии.
// Пускаем владельцев из OWNER_TG_IDS и тех, кто уже есть в users (их добавляет владелец на экране «Команда»
// по Telegram ID или @нику; приглашённый по нику получает свой ID при первом входе через Telegram).
// hash от Telegram — HMAC-SHA256 полей с ключом SHA256(токен бота): без токена не подделать.
// =============================================================
import { ForbiddenException, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { LoginLink, User } from '../entities.js';
import { CONFIG, ROLES } from '../config.js';
import { AuditService } from '../audit/audit.service.js';

export interface TgLoginData {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number | string;
  hash: string;
}

export function telegramHash(data: Omit<TgLoginData, 'hash'>, botToken: string): string {
  const checkString = Object.keys(data).sort()
    .filter((k) => (data as any)[k] !== undefined && (data as any)[k] !== null)
    .map((k) => `${k}=${(data as any)[k]}`).join('\n');
  const secret = createHash('sha256').update(botToken).digest();
  return createHmac('sha256', secret).update(checkString).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(LoginLink) private links: Repository<LoginLink>,
    private jwt: JwtService,
    @Optional() private audit?: AuditService,
  ) {}

  verifyTelegramHash(data: TgLoginData): boolean {
    if (!CONFIG.authBotToken || !data?.hash) return false;
    const { hash, ...fields } = data;
    const want = telegramHash(fields, CONFIG.authBotToken);
    const got = String(hash);
    return want.length === got.length && timingSafeEqual(Buffer.from(want), Buffer.from(got));
  }

  async loginWithTelegram(data: TgLoginData) {
    if (!this.verifyTelegramHash(data)) throw new UnauthorizedException('Подпись Telegram не сошлась');
    if (Date.now() / 1000 - Number(data.auth_date) > 86400) throw new UnauthorizedException('Данные входа устарели');
    const name = [data.first_name, data.last_name].filter(Boolean).join(' ');
    return this.issueFor(String(data.id), name, data.username, data.photo_url);
  }

  // Одноразовая ссылка (15 минут) — запасной путь, пока нет бота или Telegram недоступен.
  async loginWithMagic(token: string) {
    let p: { magic?: string; n?: string };
    try { p = await this.jwt.verifyAsync(token); } catch { throw new UnauthorizedException('Ссылка входа устарела — попросите новую'); }
    if (!p.magic || !p.n) throw new UnauthorizedException('Неверная ссылка входа');
    // Вставка nonce атомарна: вторая попытка упадёт на первичном ключе.
    const rows = await this.links.query('INSERT INTO login_links (nonce, "tgId") VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING nonce', [p.n, p.magic]);
    if (!rows.length) throw new UnauthorizedException('Ссылка уже использована');
    return this.issueFor(String(p.magic));
  }

  async devLogin(tgId: string, name: string) {
    if (!CONFIG.allowDevLogin) throw new UnauthorizedException('Dev-вход выключен');
    return this.issueFor(tgId, name);
  }

  private async issueFor(tgId: string, name?: string, username?: string | null, photoUrl?: string | null) {
    const isOwner = CONFIG.ownerTgIds.includes(tgId);
    let user = await this.users.findOne({ where: { tgId } });
    const nick = username?.replace(/^@/, '').toLowerCase();
    if (!user && nick) {
      // Приглашён по @нику: ник подтверждён подписью Telegram — привязываем ID к этой записи.
      user = await this.users.findOne({ where: { username: nick, tgId: IsNull() } });
      if (user) user.tgId = tgId;
    }
    if (!user && !isOwner) {
      throw new ForbiddenException(`Нет доступа. Попросите владельца добавить вас (Telegram ID ${tgId}).`);
    }
    if (user && !user.active && !isOwner) throw new ForbiddenException('Доступ отключён владельцем');
    if (!user) user = this.users.create({ tgId, role: ROLES.OWNER });
    if (isOwner) { user.role = ROLES.OWNER; user.active = true; }
    if (nick) user.username = nick;
    if (name && !user.name) user.name = name;
    if (photoUrl) user.photoUrl = photoUrl;
    user.lastLoginAt = new Date();
    await this.users.save(user);
    await this.audit?.record(user, 'auth.login', { type: 'user', id: user.id });
    const token = await this.jwt.signAsync({ sub: user.id });
    return { token, user: publicUser(user) };
  }
}

export function publicUser(u: User) {
  return { id: u.id, tgId: u.tgId, username: u.username, name: u.name, photoUrl: u.photoUrl, role: u.role };
}

// Для экрана «Команда»: плюс включён ли доступ и когда человек входил.
export function teamUser(u: User) {
  return { ...publicUser(u), active: u.active, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt, source: u.source, fixedOwner: !!u.tgId && CONFIG.ownerTgIds.includes(u.tgId) };
}
