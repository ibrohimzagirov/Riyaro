import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import type { Vehicle } from '../src/lib/vehicle-types';
import type { CartItem } from '../src/lib/trading';

delete process.env.DATABASE_URL;
Object.assign(process.env, { PGDATABASE: 'nurtech_autoparts_vehicle_trading_test', PGHOST: '/tmp', NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
let pool: import('pg').Pool;
let api: typeof import('../src/lib/server').handleRequest;
const run = `vin-trade-${randomUUID()}`;
const actors: { id: string; cookie: string }[] = [];
let seller: { id: string; cookie: string }; let wrongSeller: { id: string; cookie: string };
const origin = 'http://localhost:3000';
const demoVin = 'ZZZ00000000000001';
async function actor(role: 'buyer' | 'owner' | 'staff' = 'buyer', organization: string | null = null) {
  const id = `${run}-${actors.length}`;
  const token = randomBytes(32).toString('hex'); const cookie = `nurtech_local_session=${token}`;
  await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)', [id, 'VIN trading QA', role, organization]);
  const membershipId = organization ? `membership-${id}` : null;
  if (membershipId) await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,$3,'store',$4,$5,true)", [membershipId, id, organization, role, role === 'owner' ? ['organization.manage','team.manage','price.edit','seller.orders','seller.inventory','seller.messages','seller.connector'] : ['seller.orders','seller.inventory','seller.messages']]);
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)", [createHash('sha256').update(token).digest('hex'), id, membershipId ?? 'personal']);
  const value = { id, cookie }; actors.push(value); return value;
}
async function call(who: { cookie: string }, method: string, path: string, body?: unknown) {
  const headers = new Headers({ host: 'localhost:3000', origin, cookie: who.cookie });
  if (body !== undefined) headers.set('content-type', 'application/json');
  const response = await api(new Request(`${origin}/api/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), path.split('?')[0].split('/'));
  return { status: response.status, data: await response.json() };
}
function ok(result: { status: number; data: unknown }) { assert.equal(result.status, 200, JSON.stringify(result.data)); }
async function vehicle(who: { cookie: string }, vin = demoVin) {
  const result = await call(who, 'POST', 'vehicles', { vin, nickname: 'My QA vehicle' }); ok(result); return result.data.vehicle as Vehicle;
}
async function cart(who: { cookie: string }) {
  const result = await call(who, 'GET', 'cart'); ok(result); return result.data.cart as { version: number; items: CartItem[] };
}
async function add(who: { cookie: string }, car: Vehicle, offerId = 'fixture-1', quantity = 1) {
  return call(who, 'POST', 'cart/items', { expectedVersion: (await cart(who)).version, offerId, quantity, vehicleId: car.id, vehicleVersion: car.version });
}
async function checkout(who: { cookie: string }) { return call(who, 'POST', 'orders', { cartVersion: (await cart(who)).version, idempotencyKey: randomUUID() }); }
async function approve(who: { cookie: string }, car: Vehicle, offerId = 'fixture-1') {
  const created = await call(who, 'POST', 'fitment/requests', { vehicleId: car.id, vehicleVersion: car.version, city: 'Riyadh', organizationId: 'demo-riyadh', offerId, idempotencyKey: randomUUID() }); ok(created);
  const id = created.data.request.id as string;
  const replied = await call(seller, 'POST', `fitment/requests/${id}/reply`, { expectedVersion: 1, decision: 'confirmed', offerId, message: 'Checked this exact synthetic offer and VIN.' }); ok(replied); return id;
}
before(async () => {
  const db = await import('../src/lib/db'); pool = db.pool; await db.setupDatabase();
  assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name, 'nurtech_autoparts_vehicle_trading_test');
  api = (await import('../src/lib/server')).handleRequest;
  seller = await actor('owner', 'demo-riyadh'); wrongSeller = await actor('staff', 'demo-jeddah');
});
after(async () => {
  if (!pool) return;
  const ids = actors.map(a => a.id);
  try {
    await pool.query('DELETE FROM checkout_requests WHERE buyer_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM trade_orders WHERE buyer_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM carts WHERE buyer_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM fitment_requests WHERE buyer_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM vehicle_contexts WHERE owner_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM vehicles WHERE owner_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM organization_memberships WHERE user_id=ANY($1::text[])', [ids]);
    await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])', [ids]);
  } finally { await pool.end(); }
});
test('cart requires owned current vehicle and positive evidence; caller cannot forge snapshots', async () => {
  const who = await actor(); const outsider = await actor(); const car = await vehicle(who); const unknown = await vehicle(who, '11111111111111111');
  const generalBuyer = await actor();
  const noVin = await call(generalBuyer, 'POST', 'cart/items', { expectedVersion: 1, offerId: 'fixture-1', quantity: 1 });
  ok(noVin); assert.equal(noVin.data.cart.items[0].contextMode, 'general'); assert.equal(noVin.data.cart.items[0].fitment.status, 'not_checked');
  const foreign = await add(outsider, car); assert.equal(foreign.status, 404);
  const unresolved = await add(who, unknown); assert.equal(unresolved.status, 409); assert.equal(unresolved.data.error.code, 'FITMENT_CONFIRMATION_REQUIRED');
  const mismatch = await add(who, car, 'fixture-4'); assert.equal(mismatch.status, 409); assert.equal(mismatch.data.error.code, 'FITMENT_INCOMPATIBLE');
  const stale = await add(who, { ...car, version: 99 }); assert.equal(stale.status, 409);
  for (const forged of [{ vehicle: car }, { fitment: { status: 'source_confirmed', evidence: [] } }, { vin: car.vin }]) {
    const result = await call(who, 'POST', 'cart/items', { expectedVersion: 1, offerId: 'fixture-1', quantity: 1, vehicleId: car.id, vehicleVersion: car.version, ...forged });
    assert.equal(result.status, 422); assert.equal(result.data.error.code, 'INVALID_INPUT');
  }
  assert.equal((await cart(who)).items.length, 0);
});
test('same part for two vehicles stays separate through context switches and store/vehicle checkout groups', async () => {
  const who = await actor(); const first = await vehicle(who); const second = await vehicle(who, '22222222222222222');
  await approve(who, second);
  ok(await add(who, first)); ok(await add(who, second));
  const previous = await cart(who); assert.equal(previous.items.length, 2);
  assert.notEqual(previous.items[0].lineId, previous.items[1].lineId);
  const snapshot = previous.items.map(i => ({ lineId: i.lineId, vehicle: i.vehicle, offerId: i.offerId }));
  ok(await call(who, 'POST', 'vehicle-context', { vehicleId: second.id, city: 'Jeddah' }));
  assert.deepEqual((await cart(who)).items.map(i => ({ lineId: i.lineId, vehicle: i.vehicle, offerId: i.offerId })), snapshot);
  const invalidPatch = await call(who, 'PATCH', `cart/items/${previous.items[0].lineId}`, { expectedVersion: previous.version, quantity: 2, vehicleId: second.id });
  assert.equal(invalidPatch.status, 422);
  const result = await checkout(who); ok(result); assert.equal(result.data.orders.length, 2);
  assert.deepEqual(result.data.orders.map((o: { vehicle: Vehicle }) => o.vehicle.id).sort(), [first.id, second.id].sort());
  for (const order of result.data.orders) {
    assert.equal(order.organizationId, 'demo-riyadh'); assert.equal(order.quote.items.length, 1);
    assert.equal(order.quote.items[0].vehicle.id, order.vehicle.id); assert.equal(order.quote.items[0].vehicle.vin, order.vehicle.vin);
    assert.ok(['source_confirmed', 'seller_confirmed'].includes(order.quote.items[0].fitment.status));
  }
  assert.equal((await cart(who)).items.length, 0);
});
test('sent order and conversation retain private immutable VIN after garage correction and deletion', async () => {
  const who = await actor(); const outsider = await actor(); const car = await vehicle(who);
  ok(await add(who, car)); const sent = await checkout(who); ok(sent); const order = sent.data.orders[0];
  const changed = await call(who, 'PATCH', `vehicles/${car.id}`, { expectedVersion: car.version, vin: '33333333333333333', nickname: 'Corrected' }); ok(changed);
  ok(await call(who, 'DELETE', `vehicles/${car.id}`, { expectedVersion: changed.data.vehicle.version }));
  for (const participant of [who, seller]) {
    const visible = await call(participant, 'GET', `orders/${order.id}`); ok(visible);
    assert.equal(visible.data.order.vehicle.vin, demoVin); assert.equal(visible.data.order.quote.items[0].vehicle.vin, demoVin);
  }
  for (const unauthorized of [outsider, wrongSeller]) {
    const denied = await call(unauthorized, 'GET', `orders/${order.id}`); assert.equal(denied.status, 404); assert.ok(!JSON.stringify(denied.data).includes(demoVin));
    assert.equal((await call(unauthorized, 'GET', `orders/${order.id}/messages?context=seller`)).status, unauthorized === outsider ? 403 : 404);
  }
  ok(await call(who, 'POST', `orders/${order.id}/messages`, { context: 'buyer', text: 'Please use the vehicle saved with this order.', idempotencyKey: randomUUID() }));
  const conversation = await call(seller, 'GET', `orders/${order.id}/messages?context=seller`); ok(conversation); assert.equal(conversation.data.thread.orderId, order.id);
  const inbox = await call(seller, 'GET', 'inbox?context=seller'); ok(inbox);
  assert.ok(!JSON.stringify(inbox.data).includes(demoVin));
  assert.ok(!JSON.stringify(inbox.data).includes('33333333333333333'));
});
test('stale or deleted vehicles block checkout and refresh without altering the saved cart line', async () => {
  for (const action of ['edit', 'delete']) {
    const who = await actor(); const car = await vehicle(who); ok(await add(who, car)); const original = await cart(who);
    if (action === 'edit') ok(await call(who, 'PATCH', `vehicles/${car.id}`, { expectedVersion: 1, nickname: 'New version' }));
    else ok(await call(who, 'DELETE', `vehicles/${car.id}`, { expectedVersion: 1 }));
    const result = await checkout(who); assert.equal(result.status, action === 'edit' ? 409 : 404);
    const refreshed = await call(who, 'POST', 'cart/refresh', { expectedVersion: original.version }); assert.equal(refreshed.status, result.status);
    const saved = await cart(who); assert.equal(saved.version, original.version); assert.deepEqual(saved.items, original.items);
    ok(await call(who, 'DELETE', `cart/items/${original.items[0].lineId}`, { expectedVersion: original.version }));
  }
});
test('changed seller-confirmed price blocks checkout until explicit recheck and cart refresh', async () => {
  const who = await actor(); const car = await vehicle(who, '44444444444444444'); const requestId = await approve(who, car);
  ok(await add(who, car)); const before = await cart(who);
  const original = (await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try {
    await pool.query("UPDATE offers SET price=price+2 WHERE id='fixture-1'");
    const rejected = await checkout(who); assert.equal(rejected.status, 409); assert.equal(rejected.data.error.code, 'FITMENT_CONFIRMATION_REQUIRED');
    const refreshBefore = await call(who, 'POST', 'cart/refresh', { expectedVersion: before.version }); assert.equal(refreshBefore.status, 409);
    ok(await call(seller, 'POST', `fitment/requests/${requestId}/reply`, { expectedVersion: 2, decision: 'confirmed', offerId: 'fixture-1', message: 'Rechecked exact offer at the updated price.' }));
    const changed = await checkout(who); assert.equal(changed.status, 409); assert.equal(changed.data.error.code, 'CART_OFFERS_CHANGED');
    ok(await call(who, 'POST', 'cart/refresh', { expectedVersion: before.version }));
    const sent = await checkout(who); ok(sent);
    assert.equal(sent.data.orders[0].quote.items[0].fitment.evidence.at(-1).offer.price, sent.data.orders[0].quote.items[0].price);
  } finally { await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'", [original]); }
});
test('changed condition identity/source revision cannot reuse a source mapping or seller approval', async () => {
  const who = await actor(); const car = await vehicle(who); ok(await add(who, car));
  const original = (await pool.query("SELECT part_number,source_revision FROM offers WHERE id='fixture-1'")).rows[0];
  try {
    await pool.query("UPDATE offers SET part_number='DIFFERENT-CONDITION',source_revision=source_revision+1 WHERE id='fixture-1'");
    const denied = await checkout(who); assert.equal(denied.status, 409); assert.equal(denied.data.error.code, 'FITMENT_CONFIRMATION_REQUIRED');
    const request = await call(who, 'POST', 'fitment/requests', { vehicleId: car.id, vehicleVersion: 1, city: 'Riyadh', organizationId: 'demo-riyadh', offerId: 'fixture-1', idempotencyKey: randomUUID() }); ok(request);
    const invalid = await call(seller, 'POST', `fitment/requests/${request.data.request.id}/reply`, { expectedVersion: 1, decision: 'confirmed', offerId: 'fixture-1', message: 'Cannot silently inherit old condition metadata.' });
    assert.equal(invalid.status, 422); assert.equal(invalid.data.error.code, 'OFFER_CONDITION_REQUIRED');
  } finally { await pool.query("UPDATE offers SET part_number=$1,source_revision=$2 WHERE id='fixture-1'", [original.part_number, original.source_revision]); }
});
test('seller must explicitly reconfirm VIN fitment for a quote; replacement identity is rejected', async () => {
  const who = await actor(); const car = await vehicle(who); ok(await add(who, car)); const sent = await checkout(who); ok(sent); const order = sent.data.orders[0];
  const items = [{ offerId: 'fixture-1', price: '43.00', quantity: 1 }];
  const noAck = await call(seller, 'POST', `orders/${order.id}/quote`, { expectedVersion: 1, items }); assert.equal(noAck.status, 422); assert.equal(noAck.data.error.code, 'QUOTE_FITMENT_ACK_REQUIRED');
  const replacement = await call(seller, 'POST', `orders/${order.id}/quote`, { expectedVersion: 1, fitmentConfirmed: true, items: [{ offerId: 'fixture-7', price: '57.00', quantity: 1 }] });
  assert.equal(replacement.status, 422); assert.equal(replacement.data.error.code, 'INVALID_QUOTE');
  const quoted = await call(seller, 'POST', `orders/${order.id}/quote`, { expectedVersion: 1, fitmentConfirmed: true, items }); ok(quoted);
  const line = quoted.data.order.quote.items[0]; assert.equal(line.vehicle.vin, demoVin);
  assert.equal(line.quoteFitmentConfirmation.authorId, seller.id); assert.equal(line.quoteFitmentConfirmation.price, '43.00');
  assert.equal(line.quoteFitmentConfirmation.vehicleId, car.id); assert.equal(line.quoteFitmentConfirmation.quoteVersion, 2);
  assert.equal(quoted.data.order.quotes[0].items[0].price, '42.00');
  ok(await call(who, 'POST', `orders/${order.id}/accept`, { expectedVersion: 2 }));
  const secondBuyer = await actor(); const secondCar = await vehicle(secondBuyer); ok(await add(secondBuyer, secondCar)); const secondSent = await checkout(secondBuyer); ok(secondSent);
  const secondId = secondSent.data.orders[0].id;
  const confirm = await call(seller, 'POST', `orders/${secondId}/confirm`, { expectedVersion: 1 }); assert.equal(confirm.status, 422);
  ok(await call(seller, 'POST', `orders/${secondId}/confirm`, { expectedVersion: 1, fitmentConfirmed: true }));
});
test('same-offer quantities across vehicles cannot exceed one store stock balance', async () => {
  const who = await actor(); const first = await vehicle(who); const second = await vehicle(who, '55555555555555555'); await approve(who, second);
  ok(await add(who, first, 'fixture-1', 8));
  const excess = await add(who, second, 'fixture-1', 8);
  assert.equal(excess.status, 409); assert.equal(excess.data.error.code, 'INSUFFICIENT_STOCK');
  assert.equal((await cart(who)).items.length, 1);
});


test('checkout waits for a concurrent seller withdrawal and rereads its committed latest reply', async () => {
  for (const scenario of [{ general: true, decision: 'need_info' }, { general: true, decision: 'unavailable' }, { general: false, decision: 'need_info' }]) {
    const { general, decision } = scenario;
    const who = await actor(); const car = await vehicle(who);
    // General requests bind their exact offer in reply history; a pending exact request has no verdict yet.
    const created = await call(who, 'POST', 'fitment/requests', { vehicleId: car.id, vehicleVersion: car.version, city: 'Riyadh', organizationId: 'demo-riyadh', ...(general ? { query: 'Filter' } : { offerId: 'fixture-1' }), idempotencyKey: randomUUID() }); ok(created);
    const requestId = created.data.request.id;
    if (general) ok(await call(seller, 'POST', `fitment/requests/${requestId}/reply`, { expectedVersion: 1, decision: 'confirmed', offerId: 'fixture-1', message: 'Initial exact offer confirmation.' }));
    const previousVersion = general ? 2 : 1;
    ok(await add(who, car)); const original = await cart(who);
    const writer = await pool.connect();
    let pending: ReturnType<typeof checkout> | undefined;
    try {
      await writer.query('BEGIN');
      await writer.query('SELECT id FROM fitment_requests WHERE id=$1 FOR UPDATE', [requestId]);
      const writerPid = (await writer.query('SELECT pg_backend_pid() AS pid')).rows[0].pid as number;
      // Hold the new version uncommitted so the checkout statement starts on the old snapshot.
      await writer.query(`INSERT INTO fitment_request_events(request_id,version,decision,actor_id,actor_name,actor_role,message,offer_binding)
        SELECT request_id,$4+1,$2,$3,'VIN trading QA','owner','Recheck required after seller review.',offer_binding
        FROM fitment_request_events WHERE request_id=$1 AND version=$4`, [requestId, decision, seller.id, previousVersion]);
      await writer.query('UPDATE fitment_requests SET status=$2,version=$3,updated_at=now() WHERE id=$1', [requestId, decision, previousVersion + 1]);
      pending = checkout(who);
      let waiting = false;
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        const blocked = await pool.query(`SELECT EXISTS(SELECT 1 FROM pg_stat_activity
          WHERE datname=current_database() AND state='active' AND $1=ANY(pg_blocking_pids(pid))) AS waiting`, [writerPid]);
        if (blocked.rows[0].waiting) { waiting = true; break; }
        await delay(10);
      }
      assert.equal(waiting, true, 'checkout must wait on the in-flight seller reply before choosing fitment');
      await writer.query('COMMIT');
      const result = await pending;
      assert.equal(result.status, 409, JSON.stringify(result.data));
      assert.equal(result.data.error.code, 'FITMENT_CONFIRMATION_REQUIRED');
      const saved = await cart(who); assert.equal(saved.version, original.version); assert.deepEqual(saved.items, original.items);
      assert.equal((await call(who, 'GET', 'orders')).data.orders.length, 0);
      const search = await call(who, 'POST', 'fitment/search', { vehicleId: car.id, vehicleVersion: car.version, city: 'Riyadh', category: 'filters' }); ok(search);
      assert.equal(search.data.offers.length, 0, 'a fresh source fixture must not hide the committed seller withdrawal');
    } finally {
      await writer.query('ROLLBACK');
      writer.release();
      // Release and await an in-flight checkout even if a lock-barrier assertion fails.
      if (pending) await pending;
    }
  }
});

test('general and VIN cart lines remain separate, persist and create distinct contextual orders without borrowing active car', async () => {
  const who=await actor(); const car=await vehicle(who);
  ok(await call(who,'POST','vehicle-context',{vehicleId:car.id,city:'Riyadh'}));
  ok(await call(who,'POST','cart/items',{expectedVersion:1,offerId:'fixture-1',quantity:1}));
  ok(await call(who,'POST','cart/items',{expectedVersion:(await cart(who)).version,offerId:'fixture-1',quantity:1,vehicleId:null}));
  ok(await add(who,car));
  const before=await cart(who);assert.equal(before.items.length,2);
  const general=before.items.find(i=>i.contextMode==='general')!;
  assert.equal(general.quantity,2);assert.equal(general.vehicle,undefined);assert.equal(general.fitment?.status,'not_checked');
  const vinLine=before.items.find(i=>i.vehicle)!;assert.notEqual(general.lineId,vinLine.lineId);
  ok(await call(who,'POST','cart/refresh',{expectedVersion:before.version}));
  const result=await checkout(who);ok(result);assert.equal(result.data.orders.length,2);
  const generalOrder=result.data.orders.find((o:{contextMode:string})=>o.contextMode==='general');
  assert.equal(generalOrder.vehicle,null);assert.equal(generalOrder.quote.items[0].quantity,2);assert.equal(generalOrder.quote.items[0].fitment.status,'not_checked');
  const sellerView=await call(seller,'GET',`orders/${generalOrder.id}`);ok(sellerView);assert.equal(sellerView.data.order.contextMode,'general');
  ok(await call(seller,'POST',`orders/${generalOrder.id}/confirm`,{expectedVersion:1}));
  const changed=await call(who,'PATCH',`vehicles/${car.id}`,{expectedVersion:car.version,nickname:'Later change'});ok(changed);
  assert.equal((await call(who,'GET',`orders/${generalOrder.id}`)).data.order.vehicle,null);
});
test('legacy no-vehicle cart remains removable and never silently becomes a general request',async()=>{
  const who=await actor();ok(await call(who,'POST','cart/items',{expectedVersion:1,offerId:'fixture-1',quantity:1}));
  await pool.query("UPDATE cart_items SET snapshot=snapshot-'contextMode' WHERE buyer_id=$1",[who.id]);
  const before=await cart(who);const result=await checkout(who);assert.equal(result.status,422);assert.equal(result.data.error.code,'VEHICLE_REQUIRED');
  ok(await call(who,'DELETE',`cart/items/${before.items[0].lineId}`,{expectedVersion:before.version}));
});
async function proposed(who:{cookie:string},car:Vehicle|null=null,offerId='fixture-1'){
  const created=await call(who,'POST','fitment/requests',{...(car?{vehicleId:car.id,vehicleVersion:car.version}:{}),organizationId:'demo-riyadh',query:'Exact synthetic part',idempotencyKey:randomUUID()});ok(created);
  const replied=await call(seller,'POST',`fitment/requests/${created.data.request.id}/reply`,{expectedVersion:1,decision:'confirmed',offerId,message:'Exact proposal for this request',validUntil:new Date(Date.now()+24*3600_000).toISOString()});ok(replied);
  return replied.data.request;
}
test('explicit proposal choice creates one linked submitted order with exact terms; concurrent/repeated choices cannot duplicate it',async()=>{
  const who=await actor();const car=await vehicle(who);const request=await proposed(who,car);
  ok(await call(who,'POST','cart/items',{expectedVersion:1,offerId:'fixture-1',quantity:1}));
  const body={expectedVersion:request.version,quantity:1,idempotencyKey:randomUUID()};
  const replies=await Promise.all([call(who,'POST',`fitment/requests/${request.id}/accept`,body),call(who,'POST',`fitment/requests/${request.id}/accept`,body)]);
  replies.forEach(ok);assert.equal(replies[0].data.order.id,replies[1].data.order.id);assert.equal(replies.filter(r=>r.data.replayed).length,1);
  const order=replies[0].data.order;assert.equal(order.status,'submitted');assert.equal(order.sourceRequestId,request.id);assert.equal(order.vehicle.vin,car.vin);assert.equal(order.quote.items[0].offerId,'fixture-1');
  assert.equal((await cart(who)).items.length,1,'conversion must not consume or rewrite existing cart');
  const state=await call(who,'GET',`fitment/requests/${request.id}`);ok(state);assert.equal(state.data.request.linkedOrderId,order.id);
  const revised=await call(seller,'POST',`fitment/requests/${request.id}/reply`,{expectedVersion:request.version,decision:'unavailable',message:'Too late'});assert.equal(revised.status,409);assert.equal(revised.data.error.code,'FITMENT_REQUEST_CONVERTED');
  const altered=await call(who,'POST',`fitment/requests/${request.id}/accept`,{...body,quantity:2});assert.equal(altered.status,409);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM trade_orders WHERE source_request_id=$1',[request.id])).rows[0].count,1);
});
test('general selection proposals keep VIN absent and acceptance is buyer-only and terms/expiry protected',async()=>{
  const who=await actor();const outsider=await actor();const request=await proposed(who);
  assert.equal(request.vehicle,null);assert.equal(request.contextMode,'general');assert.equal(request.history.at(-1).evidence,null);
  const body={expectedVersion:request.version,quantity:1,idempotencyKey:randomUUID()};
  assert.equal((await call(outsider,'POST',`fitment/requests/${request.id}/accept`,body)).status,404);
  assert.equal((await call(seller,'POST',`fitment/requests/${request.id}/accept`,body)).status,403);
  const accepted=await call(who,'POST',`fitment/requests/${request.id}/accept`,body);ok(accepted);assert.equal(accepted.data.order.vehicle,null);assert.equal(accepted.data.order.contextMode,'general');assert.equal(accepted.data.order.quote.items[0].fitment.status,'not_checked');
  const expiring=await proposed(who);await pool.query("UPDATE fitment_request_events SET valid_until=now()-interval '1 second' WHERE request_id=$1 AND decision='confirmed'",[expiring.id]);
  const expired=await call(who,'POST',`fitment/requests/${expiring.id}/accept`,{...body,expectedVersion:expiring.version,idempotencyKey:randomUUID()});assert.equal(expired.status,409);assert.equal(expired.data.error.code,'FITMENT_PROPOSAL_EXPIRED');
  const changing=await proposed(who);const old=(await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try{await pool.query("UPDATE offers SET price=price+1 WHERE id='fixture-1'");const changed=await call(who,'POST',`fitment/requests/${changing.id}/accept`,{...body,expectedVersion:changing.version,idempotencyKey:randomUUID()});assert.equal(changed.status,409);assert.equal(changed.data.error.code,'FITMENT_PROPOSAL_CHANGED');}
  finally{await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'",[old]);}
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM trade_orders WHERE source_request_id=ANY($1::text[])',[[expiring.id,changing.id]])).rows[0].count,0);
});
test('proposal acceptance rejects changed/deleted vehicle and never turns a source exclusion into a match',async()=>{
  const who=await actor();const car=await vehicle(who);const request=await proposed(who,car);
  ok(await call(who,'PATCH',`vehicles/${car.id}`,{expectedVersion:1,nickname:'New version'}));
  const changed=await call(who,'POST',`fitment/requests/${request.id}/accept`,{expectedVersion:request.version,quantity:1,idempotencyKey:randomUUID()});assert.equal(changed.status,409);
  const other=await actor();const sedan=await vehicle(other);const wrong=await proposed(other,sedan,'fixture-4');
  const conflict=await call(other,'POST',`fitment/requests/${wrong.id}/accept`,{expectedVersion:wrong.version,quantity:1,idempotencyKey:randomUUID()});assert.equal(conflict.status,409);assert.equal(conflict.data.error.code,'FITMENT_CONFIRMATION_REQUIRED');
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM trade_orders WHERE source_request_id=ANY($1::text[])',[[request.id,wrong.id]])).rows[0].count,0);
});

test('buyer clarification reopens a selection exactly once without changing its private vehicle snapshot',async()=>{
  const who=await actor();const outsider=await actor();const car=await vehicle(who);const request=await proposed(who,car);
  const asked=await call(seller,'POST',`fitment/requests/${request.id}/reply`,{expectedVersion:request.version,decision:'need_info',message:'Which engine specification?'});ok(asked);
  const body={expectedVersion:asked.data.request.version,message:'Details from the buyer'};
  assert.equal((await call(outsider,'POST',`fitment/requests/${request.id}/details`,body)).status,404);
  assert.equal((await call(seller,'POST',`fitment/requests/${request.id}/details`,body)).status,403);
  const answered=await call(who,'POST',`fitment/requests/${request.id}/details`,body);ok(answered);
  assert.equal(answered.data.request.status,'submitted');assert.equal(answered.data.request.version,body.expectedVersion+1);assert.deepEqual(answered.data.request.vehicle,request.vehicle);
  const entry=answered.data.request.history.at(-1);assert.equal(entry.decision,'customer_reply');assert.equal(entry.actorRole,'buyer');assert.equal(entry.message,body.message);
  assert.equal((await call(who,'POST',`fitment/requests/${request.id}/details`,body)).status,409);
  const store=await call(seller,'GET',`fitment/requests/${request.id}`);ok(store);assert.equal(store.data.request.history.filter((e:{decision:string})=>e.decision==='customer_reply').length,1);
});

test('an idempotency key already belonging to another accepted selection cannot replay an unrelated order',async()=>{
  const who=await actor();const first=await proposed(who);const second=await proposed(who);
  const a={expectedVersion:first.version,quantity:1,idempotencyKey:randomUUID()};const b={expectedVersion:second.version,quantity:1,idempotencyKey:randomUUID()};
  ok(await call(who,'POST',`fitment/requests/${first.id}/accept`,a));ok(await call(who,'POST',`fitment/requests/${second.id}/accept`,b));
  const collision=await call(who,'POST',`fitment/requests/${first.id}/accept`,{...a,idempotencyKey:b.idempotencyKey});assert.equal(collision.status,409);assert.equal(collision.data.error.code,'IDEMPOTENCY_CONFLICT');
  const retry=await call(who,'POST',`fitment/requests/${first.id}/accept`,{...a,idempotencyKey:randomUUID()});ok(retry);assert.equal(retry.data.replayed,true);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM trade_orders WHERE buyer_id=$1',[who.id])).rows[0].count,2);
});
