// Серверные команды без веб-интерфейса.
//   node dist/cli.js login-link <telegramId>   — одноразовая ссылка входа на 15 минут
// В проде: docker exec autoparts-app node dist/cli.js login-link <TelegramID>
import 'reflect-metadata';
import { JwtService } from '@nestjs/jwt';
import { CONFIG } from './config.js';
import { issueLoginLink } from './auth/login-link.js';

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'login-link' && /^\d{1,20}$/.test(arg || '')) {
  console.log(issueLoginLink(new JwtService({ secret: CONFIG.jwtSecret }), arg, CONFIG.publicUrl));
  process.exit(0);
}
console.error('Использование: node dist/cli.js login-link <telegramId>');
process.exit(1);
