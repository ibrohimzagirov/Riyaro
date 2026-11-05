// Одноразовая ссылка входа: JWT на 15 минут с Telegram ID и случайным nonce.
// Выпускает только сервер (src/cli.ts), гасит AuthService.loginWithMagic — nonce пишется в login_links.
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';

export function issueLoginLink(jwt: JwtService, tgId: string, publicUrl: string): string {
  const token = jwt.sign({ magic: tgId, n: randomBytes(12).toString('hex') }, { expiresIn: '15m' });
  return `${publicUrl}/login?magic=${encodeURIComponent(token)}`;
}
