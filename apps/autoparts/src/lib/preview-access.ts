import { createHash, timingSafeEqual } from 'node:crypto';

// This is an explicitly enabled, password-protected synthetic demo, not customer authentication.
export function previewAccess(request: Request): Response | null {
  const origin = process.env.PREVIEW_ORIGIN;
  const username = process.env.PREVIEW_USER;
  const password = process.env.PREVIEW_PASSWORD;
  const deny = (status: number, message: string) => new Response(message, {
    status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
      ...(status === 401 ? { 'WWW-Authenticate': 'Basic realm="Autoparts private demo", charset="UTF-8"' } : {}) },
  });
  if (process.env.NURTECH_PREVIEW_MODE !== 'closed-demo' || !origin || !username || !password || password.length < 24) return deny(503, 'Preview unavailable');
  let external: URL;
  try { external = new URL(origin); } catch { return deny(503, 'Preview unavailable'); }
  if (external.protocol !== 'https:' || external.origin !== origin || external.username || external.password) return deny(503, 'Preview unavailable');
  if (request.headers.get('host') !== external.host) return deny(403, 'Invalid host');
  const supplied = request.headers.get('authorization') ?? '';
  const expected = 'Basic ' + Buffer.from(username + ':' + password).toString('base64');
  const hash = (value: string) => createHash('sha256').update(value).digest();
  if (!timingSafeEqual(hash(supplied), hash(expected))) return deny(401, 'Private demo: sign in');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.get('origin') !== origin) return deny(403, 'Invalid origin');
  return null;
}
