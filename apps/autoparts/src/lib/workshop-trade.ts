import {hasOrderVin} from './purchase-policy';
import type { PoolClient } from "pg";
import { pool } from "./db";
import { branchAccess, allowedBranchIds } from "./branches";
import { createWorkshopOrder, dispatchTrade, halalasToMoney } from "./trading";
import { workshopRecord } from "./workshop-cabinet";
import type { DemoUser } from "./server";
import {
  actor,
  audit,
  command,
  expected,
  fail,
  integer,
  keys,
  need,
  text,
} from "./workshop-common";

export async function serviceOrder(db: PoolClient, user: DemoUser, id: string) {
  const service = user.workspace.kind === "workshop",
    permission = service ? "workshop.purchase" : "seller.orders";
  need(user, permission);
  const ids = await allowedBranchIds(db, user, permission);
  const row = (
    await db.query(
      `SELECT * FROM trade_orders WHERE id=$1 AND buyer_organization_id IS NOT NULL AND ${service ? "buyer_organization_id" : "organization_id"}=$2 AND ${service ? "buyer_branch_id" : "branch_id"}=ANY($3::text[]) FOR UPDATE`,
      [id, user.workspace.organizationId, ids],
    )
  ).rows[0];
  if (!row) fail("ORDER_NOT_FOUND", 404);
  return row;
}
export async function tradeEvents(db: PoolClient, id: string) {
  return (
    await db.query(
      'SELECT id::text,actor_name AS "actorName",action,data,created_at AS "createdAt" FROM workshop_order_events WHERE order_id=$1 ORDER BY workshop_order_events.id',
      [id],
    )
  ).rows;
}
export async function logTrade(
  db: PoolClient,
  user: DemoUser,
  id: string,
  action: string,
  data: unknown,
) {
  await db.query(
    "INSERT INTO workshop_order_events(order_id,actor_id,actor_name,action,data) VALUES($1,$2,$3,$4,$5)",
    [id, user.id, user.name, action, data],
  );
  await audit(db, user, id, "workshop_" + action);
}
async function view(db: PoolClient, row: Record<string, any>) {
  const quote = (
    await db.query(
      "SELECT * FROM order_quotes WHERE order_id=$1 AND version=$2",
      [row.id, row.current_version],
    )
  ).rows[0];
  return {
    id: row.id,
    status: row.status,
    version: row.current_version,
    buyerName: row.buyer_name,
    storeName: row.recipient_snapshot.storeName,
    branch: row.recipient_snapshot.branch,
    context: row.workshop_context,
    createdAt: row.created_at,
    quote: {
      items: quote.items,
      total: halalasToMoney(BigInt(quote.total_halalas)),
    },
    events: await tradeEvents(db, row.id),
  };
}
export async function workshopTradeRoute(
  request: Request,
  path: string[],
  input: Record<string, unknown>,
  hash: string | null,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const user = await actor(db, request, hash);
    const service = user.workspace.kind === "workshop";
    need(user, service ? "workshop.purchase" : "seller.orders");
    let result: unknown;
    if (path.length === 1 && request.method === "GET") {
      const ids = (
        await branchAccess(db, user, {
          permission: service ? "workshop.purchase" : "seller.orders",
          allowNetwork: true,
        })
      ).branchIds;
      const after = new URL(request.url).searchParams.get("after") ?? "";
      const rows = (
        await db.query(
          `SELECT * FROM trade_orders WHERE buyer_organization_id IS NOT NULL AND ${service ? "buyer_organization_id" : "organization_id"}=$1 AND ${service ? "buyer_branch_id" : "branch_id"}=ANY($2::text[]) AND id>$3 ORDER BY id LIMIT 51`,
          [user.workspace.organizationId, ids, after],
        )
      ).rows;
      result = {
        orders: await Promise.all(rows.slice(0, 50).map((r) => view(db, r))),
        next: rows.length > 50 ? rows[49].id : null,
      };
    } else if (path.length === 1 && request.method === "POST") {
      if (!service) fail("FORBIDDEN", 403);
      keys(input, [
        "offerId",
        "quantity",
        "reviewedPrice",
        "availabilityAcknowledged",
        "vehicleId",
        "visitId",
        "idempotencyKey",
        "fitmentAcknowledged",
      ]);
      if (user.workspace.status !== "active")
        fail("WORKSHOP_COMMERCIAL_REQUIRED", 403);
      const org = (
        await db.query(
          "SELECT work_phone FROM organizations WHERE id=$1 FOR SHARE",
          [user.workspace.organizationId],
        )
      ).rows[0];
      if (!org.work_phone) fail("WORKSHOP_COMMERCIAL_REQUIRED", 403);
      const branch = (
        await branchAccess(db, user, {
          permission: "workshop.purchase",
          newOperation: true,
        })
      ).branch!;
      let context: Record<string, unknown> = {
        vehicleId: null,
        visitId: null,
        branchName: branch.name,
        fitment: "needs_check",
        workPhone: org.work_phone,
      };
      if (!input.vehicleId) fail("ORDER_VIN_REQUIRED",422);
      if (input.vehicleId) {
        const vehicle = await workshopRecord(
          db,
          user,
          input.vehicleId,
          "vehicle",
        );
        if (vehicle.archived) fail("WORKSHOP_ARCHIVED", 409);
        if(!hasOrderVin(vehicle.data.vin))fail("ORDER_VIN_REQUIRED",422);
        if (input.fitmentAcknowledged !== true)
          fail("WORKSHOP_FITMENT_REQUIRED");
        context = {
          ...context,
          vehicleId: vehicle.id,
          vehicleVersion: vehicle.version,
          description: vehicle.data.description,
          vin: vehicle.data.vin,
          plate: vehicle.data.plate,
          make: vehicle.data.make,
          model: vehicle.data.model,
          year: vehicle.data.year,
        };
        if (input.visitId) {
          const visit = await workshopRecord(db, user, input.visitId, "visit");
          if (
            visit.data.vehicleId !== vehicle.id ||
            visit.branch_id !== branch.id ||
            visit.archived ||
            ["completed", "cancelled"].includes(visit.data.status)
          )
            fail("WORKSHOP_CONTEXT", 409);
          context.visitId = visit.id;
          context.visitReason = visit.data.reason;
        }
      } else if (input.visitId) fail("WORKSHOP_CONTEXT");
      result = await command(db, user, input, "order:create", async () => ({
        order: await createWorkshopOrder(db, user, {
          offerId: text(input.offerId, 100),
          quantity: integer(input.quantity, 1, 999),
          reviewedPrice: text(input.reviewedPrice, 20),
          availabilityAcknowledged: input.availabilityAcknowledged === true,
          context,
          branchId: branch.id,
        }),
      }));
    } else if (path.length === 2 && request.method === "GET") {
      result = { order: await view(db, await serviceOrder(db, user, path[1])) };
    } else if (path.length === 3 && request.method === "POST") {
      const row = await serviceOrder(db, user, path[1]),
        action = path[2];
      result = await command(
        db,
        user,
        input,
        "order:" + row.id + ":" + action,
        async () => {
          expected(input.expectedVersion, row.current_version);
          if (["accept", "cancel"].includes(action)) {
            if (!service) fail("FORBIDDEN", 403);
            if (action === "accept" && user.workspace.status !== "active")
              fail("WORKSHOP_COMMERCIAL_REQUIRED", 403);
            await dispatchTrade(
              db,
              "POST",
              ["orders", row.id, action],
              {
                expectedVersion: input.expectedVersion,
                ...(action === "cancel" ? { reason: input.reason } : {}),
              },
              user,
              new URLSearchParams(),
            );
          } else {
            if (row.status !== "confirmed") fail("ORDER_STATE_CONFLICT", 409);
            const quote = (
              await db.query(
                "SELECT items FROM order_quotes WHERE order_id=$1 AND version=$2",
                [row.id, row.current_version],
              )
            ).rows[0];
            const line = quote.items.find(
              (i: any) => i.lineId === input.lineId,
            );
            if (!line) fail("WORKSHOP_LINE");
            const events = await tradeEvents(db, row.id);
            const lineEvents = events.filter(
              (e) => e.data.lineId === line.lineId,
            );
            if (action === "receipt") {
              if (!service) fail("FORBIDDEN", 403);
              const quantity = integer(input.quantity, 1, line.quantity);
              const received = lineEvents
                .filter((e) => e.action === "receipt")
                .reduce((s, e) => s + e.data.quantity, 0);
              if (received + quantity > line.quantity)
                fail("WORKSHOP_EXCESS", 409);
              await logTrade(db, user, row.id, "receipt", {
                lineId: line.lineId,
                quantity,
                note: text(input.note, 1000, true),
              });
            } else if (action === "issue" || action === "return_request") {
              if (!service) fail("FORBIDDEN", 403);
              const quantity = integer(input.quantity, 1, line.quantity);
              if (action === "return_request") {
                const received = lineEvents
                  .filter((e) => e.action === "receipt")
                  .reduce((s, e) => s + e.data.quantity, 0);
                const allocated = lineEvents
                  .filter(
                    (e) =>
                      e.action === "return_request" &&
                      !events.some(
                        (x) =>
                          x.action === "return_decision" &&
                          x.data.requestId === e.id &&
                          x.data.accepted === false,
                      ),
                  )
                  .reduce((s, e) => s + e.data.quantity, 0);
                if (allocated + quantity > received)
                  fail("WORKSHOP_EXCESS", 409);
              }
              await logTrade(db, user, row.id, action, {
                lineId: line.lineId,
                quantity,
                note: text(input.note, 1000),
              });
            } else if (action === "return_decision") {
              if (service) fail("FORBIDDEN", 403);
              const original = events.find(
                (e) =>
                  e.id === input.requestId &&
                  e.action === "return_request" &&
                  e.data.lineId === line.lineId,
              );
              if (
                !original ||
                typeof input.accepted !== "boolean" ||
                events.some(
                  (e) =>
                    e.action === action && e.data.requestId === original.id,
                )
              )
                fail("WORKSHOP_RETURN", 409);
              await logTrade(db, user, row.id, action, {
                requestId: original.id,
                lineId: line.lineId,
                quantity: original.data.quantity,
                accepted: input.accepted,
                note: text(input.note, 1000),
              });
            } else if (
              action === "return_handed" ||
              action === "refund_reported"
            ) {
              if (service !== (action === "return_handed"))
                fail("FORBIDDEN", 403);
              const original = events.find(
                (e) =>
                  e.id === input.requestId &&
                  e.action === "return_request" &&
                  e.data.lineId === line.lineId,
              );
              if (
                !original ||
                !events.some(
                  (e) =>
                    e.action === "return_decision" &&
                    e.data.requestId === original.id &&
                    e.data.accepted,
                ) ||
                events.some(
                  (e) =>
                    e.action === action && e.data.requestId === original.id,
                )
              )
                fail("WORKSHOP_RETURN", 409);
              await logTrade(db, user, row.id, action, {
                requestId: original.id,
                lineId: line.lineId,
                quantity: original.data.quantity,
                note: text(input.note, 1000),
              });
            } else fail("NOT_FOUND", 404);
          }
          return {
            order: await view(db, await serviceOrder(db, user, row.id)),
          };
        },
      );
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
