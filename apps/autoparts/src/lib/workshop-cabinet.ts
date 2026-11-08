import { randomUUID } from "node:crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { branchAccess, allowedBranchIds } from "./branches";
import type { DemoUser } from "./server";
import type { WorkshopKind, WorkshopRecord } from "./workshop-types";
import {
  actor,
  audit,
  choice,
  command,
  date,
  digits,
  expected,
  fail,
  integer,
  keys,
  need,
  normalized,
  text,
} from "./workshop-common";

export function record(row: Record<string, any>): WorkshopRecord {
  return {
    id: row.id,
    kind: row.kind,
    branchId: row.branch_id,
    data: row.kind === "file" ? { ...row.data, content: undefined } : row.data,
    version: row.version,
    archived: row.archived,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}
const crm = (user: DemoUser) =>
  user.workspace.permissions.includes("workshop.crm");
export async function workshopRecord(
  db: PoolClient,
  user: DemoUser,
  id: unknown,
  kind?: WorkshopKind,
  lock = false,
) {
  const ids = await allowedBranchIds(
    db,
    user,
    crm(user) ? "workshop.crm" : "workshop.work",
  );
  const row = (
    await db.query(
      `SELECT * FROM workshop_records WHERE id=$1 AND organization_id=$2 AND branch_id=ANY($3::text[]) ${lock ? "FOR UPDATE" : "FOR SHARE"}`,
      [text(id, 100), user.workspace.organizationId, ids],
    )
  ).rows[0];
  if (!row || (kind && row.kind !== kind)) fail("WORKSHOP_NOT_FOUND", 404);
  if (!crm(user)) {
    const vehicle = row.kind === "vehicle" ? row.id : row.data.vehicleId;
    const assignment =
      vehicle &&
      (
        await db.query(
          "SELECT 1 FROM workshop_records WHERE organization_id=$1 AND kind='visit' AND data->>'vehicleId'=$2 AND data->>'assigneeId'=$3 AND branch_id=ANY($4::text[]) AND NOT archived",
          [user.workspace.organizationId, vehicle, user.id, ids],
        )
      ).rowCount;
    if (!assignment || row.kind === "customer") fail("WORKSHOP_NOT_FOUND", 404);
  }
  return row;
}
const fieldLists: Record<WorkshopKind, string[]> = {
  customer: ["name", "phone", "note"],
  vehicle: [
    "customerId",
    "description",
    "vin",
    "plate",
    "country",
    "make",
    "model",
    "year",
    "note",
  ],
  visit: [
    "vehicleId",
    "reason",
    "date",
    "mileage",
    "unit",
    "assigneeId",
    "status",
    "waiting",
    "dueDate",
    "note",
  ],
  service: [
    "vehicleId",
    "visitId",
    "date",
    "mileage",
    "unit",
    "work",
    "materials",
    "source",
    "status",
    "orderId",
    "note",
  ],
  need: ["vehicleId", "visitId", "description", "quantity", "status", "note"],
  file: ["vehicleId", "name", "mime", "content"],
};
function optionalId(value: unknown) {
  return value === undefined || value === null || value === ""
    ? null
    : text(value, 100);
}
async function dataFor(
  db: PoolClient,
  user: DemoUser,
  kind: WorkshopKind,
  input: unknown,
  branchId: string,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    fail("WORKSHOP_INVALID");
  const d = input as Record<string, unknown>;
  keys(d, fieldLists[kind]);
  if (kind === "customer") {
    const phone = text(d.phone, 60, true),
      parsed = phone ? parsePhoneNumberFromString(digits(phone), "SA") : null;
    if (phone && !parsed?.isValid()) fail("WORKSHOP_PHONE");
    return {
      name: text(d.name),
      phone: parsed?.number ?? "",
      phoneKey: parsed?.number.replace(/\D/g, "") ?? "",
      note: text(d.note, 4000, true),
    };
  }
  if (kind === "vehicle") {
    const customer = await workshopRecord(db, user, d.customerId, "customer");
    if (customer.archived) fail("WORKSHOP_ARCHIVED", 409);
    const vin = normalized(text(d.vin, 40, true)).toUpperCase();
    if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) fail("INVALID_VIN");
    const year =
      d.year === null || d.year === undefined || d.year === ""
        ? null
        : integer(d.year, 1900, 2100);
    return {
      customerId: customer.id,
      description: text(d.description),
      vin,
      plate: text(d.plate, 60, true),
      country: text(d.country, 60, true),
      make: text(d.make, 100, true),
      model: text(d.model, 100, true),
      year,
      note: text(d.note, 4000, true),
    };
  }
  const vehicle = await workshopRecord(db, user, d.vehicleId, "vehicle");
  if (vehicle.archived) fail("WORKSHOP_ARCHIVED", 409);
  if (kind === "file") {
    const mime = choice(d.mime, ["image/png", "image/jpeg"]),
      content = text(d.content, 190000),
      bytes = Buffer.from(content, "base64");
    if (
      bytes.length > 140000 ||
      bytes.length < 8 ||
      bytes.toString("base64") !== content
    )
      fail("WORKSHOP_FILE");
    if (
      (mime === "image/png" &&
        !bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (mime === "image/jpeg" &&
        !(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255))
    )
      fail("WORKSHOP_FILE");
    return { vehicleId: vehicle.id, name: text(d.name, 160), mime, content };
  }
  if (kind === "visit") {
    const assigneeId = optionalId(d.assigneeId) ?? user.id;
    if (
      !(
        await db.query(
          "SELECT 1 FROM organization_memberships m JOIN demo_users u ON u.id=m.user_id WHERE m.organization_id=$1 AND m.user_id=$2 AND m.enabled AND u.enabled AND m.activity='workshop' AND m.permissions && ARRAY['workshop.crm','workshop.work']::text[] AND (m.role='owner' OR (NOT m.branch_scope_configured AND EXISTS(SELECT 1 FROM organization_branches b WHERE b.id=$3 AND b.is_primary)) OR EXISTS(SELECT 1 FROM membership_branch_grants g WHERE g.membership_id=m.id AND g.branch_id=$3))",
          [user.workspace.organizationId, assigneeId, branchId],
        )
      ).rowCount
    )
      fail("WORKSHOP_ASSIGNEE");
    return {
      vehicleId: vehicle.id,
      reason: text(d.reason, 500),
      date: date(d.date),
      mileage:
        d.mileage === null || d.mileage === undefined || d.mileage === ""
          ? null
          : integer(d.mileage),
      unit: choice(d.unit ?? "km", ["km", "mi"]),
      assigneeId,
      status: choice(d.status ?? "open", [
        "open",
        "in_progress",
        "completed",
        "cancelled",
      ]),
      waiting: text(d.waiting, 500, true),
      dueDate: d.dueDate ? date(d.dueDate) : null,
      note: text(d.note, 4000, true),
    };
  }
  const visitId = optionalId(d.visitId);
  if (visitId) {
    const visit = await workshopRecord(db, user, visitId, "visit");
    if (visit.data.vehicleId !== vehicle.id || visit.branch_id !== branchId)
      fail("WORKSHOP_CONTEXT", 409);
  }
  if (kind === "need")
    return {
      vehicleId: vehicle.id,
      visitId,
      description: text(d.description, 1000),
      quantity: integer(d.quantity ?? 1, 1, 999),
      status: choice(d.status ?? "needed", [
        "needed",
        "ordered",
        "received",
        "cancelled",
      ]),
      note: text(d.note, 4000, true),
    };
  const orderId = optionalId(d.orderId);
  if (orderId) {
    const order = (
      await db.query(
        "SELECT * FROM trade_orders WHERE id=$1 AND buyer_organization_id=$2 AND buyer_branch_id=$3",
        [orderId, user.workspace.organizationId, branchId],
      )
    ).rows[0];
    if (
      !order ||
      order.workshop_context?.vehicleId !== vehicle.id ||
      order.workshop_context?.visitId !== (visitId ?? null)
    )
      fail("WORKSHOP_CONTEXT", 409);
    if (
      !(
        await db.query(
          "SELECT 1 FROM workshop_order_events WHERE order_id=$1 AND action='receipt'",
          [orderId],
        )
      ).rowCount
    )
      fail("WORKSHOP_RECEIPT_REQUIRED", 409);
  }
  return {
    vehicleId: vehicle.id,
    visitId,
    date: date(d.date),
    mileage:
      d.mileage === null || d.mileage === undefined || d.mileage === ""
        ? null
        : integer(d.mileage),
    unit: choice(d.unit ?? "km", ["km", "mi"]),
    work: text(d.work, 1000),
    materials: text(d.materials, 2000, true),
    source: choice(d.source ?? "manual", [
      "manual",
      "customer",
      "external",
      "nurtech",
    ]),
    status: choice(d.status ?? "performed", [
      "recommended",
      "performed",
      "cancelled",
    ]),
    orderId,
    note: text(d.note, 4000, true),
  };
}
async function changed(
  db: PoolClient,
  user: DemoUser,
  id: string,
  action: string,
  previous: unknown,
  current: unknown,
  reason: string | null,
) {
  await db.query(
    "INSERT INTO workshop_events(organization_id,record_id,actor_id,actor_name,action,previous,current,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      user.workspace.organizationId,
      id,
      user.id,
      user.name,
      action,
      previous,
      current,
      reason,
    ],
  );
  await audit(db, user, id, action);
}
export async function workshopCabinetRoute(
  request: Request,
  path: string[],
  input: Record<string, unknown>,
  hash: string | null,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const user = await actor(db, request, hash);
    if (user.workspace.kind !== "workshop") fail("WORKSPACE_REQUIRED", 403);
    const org = user.workspace.organizationId!;
    const reader = crm(user) ? "workshop.crm" : "workshop.work";
    need(user, reader);
    let result: unknown;
    const params = new URL(request.url).searchParams;
    if (request.method === "GET" && path.length === 1) {
      const ids = (
        await branchAccess(db, user, { permission: reader, allowNetwork: true })
      ).branchIds;
      const after = params.get("after") ?? "";
      if (after) text(after, 100);
      const rows = (
        await db.query(
          `SELECT * FROM workshop_records r WHERE organization_id=$1 AND branch_id=ANY($2::text[]) AND id>$3 AND ($4::boolean OR (kind<>'customer' AND EXISTS(SELECT 1 FROM workshop_records v WHERE v.organization_id=r.organization_id AND v.kind='visit' AND v.data->>'assigneeId'=$5 AND v.branch_id=ANY($2::text[]) AND v.data->>'vehicleId'=CASE WHEN r.kind='vehicle' THEN r.id ELSE r.data->>'vehicleId' END AND NOT v.archived))) ORDER BY id LIMIT 101`,
          [org, ids, after, crm(user), user.id],
        )
      ).rows;
      const members = crm(user)
        ? (
            await db.query(
              "SELECT DISTINCT u.id,u.name FROM organization_memberships m JOIN demo_users u ON u.id=m.user_id WHERE m.organization_id=$1 AND m.enabled AND u.enabled AND m.activity='workshop' ORDER BY u.name",
              [org],
            )
          ).rows
        : [];
      result = {
        records: rows.slice(0, 100).map(record),
        next: rows.length > 100 ? rows[99].id : null,
        permissions: user.workspace.permissions,
        members,
      };
    } else if (
      request.method === "GET" &&
      path[1] === "records" &&
      path.length === 3
    ) {
      const row = await workshopRecord(db, user, path[2]);
      const events = (
        await db.query(
          'SELECT id::text,record_id AS "recordId",actor_name AS "actorName",action,reason,previous,current,created_at AS "createdAt" FROM workshop_events WHERE organization_id=$1 AND record_id=$2 ORDER BY workshop_events.id DESC LIMIT 100',
          [org, row.id],
        )
      ).rows;
      result = {
        record: record(row),
        events:
          row.kind === "file"
            ? events.map((e) => ({ ...e, previous: null, current: null }))
            : events,
        ...(row.kind === "file"
          ? { file: { mime: row.data.mime, content: row.data.content } }
          : {}),
      };
    } else if (
      request.method === "POST" &&
      path[1] === "records" &&
      path.length === 2
    ) {
      keys(input, ["kind", "data", "idempotencyKey", "duplicateReason"]);
      const kind = choice(input.kind, Object.keys(fieldLists)) as WorkshopKind;
      if (!crm(user) && !["service", "file"].includes(kind))
        fail("FORBIDDEN", 403);
      const access = await branchAccess(db, user, {
        permission: reader,
        newOperation: true,
      });
      const data = await dataFor(db, user, kind, input.data, access.branch!.id);
      result = await command(db, user, input, "record:create", async () => {
        if (kind === "customer" || kind === "vehicle") {
          const key =
            kind === "customer" ? (data as any).phoneKey : (data as any).vin;
          if (key) {
            await db.query(
              "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
              [org + ":" + kind + ":" + key],
            );
            const duplicate = (
              await db.query(
                `SELECT id FROM workshop_records WHERE organization_id=$1 AND branch_id=ANY($2::text[]) AND kind=$3 AND NOT archived AND data->>$4=$5 LIMIT 5`,
                [
                  org,
                  await allowedBranchIds(db, user, reader),
                  kind,
                  kind === "customer" ? "phoneKey" : "vin",
                  key,
                ],
              )
            ).rows;
            if (duplicate.length && !text(input.duplicateReason, 500, true))
              fail("WORKSHOP_DUPLICATE", 409, {
                matches: duplicate.map((r) => r.id),
              });
          }
        }
        const id = randomUUID();
        const row = (
          await db.query(
            "INSERT INTO workshop_records(id,organization_id,branch_id,kind,data,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
            [id, org, access.branch!.id, kind, data, user.id],
          )
        ).rows[0];
        await changed(
          db,
          user,
          id,
          "workshop_created",
          null,
          kind === "file" ? { ...data, content: undefined } : data,
          text(input.duplicateReason, 500, true) || null,
        );
        return { record: record(row) };
      });
    } else if (
      request.method === "PATCH" &&
      path[1] === "records" &&
      path.length === 3
    ) {
      keys(input, [
        "data",
        "expectedVersion",
        "reason",
        "archived",
        "idempotencyKey",
        "duplicateReason",
      ]);
      const old = await workshopRecord(db, user, path[2], undefined, true);
      if (!crm(user) && old.kind !== "service") fail("FORBIDDEN", 403);
      result = await command(db, user, input, "record:" + old.id, async () => {
        expected(input.expectedVersion, old.version);
        if (old.kind === "file") fail("WORKSHOP_INVALID");
        const reason = text(input.reason, 500);
        if (input.archived !== undefined && typeof input.archived !== "boolean")
          fail("WORKSHOP_INVALID");
        const data =
          input.data === undefined
            ? old.data
            : await dataFor(db, user, old.kind, input.data, old.branch_id);
        if (
          ["visit", "service", "need"].includes(old.kind) &&
          ((data as any).vehicleId !== old.data.vehicleId ||
            (old.kind !== "visit" &&
              (data as any).visitId !== old.data.visitId))
        )
          fail("WORKSHOP_CONTEXT", 409);
        if (
          input.data !== undefined &&
          ["customer", "vehicle"].includes(old.kind)
        ) {
          const field = old.kind === "customer" ? "phoneKey" : "vin",
            value = (data as any)[field];
          if (value && value !== old.data[field]) {
            await db.query(
              "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
              [org + ":" + old.kind + ":" + value],
            );
            const duplicates = (
              await db.query(
                "SELECT id FROM workshop_records WHERE organization_id=$1 AND branch_id=ANY($2::text[]) AND kind=$3 AND NOT archived AND id<>$4 AND data->>$5=$6 LIMIT 5",
                [
                  org,
                  await allowedBranchIds(db, user, reader),
                  old.kind,
                  old.id,
                  field,
                  value,
                ],
              )
            ).rows;
            if (duplicates.length && !text(input.duplicateReason, 500, true))
              fail("WORKSHOP_DUPLICATE", 409, {
                matches: duplicates.map((r) => r.id),
              });
          }
        }
        const row = (
          await db.query(
            "UPDATE workshop_records SET data=$1,archived=$2,version=version+1,updated_at=now() WHERE id=$3 RETURNING *",
            [data, input.archived ?? old.archived, old.id],
          )
        ).rows[0];
        await changed(
          db,
          user,
          old.id,
          "workshop_corrected",
          old.data,
          data,
          reason,
        );
        return { record: record(row) };
      });
    } else fail("NOT_FOUND", 404);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
