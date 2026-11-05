export type FieldError = { field: string; code: string };
export class ApiError extends Error {
  constructor(public code: string, public fields: FieldError[] = [], public details?: unknown) { super(code); }
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try { response = await fetch(`/api/${path}`, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' }); }
  catch { throw new ApiError('connectionError'); }
  let result;
  try { result = await response.json(); } catch { throw new ApiError('server_error'); }
  if (!response.ok) throw new ApiError(result.error?.code ?? 'server_error', Array.isArray(result.error?.fields) ? result.error.fields : [], result.error?.details);
  return result as T;
}
export function readLocal(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
export function writeLocal(key: string, value: string): boolean { try { localStorage.setItem(key,value); return true; } catch { return false; } }
export function removeLocal(key: string) { try { localStorage.removeItem(key); } catch { /* Browser storage is optional. */ } }
