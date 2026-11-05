// Запросы к своему API промисами: await api.get<T>('/api/x', { q, page }). Пустые параметры (null, undefined, '')
// не уходят в адрес. Ошибку показывайте через ui.error(e) — текст возьмётся из ответа Nest.
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export type Query = Record<string, string | number | boolean | null | undefined>;

export function toParams(q: Query = {}): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(q)) if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
  return p;
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  get<T>(url: string, q?: Query) { return firstValueFrom(this.http.get<T>(url, { params: toParams(q) })); }
  post<T>(url: string, body: unknown = {}) { return firstValueFrom(this.http.post<T>(url, body)); }
  patch<T>(url: string, body: unknown = {}) { return firstValueFrom(this.http.patch<T>(url, body)); }
  put<T>(url: string, body: unknown = {}) { return firstValueFrom(this.http.put<T>(url, body)); }
  delete<T>(url: string) { return firstValueFrom(this.http.delete<T>(url)); }
}
