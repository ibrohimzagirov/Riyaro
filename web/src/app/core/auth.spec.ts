import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, authInterceptor } from './auth';

describe('AuthService + authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  it('вход по одноразовой ссылке сохраняет сессию, запросы идут с Bearer', async () => {
    const auth = TestBed.inject(AuthService);
    const login = auth.loginMagic('magic-token');
    ctrl.expectOne('/api/auth/magic').flush({ token: 'jwt-1', user: { id: 1, role: 'owner', tgId: '1' } });
    await login;
    expect(auth.authed()).toBe(true);
    expect(auth.isOwner()).toBe(true);

    const me = firstValueFrom(http.get('/api/me'));
    const req = ctrl.expectOne('/api/me');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-1');
    req.flush({ id: 1 });
    await me;
  });

  it('401 вне /api/auth разлогинивает и ведёт на /login', async () => {
    localStorage.setItem('jwt', 'old');
    const auth = TestBed.inject(AuthService);
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const call = firstValueFrom(http.get('/api/me')).catch(() => 'failed');
    ctrl.expectOne('/api/me').flush({ message: 'нет' }, { status: 401, statusText: 'Unauthorized' });
    expect(await call).toBe('failed');
    expect(auth.authed()).toBe(false);
    expect(nav).toHaveBeenCalledWith('/login');
  });
});
