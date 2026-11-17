let expectedWorkspace:string|null=null;
let expectedBranch:string|null=null;
let expectedAccount:string|null=null;
export function setApiWorkspace(key:string|null,accountId:string|null=null,branchId:string|null=null){expectedWorkspace=key;expectedAccount=accountId;expectedBranch=key&&key!=='personal'&&key!=='operator'?(branchId??'network'):null;}
export function apiWorkspaceScope(){return JSON.stringify([expectedAccount,expectedWorkspace]);}
export type FieldError = { field: string; code: string };
export class ApiError extends Error {
  constructor(public code: string, public fields: FieldError[] = [], public details?: unknown, public status?: number) { super(code); }
}
export async function api<T>(path: string, method = 'GET', body?: unknown, options?: { signal?: AbortSignal }): Promise<T> {
  let response: Response;
  try { response = await fetch(`/api/${path}`, { method, headers: {...(body===undefined?{}:{'Content-Type':'application/json'}),...(expectedWorkspace?{'x-nurtech-workspace':expectedWorkspace}:{}),...(expectedAccount?{'x-nurtech-account':expectedAccount}:{}),...(expectedBranch?{'x-nurtech-branch':expectedBranch}:{})}, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: options?.signal }); }
  catch (error) { if (options?.signal?.aborted) throw error; throw new ApiError('connectionError'); }
  let result;
  try { result = await response.json(); } catch (error) { if (options?.signal?.aborted) throw error; throw new ApiError('server_error'); }
  if (!response.ok) throw new ApiError(result.error?.code ?? 'server_error', Array.isArray(result.error?.fields) ? result.error.fields : [], result.error?.details, response.status);
  if(method!=='GET'&&typeof window!=='undefined'&&/^(orders|fitment\/requests|product-conversations|workshop-trade|workshop-messages)(\/|$)/.test(path))window.dispatchEvent(new Event('ghiyaro:notifications-changed'));
  return result as T;
}
export function readLocal(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
export function writeLocal(key: string, value: string): boolean { try { localStorage.setItem(key,value); return true; } catch { return false; } }
export function removeLocal(key: string) { try { localStorage.removeItem(key); } catch { /* Browser storage is optional. */ } }
