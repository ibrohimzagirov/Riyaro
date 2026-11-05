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
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')", [createHash('sha256').update(token).digest('hex'), id]);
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
    await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])', [ids]);
  } finally { await pool.end(); }
});
test('cart requires owned current vehicle and positive evidence; caller cannot forge snapshots', async () => {
  const who = await actor(); const outsider = await actor(); const car = await vehicle(who); const unknown = await vehicle(who, '11111111111111111');
  const noVin = await call(who, 'POST', 'cart/items', { expectedVersion: 1, offerId: 'fixture-1', quantity: 1 });
  assert.equal(noVin.status, 422); assert.equal(noVin.data.error.code, 'VEHICLE_REQUIRED');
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
