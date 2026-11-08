import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { allowedBranchIds } from "./branches";
import {
  actor,
  audit,
  choice,
  command,
  date,
  expected,
  fail,
  integer,
  need,
  text,
} from "./workshop-common";
import type { DemoUser } from "./server";

export function rewardRounded(base: bigint, basisPoints: bigint) {
  return (base * basisPoints + 5000n) / 10000n;
}
export function money(value: unknown): bigint {
  if (typeof value !== "string" || !/^\d{1,9}\.\d{2}$/.test(value))
    fail("WORKSHOP_MONEY");
  return BigInt((value as string).replace(".", ""));
}
export function amount(value: bigint) {
  return `${value < 0n ? "-" : ""}${(value < 0n ? -value : value) / 100n}.${String((value < 0n ? -value : value) % 100n).padStart(2, "0")}`;
}
async function partnership(db: PoolClient, user: DemoUser, id: string) {
  const row = (
    await db.query(
      "SELECT * FROM workshop_partnerships WHERE id=$1 AND (store_id=$2 OR workshop_id=$2) FOR UPDATE",
      [id, user.workspace.organizationId],
    )
  ).rows[0];
  if (!row) fail("WORKSHOP_NOT_FOUND", 404);
  return row;
}
async function partnerEvent(
  db: PoolClient,
  user: DemoUser,
  row: Record<string, any>,
  action: string,
) {
  await db.query(
    "INSERT INTO workshop_partnership_events(partnership_id,actor_id,actor_name,action,version,terms) VALUES($1,$2,$3,$4,$5,$6)",
    [row.id, user.id, user.name, action, row.version, row.terms],
  );
  await audit(db, user, row.id, "partnership_" + action);
}
async function terms(
  db: PoolClient,
  storeId: string,
  workshopId: string,
  input: Record<string, unknown>,
) {
  const rate = text(input.rate, 6);
  if (!/^(?:\d{1,2}|100)(?:\.\d{1,2})?$/.test(rate)) fail("WORKSHOP_RATE");
  const [whole, fraction = ""] = rate.split(".");
  const rateBps = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (rateBps < 1 || rateBps > 10000) fail("WORKSHOP_RATE");
  const start = date(input.start),
    end = input.end ? date(input.end) : null;
  if (end && end < start) fail("WORKSHOP_INVALID");
  const scoped = async (value: unknown, org: string) => {
    if (
      !Array.isArray(value) ||
      !value.length ||
      value.length > 100 ||
      value.some((x) => typeof x !== "string") ||
      new Set(value).size !== value.length
    )
      fail("WORKSHOP_SCOPE");
    const rows = (
      await db.query(
        "SELECT id,name FROM organization_branches WHERE organization_id=$1 AND id=ANY($2::text[]) AND status='active' FOR SHARE",
        [org, value],
      )
    ).rows;
    if (rows.length !== (value as unknown[]).length) fail("WORKSHOP_SCOPE");
    return rows;
  };
  return {
    rateBps,
    start,
    end,
    storeBranches: await scoped(input.storeBranches, storeId),
    workshopBranches: await scoped(input.workshopBranches, workshopId),
    reviewDays: integer(input.reviewDays, 0, 365),
    schedule: text(input.schedule, 500),
    note: text(input.note, 2000, true),
    demoOnly: true,
    policy: "demo-parts-after-discount-v1",
  };
}
async function financialEvents(db: PoolClient, id: string) {
  return (
    await db.query(
      'SELECT id::text,action,data,actor_name AS "actorName",created_at AS "createdAt" FROM workshop_finance_events WHERE partnership_id=$1 ORDER BY workshop_finance_events.id',
      [id],
    )
  ).rows;
}
async function financeEvent(
  db: PoolClient,
  user: DemoUser,
  id: string,
  action: string,
  data: unknown,
) {
  const r = (
    await db.query(
      "INSERT INTO workshop_finance_events(partnership_id,actor_id,actor_name,action,data) VALUES($1,$2,$3,$4,$5) RETURNING id::text",
      [id, user.id, user.name, action, data],
    )
  ).rows[0];
  await audit(db, user, id, "reward_" + action);
  return r;
}
export async function rewardLedger(
  db: PoolClient,
  user: DemoUser,
  p: Record<string, any>,
) {
  const service = user.workspace.kind === "workshop";
  const ids = await allowedBranchIds(
    db,
    user,
    service ? "workshop.finance" : "partnership.finance",
  );
  const orders = (
    await db.query(
      `SELECT o.*,q.items FROM trade_orders o JOIN order_quotes q ON q.order_id=o.id AND q.version=o.current_version WHERE o.reward_snapshot->>'partnershipId'=$1 AND ${service ? "o.buyer_branch_id" : "o.branch_id"}=ANY($2::text[]) ORDER BY o.created_at`,
      [p.id, ids],
    )
  ).rows;
  const events = await financialEvents(db, p.id);
  const lines: {
    orderId: string;
    lineId: string;
    partNumber: string;
    state: string;
    base?: string;
    rateBps?: number;
    expected: string;
    payable: string;
    adjustment: string;
    net: string;
  }[] = [];
  for (const o of orders) {
    const oe = (
      await db.query(
        "SELECT id::text,action,data,created_at FROM workshop_order_events WHERE order_id=$1 ORDER BY workshop_order_events.id",
        [o.id],
      )
    ).rows;
    for (const line of o.items) {
      const base = events.find(
        (e) =>
          e.action === "base" &&
          e.data.orderId === o.id &&
          e.data.lineId === line.lineId,
      );
      if (!base) {
        lines.push({
          orderId: o.id,
          lineId: line.lineId,
          partNumber: line.partNumber,
          state: "needs_reconciliation",
          expected: "0.00",
          payable: "0.00",
          adjustment: "0.00",
          net: "0.00",
        });
        continue;
      }
      const rate = BigInt(o.reward_snapshot.rateBps),
        total = money(base.data.base),
        count = BigInt(line.quantity);
      if (count === 0n) continue;
      const received = oe
        .filter((e) => e.action === "receipt" && e.data.lineId === line.lineId)
        .reduce((s, e) => s + e.data.quantity, 0);
      const paid = events
        .filter(
          (e) =>
            e.action === "goods_paid" &&
            e.data.orderId === o.id &&
            e.data.lineId === line.lineId,
        )
        .reduce((s, e) => s + e.data.quantity, 0);
      const agreed = events.find(
        (e) => e.action === "base_accepted" && e.data.baseId === base.id,
      );
      const mature =
        agreed &&
        Date.now() >=
          new Date(agreed.createdAt).valueOf() +
            o.reward_snapshot.reviewDays * 86400000;
      const confirmedCount = mature ? Math.min(received, paid) : 0;
      const original = rewardRounded(total, rate);
      const confirmed = rewardRounded(
        (total * BigInt(confirmedCount)) / count,
        rate,
      );
      const returned = oe
        .filter(
          (e) => e.action === "return_handed" && e.data.lineId === line.lineId,
        )
        .reduce((s, e) => s + e.data.quantity, 0);
      const correction = rewardRounded(
        (total * BigInt(Math.min(returned, confirmedCount))) / count,
        rate,
      );
      lines.push({
        orderId: o.id,
        lineId: line.lineId,
        partNumber: line.partNumber,
        state: agreed ? "agreed" : "needs_reconciliation",
        base: base.data.base,
        rateBps: Number(rate),
        expected: amount(original - confirmed),
        payable: amount(confirmed),
        adjustment: amount(-correction),
        net: amount(confirmed - correction),
      });
    }
  }
  const known = new Set(orders.map((o) => o.id));
  const visible = events.filter((e) =>
    e.data.orderId
      ? known.has(e.data.orderId)
      : Array.isArray(e.data.allocations)
        ? e.data.allocations.every((a: any) => known.has(a.orderId))
        : e.action === "payout_received" &&
          events.some(
            (x) =>
              x.id === e.data.payoutId &&
              x.data.allocations?.every((a: any) => known.has(a.orderId)),
          ),
  );
  const balances = orders.map((o) => {
    const net = lines
      .filter((l) => l.orderId === o.id)
      .reduce((sum, l) => sum + money(l.net), 0n);
    let reported = 0n,
      received = 0n;
    for (const payout of visible.filter((e) => e.action === "payout")) {
      let left = visible
        .filter(
          (e) =>
            e.action === "payout_received" && e.data.payoutId === payout.id,
        )
        .reduce((sum, e) => sum + money(e.data.amount), 0n);
      for (const allocation of payout.data.allocations) {
        const value = money(allocation.amount),
          part = left < value ? left : value;
        if (allocation.orderId === o.id) {
          reported += value;
          received += part;
        }
        left -= part;
      }
    }
    return {
      orderId: o.id,
      net: amount(net),
      reported: amount(reported),
      received: amount(received),
      pending: amount(reported - received),
      remaining: amount(net - reported),
      reconciliationRequired: net < reported,
    };
  });
  return { demoOnly: true, lines, balances, events: visible };
}
export async function workshopPartnersRoute(
  request: Request,
  path: string[],
  input: Record<string, unknown>,
  hash: string | null,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const user = await actor(db, request, hash),
      service = user.workspace.kind === "workshop",
      org = user.workspace.organizationId!;
    const manage = service ? "workshop.partnership" : "partnership.manage",
      finance = service ? "workshop.finance" : "partnership.finance";
    let result: unknown;
    if (request.method === "GET" && path.length === 1) {
      if (
        !user.workspace.permissions.includes(manage) &&
        !user.workspace.permissions.includes(finance)
      )
        fail("FORBIDDEN", 403);
      const rows = (
        await db.query(
          "SELECT p.*,s.name AS store_name,w.name AS workshop_name FROM workshop_partnerships p JOIN organizations s ON s.id=p.store_id JOIN organizations w ON w.id=p.workshop_id WHERE p.store_id=$1 OR p.workshop_id=$1 ORDER BY p.updated_at DESC LIMIT 100",
          [org],
        )
      ).rows;
      result = { partnerships: rows };
    } else if (request.method === "GET" && path[1] === "directory") {
      need(user, manage);
      if (service) fail("FORBIDDEN", 403);
      const q = new URL(request.url).searchParams.get("q") ?? "";
      text(q, 120, true);
      const rows = (
        await db.query(
          "SELECT id,name,city,work_phone FROM organizations WHERE activities @> ARRAY['workshop']::text[] AND review_status='active' AND work_phone<>'' AND (name::text ILIKE $1) ORDER BY id LIMIT 30",
          ["%" + q.replace(/[%_\\]/g, "\\$&") + "%"],
        )
      ).rows;
      const permitted = await allowedBranchIds(db, user, manage);
      result = {
        workshops: await Promise.all(
          rows.map(async (r) => ({
            ...r,
            branches: (
              await db.query(
                "SELECT id,name FROM organization_branches WHERE organization_id=$1 AND status='active' ORDER BY id",
                [r.id],
              )
            ).rows,
          })),
        ),
        storeBranches: (
          await db.query(
            "SELECT id,name FROM organization_branches WHERE id=ANY($1::text[]) AND status='active'",
            [permitted],
          )
        ).rows,
      };
    } else if (request.method === "POST" && path.length === 1) {
      need(user, manage);
      if (service || user.workspace.status !== "active") fail("FORBIDDEN", 403);
      const target = text(input.workshopId, 100);
      if (
        !(
          await db.query(
            "SELECT 1 FROM organizations WHERE id=$1 AND activities @> ARRAY['workshop']::text[] AND review_status='active' AND work_phone<>'' FOR SHARE",
            [target],
          )
        ).rowCount
      )
        fail("WORKSHOP_COMMERCIAL_REQUIRED", 403);
      const data = await terms(db, org, target, input);
      const allowed = await allowedBranchIds(db, user, manage);
      if (data.storeBranches.some((b) => !allowed.includes(b.id)))
        fail("FORBIDDEN", 403);
      result = await command(db, user, input, "partner:propose", async () => {
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          org + ":" + target,
        ]);
        if (
          (
            await db.query(
              "SELECT 1 FROM workshop_partnerships WHERE store_id=$1 AND workshop_id=$2",
              [org, target],
            )
          ).rowCount
        )
          fail("WORKSHOP_PARTNER_EXISTS", 409);
        const row = (
          await db.query(
            "INSERT INTO workshop_partnerships(id,store_id,workshop_id,status,terms,created_by) VALUES($1,$2,$3,'proposed',$4,$5) RETURNING *",
            [randomUUID(), org, target, data, user.id],
          )
        ).rows[0];
        await partnerEvent(db, user, row, "proposed");
        return { partnership: row };
      });
    } else if (path.length === 2 && request.method === "GET") {
      if (
        !user.workspace.permissions.includes(manage) &&
        !user.workspace.permissions.includes(finance)
      )
        fail("FORBIDDEN", 403);
      const p = await partnership(db, user, path[1]);
      const history = (
        await db.query(
          'SELECT action,version,terms,actor_name AS "actorName",created_at AS "createdAt" FROM workshop_partnership_events WHERE partnership_id=$1 ORDER BY id',
          [p.id],
        )
      ).rows;
      result = {
        partnership: p,
        history,
        ...(user.workspace.permissions.includes(finance)
          ? { ledger: await rewardLedger(db, user, p) }
          : {}),
      };
    } else if (path.length === 3 && request.method === "POST") {
      const action = path[2],
        p = await partnership(db, user, path[1]);
      const financial = [
        "reward_accept",
        "base",
        "base_accepted",
        "goods_paid",
        "payout",
        "payout_received",
      ].includes(action);
      need(user, financial ? finance : manage);
      result = await command(
        db,
        user,
        input,
        "partner:" + p.id + ":" + action,
        async () => {
          if (!financial) {
            expected(input.expectedVersion, p.version);
            const branchIds = await allowedBranchIds(db, user, manage);
            if (
              p.terms[service ? "workshopBranches" : "storeBranches"].some(
                (b: any) => !branchIds.includes(b.id),
              )
            )
              fail("FORBIDDEN", 403);
            let status: string,
              data = p.terms;
            if (["accept", "decline"].includes(action)) {
              if (!service || p.status !== "proposed") fail("FORBIDDEN", 403);
              if (action === "accept" && user.workspace.status !== "active")
                fail("WORKSHOP_COMMERCIAL_REQUIRED", 403);
              status = action === "accept" ? "accepted" : "declined";
            } else if (action === "revise") {
              if (service) fail("FORBIDDEN", 403);
              data = await terms(db, p.store_id, p.workshop_id, input);
              const allowed = await allowedBranchIds(db, user, manage);
              if (data.storeBranches.some((b: any) => !allowed.includes(b.id)))
                fail("FORBIDDEN", 403);
              status = "proposed";
            } else {
              if (service || !["suspend", "end"].includes(action))
                fail("FORBIDDEN", 403);
              status = action === "suspend" ? "suspended" : "ended";
            }
            const row = (
              await db.query(
                "UPDATE workshop_partnerships SET status=$1,terms=$2,version=version+1,updated_at=now() WHERE id=$3 RETURNING *",
                [status, data, p.id],
              )
            ).rows[0];
            await partnerEvent(db, user, row, action);
            return { partnership: row };
          }
          const events = await financialEvents(db, p.id);
          if (action === "payout") {
            if (service) fail("FORBIDDEN", 403);
            if (
              !Array.isArray(input.allocations) ||
              !input.allocations.length ||
              input.allocations.length > 100
            )
              fail("WORKSHOP_MONEY");
            const ledger = await rewardLedger(db, user, p);
            const allocations = input.allocations as {
              orderId: string;
              amount: string;
            }[];
            if (
              new Set(allocations.map((a) => a.orderId)).size !==
              allocations.length
            )
              fail("WORKSHOP_MONEY");
            for (const a of allocations) {
              const sum = ledger.lines
                .filter((l) => l.orderId === a.orderId)
                .reduce((s, l) => s + money(l.net), 0n);
              const spent = events
                .filter((e) => e.action === "payout")
                .flatMap((e) => e.data.allocations)
                .filter((x: any) => x.orderId === a.orderId)
                .reduce((s: bigint, x: any) => s + money(x.amount), 0n);
              if (money(a.amount) <= 0n || money(a.amount) > sum - spent)
                fail("WORKSHOP_EXCESS", 409);
            }
            await financeEvent(db, user, p.id, action, {
              allocations,
              date: date(input.date),
              reference: text(input.reference, 200),
            });
          } else if (action === "payout_received") {
            if (!service) fail("FORBIDDEN", 403);
            const payout = events.find(
              (e) => e.id === input.payoutId && e.action === "payout",
            );
            if (!payout) fail("WORKSHOP_NOT_FOUND", 404);
            const visible = (await rewardLedger(db, user, p)).events;
            if (!visible.some((e) => e.id === payout.id))
              fail("FORBIDDEN", 403);
            const total = payout.data.allocations.reduce(
                (s: bigint, a: any) => s + money(a.amount),
                0n,
              ),
              received = events
                .filter(
                  (e) => e.action === action && e.data.payoutId === payout.id,
                )
                .reduce((s, e) => s + money(e.data.amount), 0n);
            if (
              money(input.amount) <= 0n ||
              money(input.amount) > total - received
            )
              fail("WORKSHOP_EXCESS", 409);
            await financeEvent(db, user, p.id, action, {
              payoutId: payout.id,
              amount: input.amount,
              note: text(input.note, 1000, true),
            });
          } else {
            const order = (
              await db.query(
                "SELECT o.*,q.items FROM trade_orders o JOIN order_quotes q ON q.order_id=o.id AND q.version=o.current_version WHERE o.id=$1 AND o.organization_id=$2 AND o.buyer_organization_id=$3 FOR UPDATE",
                [text(input.orderId, 100), p.store_id, p.workshop_id],
              )
            ).rows[0];
            if (!order || order.status !== "confirmed")
              fail("ORDER_NOT_FOUND", 404);
            const allowed = await allowedBranchIds(db, user, finance);
            if (
              !allowed.includes(
                service ? order.buyer_branch_id : order.branch_id,
              )
            )
              fail("FORBIDDEN", 403);
            if (action === "reward_accept") {
              if (!service || order.reward_snapshot || p.status !== "accepted")
                fail("WORKSHOP_REWARD_STATE", 409);
              expected(input.expectedVersion, p.version);
              const today = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Riyadh",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date());
              if (
                today < p.terms.start ||
                (p.terms.end && today > p.terms.end) ||
                !p.terms.storeBranches.some(
                  (b: any) => b.id === order.branch_id,
                ) ||
                !p.terms.workshopBranches.some(
                  (b: any) => b.id === order.buyer_branch_id,
                )
              )
                fail("WORKSHOP_SCOPE", 409);
              await db.query(
                "UPDATE trade_orders SET reward_snapshot=$1 WHERE id=$2",
                [
                  {
                    ...p.terms,
                    partnershipId: p.id,
                    version: p.version,
                    quoteVersion: order.current_version,
                  },
                  order.id,
                ],
              );
              await financeEvent(db, user, p.id, action, {
                orderId: order.id,
                version: p.version,
              });
            } else {
              if (order.reward_snapshot?.partnershipId !== p.id)
                fail("WORKSHOP_REWARD_STATE", 409);
              const line = order.items.find(
                (l: any) => l.lineId === input.lineId,
              );
              if (!line) fail("WORKSHOP_LINE");
              if (action === "base") {
                if (
                  service ||
                  input.excludesTaxAndFees !== true ||
                  events.some(
                    (e) =>
                      e.action === action &&
                      e.data.orderId === order.id &&
                      e.data.lineId === line.lineId,
                  )
                )
                  fail("WORKSHOP_REWARD_STATE", 409);
                if (
                  money(input.base) >
                  money(line.price) * BigInt(line.quantity)
                )
                  fail("WORKSHOP_EXCESS", 409);
                await financeEvent(db, user, p.id, action, {
                  orderId: order.id,
                  lineId: line.lineId,
                  base: input.base,
                  note: text(input.note, 1000),
                });
              } else if (action === "base_accepted") {
                if (!service) fail("FORBIDDEN", 403);
                const base = events.find(
                  (e) =>
                    e.action === "base" &&
                    e.data.orderId === order.id &&
                    e.data.lineId === line.lineId,
                );
                if (
                  !base ||
                  events.some(
                    (e) => e.action === action && e.data.baseId === base.id,
                  )
                )
                  fail("WORKSHOP_REWARD_STATE", 409);
                await financeEvent(db, user, p.id, action, {
                  orderId: order.id,
                  lineId: line.lineId,
                  baseId: base.id,
                });
              } else if (action === "goods_paid") {
                if (service) fail("FORBIDDEN", 403);
                const previous = events
                  .filter(
                    (e) =>
                      e.action === action &&
                      e.data.orderId === order.id &&
                      e.data.lineId === line.lineId,
                  )
                  .reduce((s, e) => s + e.data.quantity, 0);
                const quantity = integer(input.quantity, 1, line.quantity);
                if (previous + quantity > line.quantity)
                  fail("WORKSHOP_EXCESS", 409);
                await financeEvent(db, user, p.id, action, {
                  orderId: order.id,
                  lineId: line.lineId,
                  quantity,
                  note: text(input.note, 1000),
                });
              }
            }
          }
          return { ledger: await rewardLedger(db, user, p) };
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
