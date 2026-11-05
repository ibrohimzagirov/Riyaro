// Уведомления команде в Telegram: кому (id пользователей или все владельцы), кроме автора действия.
//   await notify.notifyOwners(`Оплата от <b>${esc(client)}</b>`, { exceptUserId: req.user.id, buttons });
// Человек должен один раз написать боту /start, иначе Telegram не даст боту написать первым.
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, IsNull, Repository } from 'typeorm';
import { User } from '../entities.js';
import { ROLES } from '../config.js';
import { TelegramService, TgButton } from './telegram.service.js';

type Opts = { exceptUserId?: number; buttons?: TgButton[][]; silent?: boolean };
const PAUSE_MS = 40; // ~25 сообщений в секунду — ниже общего лимита Telegram

@Injectable()
export class NotifyService {
  constructor(@InjectRepository(User) private users: Repository<User>, private tg: TelegramService) {}

  async notifyUsers(userIds: number[], text: string, opts: Opts = {}): Promise<number> {
    const ids = [...new Set(userIds)].filter((id) => id !== opts.exceptUserId);
    if (!ids.length || !this.tg.enabled) return 0;
    return this.sendAll(await this.users.find({ where: { id: In(ids), active: true, tgId: Not(IsNull()) } }), text, opts);
  }

  async notifyOwners(text: string, opts: Opts = {}): Promise<number> {
    if (!this.tg.enabled) return 0;
    const rows = await this.users.find({ where: { role: ROLES.OWNER, active: true, tgId: Not(IsNull()) } });
    return this.sendAll(rows.filter((u) => u.id !== opts.exceptUserId), text, opts);
  }

  private async sendAll(rows: User[], text: string, opts: Opts) {
    let sent = 0;
    for (const [i, u] of rows.entries()) {
      if (i) await new Promise((r) => setTimeout(r, PAUSE_MS));
      if (await this.tg.send(u.tgId!, text, { buttons: opts.buttons, silent: opts.silent })) sent++;
    }
    return sent;
  }
}
