import { pool } from './db';
import { createCrmLink, sameToken, type CrmLink } from './crm-link.mjs';

const globals = globalThis as typeof globalThis & { __autopartsCrm?: CrmLink };
export const crm = globals.__autopartsCrm ??= createCrmLink({
  app: 'autoparts',
  revision: process.env.REVISION,
  db: async () => { await pool.query('SELECT 1'); return true; },
  log: () => console.warn('[crm-link] Connection unavailable or configuration invalid'),
});

export const crmHeaders = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' };
export function crmStatusAccess(request: Request): Response | null {
  const deny = (status: number) => Response.json({ statusCode: status }, { status, headers: crmHeaders });
  const token = process.env.CRM_LINK_TOKEN ?? '';
  if (!/^ntl_[0-9a-f]{64}$/.test(token) || new URL(request.url).pathname !== '/api/crm/status') return deny(404);
  if (request.method !== 'GET' && request.method !== 'HEAD') return deny(405);
  // Keep the closed stand's canonical host requirement on the separate machine endpoint.
  if (process.env.NURTECH_PREVIEW_MODE || process.env.PREVIEW_ORIGIN) {
    try {
      const origin = new URL(process.env.PREVIEW_ORIGIN ?? '');
      if (origin.protocol !== 'https:' || origin.origin !== process.env.PREVIEW_ORIGIN || origin.username || origin.password || request.headers.get('host') !== origin.host) return deny(403);
    } catch { return deny(403); }
  }
  const bearer = /^Bearer (ntl_[0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '');
  if (!bearer || !sameToken(bearer[1], token)) return deny(401);
  return null;
}
