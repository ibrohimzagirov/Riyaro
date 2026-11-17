import {privateDemoMessageCopy} from './private-demo-copy';
import {allowedBranchIds} from './branches';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from './db';
import {documentBranchIds,requireDocumentBranch} from './document-branch';
import type { DemoUser } from './server';

export type MessageContext = 'buyer' | 'seller';
export type OrderMessage = {
  id: string; orderId: string; text: string; demoText?:Record<'ru'|'en'|'ar',string>; senderId: string; senderName: string;
  senderRole: 'buyer' | 'owner' | 'staff'; senderContext: MessageContext; createdAt: string;
};
export class MessagingError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
export function normalizeMessageText(value: unknown): string {
  if (typeof value !== 'string') throw new MessagingError('INVALID_MESSAGE', 422);
  const text = value.trim();
  if (!text || text.includes('\u0000') || Array.from(text).length > 4000) throw new MessagingError('INVALID_MESSAGE', 422);
  // Reject invalid UTF-16 before the PostgreSQL driver could replace or reject it.
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) throw new MessagingError('INVALID_MESSAGE', 422);
    } else if (code >= 0xdc00 && code <= 0xdfff) throw new MessagingError('INVALID_MESSAGE', 422);
  }
  return text;
}
function contextValue(value: unknown): MessageContext {
  if (value !== 'buyer' && value !== 'seller') throw new MessagingError('INVALID_CONTEXT', 422);
  return value;
}
function checkActor(user: DemoUser, context: MessageContext) {
  if (!['buyer', 'owner', 'staff'].includes(user.role)) throw new MessagingError('FORBIDDEN', 403);
  if (context === 'seller' && (!['owner', 'staff'].includes(user.role) || !user.organizationId)) throw new MessagingError('FORBIDDEN', 403);
}
function messageId(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) throw new MessagingError('INVALID_CURSOR', 422);
  return value;
}
function pageLimit(value: string | null): number {
  if (value === null) return 30;
  if (!/^[1-9]\d{0,2}$/.test(value) || Number(value) > 100) throw new MessagingError('INVALID_PAGINATION', 422);
  return Number(value);
}
function onlyKeys(input: Record<string, unknown>, keys: string[]) {
  if (Object.keys(input).some(key => !keys.includes(key))) throw new MessagingError('INVALID_INPUT', 422);
}
function onlyQuery(params: URLSearchParams, keys: string[]) {
  for (const key of params.keys()) if (!keys.includes(key) || params.getAll(key).length !== 1) throw new MessagingError('INVALID_INPUT', 422);
}
function publicMessage(row: Record<string, unknown>): OrderMessage {
  return { id: String(row.id), orderId: String(row.order_id), text: String(row.text), demoText:privateDemoMessageCopy(String(row.order_id),row.idempotency_key,String(row.text)), senderId: String(row.sender_id), senderName: String(row.sender_name),
    senderRole: row.sender_role as OrderMessage['senderRole'], senderContext: row.sender_context as MessageContext, createdAt: new Date(row.created_at as string).toISOString() };
}
async function memberOrder(client: PoolClient, orderId: string, user: DemoUser, context: MessageContext, sending: boolean, writing=sending) {
  checkActor(user, context);
  const row = (await client.query(`SELECT * FROM trade_orders WHERE id=$1 AND ${context === 'buyer' ? user.workspace.kind==='workshop'?'buyer_organization_id':'buyer_id' : 'organization_id'}=$2 AND (${context==='buyer'&&user.workspace.kind!=='workshop'?'buyer_organization_id IS NULL':'true'}) ${sending ? 'FOR UPDATE' : 'FOR SHARE'}`, [orderId, context === 'buyer' ? user.workspace.kind==='workshop'?user.workspace.organizationId:user.id : user.organizationId])).rows[0];
  if (!row) throw new MessagingError('ORDER_NOT_FOUND', 404);
  if(user.workspace.kind==='workshop'&&!(await allowedBranchIds(client,user,'workshop.purchase')).includes(row.buyer_branch_id))throw new MessagingError('ORDER_NOT_FOUND',404);
  if(context==='seller')await requireDocumentBranch(client,user,row.branch_id,'seller.messages',writing);
  if (sending && context === 'seller') {
    const store = (await client.query('SELECT restricted FROM organizations WHERE id=$1 FOR SHARE', [row.organization_id])).rows[0];
    if (!store || store.restricted) throw new MessagingError('STORE_RESTRICTED', 403);
  }
  return row;
}
async function threadFor(client: PoolClient, orderId: string) {
  return (await client.query('SELECT id,order_id FROM order_threads WHERE order_id=$1', [orderId])).rows[0] as { id: string; order_id: string } | undefined;
}
async function receipt(client: PoolClient, threadId: string, userId: string, context: MessageContext) {
  return (await client.query('SELECT read_up_to::text,delivered_up_to::text FROM message_receipts WHERE thread_id=$1 AND user_id=$2 AND context=$3', [threadId, userId, context])).rows[0] as { read_up_to: string | null; delivered_up_to: string | null } | undefined;
}
async function unread(client: PoolClient, threadId: string, userId: string, context: MessageContext, readUpTo: string | null) {
  return (await client.query(`SELECT count(*)::integer AS count FROM order_messages WHERE thread_id=$1 AND sender_context<>$2 AND sender_id<>$3 AND id>COALESCE($4::bigint,0)`, [threadId, context, userId, readUpTo])).rows[0].count as number;
}
type InboxCursor = { snapshot: string; before: string };
function parseInboxCursor(value: string): InboxCursor {
  try {
    if (value.length > 300 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error();
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    onlyKeys(parsed as Record<string, unknown>, ['snapshot', 'before']);
    const cursor = parsed as InboxCursor;
    messageId(cursor.snapshot); messageId(cursor.before);
    if (BigInt(cursor.before) > BigInt(cursor.snapshot)) throw new Error();
    return cursor;
  } catch { throw new MessagingError('INVALID_CURSOR', 422); }
}
async function inbox(client: PoolClient, params: URLSearchParams, user: DemoUser) {
  onlyQuery(params, ['context', 'limit', 'cursor']);
  const context = contextValue(params.get('context'));
  checkActor(user, context);
  const limit = pageLimit(params.get('limit'));
  const branchIds=context==='seller'?await documentBranchIds(client,user,'seller.messages'):null;
  const maximum = String((await client.query('SELECT COALESCE(max(id),0)::text AS id FROM order_messages')).rows[0].id);
  const cursor = params.has('cursor') ? parseInboxCursor(params.get('cursor')!) : null;
  if (cursor && BigInt(cursor.snapshot) > BigInt(maximum)) throw new MessagingError('INVALID_CURSOR', 422);
  const snapshot = cursor?.snapshot ?? maximum;
  // Select each thread's latest message within the fixed snapshot BEFORE keyset filtering.
  const rows = (await client.query(`SELECT t.id AS thread_id,o.id AS order_id,o.recipient_snapshot,o.buyer_name,o.status,
    (to_jsonb(last_message) || jsonb_build_object('id',last_message.id::text)) AS latest_message,
    (SELECT count(*)::integer FROM order_messages incoming WHERE incoming.thread_id=t.id AND incoming.id<=$3::bigint
      AND incoming.sender_context<>$2 AND incoming.sender_id<>$5 AND incoming.id>COALESCE(r.read_up_to,0)) AS unread_count
    FROM order_threads t JOIN trade_orders o ON o.id=t.order_id
    JOIN LATERAL (SELECT m.* FROM order_messages m WHERE m.thread_id=t.id AND m.id<=$3::bigint ORDER BY m.id DESC LIMIT 1) last_message ON true
    LEFT JOIN message_receipts r ON r.thread_id=t.id AND r.user_id=$5 AND r.context=$2
    WHERE ${context === 'buyer' ? 'o.buyer_id' : 'o.organization_id'}=$1 AND (${context==='buyer'?'o.buyer_organization_id IS NULL':'true'}) AND ($4::bigint IS NULL OR last_message.id<$4::bigint) AND ($7::text[] IS NULL OR o.branch_id=ANY($7::text[]))
    ORDER BY last_message.id DESC LIMIT $6`, [context === 'buyer' ? user.id : user.organizationId, context, snapshot, cursor?.before ?? null, user.id, limit + 1, branchIds])).rows;
  const visible = rows.slice(0, limit);
  const threads = visible.map(row => ({ threadId: row.thread_id, orderId: row.order_id, context,
    storeName: row.recipient_snapshot.storeName, city: row.recipient_snapshot.city, buyerName: row.buyer_name,
    orderStatus: row.status, latestMessage: publicMessage(row.latest_message), unreadCount: row.unread_count as number }));
  const nextCursor = rows.length > limit ? Buffer.from(JSON.stringify({ snapshot, before: String(visible.at(-1)!.latest_message.id) })).toString('base64url') : null;
  return { threads, nextCursor };
}
async function messages(client: PoolClient, orderId: string, params: URLSearchParams, user: DemoUser) {
  onlyQuery(params, ['context', 'limit', 'before', 'after']);
  const context = contextValue(params.get('context'));
  const limit = pageLimit(params.get('limit'));
  if (params.has('before') && params.has('after')) throw new MessagingError('INVALID_PAGINATION', 422);
  const cursor = params.has('before') ? messageId(params.get('before')) : params.has('after') ? messageId(params.get('after')) : null;
  await memberOrder(client, orderId, user, context, false);
  const thread = await threadFor(client, orderId);
  if (!thread) {
    if (cursor) throw new MessagingError('INVALID_CURSOR', 422);
    return { thread: null, messages: [], nextBefore: null, nextAfter: null, latestMessageId: null, readUpTo: null };
  }
  if (cursor && !(await client.query('SELECT id FROM order_messages WHERE thread_id=$1 AND id=$2', [thread.id, cursor])).rowCount) throw new MessagingError('INVALID_CURSOR', 422);
  const forward = params.has('after');
  const rows = (await client.query(`SELECT * FROM order_messages WHERE thread_id=$1 ${cursor ? `AND id${forward ? '>' : '<'}$2::bigint` : ''}
    ORDER BY id ${forward ? 'ASC' : 'DESC'} LIMIT $${cursor ? 3 : 2}`, cursor ? [thread.id, cursor, limit + 1] : [thread.id, limit + 1])).rows;
  const page = rows.slice(0, limit);
  if (!forward) page.reverse();
  const visible = page.map(publicMessage);
  // Delivery bookkeeping never implies read. Only IDs returned by this GET advance this bound.
  if (visible.length) {
    await client.query(`INSERT INTO message_receipts(thread_id,user_id,context,delivered_up_to) VALUES($1,$2,$3,$4)
      ON CONFLICT(thread_id,user_id,context) DO UPDATE SET delivered_up_to=GREATEST(message_receipts.delivered_up_to,EXCLUDED.delivered_up_to)`, [thread.id, user.id, context, visible.at(-1)!.id]);
  }
  const latest = (await client.query('SELECT max(id)::text AS id FROM order_messages WHERE thread_id=$1', [thread.id])).rows[0].id as string;
  const read = await receipt(client, thread.id, user.id, context);
  return { thread: { id: thread.id, orderId, context }, messages: visible,
    nextBefore: !forward && rows.length > limit ? visible[0].id : null,
    nextAfter: forward && rows.length > limit ? visible.at(-1)!.id : null,
    latestMessageId: latest, readUpTo: read?.read_up_to ?? null };
}
async function send(client: PoolClient, orderId: string, input: Record<string, unknown>, user: DemoUser) {
  onlyKeys(input, ['context', 'text', 'idempotencyKey']);
  const context = contextValue(input.context);
  const text = normalizeMessageText(input.text);
  if (typeof input.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(input.idempotencyKey)) throw new MessagingError('INVALID_IDEMPOTENCY_KEY', 422);
  // Keep commit order aligned with global message IDs for stable inbox snapshots in this local app.
  await client.query('SELECT pg_advisory_xact_lock(740023)');
  await memberOrder(client, orderId, user, context, true);
  const previous = (await client.query('SELECT * FROM order_messages WHERE sender_id=$1 AND order_id=$2 AND sender_context=$3 AND idempotency_key=$4', [user.id, orderId, context, input.idempotencyKey])).rows[0];
  if (previous) {
    if (previous.text !== text) throw new MessagingError('MESSAGE_KEY_CONFLICT', 409);
    return { threadId: previous.thread_id, message: publicMessage(previous), replayed: true };
  }
  let thread = await threadFor(client, orderId);
  if (!thread) thread = (await client.query('INSERT INTO order_threads(id,order_id) VALUES($1,$2) RETURNING id,order_id', [randomUUID(), orderId])).rows[0];
  const saved = (await client.query(`INSERT INTO order_messages(thread_id,order_id,sender_id,sender_name,sender_role,sender_context,text,idempotency_key)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [thread!.id, orderId, user.id, user.name, user.role, context, text, input.idempotencyKey])).rows[0];
  return { threadId: thread!.id, message: publicMessage(saved), replayed: false };
}
async function markRead(client: PoolClient, orderId: string, input: Record<string, unknown>, user: DemoUser) {
  onlyKeys(input, ['context', 'messageId']);
  const context = contextValue(input.context);
  const id = messageId(input.messageId);
  await memberOrder(client, orderId, user, context, false, true);
  const thread = await threadFor(client, orderId);
  if (!thread) throw new MessagingError('THREAD_NOT_FOUND', 404);
  if (!(await client.query('SELECT id FROM order_messages WHERE thread_id=$1 AND id=$2', [thread.id, id])).rowCount) throw new MessagingError('MESSAGE_NOT_FOUND', 404);
  const seen = (await client.query('SELECT delivered_up_to::text,read_up_to::text FROM message_receipts WHERE thread_id=$1 AND user_id=$2 AND context=$3 FOR UPDATE', [thread.id, user.id, context])).rows[0];
  if (!seen?.delivered_up_to || BigInt(id) > BigInt(seen.delivered_up_to)) throw new MessagingError('MESSAGE_NOT_SEEN', 409);
  const updated = (await client.query('UPDATE message_receipts SET read_up_to=GREATEST(read_up_to,$4::bigint) WHERE thread_id=$1 AND user_id=$2 AND context=$3 RETURNING read_up_to::text', [thread.id, user.id, context, id])).rows[0];
  return { readUpTo: updated.read_up_to as string, unreadCount: await unread(client, thread.id, user.id, context, updated.read_up_to) };
}
type Dependencies = { body: (request: Request) => Promise<Record<string, unknown>>; currentUser: (request: Request, client: PoolClient, lock: boolean) => Promise<DemoUser | null> };
/** The caller applies the existing HTTP-only local demo, Host, Origin and no-store policies. */
export async function messagingRoute(request: Request, path: string[], deps: Dependencies): Promise<unknown> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await deps.currentUser(request, client, true);
    if (!user) throw new MessagingError('AUTH_REQUIRED', 401);
    let result: unknown;
    if (path.length === 1 && path[0] === 'inbox' && request.method === 'GET') result = await inbox(client, new URL(request.url).searchParams, user);
    else if (path[0] === 'orders' && path[2] === 'messages' && path.length === 3 && request.method === 'GET') result = await messages(client, path[1], new URL(request.url).searchParams, user);
    else if (path[0] === 'orders' && path[2] === 'messages' && path.length === 3 && request.method === 'POST') result = await send(client, path[1], await deps.body(request), user);
    else if (path[0] === 'orders' && path[2] === 'messages' && path[3] === 'read' && path.length === 4 && request.method === 'POST') result = await markRead(client, path[1], await deps.body(request), user);
    else throw new MessagingError('NOT_FOUND', 404);
    await client.query('COMMIT');
    return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
