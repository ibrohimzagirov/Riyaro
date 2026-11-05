// Сессия: JWT в localStorage, профиль в сигнале, гвард и интерсептор.
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';

export interface Me {
  id: number; tgId: string | null; username: string | null; name: string | null;
  photoUrl: string | null; role: 'owner' | 'member';
}
type Session = { token: string; user: Me };

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  readonly me = signal<Me | null>(this.restore());
  readonly authed = signal(!!read('jwt'));
  // Как показать человека: имя, иначе @ник, иначе Telegram ID. initials — для кружка без фото.
  readonly displayName = computed(() => {
    const m = this.me();
    return m?.name || (m?.username ? '@' + m.username : m?.tgId ? 'ID ' + m.tgId : '');
  });
  readonly initials = computed(() =>
    this.displayName().replace(/^[@\s]+|^ID\s/, '').split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase());

  private restore(): Me | null {
    try { return JSON.parse(read('me') || 'null'); } catch { return null; }
  }
  private save(r: Session) {
    localStorage.setItem('jwt', r.token);
    localStorage.setItem('me', JSON.stringify(r.user));
    this.me.set(r.user); this.authed.set(true);
  }
  async loginTelegram(data: unknown) { this.save(await firstValueFrom(this.http.post<Session>('/api/auth/telegram', data))); }
  async loginMagic(token: string) { this.save(await firstValueFrom(this.http.post<Session>('/api/auth/magic', { token }))); }
  async loginDev(tgId: string) { this.save(await firstValueFrom(this.http.post<Session>('/api/auth/dev', { tgId }))); }
  // Токен из redirect-входа Telegram (/login#tg_token=…): профиль добираем запросом /api/me.
  async loginToken(token: string) {
    localStorage.setItem('jwt', token);
    this.authed.set(true);
    try { await this.refresh(); } catch (e) { this.logout(); throw e; }
  }
  async refresh() {
    const u = await firstValueFrom(this.http.get<Me>('/api/me'));
    localStorage.setItem('me', JSON.stringify(u)); this.me.set(u);
  }
  logout() {
    localStorage.removeItem('jwt'); localStorage.removeItem('me');
    this.me.set(null); this.authed.set(false);
  }
  isOwner() { return this.me()?.role === 'owner'; }
}

export const authGuard = () => (inject(AuthService).authed() ? true : inject(Router).parseUrl('/login'));
// Раздел только для владельца (витрина, служебные экраны); участнику — главная.
export const ownerGuard = () => (inject(AuthService).isOwner() ? true : inject(Router).parseUrl('/home'));

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(AuthService);
  const token = read('jwt');
  if (token && req.url.startsWith('/api')) req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  return next(req).pipe(catchError((err: HttpErrorResponse) => {
    if (err.status === 401 && !req.url.startsWith('/api/auth')) { auth.logout(); router.navigateByUrl('/login'); }
    return throwError(() => err);
  }));
};

// Человеческий текст ошибки из ответа Nest ({ message: string | string[], requestId }). У ошибки сервера (5xx)
// в конце номер запроса: по нему разработчик находит её в журнале и в оповещении Telegram.
export function errText(e: any, fallback = 'Что-то пошло не так'): string {
  if (e?.status === 0) return fallback;
  const m = e?.error?.message;
  const text = Array.isArray(m) ? m.join('; ') : typeof m === 'string' && m ? m : fallback;
  const id = e?.error?.requestId;
  return e?.status >= 500 && typeof id === 'string' ? `${text} (${id})` : text;
}
