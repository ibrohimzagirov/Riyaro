import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { WorkspaceError, workspaceIdentity } from "./workspaces";
import { branchAccess, allowedBranchIds } from "./branches";
import type { DemoUser } from "./server";
export const fail = (code: string, status = 422, details?: unknown): never => {
  throw new WorkspaceError(code, status, undefined, details);
};
export function text(value: unknown, max = 200, optional = false): string {
  if (optional && (value === undefined || value === null)) return "";
  if (
    typeof value !== "string" ||
    value.length > max ||
    (!optional && !value.trim()) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ||
    !value.isWellFormed()
  )
    return fail("WORKSHOP_INVALID");
  return value.trim();
}
export function integer(value: unknown, min = 0, max = 9999999): number {
  if (
    !Number.isSafeInteger(value) ||
    Number(value) < min ||
    Number(value) > max
  )
    return fail("WORKSHOP_INVALID");
  return Number(value);
}
export function date(value: unknown): string {
  const s = text(value, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    return fail("WORKSHOP_INVALID");
  return s;
}
export function choice(value: unknown, values: string[]): string {
  if (typeof value !== "string" || !values.includes(value))
    return fail("WORKSHOP_INVALID");
  return value;
}
export function keys(input: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(input).some((k) => !allowed.includes(k)))
    fail("WORKSHOP_INVALID");
}
export function expected(value: unknown, actual: number) {
  if (integer(value, 1) !== actual)
    fail("VERSION_CONFLICT", 409, { currentVersion: actual });
}
export function need(user: DemoUser, permission: string) {
  if (!user.workspace.permissions.includes(permission)) fail("FORBIDDEN", 403);
}
export function digits(value: string) {
  return value
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776));
}
export function normalized(value: string) {
  return digits(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-()+.]/g, "");
}
export async function actor(
  db: PoolClient,
  request: Request,
  hash: string | null,
) {
  if (request.method !== "GET")
    await db.query(
      "SELECT token_hash FROM sessions WHERE token_hash=$1 FOR UPDATE",
      [hash],
    );
  const identity = await workspaceIdentity(hash, db, true);
  if (!identity) fail("AUTH_REQUIRED", 401);
  const user = identity!.user;
  for (const [header, current] of [
    ["x-nurtech-account", user.id],
    ["x-nurtech-workspace", user.workspace.key],
  ]) {
    const got = request.headers.get(header);
    if (got && got !== current) fail("WORKSPACE_CHANGED", 409);
  }
  if (
    !["workshop", "store"].includes(user.workspace.kind) ||
    !user.workspace.organizationId
  )
    fail("WORKSPACE_REQUIRED", 403);
  await branchAccess(db, user, {
    expectedBranch: request.headers.get("x-nurtech-branch"),
    allowNetwork: request.method === "GET",
  });
  if (request.method !== "GET" && user.workspace.status === "suspended")
    fail("WORKSHOP_SUSPENDED", 403);
  return user;
}
export async function command<T>(
  db: PoolClient,
  user: DemoUser,
  input: Record<string, unknown>,
  scope: string,
  run: () => Promise<T>,
): Promise<T> {
  const key = text(input.idempotencyKey, 100);
  if (!/^[a-zA-Z0-9_-]{16,100}$/.test(key)) fail("INVALID_IDEMPOTENCY_KEY");
  const org = user.workspace.organizationId!;
  const hash = createHash("sha256")
    .update(JSON.stringify({ scope, user: user.id, input }))
    .digest("hex");
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    org + ":" + key,
  ]);
  const prior = (
    await db.query(
      "SELECT * FROM workshop_commands WHERE organization_id=$1 AND key=$2",
      [org, key],
    )
  ).rows[0];
  if (prior) {
    if (prior.payload_hash !== hash) fail("IDEMPOTENCY_CONFLICT", 409);
    return prior.result;
  }
  const result = await run();
  await db.query(
    "INSERT INTO workshop_commands(organization_id,key,payload_hash,result) VALUES($1,$2,$3,$4)",
    [org, key, hash, JSON.stringify(result)],
  );
  return result;
}
export async function audit(
  db: PoolClient,
  user: DemoUser,
  entity: string,
  action: string,
) {
  await db.query(
    "INSERT INTO audit_events(id,user_id,organization_id,action,entity_id) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), user.id, user.workspace.organizationId, action, entity],
  );
}
export async function branches(
  db: PoolClient,
  user: DemoUser,
  permission: string,
) {
  need(user, permission);
  return allowedBranchIds(db, user, permission);
}
