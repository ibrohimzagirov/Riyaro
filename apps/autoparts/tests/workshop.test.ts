import {testDatabase, testHost} from './test-database';
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
delete process.env.DATABASE_URL;
Object.assign(process.env, {
  PGDATABASE: testDatabase('nurtech_autoparts_workshop_cabinet_test'),
  PGHOST: testHost,
  NODE_ENV: "test",
  NURTECH_LOCAL_DEMO: "true",
});
let pool: import("pg").Pool,
  handle: typeof import("../src/lib/server").handleRequest;
type Actor = {
  cookie: string;
  id: string;
  org: string;
  workspace: string;
  branch: string;
};
let a: Actor,
  b: Actor,
  seller: Actor,
  client: any,
  car: any,
  visit: any,
  order: any,
  partner: any;
const origin = "http://localhost:3000";
async function req(
  who: Actor | null,
  method: string,
  path: string,
  input?: unknown,
  headers: Record<string, string> = {},
) {
  const response = await handle(
    new Request(origin + "/api/" + path, {
      method,
      headers: {
        host: "localhost:3000",
        origin,
        ...(input === undefined ? {} : { "content-type": "application/json" }),
        ...(who
          ? {
              cookie: who.cookie,
              "x-nurtech-workspace": who.workspace,
              "x-nurtech-account": who.id,
            }
          : {}),
        ...headers,
      },
      body: input === undefined ? undefined : JSON.stringify(input),
    }),
    path.split("?")[0].split("/"),
  );
  return { status: response.status, data: await response.json(), response };
}
async function ok(
  who: Actor | null,
  method: string,
  path: string,
  input?: unknown,
) {
  const r = await req(who, method, path, input);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
async function register(participant = "workshop"): Promise<Actor> {
  const r = await req(null, "POST", "registration", {
    participant,
    name: "Workshop fixture",
    loginContact: randomUUID() + "@example.invalid",
    idempotencyKey: randomUUID(),
    ...(participant === "vehicle_owner"
      ? {}
      : {
          organization: {
            name: "Synthetic workshop " + randomUUID(),
            city: "Riyadh",
            workPhone: "+966500000000",
          },
        }),
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return {
    cookie: r.response.headers.get("set-cookie")!.split(";")[0],
    id: r.data.user.id,
    org: r.data.active.organizationId,
    workspace: r.data.active.key,
    branch: r.data.active.selectedBranchId,
  };
}
async function create(kind: string, data: any, who = a, extra = {}) {
  return (
    await ok(who, "POST", "workshop/records", {
      kind,
      data,
      idempotencyKey: randomUUID(),
      ...extra,
    })
  ).record;
}
async function action(path: string, body: any, who = a) {
  return ok(who, "POST", path, { ...body, idempotencyKey: randomUUID() });
}
before(async () => {
  const db = await import("../src/lib/db");
  pool = db.pool;
  handle = (await import("../src/lib/server")).handleRequest;
  await db.setupDatabase();
  assert.equal(
    (await pool.query("select current_database() db")).rows[0].db,
    testDatabase('nurtech_autoparts_workshop_cabinet_test'),
  );
  await pool.query("DELETE FROM local_registration_limits");
  a = await register();
  b = await register();
  const r = await req(null, "POST", "session", { persona: "owner" });
  seller = {
    cookie: r.response.headers.get("set-cookie")!.split(";")[0],
    id: r.data.user.id,
    org: r.data.active.organizationId,
    workspace: r.data.active.key,
    branch: r.data.active.selectedBranchId,
  };
});
after(async () => {
  await pool?.end();
});

test("draft creates incomplete customer and manual vehicle without creating customer login", async () => {
  const n = (await pool.query("SELECT count(*)::int n FROM demo_users")).rows[0]
    .n;
  client = await create("customer", {
    name: "Abdullah fixture",
    phone: "+966500000001",
    note: "Synthetic only",
  });
  car = await create("vehicle", {
    customerId: client.id,
    description: "Hyundai Solaris 2020",
    vin: "ZZZ00000000000001",
    make: "Hyundai",
    model: "Solaris",
    year: 2020,
    plate: "ABC 123",
    country: "SA",
  });
  assert.equal(car.data.vin, "ZZZ00000000000001");
  assert.equal(
    (await pool.query("SELECT count(*)::int n FROM demo_users")).rows[0].n,
    n,
  );
  assert.equal(
    (await create("customer", { name: "Unknown visitor" })).data.phone,
    "",
  );
  assert.ok(
    (await ok(a, "GET", "workshop")).records.some((r: any) => r.id === car.id),
  );
});
test("duplicates warn only in authorized workspace, shared phone does not merge; foreign IDs hidden", async () => {
  const r = await req(a, "POST", "workshop/records", {
    kind: "customer",
    data: { name: "Family", phone: "+966500000001" },
    idempotencyKey: randomUUID(),
  });
  assert.equal(r.status, 409);
  assert.equal(r.data.error.code, "WORKSHOP_DUPLICATE");
  assert.notEqual(
    (
      await create("customer", { name: "Family", phone: "+966500000001" }, a, {
        duplicateReason: "Shared family phone",
      })
    ).id,
    client.id,
  );
  const cb = await create("customer", { name: "Other visitor" }, b);
  assert.notEqual(
    (
      await create(
        "vehicle",
        { customerId: cb.id, description: "Private car", vin: car.data.vin },
        b,
      )
    ).id,
    car.id,
  );
  assert.equal((await req(b, "GET", "workshop/records/" + car.id)).status, 404);
  assert.equal(
    (
      await req(b, "PATCH", "workshop/records/" + car.id, {
        expectedVersion: 1,
        reason: "Attack",
        archived: true,
        idempotencyKey: randomUUID(),
      })
    ).status,
    404,
  );
});
test("concurrent duplicate submit creates one record, changed retry conflicts", async () => {
  const body = {
    kind: "customer",
    data: { name: "Repeated visitor", phone: "+966500000009" },
    idempotencyKey: randomUUID(),
  };
  const r = await Promise.all([
    req(a, "POST", "workshop/records", body),
    req(a, "POST", "workshop/records", body),
  ]);
  for (const item of r)
    assert.equal(item.status, 200, JSON.stringify(item.data));
  assert.equal(r[0].data.record.id, r[1].data.record.id);
  assert.equal(
    (
      await req(a, "POST", "workshop/records", {
        ...body,
        data: { name: "Changed" },
      })
    ).status,
    409,
  );
});
test("visit and performed service preserve unknown mileage, corrections and optimistic conflicts", async () => {
  visit = await create("visit", {
    vehicleId: car.id,
    reason: "Brake pads",
    date: "2026-11-06",
    mileage: null,
    unit: "km",
    assigneeId: a.id,
    status: "open",
  });
  assert.equal(visit.data.mileage, null);
  const service = await create("service", {
    vehicleId: car.id,
    visitId: visit.id,
    date: "2026-11-06",
    work: "Oil change",
    materials: "Customer oil",
    source: "customer",
    status: "performed",
  });
  const input = {
    data: {
      vehicleId: car.id,
      visitId: visit.id,
      date: "2026-11-06",
      mileage: 125000,
      work: "Oil and filter",
      source: "customer",
      status: "performed",
    },
    expectedVersion: service.version,
    reason: "Added filter",
    idempotencyKey: randomUUID(),
  };
  const r = await Promise.all([
    req(a, "PATCH", "workshop/records/" + service.id, input),
    req(a, "PATCH", "workshop/records/" + service.id, {
      ...input,
      idempotencyKey: randomUUID(),
      reason: "Other edit",
    }),
  ]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
  const h = await ok(a, "GET", "workshop/records/" + service.id);
  assert.equal(h.events.length, 2);
  assert.ok(h.events[0].reason);
  assert.equal(h.events[1].current.mileage, null);
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int n FROM trade_orders WHERE buyer_organization_id=$1",
        [a.org],
      )
    ).rows[0].n,
    0,
  );
});
test("private images check signature and permission, list never embeds bytes", async () => {
  const content =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=";
  const f = await create("file", {
    vehicleId: car.id,
    name: "Fixture.png",
    mime: "image/png",
    content,
  });
  assert.equal(f.data.content, undefined);
  assert.equal(
    (await ok(a, "GET", "workshop/records/" + f.id)).file.content,
    content,
  );
  assert.equal((await req(b, "GET", "workshop/records/" + f.id)).status, 404);
  assert.equal(
    (
      await req(a, "POST", "workshop/records", {
        kind: "file",
        data: {
          vehicleId: car.id,
          name: "x",
          mime: "image/png",
          content: Buffer.from("<script>attack</script>").toString("base64"),
        },
        idempotencyKey: randomUUID(),
      })
    ).status,
    422,
  );
});
test("mechanic sees assigned vehicle only, may record work but not purchase or see rewards; revocation applies", async () => {
  let m = await register("vehicle_owner");
  const id = randomUUID();
  await pool.query(
    "INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions) VALUES($1,$2,$3,'workshop','staff',ARRAY['workshop.work'])",
    [id, m.id, a.org],
  );
  await ok(m, "POST", "workspaces/switch", { workspaceKey: id });
  m = { ...m, workspace: id, org: a.org, branch: a.branch };
  assert.equal((await ok(m, "GET", "workshop")).records.length, 0);
  await pool.query(
    "UPDATE workshop_records SET data=jsonb_set(data,'{assigneeId}',to_jsonb($1::text)) WHERE id=$2",
    [m.id, visit.id],
  );
  const list = await ok(m, "GET", "workshop");
  assert.ok(list.records.some((r: any) => r.id === car.id));
  assert.ok(!list.records.some((r: any) => r.kind === "customer"));
  await create(
    "service",
    {
      vehicleId: car.id,
      visitId: visit.id,
      date: "2026-11-06",
      work: "Checked brakes",
      source: "manual",
    },
    m,
  );
  assert.equal((await req(m, "GET", "workshop-trade")).status, 403);
  assert.equal((await req(m, "GET", "workshop-partners")).status, 403);
  await pool.query(
    "UPDATE organization_memberships SET enabled=false WHERE id=$1",
    [id],
  );
  assert.equal((await req(m, "GET", "workshop")).status, 403);
});
test("draft cannot order, active service shares seller queue, personal orders stay separate", async () => {
  const payload = {
    offerId: "fixture-1",
    quantity: 4,
    reviewedPrice: "42.00",
    vehicleId: car.id,
    visitId: visit.id,
    fitmentAcknowledged: true,
    idempotencyKey: randomUUID(),
  };
  assert.equal((await req(a, "POST", "workshop-trade", payload)).status, 403);
  await pool.query(
    "UPDATE organizations SET review_status='active',restricted=false WHERE id=$1",
    [a.org],
  );
  const r = await ok(a, "POST", "workshop-trade", payload);
  order = (await ok(a, "GET", "workshop-trade/" + r.order.id)).order;
  assert.equal(
    (await ok(a, "POST", "workshop-trade", payload)).order.id,
    order.id,
  );
  assert.equal(order.context.vehicleId, car.id);
  assert.equal(order.context.phone, undefined);
  assert.ok(
    (await ok(seller, "GET", "orders?view=seller")).orders.some(
      (o: any) => o.id === order.id,
    ),
  );
  assert.equal((await req(b, "GET", "workshop-trade/" + order.id)).status, 404);
  await ok(a, "POST", "workspaces/switch", { workspaceKey: "personal" });
  const personal = { ...a, workspace: "personal" };
  assert.ok(
    !(await ok(personal, "GET", "orders")).orders.some(
      (o: any) => o.id === order.id,
    ),
  );
  assert.equal((await req(personal, "GET", "orders/" + order.id)).status, 404);
  await ok(personal, "POST", "workspaces/switch", {
    workspaceKey: a.workspace,
  });
});
test("changed offer rejected; two sellers have independent orders", async () => {
  assert.equal(
    (
      await req(a, "POST", "workshop-trade", {
        offerId: "fixture-1",
        quantity: 1,
        reviewedPrice: "1.00",
        vehicleId:car.id,fitmentAcknowledged:true,
        idempotencyKey: randomUUID(),
      })
    ).status,
    409,
  );
  const r = await action("workshop-trade", {
    offerId: "fixture-2",
    quantity: 1,
    reviewedPrice: "38.50",
    vehicleId:car.id,fitmentAcknowledged:true,
  });
  assert.notEqual(r.order.id, order.id);
  assert.equal((await req(seller, "GET", "orders/" + r.order.id)).status, 404);
});
test('workshop order requires VIN; saved stores are isolated from personal and other workshop accounts',async()=>{
 const payload={offerId:'fixture-1',quantity:1,reviewedPrice:'42.00',fitmentAcknowledged:true,idempotencyKey:randomUUID()};
 const missing=await req(a,'POST','workshop-trade',payload);assert.equal(missing.status,422);assert.equal(missing.data.error.code,'ORDER_VIN_REQUIRED');
 const without=await create('vehicle',{customerId:client.id,description:'Synthetic manual car without VIN',make:'Manual',model:'No VIN'});
 const invalid=await req(a,'POST','workshop-trade',{...payload,vehicleId:without.id});assert.equal(invalid.status,422);assert.equal(invalid.data.error.code,'ORDER_VIN_REQUIRED');
 const path='saved-stores/branch-demo-riyadh';await ok(a,'PUT',path,{});
 assert.equal((await ok(a,'GET','saved-stores')).stores.length,1);assert.equal((await ok(b,'GET','saved-stores')).stores.length,0);
 await ok(a,'POST','workspaces/switch',{workspaceKey:'personal'});const personal={...a,workspace:'personal'};
 assert.equal((await ok(personal,'GET','saved-stores')).stores.length,0);
 assert.equal((await req(a,'GET','saved-stores')).status,409);
 await ok(personal,'POST','workspaces/switch',{workspaceKey:a.workspace});
 assert.equal((await ok(a,'GET','saved-stores')).stores.length,1);await ok(a,'DELETE',path,{});
});
test("store changes terms, service explicitly accepts; later vehicle edit cannot alter order snapshot", async () => {
  const denied = await req(seller, "POST", `orders/${order.id}/confirm`, {
    expectedVersion: 1,
  });
  assert.equal(denied.status, 422);
  assert.equal(denied.data.error.code, "QUOTE_FITMENT_ACK_REQUIRED");
  const r = await ok(seller, "POST", `orders/${order.id}/quote`, {
    expectedVersion: 1,
    items: [{ offerId: "fixture-1", quantity: 4, price: "43.00" }],
    fitmentConfirmed: true,
  });
  assert.equal(r.order.status, "awaiting_customer");
  order = (
    await action(`workshop-trade/${order.id}/accept`, { expectedVersion: 2 })
  ).order;
  assert.equal(order.status, "confirmed");
  assert.equal(order.quote.total, "172.00");
  const description = order.context.description;
  await ok(a, "PATCH", "workshop/records/" + car.id, {
    expectedVersion: car.version,
    reason: "Renamed",
    data: {
      customerId: client.id,
      description: "Changed name",
      vin: car.data.vin,
    },
    idempotencyKey: randomUUID(),
  });
  assert.equal(
    (await ok(a, "GET", "workshop-trade/" + order.id)).order.context
      .description,
    description,
  );
});
test("partial receipt, idempotency and installation are independent", async () => {
  const n = (
    await pool.query(
      "SELECT count(*)::int n FROM workshop_records WHERE organization_id=$1 AND kind='service'",
      [a.org],
    )
  ).rows[0].n;
  const payload = {
    expectedVersion: order.version,
    lineId: order.quote.items[0].lineId,
    quantity: 2,
    idempotencyKey: randomUUID(),
  };
  await ok(a, "POST", `workshop-trade/${order.id}/receipt`, payload);
  await ok(a, "POST", `workshop-trade/${order.id}/receipt`, payload);
  order = (await ok(a, "GET", "workshop-trade/" + order.id)).order;
  assert.equal(
    order.events.filter((e: any) => e.action === "receipt").length,
    1,
  );
  assert.equal(
    (
      await req(a, "POST", `workshop-trade/${order.id}/receipt`, {
        ...payload,
        quantity: 3,
        idempotencyKey: randomUUID(),
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int n FROM workshop_records WHERE organization_id=$1 AND kind='service'",
        [a.org],
      )
    ).rows[0].n,
    n,
  );
});
test("existing conversation supports organization and hides it from other service/personal workspace", async () => {
  await ok(a, "POST", `workshop-messages/${order.id}`, {
    context: "buyer",
    text: "Synthetic delivery question",
    idempotencyKey: randomUUID(),
  });
  assert.ok(
    (
      await ok(seller, "GET", `orders/${order.id}/messages?context=seller`)
    ).messages.some((m: any) => m.text === "Synthetic delivery question"),
  );
  assert.equal(
    (await req(b, "GET", `workshop-messages/${order.id}?context=buyer`)).status,
    404,
  );
  await ok(a, "POST", "workspaces/switch", { workspaceKey: "personal" });
  assert.equal(
    (
      await req(
        { ...a, workspace: "personal" },
        "GET",
        `orders/${order.id}/messages?context=buyer`,
      )
    ).status,
    404,
  );
  await ok({ ...a, workspace: "personal" }, "POST", "workspaces/switch", {
    workspaceKey: a.workspace,
  });
});
test("workshop unread badge uses its own orders and is cleared only by reading the conversation", async () => {
  const before = await ok(a, "GET", "navigation-notifications");
  const sent = await ok(seller, "POST", `orders/${order.id}/messages`, {context:"seller",text:"Synthetic collection update",idempotencyKey:randomUUID()});
  const unread = await ok(a, "GET", "navigation-notifications");
  assert.equal(unread.pendingOrders,0);
  assert.equal(unread.unreadMessages,before.unreadMessages+1);
  assert.equal((await ok(b,"GET","navigation-notifications")).unreadMessages,0);
  await ok(a,"GET",`workshop-messages/${order.id}?context=buyer`);
  assert.equal((await ok(a,"GET","navigation-notifications")).unreadMessages,unread.unreadMessages);
  assert.equal((await req(b,"POST",`workshop-messages/${order.id}/read`,{context:"buyer",messageId:sent.message.id})).status,404);
  await ok(a,"POST",`workshop-messages/${order.id}/read`,{context:"buyer",messageId:sent.message.id});
  assert.equal((await ok(a,"GET","navigation-notifications")).unreadMessages,0);
});
test("store proposes rate, workshop alone accepts, outsiders cannot see terms", async () => {
  partner = (
    await action(
      "workshop-partners",
      {
        workshopId: a.org,
        rate: "5.00",
        start: "2026-01-01",
        reviewDays: 0,
        schedule: "Synthetic only",
        storeBranches: [seller.branch],
        workshopBranches: [a.branch],
      },
      seller,
    )
  ).partnership;
  assert.equal(
    (
      await req(seller, "POST", `workshop-partners/${partner.id}/accept`, {
        expectedVersion: 1,
        idempotencyKey: randomUUID(),
      })
    ).status,
    403,
  );
  partner = (
    await action(`workshop-partners/${partner.id}/accept`, {
      expectedVersion: 1,
    })
  ).partnership;
  assert.equal(partner.status, "accepted");
  assert.equal(
    (
      await req(a, "POST", `workshop-partners/${partner.id}/revise`, {
        expectedVersion: 2,
        rate: "99",
        idempotencyKey: randomUUID(),
      })
    ).status,
    403,
  );
  assert.equal(
    (await req(b, "GET", `workshop-partners/${partner.id}`)).status,
    404,
  );
});
test("demo reward uses explicit tax-free base, receipts, store confirmation and agreed reconciliation", async () => {
  await action(`workshop-partners/${partner.id}/reward_accept`, {
    orderId: order.id,
    expectedVersion: partner.version,
  });
  await action(
    `workshop-partners/${partner.id}/base`,
    {
      orderId: order.id,
      lineId: order.quote.items[0].lineId,
      base: "160.00",
      excludesTaxAndFees: true,
      note: "Synthetic after tax",
    },
    seller,
  );
  assert.equal(
    (await ok(a, "GET", `workshop-partners/${partner.id}`)).ledger.lines[0]
      .payable,
    "0.00",
  );
  await action(`workshop-partners/${partner.id}/base_accepted`, {
    orderId: order.id,
    lineId: order.quote.items[0].lineId,
  });
  await action(
    `workshop-partners/${partner.id}/goods_paid`,
    {
      orderId: order.id,
      lineId: order.quote.items[0].lineId,
      quantity: 2,
      note: "Store confirmed",
    },
    seller,
  );
  const data = await ok(a, "GET", `workshop-partners/${partner.id}`);
  assert.equal(data.ledger.demoOnly, true);
  assert.equal(data.ledger.lines[0].payable, "4.00");
  assert.equal(data.ledger.lines[0].expected, "4.00");
  assert.deepEqual(
    (await ok(seller, "GET", `workshop-partners/${partner.id}`)).ledger.lines,
    data.ledger.lines,
  );
});
test("new rate preserves original order; external transfer is idempotent and receipt may be partial", async () => {
  await action(
    `workshop-partners/${partner.id}/revise`,
    {
      expectedVersion: partner.version,
      rate: "3",
      start: "2026-01-01",
      reviewDays: 0,
      schedule: "Synthetic revised",
      storeBranches: [seller.branch],
      workshopBranches: [a.branch],
    },
    seller,
  );
  assert.equal(
    (
      await pool.query("SELECT reward_snapshot FROM trade_orders WHERE id=$1", [
        order.id,
      ])
    ).rows[0].reward_snapshot.rateBps,
    500,
  );
  const body = {
    allocations: [{ orderId: order.id, amount: "4.00" }],
    date: "2026-11-06",
    reference: "SYNTHETIC-NO-BANK",
    idempotencyKey: randomUUID(),
  };
  await ok(seller, "POST", `workshop-partners/${partner.id}/payout`, body);
  await ok(seller, "POST", `workshop-partners/${partner.id}/payout`, body);
  const data = await ok(a, "GET", `workshop-partners/${partner.id}`),
    events = data.ledger.events.filter((e: any) => e.action === "payout");
  assert.equal(events.length, 1);
  assert.ok(
    !data.ledger.events.some((e: any) => e.action === "payout_received"),
  );
  await action(`workshop-partners/${partner.id}/payout_received`, {
    payoutId: events[0].id,
    amount: "2.00",
  });
  assert.equal(
    (
      await req(a, "POST", `workshop-partners/${partner.id}/payout_received`, {
        payoutId: events[0].id,
        amount: "3.00",
        idempotencyKey: randomUUID(),
      })
    ).status,
    409,
  );
});
test("both partners see exact partial payout balances", async () => {
  const left = (await ok(a, "GET", `workshop-partners/${partner.id}`)).ledger;
  const right = (await ok(seller, "GET", `workshop-partners/${partner.id}`))
    .ledger;
  assert.deepEqual(left.balances, right.balances);
  assert.deepEqual(
    left.balances.find((r: any) => r.orderId === order.id),
    {
      orderId: order.id,
      net: "4.00",
      reported: "4.00",
      received: "2.00",
      pending: "2.00",
      remaining: "0.00",
      reconciliationRequired: false,
    },
  );
});
test("return request, store approval, physical handover and refund are separate; old payout preserved", async () => {
  const lineId = order.quote.items[0].lineId;
  await action(`workshop-trade/${order.id}/return_request`, {
    expectedVersion: order.version,
    lineId,
    quantity: 1,
    note: "Wrong part",
  });
  const current = (await ok(a, "GET", "workshop-trade/" + order.id)).order,
    event = current.events.find((e: any) => e.action === "return_request");
  assert.ok(!current.events.some((e: any) => e.action === "refund_reported"));
  await action(
    `workshop-trade/${order.id}/return_decision`,
    {
      expectedVersion: order.version,
      lineId,
      requestId: event.id,
      accepted: true,
      note: "Accepted",
    },
    seller,
  );
  assert.equal(
    (await ok(a, "GET", `workshop-partners/${partner.id}`)).ledger.lines[0]
      .adjustment,
    "0.00",
  );
  await action(`workshop-trade/${order.id}/return_handed`, {
    expectedVersion: order.version,
    lineId,
    requestId: event.id,
    note: "Handed over",
  });
  const data = await ok(a, "GET", `workshop-partners/${partner.id}`);
  assert.equal(data.ledger.lines[0].adjustment, "-2.00");
  assert.equal(data.ledger.lines[0].net, "2.00");
  assert.equal(data.ledger.balances[0].remaining, "-2.00");
  assert.equal(data.ledger.balances[0].reconciliationRequired, true);
  assert.equal(data.ledger.balances[0].reported, "4.00");
  assert.equal(
    data.ledger.events.find((e: any) => e.action === "payout").data
      .allocations[0].amount,
    "4.00",
  );
});
test("archive preserves documents; stale workspace headers and revoked permissions fail closed", async () => {
  const row = (await ok(a, "GET", "workshop/records/" + car.id)).record;
  await ok(a, "PATCH", "workshop/records/" + car.id, {
    expectedVersion: row.version,
    archived: true,
    reason: "Archive fixture",
    idempotencyKey: randomUUID(),
  });
  assert.equal(
    (await ok(a, "GET", "workshop/records/" + car.id)).record.archived,
    true,
  );
  assert.equal(
    (await ok(a, "GET", "workshop-trade/" + order.id)).order.id,
    order.id,
  );
  assert.equal(
    (
      await req(a, "GET", "workshop", undefined, {
        "x-nurtech-workspace": b.workspace,
      })
    ).status,
    409,
  );
  const saved = (
    await pool.query(
      "SELECT permissions FROM organization_memberships WHERE id=$1",
      [a.workspace],
    )
  ).rows[0].permissions;
  await pool.query(
    "UPDATE organization_memberships SET permissions=$1 WHERE id=$2",
    [[], a.workspace],
  );
  assert.equal((await req(a, "GET", "workshop")).status, 403);
  await pool.query(
    "UPDATE organization_memberships SET permissions=$1 WHERE id=$2",
    [saved, a.workspace],
  );
});
test("correction warns about duplicate phone and preserves explicit explanation", async () => {
  const one = await create("customer", {
    name: "First",
    phone: "+966500000011",
  });
  const two = await create("customer", {
    name: "Second",
    phone: "+966500000012",
  });
  const input = {
    expectedVersion: two.version,
    data: { name: "Second", phone: one.data.phone },
    reason: "Shared family phone",
    idempotencyKey: randomUUID(),
  };
  assert.equal(
    (await req(a, "PATCH", "workshop/records/" + two.id, input)).status,
    409,
  );
  assert.equal(
    (
      await ok(a, "PATCH", "workshop/records/" + two.id, {
        ...input,
        duplicateReason: "Shared household contact",
      })
    ).record.data.phone,
    one.data.phone,
  );
});
test("branch-restricted staff cannot read a vehicle or order from another branch", async () => {
  const staff = await register("vehicle_owner");
  const membership = randomUUID();
  await pool.query(
    "INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,branch_scope_configured) VALUES($1,$2,$3,'workshop','staff',ARRAY['workshop.crm','workshop.purchase','workshop.finance'],true)",
    [membership, staff.id, a.org],
  );
  // An explicitly configured empty branch scope grants no access; never falls back to the primary branch.
  await ok(staff, "POST", "workspaces/switch", { workspaceKey: membership });
  const restricted = { ...staff, workspace: membership, org: a.org };
  for (const path of [
    "workshop/records/" + car.id,
    "workshop-trade/" + order.id,
  ]) {
    const result = await req(restricted, "GET", path);
    assert.ok([403, 404].includes(result.status), JSON.stringify(result.data));
  }
});
test("reward arithmetic rounds exact halalas without floating point", async () => {
  const { rewardRounded } = await import("../src/lib/workshop-partners");
  assert.equal(rewardRounded(100000n, 500n), 5000n);
  assert.equal(rewardRounded(90000n, 500n), 4500n);
  assert.equal(rewardRounded(100000n, 300n), 3000n);
  assert.equal(rewardRounded(1n, 5000n), 1n);
});
