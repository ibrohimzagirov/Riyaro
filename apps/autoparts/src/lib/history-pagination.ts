import { createHash } from 'node:crypto';

/** Keyset position is bound to the actor/workspace and uses PostgreSQL's full timestamp precision. */
export function historyPage(params: URLSearchParams, scope: string, invalid: () => never) {
  const rawLimit = params.get('limit');
  const limit = rawLimit === null ? 100 : Number(rawLimit);
  if (rawLimit !== null && !/^[1-9]\d{0,2}$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 100) return invalid();
  const scopeKey = createHash('sha256').update(scope).digest('hex');
  const raw = params.get('cursor');
  let at: string | null = null; let id: string | null = null;
  if (raw !== null) {
    if (!raw || raw.length > 1000 || !/^[A-Za-z0-9_-]+$/.test(raw)) return invalid();
    try {
      const cursor = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
      if (!cursor || cursor.v !== 1 || cursor.scope !== scopeKey || typeof cursor.id !== 'string' || !cursor.id || cursor.id.length > 150 ||
        typeof cursor.at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(cursor.at) || !Number.isFinite(Date.parse(cursor.at))) return invalid();
      at = cursor.at; id = cursor.id;
    } catch { return invalid(); }
  }
  return { limit, at, id, next(rows: { id: string; cursor_created_at: string }[]) {
    if (rows.length <= limit) return null;
    const last = rows[limit - 1];
    return Buffer.from(JSON.stringify({v:1,scope:scopeKey,at:last.cursor_created_at,id:last.id})).toString('base64url');
  } };
}
export const historyTimestamp = `to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at`;
