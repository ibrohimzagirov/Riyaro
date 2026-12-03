import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { ConnectorRecord } from '../src/lib/connector';

// Never inherit a developer's DATABASE_URL or point this suite at working data.
delete process.env.DATABASE_URL;
Object.assign(process.env, { PGDATABASE: testDatabase('nurtech_autoparts_test'), PGHOST: testHost, NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
let pool: import('pg').Pool;
let handleRequest: typeof import('../src/lib/server').handleRequest;
let sampleRecords: typeof import('../src/lib/connector').sampleRecords;
const origin = 'http://localhost:3000';
const run = 'qa-' + randomUUID();
const previewIds: string[] = [];
const sessionHashes: string[] = [];
const tradingActorIds: string[] = [];
const tradingVehicleIds: string[] = [];
const tradingVehicles = new Map<string, { vehicleId: string; vehicleVersion: number }>();
let owner = '';
let staff = '';
let buyer = '';

async function request(method: string, path: string, body?: unknown, cookie = '', requestOrigin: string | null = origin, requestHost = 'localhost:3000') {
  // Supply the actor's explicit vehicle context without changing malformed-body or anonymous requests.
  const vehicle = tradingVehicles.get(cookie);
  if (method === 'POST' && path === 'cart/items' && vehicle && body && typeof body === 'object' && !Array.isArray(body)) {
    body = { ...vehicle, ...body };
  }
  const headers = new Headers({ host: requestHost });
  if (cookie) headers.set('cookie', cookie);
  if (body !== undefined) headers.set('content-type', 'application/json');
  if (requestOrigin !== null) headers.set('origin', requestOrigin);
  const response = await handleRequest(new Request(`http://${requestHost}/api/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), path.split('?')[0].split('/'));
  const payload = await response.json();
  return { response, payload };
}

async function login(persona: string) {
  const result = await request('POST', 'session', { persona });
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  const header = result.response.headers.get('set-cookie');
  assert.ok(header);
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Strict/i);
  const cookie = header.split(';')[0];
  sessionHashes.push(createHash('sha256').update(cookie.slice(cookie.indexOf('=') + 1)).digest('hex'));
  return cookie;
}

const fixture = (suffix: string, revision = 2, extra: Partial<ConnectorRecord> = {}): ConnectorRecord => ({
  ...sampleRecords()[0], eventId: `${run}-${suffix}-${revision}`, externalOfferId: `${run}-${suffix}`, revision, ...extra,
});

async function preview(record: ConnectorRecord | Record<string, unknown>, cookie = owner) {
  const result = await request('POST', 'connector/preview', { records: [record] }, cookie);
  assert.ok([200, 201].includes(result.response.status), JSON.stringify(result.payload));
  assert.equal(typeof result.payload.previewId, 'string');
  previewIds.push(result.payload.previewId);
  return result.payload.previewId as string;
}
const apply = (previewId: string, cookie = owner) => request('POST', 'connector/apply', { previewId }, cookie);

before(async () => {
  const db = await import('../src/lib/db');
  pool = db.pool;
  handleRequest = (await import('../src/lib/server')).handleRequest;
  sampleRecords = (await import('../src/lib/connector')).sampleRecords;
  await db.setupDatabase();
  const actual = await pool.query('SELECT current_database() AS name');
  assert.equal(actual.rows[0].name, testDatabase('nurtech_autoparts_test'));
  owner = await login('owner');
  staff = await login('staff');
  buyer = await login('buyer');
});

after(async () => {
  if (!pool) return;
  try {
    await pool.query('DELETE FROM checkout_requests WHERE buyer_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM trade_orders WHERE buyer_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM carts WHERE buyer_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM sessions WHERE user_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM vehicle_contexts WHERE owner_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM fitment_requests WHERE buyer_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM vehicles WHERE id = ANY($1::text[])', [tradingVehicleIds]);
    await pool.query('DELETE FROM organization_memberships WHERE user_id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM demo_users WHERE id = ANY($1::text[])', [tradingActorIds]);
    await pool.query('DELETE FROM import_runs WHERE preview_id = ANY($1::text[])', [previewIds]);
    await pool.query('DELETE FROM connector_previews WHERE id = ANY($1::text[])', [previewIds]);
    await pool.query('DELETE FROM connector_events WHERE event_id LIKE $1', [run + '%']);
    await pool.query('DELETE FROM offers WHERE external_offer_id LIKE $1', [run + '%']);
    await pool.query('DELETE FROM audit_events WHERE entity_id = ANY($1::text[])', [previewIds]);
    await pool.query('DELETE FROM sessions WHERE token_hash = ANY($1::text[])', [sessionHashes]);
  } finally { await pool.end(); }
});

test('unauthenticated and buyer requests cannot enter the private store workspace', async () => {
  assert.equal((await request('GET', 'store')).response.status, 401);
  assert.equal((await request('GET', 'store', undefined, buyer)).response.status, 403);
  assert.equal((await request('GET', 'store', undefined, owner)).response.status, 200);
  assert.equal((await request('GET', 'store', undefined, staff)).response.status, 200);
});

test('staff cannot alter a profile, inspect the source or apply an import', async () => {
  assert.equal((await request('PATCH', 'store', { name: 'Forbidden', city: 'Riyadh', publicPhone: '', description: '' }, staff)).response.status, 403);
  assert.equal((await request('GET', 'connector', undefined, staff)).response.status, 403);
  assert.equal((await request('POST', 'connector/preview', { records: [fixture('staff')] }, staff)).response.status, 403);
  assert.equal((await apply('unknown-preview', staff)).response.status, 403);
});

test('missing and foreign Origin are blocked before creating sessions or updating state', async () => {
  for (const requestOrigin of [null, 'https://unrelated.example']) {
    assert.equal((await request('POST', 'session', { persona: 'owner' }, '', requestOrigin)).response.status, 403);
    assert.equal((await request('PATCH', 'store', {}, owner, requestOrigin)).response.status, 403);
  }
});

test('demo identity cannot be enabled through a public host or by arbitrary JSON roles', async () => {
  assert.ok([403, 404].includes((await request('POST', 'session', { persona: 'owner' }, '', 'https://public.example', 'public.example')).response.status));
  assert.ok([400, 403].includes((await request('POST', 'session', { persona: 'administrator' })).response.status));
  const result = await request('POST', 'session', { persona: 'buyer', role: 'operator', organizationId: 'demo-jeddah' });
  if (result.response.status === 200) {
    const cookie = result.response.headers.get('set-cookie')!.split(';')[0];
    const bootstrap = await request('GET', 'bootstrap', undefined, cookie);
    assert.equal(bootstrap.payload.user.role, 'buyer');
    assert.equal(bootstrap.payload.user.organizationId, null);
  } else assert.equal(result.response.status, 400);
});

test('database itself rejects NULL stock for in-stock and out-of-stock rows', async () => {
  for (const status of ['in_stock', 'out_of_stock']) {
    await assert.rejects(pool.query('UPDATE offers SET stock_status=$1, quantity=NULL WHERE id=$2', [status, 'fixture-1']), (error: unknown) => (error as { code: string }).code === '23514');
  }
});

test('private store changes stay in the owner organization and remain a draft', async () => {
  const before = await pool.query('SELECT * FROM store_drafts WHERE organization_id IN ($1,$2) ORDER BY organization_id', ['demo-riyadh', 'demo-jeddah']);
  const mine = before.rows.find(row => row.organization_id === 'demo-riyadh');
  const other = before.rows.find(row => row.organization_id === 'demo-jeddah');
  try {
    const result = await request('PATCH', 'store', { name: 'QA private draft', city: 'Riyadh', publicPhone: '', description: 'Local synthetic test', organizationId: 'demo-jeddah' }, owner);
    assert.ok([200, 400].includes(result.response.status));
    const theirs = await pool.query('SELECT * FROM store_drafts WHERE organization_id=$1', ['demo-jeddah']);
    assert.deepEqual(theirs.rows[0], other);
    if (result.response.status === 200) {
      const own = await pool.query('SELECT name,status FROM store_drafts WHERE organization_id=$1', ['demo-riyadh']);
      assert.equal(own.rows[0].name, 'QA private draft');
      assert.equal(own.rows[0].status, 'draft');
    }
  } finally {
    await pool.query('UPDATE store_drafts SET name=$1,city=$2,public_phone=$3,description=$4,updated_at=$5 WHERE organization_id=$6', [mine.name, mine.city, mine.public_phone, mine.description, mine.updated_at, 'demo-riyadh']);
  }
});

test('a preview belonging to another organization is not usable by the owner', async () => {
  const id = await preview(fixture('tenant'));
  await pool.query("UPDATE connector_previews SET organization_id=$1,connector_id=$2,branch_id='branch-demo-jeddah' WHERE id=$3", ['demo-jeddah', 'connector-demo-jeddah', id]);
  const result = await apply(id);
  assert.ok([403, 404].includes(result.response.status));
  assert.equal((await pool.query('SELECT id FROM offers WHERE external_offer_id=$1', [`${run}-tenant`])).rowCount, 0);
});

test('revoking owner rights after preview immediately prevents apply', async () => {
  const id = await preview(fixture('revoke'));
  try {
    await pool.query("UPDATE demo_users SET role='staff' WHERE id='demo-owner'");
    assert.equal((await apply(id)).response.status, 403);
  } finally { await pool.query("UPDATE demo_users SET role='owner' WHERE id='demo-owner'"); }
  assert.equal((await pool.query('SELECT id FROM offers WHERE external_offer_id=$1', [`${run}-revoke`])).rowCount, 0);
});

test('operator restriction applied after preview prevents the import effect', async () => {
  const id = await preview(fixture('restriction'));
  try {
    await pool.query("UPDATE organizations SET restricted=true WHERE id='demo-riyadh'");
    assert.ok([403, 409].includes((await apply(id)).response.status));
  } finally { await pool.query("UPDATE organizations SET restricted=false WHERE id='demo-riyadh'"); }
  assert.equal((await pool.query('SELECT id FROM offers WHERE external_offer_id=$1', [`${run}-restriction`])).rowCount, 0);
});

test('repeated and concurrent apply produce one private offer and one import run', async () => {
  const record = fixture('repeat');
  const id = await preview(record);
  const results = await Promise.all([apply(id), apply(id)]);
  assert.ok(results.every(r => r.response.status === 200), JSON.stringify(results.map(r => r.payload)));
  assert.equal((await apply(id)).response.status, 200);
  const offers = await pool.query('SELECT id,price::text,part_number,published FROM offers WHERE external_offer_id=$1', [record.externalOfferId]);
  assert.equal(offers.rowCount, 1);
  assert.equal(offers.rows[0].price, '49.50');
  assert.equal(offers.rows[0].part_number, '001234-AB');
  assert.equal(offers.rows[0].published, false);
  assert.equal((await pool.query('SELECT id FROM import_runs WHERE preview_id=$1', [id])).rowCount, 1);
  const bootstrap = await request('GET', 'bootstrap');
  assert.equal(bootstrap.payload.offers.some((offer: { id: string }) => offer.id === offers.rows[0].id), false);
});

test('late revisions cannot overwrite a newer confirmed price', async () => {
  const newest = fixture('revision', 10, { price: '79.90' });
  const oldest = fixture('revision', 2, { price: '12.00' });
  const newPreview = await preview(newest);
  const oldPreview = await preview(oldest);
  assert.equal((await apply(newPreview)).response.status, 200);
  assert.equal((await apply(oldPreview)).response.status, 200);
  const offer = await pool.query('SELECT price::text,source_revision FROM offers WHERE external_offer_id=$1', [newest.externalOfferId]);
  assert.equal(offer.rows[0].price, '79.90');
  assert.equal(offer.rows[0].source_revision, 10);
});

test('same event id with changed payload conflicts and rolls back changes', async () => {
  const record = fixture('event-conflict');
  const first = await preview(record);
  assert.equal((await apply(first)).response.status, 200);
  const second = await preview({ ...record, price: '99.99' });
  const result = await apply(second);
  assert.equal(result.response.status, 409);
  const offer = await pool.query('SELECT price::text FROM offers WHERE external_offer_id=$1', [record.externalOfferId]);
  assert.equal(offer.rows[0].price, '49.50');
  assert.equal((await pool.query('SELECT id FROM import_runs WHERE preview_id=$1', [second])).rowCount, 0);
});

test('invalid preview and empty batch never clear existing offers', async () => {
  const before = (await pool.query('SELECT count(*)::integer AS count FROM offers')).rows[0].count;
  const result = await request('POST', 'connector/preview', { records: [{ ...fixture('invalid'), price: '1,234' }] }, owner);
  assert.ok([200, 201, 400, 422].includes(result.response.status));
  if (result.payload.previewId) {
    previewIds.push(result.payload.previewId);
    assert.ok([400, 409, 422].includes((await apply(result.payload.previewId)).response.status));
  }
  const empty = await request('POST', 'connector/preview', { records: [] }, owner);
  if (empty.payload.previewId) previewIds.push(empty.payload.previewId);
  assert.equal((await pool.query('SELECT count(*)::integer AS count FROM offers')).rows[0].count, before);
});


test('production mode and missing explicit demo opt-in disable all demo APIs', async () => {
  const previousMode = process.env.NODE_ENV;
  const previousOptIn = process.env.NURTECH_LOCAL_DEMO;
  try {
    Object.assign(process.env, { NODE_ENV: 'production', NURTECH_LOCAL_DEMO: 'true' });
    assert.equal((await request('GET', 'bootstrap')).response.status, 403);
    assert.equal((await request('POST', 'session', { persona: 'owner' })).response.status, 403);
    Object.assign(process.env, { NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'false' });
    assert.equal((await request('GET', 'bootstrap')).response.status, 403);
  } finally { Object.assign(process.env, { NODE_ENV: previousMode, NURTECH_LOCAL_DEMO: previousOptIn }); }
});

test('a conflict at the end of a batch rolls back its earlier successful rows and inbox events', async () => {
  const original = fixture('batch-conflict');
  assert.equal((await apply(await preview(original))).response.status, 200);
  const fresh = fixture('batch-must-rollback');
  const result = await request('POST', 'connector/preview', { records: [fresh, { ...original, price: '200.00' }] }, owner);
  assert.equal(result.response.status, 200);
  const id = result.payload.previewId;
  assert.equal(typeof id, 'string');
  previewIds.push(id);
  assert.equal((await apply(id)).response.status, 409);
  assert.equal((await pool.query('SELECT id FROM offers WHERE external_offer_id=$1', [fresh.externalOfferId])).rowCount, 0);
  assert.equal((await pool.query('SELECT event_id FROM connector_events WHERE event_id=$1', [fresh.eventId])).rowCount, 0);
  assert.equal((await pool.query('SELECT id FROM import_runs WHERE preview_id=$1', [id])).rowCount, 0);
  assert.equal((await pool.query('SELECT price::text FROM offers WHERE external_offer_id=$1', [original.externalOfferId])).rows[0].price, '49.50');
});

test('simultaneous source revisions finish at the newest revision without duplicates', async () => {
  const records = [fixture('concurrent-revisions', 4, { price: '40.00' }), fixture('concurrent-revisions', 20, { price: '200.00' }), fixture('concurrent-revisions', 7, { price: '70.00' })];
  const ids: string[] = [];
  for (const item of records) ids.push(await preview(item));
  const results = await Promise.all(ids.map(id => apply(id)));
  assert.ok(results.every(result => result.response.status === 200));
  const saved = await pool.query('SELECT price::text,source_revision FROM offers WHERE external_offer_id=$1', [records[0].externalOfferId]);
  assert.equal(saved.rowCount, 1);
  assert.equal(saved.rows[0].source_revision, 20);
  assert.equal(saved.rows[0].price, '200.00');
});


test('private import cannot overwrite a public synthetic fixture by reusing its external id', async () => {
  const before = (await pool.query("SELECT * FROM offers WHERE id='fixture-1'")).rows[0];
  const record = fixture('reserved-id', 100, { externalOfferId: 'fixture-1', price: '1.00' });
  const id = await preview(record);
  const result = await apply(id);
  assert.equal(result.response.status, 409);
  assert.equal(result.payload.error.code, 'RESERVED_EXTERNAL_ID');
  const after = (await pool.query("SELECT * FROM offers WHERE id='fixture-1'")).rows[0];
  assert.deepEqual(after, before);
});


// Trading tests share this process and its sequential DB suite: no races with foundation ACL fixtures.
async function tradingActor(role: 'buyer' | 'owner' | 'staff' | 'operator' = 'buyer', organizationId: string | null = null) {
  const id = `${run}-actor-${randomUUID()}`;
  const token = randomBytes(32).toString('hex');
  await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)', [id, 'Synthetic QA person', role, organizationId]);
  tradingActorIds.push(id);
  // Each browser session has an explicit mode. A store account keeps a separate
  // personal session so these tests never silently switch mode for API requests.
  const membershipId = organizationId ? `membership-${id}` : null;
  if (membershipId) await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,$3,'store',$4,$5,true)", [membershipId, id, organizationId, role, role === 'owner' ? ['organization.manage','team.manage','price.edit','seller.orders','seller.inventory','seller.messages','seller.connector'] : ['seller.orders','seller.inventory','seller.messages']]);
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)", [createHash('sha256').update(token).digest('hex'), id, role === 'operator' ? 'operator' : 'personal']);
  const cookie = `nurtech_local_session=${token}`;
  let storeCookie = '';
  if (membershipId) {
    const storeToken = randomBytes(32).toString('hex');
    await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)", [createHash('sha256').update(storeToken).digest('hex'), id, membershipId]);
    storeCookie = `nurtech_local_session=${storeToken}`;
  }
  // Operators remain ineligible for the buyer garage and are used only by ACL tests.
  if (role !== 'operator') {
    const result = await request('POST', 'vehicles', { vin: 'ZZZ00000000000001', nickname: 'Synthetic QA vehicle' }, cookie);
    assert.equal(result.response.status, 200, JSON.stringify(result.payload));
    const vehicle = result.payload.vehicle;
    assert.equal(typeof vehicle.id, 'string');
    assert.equal(typeof vehicle.version, 'number');
    tradingVehicleIds.push(vehicle.id);
    tradingVehicles.set(cookie, { vehicleId: vehicle.id, vehicleVersion: vehicle.version });
  }
  return { id, cookie, storeCookie, membershipId };
}
async function getCart(cookie: string) {
  const result = await request('GET', 'cart', undefined, cookie);
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  return result.payload.cart;
}
async function addCart(cookie: string, offerId = 'fixture-1', quantity = 1, availabilityAcknowledged = false) {
  const previous = await getCart(cookie);
  const result = await request('POST', 'cart/items', { offerId, quantity, expectedVersion: previous.version, availabilityAcknowledged }, cookie);
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  return result.payload.cart;
}
async function placeOrder(cookie: string, offerId = 'fixture-1') {
  const cart = await addCart(cookie, offerId);
  const result = await request('POST', 'orders', { idempotencyKey: randomUUID(), cartVersion: cart.version }, cookie);
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  return result.payload.orders[0];
}
const orderAction = (cookie: string, id: string, action: string, expectedVersion: number, extra: Record<string, unknown> = {}) =>
  request('POST', `orders/${id}/${action}`, { expectedVersion, ...(['quote', 'confirm'].includes(action) ? { fitmentConfirmed: true } : {}), ...extra }, cookie);

function quoteItems(order: { quote: { items: Array<{offerId: string; quantity: number; price: string}> } }, price = '50.10') {
  return order.quote.items.map(item => ({ offerId: item.offerId, quantity: item.quantity, price }));
}

test('halala arithmetic stays exact for fractions and large totals', async () => {
  const { moneyToHalalas, halalasToMoney } = await import('../src/lib/trading');
  assert.equal(moneyToHalalas('0.10'), 10n);
  assert.equal(halalasToMoney(moneyToHalalas('0.10') * 3n + moneyToHalalas('0.20') * 3n), '0.90');
  assert.equal(halalasToMoney(moneyToHalalas('99999999.99') * 999n * 100n), '9989999999001.00');
  for (const invalid of [0.1, '1,23', '01.00', '-0.01', '1.001', '1e2']) assert.throws(() => moneyToHalalas(invalid));
});

test('buyer, owner and staff have separate personal carts; a role change retains personal data', async () => {
  const person = await tradingActor();
  const otherOwner = await tradingActor('owner', 'demo-riyadh');
  const otherStaff = await tradingActor('staff', 'demo-riyadh');
  const cart = await addCart(person.cookie);
  await pool.query("UPDATE demo_users SET role='owner',organization_id='demo-riyadh' WHERE id=$1", [person.id]);
  assert.equal((await getCart(person.cookie)).items[0].offerId, 'fixture-1');
  assert.equal((await getCart(otherOwner.cookie)).items.length, 0);
  assert.equal((await getCart(otherStaff.cookie)).items.length, 0);
  const injected = await request('POST', 'cart/items', { buyerId: person.id, offerId: 'fixture-1', quantity: 1, expectedVersion: 1 }, otherStaff.cookie);
  assert.equal(injected.response.status, 422);
  assert.equal((await getCart(person.cookie)).version, cart.version);
  await addCart(otherStaff.cookie, 'fixture-2');
  assert.equal((await getCart(otherOwner.cookie)).items.length, 0);
  assert.equal((await getCart(person.cookie)).items[0].offerId, 'fixture-1');
});

test('cart updates use optimistic versions and explicit deletion preserves other lines', async () => {
  const person = await tradingActor();
  const initial = await getCart(person.cookie);
  const first = await addCart(person.cookie);
  const stale = await request('POST', 'cart/items', { offerId: 'fixture-2', quantity: 1, expectedVersion: initial.version }, person.cookie);
  assert.equal(stale.response.status, 409);
  assert.equal(stale.payload.error.code, 'VERSION_CONFLICT');
  const second = await addCart(person.cookie, 'fixture-2');
  const line = second.items.find((item: { offerId: string; lineId: string }) => item.offerId === 'fixture-1');
  assert.equal(typeof line?.lineId, 'string');
  const updated = await request('PATCH', `cart/items/${line.lineId}`, { quantity: 2, expectedVersion: second.version }, person.cookie);
  assert.equal(updated.response.status, 200);
  const removed = await request('DELETE', `cart/items/${line.lineId}`, { expectedVersion: updated.payload.cart.version }, person.cookie);
  assert.equal(removed.response.status, 200);
  assert.deepEqual(removed.payload.cart.items.map((item: {offerId: string}) => item.offerId), ['fixture-2']);
  assert.ok(removed.payload.cart.version > first.version);
});

test('quantity and unavailable stock cannot be bypassed; unknown availability requires consent', async () => {
  const person = await tradingActor();
  const initial = await getCart(person.cookie);
  for (const quantity of [0, -1, 1.5, 1000, '2']) {
    assert.equal((await request('POST', 'cart/items', { offerId: 'fixture-1', quantity, expectedVersion: initial.version }, person.cookie)).response.status, 422);
  }
  const excess = await request('POST', 'cart/items', { offerId: 'fixture-1', quantity: 999, expectedVersion: initial.version }, person.cookie);
  assert.equal(excess.payload.error.code, 'INSUFFICIENT_STOCK');
  const zero = await request('POST', 'cart/items', { offerId: 'fixture-5', quantity: 1, expectedVersion: initial.version, availabilityAcknowledged: true }, person.cookie);
  assert.equal(zero.payload.error.code, 'OUT_OF_STOCK');
  const unknown = await request('POST', 'cart/items', { offerId: 'fixture-3', quantity: 1, expectedVersion: initial.version }, person.cookie);
  assert.equal(unknown.payload.error.code, 'AVAILABILITY_ACK_REQUIRED');
  const cart = await addCart(person.cookie, 'fixture-3', 1, true);
  assert.equal(cart.items[0].availableQuantity, null);
  assert.equal(cart.items[0].availabilityAcknowledged, true);
  const order = await request('POST', 'orders', { cartVersion: cart.version, idempotencyKey: randomUUID() }, person.cookie);
  assert.equal(order.response.status, 200);
  assert.equal(order.payload.orders[0].reserved, false);
  assert.equal(order.payload.orders[0].paid, false);
});

test('checkout is atomic across stores and exact retries keep child ids after cart cleanup', async () => {
  const person = await tradingActor();
  await addCart(person.cookie, 'fixture-1', 2);
  const cart = await addCart(person.cookie, 'fixture-2', 1);
  const input = { idempotencyKey: randomUUID(), cartVersion: cart.version };
  const results = await Promise.all([request('POST', 'orders', input, person.cookie), request('POST', 'orders', input, person.cookie)]);
  assert.ok(results.every(result => result.response.status === 200));
  const firstIds = results[0].payload.orders.map((order: {id: string}) => order.id).sort();
  assert.equal(firstIds.length, 2);
  assert.deepEqual(results[1].payload.orders.map((order: {id: string}) => order.id).sort(), firstIds);
  assert.equal((await getCart(person.cookie)).items.length, 0);
  await pool.query("UPDATE checkout_requests SET created_at=now()-interval '180 days' WHERE buyer_id=$1 AND idempotency_key=$2", [person.id, input.idempotencyKey]);
  const replay = await request('POST', 'orders', input, person.cookie);
  assert.equal(replay.response.status, 200);
  assert.equal(replay.payload.replayed, true);
  assert.deepEqual(replay.payload.orders.map((order: {id: string}) => order.id).sort(), firstIds);
  assert.equal((await pool.query('SELECT count(*)::integer AS count FROM trade_orders WHERE buyer_id=$1', [person.id])).rows[0].count, 2);
  const conflict = await request('POST', 'orders', { ...input, cartVersion: input.cartVersion + 1 }, person.cookie);
  assert.equal(conflict.payload.error.code, 'IDEMPOTENCY_CONFLICT');
  assert.equal(conflict.response.status, 409);
  const sum = await pool.query('SELECT sum(q.total_halalas)::text AS total FROM order_quotes q JOIN trade_orders o ON o.id=q.order_id WHERE o.buyer_id=$1 AND q.version=1', [person.id]);
  assert.equal(sum.rows[0].total, '12250');
});

test('changed offer blocks checkout without creating children; explicit refresh allows a fresh request', async () => {
  const person = await tradingActor();
  await addCart(person.cookie, 'fixture-2');
  const cart = await addCart(person.cookie, 'fixture-1');
  const original = (await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try {
    await pool.query("UPDATE offers SET price='43.10' WHERE id='fixture-1'");
    const result = await request('POST', 'orders', { cartVersion: cart.version, idempotencyKey: randomUUID() }, person.cookie);
    assert.equal(result.response.status, 409);
    assert.equal(result.payload.error.code, 'CART_OFFERS_CHANGED');
    assert.equal((await pool.query('SELECT id FROM trade_orders WHERE buyer_id=$1', [person.id])).rowCount, 0);
    assert.equal((await getCart(person.cookie)).items.find((item: {offerId: string}) => item.offerId === 'fixture-1').price, original);
    const refreshed = await request('POST', 'cart/refresh', { expectedVersion: cart.version }, person.cookie);
    assert.equal(refreshed.response.status, 200);
    assert.equal(refreshed.payload.cart.items.find((item: {offerId: string}) => item.offerId === 'fixture-1').price, '43.10');
    const sent = await request('POST', 'orders', { cartVersion: refreshed.payload.cart.version, idempotencyKey: randomUUID() }, person.cookie);
    assert.equal(sent.response.status, 200);
    assert.equal(sent.payload.orders.length, 2);
  } finally { await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'", [original]); }
});

test('submitted quotation is immutable when the source offer later changes', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const original = (await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try {
    await pool.query("UPDATE offers SET price='88.88' WHERE id='fixture-1'");
    const reread = await request('GET', `orders/${order.id}`, undefined, person.cookie);
    assert.equal(reread.response.status, 200);
    assert.deepEqual(reread.payload.order.quote, order.quote);
    assert.equal(reread.payload.order.quote.items[0].price, original);
    assert.equal(reread.payload.order.paid, false);
    assert.equal(reread.payload.order.reserved, false);
  } finally { await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'", [original]); }
});

test('personal orders, store queues and another buyer are isolated', async () => {
  const person = await tradingActor('owner', 'demo-riyadh');
  const stranger = await tradingActor();
  const order = await placeOrder(person.cookie, 'fixture-2');
  const personal = await request('GET', 'orders', undefined, person.cookie);
  assert.ok(personal.payload.orders.some((row: {id: string}) => row.id === order.id));
  assert.equal((await request('GET', 'orders?view=seller', undefined, person.cookie)).response.status, 403);
  const queue = await request('GET', 'orders?view=seller', undefined, person.storeCookie);
  assert.equal(queue.response.status, 200);
  assert.equal(queue.payload.orders.some((row: {id: string}) => row.id === order.id), false);
  assert.equal((await request('GET', `orders/${order.id}`, undefined, stranger.cookie)).response.status, 404);
  assert.equal((await request('GET', `orders/${order.id}`, undefined, staff)).response.status, 404);
  assert.equal((await orderAction(person.cookie, order.id, 'confirm', order.version)).response.status, 403);
  assert.equal((await request('GET', 'orders?view=seller', undefined, stranger.cookie)).response.status, 403);
});

test('seller can propose a new immutable quote; only the exact current version can be accepted', async () => {
  const person = await tradingActor();
  // Cross a decimal ID boundary to catch lexical event sorting (9,10,11 versus 10,11,9).
  assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name, testDatabase('nurtech_autoparts_test'));
  const sequence = BigInt((await pool.query('SELECT last_value::text FROM order_events_id_seq')).rows[0].last_value);
  // Pick an unused small boundary and restore the high-water mark afterward. Multiplying
  // a persistent sequence by ten on every test run eventually overflows PostgreSQL bigint.
  let boundary = 10n;
  while ((await pool.query('SELECT 1 FROM order_events WHERE id BETWEEN $1::bigint AND $2::bigint LIMIT 1', [(boundary - 1n).toString(), (boundary + 1n).toString()])).rowCount) {
    boundary *= 10n;
    assert.ok(boundary <= 1_000_000_000_000_000_000n, 'a safe unused decimal boundary is required');
  }
  await pool.query("SELECT setval('order_events_id_seq',$1::bigint,true)", [(boundary - 2n).toString()]);
  try {
    const order = await placeOrder(person.cookie);
    // Price changes are now explicit: the legacy employee keeps order access without price.edit.
    const denied = await orderAction(staff, order.id, 'quote', order.version, { items: quoteItems(order) });
    assert.equal(denied.response.status, 403);
    assert.equal(denied.payload.error.code, 'FORBIDDEN');
    const quoted = await orderAction(owner, order.id, 'quote', order.version, { items: quoteItems(order) });
    assert.equal(quoted.response.status, 200);
    assert.equal(quoted.payload.order.status, 'awaiting_customer');
    assert.equal(quoted.payload.order.version, 2);
    assert.deepEqual(quoted.payload.order.quotes[0], order.quote);
    assert.equal((await orderAction(person.cookie, order.id, 'accept', 1)).payload.error.code, 'VERSION_CONFLICT');
    const unauthorizedConfirmation = await orderAction(owner, order.id, 'confirm', 2);
    assert.equal(unauthorizedConfirmation.payload.error.code, 'CUSTOMER_ACCEPTANCE_REQUIRED');
    const accepted = await orderAction(person.cookie, order.id, 'accept', 2);
    assert.equal(accepted.response.status, 200);
    assert.equal(accepted.payload.order.status, 'confirmed');
    assert.equal(accepted.payload.order.quote.total, '50.10');
    assert.deepEqual(accepted.payload.order.history.map((item: {action: string}) => item.action), ['submitted', 'quoted', 'accepted']);
    assert.deepEqual(accepted.payload.order.history.map((item: {id: string}) => BigInt(item.id)), [boundary - 1n, boundary, boundary + 1n]);
    assert.equal((await orderAction(person.cookie, order.id, 'cancel', 2, { reason: 'Test' })).payload.error.code, 'CONFIRMED_CANCELLATION_UNAVAILABLE');
  } finally {
    const current = BigInt((await pool.query('SELECT last_value::text FROM order_events_id_seq')).rows[0].last_value);
    await pool.query("SELECT setval('order_events_id_seq',$1::bigint,true)", [(current > sequence ? current : sequence).toString()]);
  }
});

test('two seller tabs cannot silently replace each other’s quote', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const results = await Promise.all([
    orderAction(owner, order.id, 'quote', 1, { items: quoteItems(order, '60.00') }),
    orderAction(owner, order.id, 'quote', 1, { items: quoteItems(order, '70.00') }),
  ]);
  assert.deepEqual(results.map(result => result.response.status).sort(), [200, 409]);
  const saved = await request('GET', `orders/${order.id}`, undefined, person.cookie);
  assert.equal(saved.payload.order.quotes.length, 2);
  assert.equal(saved.payload.order.version, 2);
  assert.ok(['60.00', '70.00'].includes(saved.payload.order.quote.total));
});

test('buyer acceptance racing a newer seller quote cannot accept unseen terms', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const firstQuote = await orderAction(owner, order.id, 'quote', 1, { items: quoteItems(order, '61.00') });
  assert.equal(firstQuote.response.status, 200);
  const results = await Promise.all([
    orderAction(person.cookie, order.id, 'accept', 2),
    orderAction(owner, order.id, 'quote', 2, { items: quoteItems(order, '72.00') }),
  ]);
  assert.deepEqual(results.map(result => result.response.status).sort(), [200, 409]);
  const saved = (await request('GET', `orders/${order.id}`, undefined, person.cookie)).payload.order;
  if (saved.status === 'confirmed') {
    assert.equal(saved.version, 2);
    assert.equal(saved.quote.total, '61.00');
  } else {
    assert.equal(saved.status, 'awaiting_customer');
    assert.equal(saved.version, 3);
    assert.equal(saved.quote.total, '72.00');
    assert.equal(saved.history.some((item: {action: string}) => item.action === 'accepted'), false);
  }
});

test('cancel and confirm racing finish in one allowed state with one final event', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const results = await Promise.all([
    orderAction(person.cookie, order.id, 'cancel', 1, { reason: 'Synthetic request no longer needed' }),
    orderAction(owner, order.id, 'confirm', 1),
  ]);
  assert.deepEqual(results.map(result => result.response.status).sort(), [200, 409]);
  const saved = (await request('GET', `orders/${order.id}`, undefined, person.cookie)).payload.order;
  assert.ok(['cancelled', 'confirmed'].includes(saved.status));
  assert.equal(saved.history.length, 2);
  assert.equal(saved.paid, false);
  assert.equal(saved.reserved, false);
});

test('rejection needs a reason, terminal states stay terminal and invalid transitions fail', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  assert.equal((await orderAction(person.cookie, order.id, 'accept', 1)).payload.error.code, 'ORDER_STATE_CONFLICT');
  assert.equal((await orderAction(owner, order.id, 'reject', 1, { reason: '' })).payload.error.code, 'INVALID_REASON');
  const rejected = await orderAction(staff, order.id, 'reject', 1, { reason: 'Synthetic item unavailable' });
  assert.equal(rejected.response.status, 200);
  assert.equal(rejected.payload.order.history.at(-1).reason, 'Synthetic item unavailable');
  assert.equal(rejected.payload.order.status, 'rejected');
  assert.equal((await orderAction(owner, order.id, 'confirm', 1)).payload.error.code, 'ORDER_STATE_CONFLICT');
  assert.equal((await orderAction(person.cookie, order.id, 'cancel', 1, { reason: 'Test' })).payload.error.code, 'ORDER_STATE_CONFLICT');
  assert.equal((await request('PATCH', `orders/${order.id}`, { status: 'confirmed' }, person.cookie)).response.status, 404);
});

test('inactive users and revoked seller roles lose the next order action', async () => {
  const person = await tradingActor();
  const seller = await tradingActor('staff', 'demo-riyadh');
  const order = await placeOrder(person.cookie);
  await pool.query('UPDATE demo_users SET enabled=false WHERE id=$1', [person.id]);
  assert.equal((await request('GET', `orders/${order.id}`, undefined, person.cookie)).response.status, 401);
  assert.equal((await orderAction(person.cookie, order.id, 'cancel', 1, { reason: 'Test' })).response.status, 401);
  await pool.query("UPDATE demo_users SET role='buyer',organization_id=NULL WHERE id=$1", [seller.id]);
  const revoked = await orderAction(seller.storeCookie, order.id, 'confirm', 1);
  assert.equal(revoked.response.status, 403);
  assert.equal(revoked.payload.error.code, 'WORKSPACE_ACCESS_REVOKED');
  const saved = (await request('GET', `orders/${order.id}`, undefined, owner)).payload.order;
  assert.equal(saved.status, 'submitted');
});


test('partial availability keeps a zero line visible and requires acceptance of the entire new quote', async () => {
  const person = await tradingActor();
  await addCart(person.cookie, 'fixture-1');
  const cart = await addCart(person.cookie, 'fixture-10');
  const submitted = await request('POST', 'orders', { idempotencyKey: randomUUID(), cartVersion: cart.version }, person.cookie);
  assert.equal(submitted.response.status, 200);
  const order = submitted.payload.orders[0];
  const allZero = order.quote.items.map((item: {offerId: string;price: string}) => ({ offerId: item.offerId, price: item.price, quantity: 0 }));
  const rejected = await orderAction(owner, order.id, 'quote', 1, { items: allZero });
  assert.equal(rejected.response.status, 422);
  assert.equal(rejected.payload.error.code, 'EMPTY_QUOTE');
  const badZero = order.quote.items.map((item: {offerId: string;price: string}) => ({ offerId: item.offerId, price: '1.00', quantity: item.offerId === 'fixture-1' ? 0 : 1 }));
  assert.equal((await orderAction(owner, order.id, 'quote', 1, { items: badZero })).payload.error.code, 'INVALID_QUOTE');
  const items = order.quote.items.map((item: {offerId: string;price: string}) => ({ offerId: item.offerId, price: item.offerId === 'fixture-1' ? item.price : '200.00', quantity: item.offerId === 'fixture-1' ? 0 : 1 }));
  const proposed = await orderAction(owner, order.id, 'quote', 1, { items });
  assert.equal(proposed.response.status, 200);
  assert.equal(proposed.payload.order.status, 'awaiting_customer');
  assert.equal(proposed.payload.order.quote.items.length, 2);
  const unavailableLine = proposed.payload.order.quote.items.find((item: {offerId: string}) => item.offerId === 'fixture-1');
  assert.equal(unavailableLine.quantity, 0);
  assert.equal(unavailableLine.price, order.quote.items.find((item: {offerId: string}) => item.offerId === 'fixture-1').price);
  assert.equal(proposed.payload.order.quote.total, '200.00');
  assert.deepEqual(proposed.payload.order.quotes[0], order.quote);
  const accepted = await orderAction(person.cookie, order.id, 'accept', 2);
  assert.equal(accepted.response.status, 200);
  assert.equal(accepted.payload.order.quote.total, '200.00');
  assert.equal(accepted.payload.order.quote.items.length, 2);
});

test('stock becoming zero produces an explicit checkout change and refresh cannot silently drop it', async () => {
  const person = await tradingActor();
  const cart = await addCart(person.cookie);
  const original = (await pool.query("SELECT quantity,stock_status FROM offers WHERE id='fixture-1'")).rows[0];
  try {
    await pool.query("UPDATE offers SET quantity=0,stock_status='out_of_stock' WHERE id='fixture-1'");
    const sent = await request('POST', 'orders', { idempotencyKey: randomUUID(), cartVersion: cart.version }, person.cookie);
    assert.equal(sent.response.status, 409);
    assert.equal(sent.payload.error.code, 'CART_OFFERS_CHANGED');
    const refreshed = await request('POST', 'cart/refresh', { expectedVersion: cart.version, availabilityAcknowledged: true }, person.cookie);
    assert.equal(refreshed.payload.error.code, 'OUT_OF_STOCK');
    assert.equal((await getCart(person.cookie)).items.length, 1);
    assert.equal((await getCart(person.cookie)).items[0].quantity, 1);
    assert.equal((await pool.query('SELECT id FROM trade_orders WHERE buyer_id=$1', [person.id])).rowCount, 0);
  } finally { await pool.query("UPDATE offers SET quantity=$1,stock_status=$2 WHERE id='fixture-1'", [original.quantity, original.stock_status]); }
});

test('a new unknown-stock state requires a fresh acknowledgement before checkout', async () => {
  const person = await tradingActor();
  const cart = await addCart(person.cookie);
  const original = (await pool.query("SELECT quantity,stock_status FROM offers WHERE id='fixture-1'")).rows[0];
  try {
    await pool.query("UPDATE offers SET quantity=NULL,stock_status='unknown' WHERE id='fixture-1'");
    assert.equal((await request('POST', 'orders', { idempotencyKey: randomUUID(), cartVersion: cart.version }, person.cookie)).payload.error.code, 'CART_OFFERS_CHANGED');
    assert.equal((await request('POST', 'cart/refresh', { expectedVersion: cart.version }, person.cookie)).payload.error.code, 'AVAILABILITY_ACK_REQUIRED');
    const refreshed = await request('POST', 'cart/refresh', { expectedVersion: cart.version, availabilityAcknowledged: true }, person.cookie);
    assert.equal(refreshed.response.status, 200);
    assert.equal(refreshed.payload.cart.items[0].availabilityAcknowledged, true);
    const sent = await request('POST', 'orders', { idempotencyKey: randomUUID(), cartVersion: refreshed.payload.cart.version }, person.cookie);
    assert.equal(sent.response.status, 200);
    assert.equal(sent.payload.orders[0].reserved, false);
  } finally { await pool.query("UPDATE offers SET quantity=$1,stock_status=$2 WHERE id='fixture-1'", [original.quantity, original.stock_status]); }
});

test('restricting a store blocks agreement but preserves access to history and buyer cancellation', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  assert.equal((await orderAction(owner, order.id, 'quote', 1, { items: quoteItems(order) })).response.status, 200);
  try {
    await pool.query("UPDATE organizations SET restricted=true WHERE id='demo-riyadh'");
    assert.equal((await request('GET', `orders/${order.id}`, undefined, person.cookie)).response.status, 200);
    assert.equal((await request('GET', `orders/${order.id}`, undefined, owner)).response.status, 200);
    assert.equal((await orderAction(person.cookie, order.id, 'accept', 2)).payload.error.code, 'STORE_RESTRICTED');
    assert.equal((await orderAction(owner, order.id, 'quote', 2, { items: quoteItems(order, '55.00') })).payload.error.code, 'STORE_RESTRICTED');
    const cancelled = await orderAction(person.cookie, order.id, 'cancel', 2, { reason: 'Synthetic cancellation after store restriction' });
    assert.equal(cancelled.response.status, 200);
    assert.equal(cancelled.payload.order.status, 'cancelled');
    assert.equal(cancelled.payload.order.history.at(-1).reason, 'Synthetic cancellation after store restriction');
  } finally { await pool.query("UPDATE organizations SET restricted=false WHERE id='demo-riyadh'"); }
});

test('a foreign store cannot mutate an order and unsupported tax treatment is not silently accepted', async () => {
  const person = await tradingActor();
  const foreign = await tradingActor('staff', 'demo-jeddah');
  const order = await placeOrder(person.cookie);
  assert.equal((await orderAction(foreign.storeCookie, order.id, 'confirm', 1)).response.status, 404);
  assert.equal((await orderAction(foreign.storeCookie, order.id, 'quote', 1, { items: quoteItems(order) })).response.status, 404);
  const original = (await pool.query("SELECT vat_included FROM offers WHERE id='fixture-1'")).rows[0].vat_included;
  const newPerson = await tradingActor();
  const cart = await getCart(newPerson.cookie);
  try {
    await pool.query("UPDATE offers SET vat_included=false WHERE id='fixture-1'");
    const result = await request('POST', 'cart/items', { offerId: 'fixture-1', quantity: 1, expectedVersion: cart.version }, newPerson.cookie);
    assert.equal(result.response.status, 409);
    assert.equal(result.payload.error.code, 'OFFER_UNAVAILABLE');
  } finally { await pool.query("UPDATE offers SET vat_included=$1 WHERE id='fixture-1'", [original]); }
});


test('browser origin follows the validated loopback Host when Next rewrites Request.url', async () => {
  for (const host of ['127.0.0.1:3000', 'localhost:3000', '[::1]:3000']) {
    const response = await handleRequest(new Request('http://localhost:3000/api/session', {
      method: 'POST', headers: { host, origin: `http://${host}`, 'content-type': 'application/json' },
      body: JSON.stringify({ persona: 'buyer' }),
    }), ['session']);
    assert.equal(response.status, 200, `${host}: ${await response.text()}`);
    const header = response.headers.get('set-cookie');
    assert.ok(header);
    const raw = header.split(';')[0].split('=')[1];
    sessionHashes.push(createHash('sha256').update(raw).digest('hex'));
  }
});

test('Origin must match the actual Host and scheme; forwarded headers cannot authorize another origin', async () => {
  for (const requestOrigin of [
    'http://127.0.0.1:3001', 'https://127.0.0.1:3000', 'http://localhost:3000',
    'http://unrelated.example:3000', 'null', 'http://127.0.0.1:3000/path',
  ]) {
    const response = await handleRequest(new Request('http://localhost:3000/api/session', {
      method: 'DELETE', headers: {
        host: '127.0.0.1:3000', origin: requestOrigin,
        'x-forwarded-host': 'unrelated.example:3000', 'x-forwarded-proto': 'https',
        forwarded: 'for=127.0.0.1;host=unrelated.example:3000;proto=https',
      },
    }), ['session']);
    assert.equal(response.status, 403, requestOrigin);
    assert.equal((await response.json()).error.code, 'INVALID_ORIGIN');
  }
});

test('a missing, external or malformed Host cannot enable local demo through URL parsing tricks', async () => {
  for (const host of [null, '127.0.0.1:3001', 'unrelated.example:3000', 'unrelated.example@127.0.0.1:3000',
    '127.0.0.1:3000/path', '127.0.0.1:3000,unrelated.example', '127.0.0.1:3000?ignored', '127.0.0.1:3000#ignored']) {
    const headers = new Headers({ origin: host === '127.0.0.1:3001' ? 'http://127.0.0.1:3001' : 'http://127.0.0.1:3000', 'x-forwarded-host': '127.0.0.1:3000' });
    if (host !== null) headers.set('host', host);
    const response = await handleRequest(new Request('http://localhost:3000/api/session', { method: 'DELETE', headers }), ['session']);
    assert.equal(response.status, 403, String(host));
    assert.equal((await response.json()).error.code, 'DEMO_DISABLED');
  }
});


test('Next rewriting the scheme from a forwarded header cannot enable a forged HTTPS origin', async () => {
  const response = await handleRequest(new Request('https://localhost:3000/api/session', {
    method: 'DELETE', headers: {
      host: '127.0.0.1:3000', origin: 'https://127.0.0.1:3000',
      'x-forwarded-proto': 'https', 'x-forwarded-host': '127.0.0.1:3000',
    },
  }), ['session']);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'DEMO_DISABLED');
});


async function thread(cookie: string, orderId: string, context = 'buyer', options: Record<string, string | number> = {}) {
  const query = new URLSearchParams({ context, ...Object.fromEntries(Object.entries(options).map(([key,value]) => [key,String(value)])) });
  const result = await request('GET', 'orders/'+orderId+'/messages?'+query, undefined, cookie);
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  return result.payload;
}
async function inbox(cookie: string, context = 'buyer', options: Record<string,string|number> = {}) {
  const query = new URLSearchParams({ context, ...Object.fromEntries(Object.entries(options).map(([key,value]) => [key,String(value)])) });
  const result = await request('GET', 'inbox?'+query, undefined, cookie);
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  return result.payload;
}
const sendMessage = (cookie: string, orderId: string, context: string, text: unknown, idempotencyKey = randomUUID()) =>
  request('POST', 'orders/'+orderId+'/messages', { context, text, idempotencyKey }, cookie);
async function sent(cookie: string, orderId: string, context: string, text: string, key = randomUUID()) {
  const result = await sendMessage(cookie, orderId, context, text, key);
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  return result.payload;
}
const readMessage = (cookie: string, orderId: string, context: string, messageId: string) =>
  request('POST', 'orders/'+orderId+'/messages/read', { context, messageId }, cookie);
function expectApiError(result: Awaited<ReturnType<typeof request>>, status: number, code: string) {
  assert.equal(result.response.status, status, JSON.stringify(result.payload));
  assert.equal(result.payload.error.code, code);
}

test('reading an empty order conversation creates neither thread, message nor read receipt', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const counts = () => pool.query('SELECT (SELECT count(*) FROM order_threads)::int AS threads, (SELECT count(*) FROM order_messages)::int AS messages, (SELECT count(*) FROM message_receipts)::int AS receipts');
  const before = (await counts()).rows[0];
  assert.equal((await thread(person.cookie, order.id)).thread, null);
  assert.deepEqual((await thread(owner, order.id, 'seller')).messages, []);
  assert.equal((await inbox(person.cookie)).threads.length, 0);
  assert.deepEqual((await counts()).rows[0], before);
});

test('concurrent first messages create one conversation shared by the order and inbox', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const results = await Promise.all([
    sent(person.cookie, order.id, 'buyer', 'Please confirm the part number.'),
    sent(owner, order.id, 'seller', 'We are checking availability.'),
  ]);
  assert.equal(results[0].threadId, results[1].threadId);
  const fromOrder = await thread(person.cookie, order.id);
  assert.equal(fromOrder.messages.length, 2);
  assert.equal(new Set(fromOrder.messages.map((m: {id:string}) => m.id)).size, 2);
  assert.equal(fromOrder.thread.id, results[0].threadId);
  const fromInbox = (await inbox(person.cookie)).threads.find((item: {orderId:string}) => item.orderId === order.id);
  assert.equal(fromInbox.threadId, results[0].threadId);
  assert.equal(fromInbox.latestMessage.id, fromOrder.messages.at(-1).id);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM order_threads WHERE order_id=$1', [order.id])).rows[0].n, 1);
});

test('another buyer, another store and an operator cannot read, send or mark this conversation', async () => {
  const person = await tradingActor();
  const stranger = await tradingActor();
  const foreignSeller = await tradingActor('owner', 'demo-jeddah');
  const operator = await tradingActor('operator');
  const order = await placeOrder(person.cookie);
  const first = await sent(person.cookie, order.id, 'buyer', 'Private order context.');
  for (const [cookie, context] of [[stranger.cookie, 'buyer'], [foreignSeller.storeCookie, 'seller']]) {
    expectApiError(await request('GET', 'orders/'+order.id+'/messages?context='+context, undefined, cookie), 404, 'ORDER_NOT_FOUND');
    expectApiError(await sendMessage(cookie, order.id, context, 'Forbidden'), 404, 'ORDER_NOT_FOUND');
    expectApiError(await readMessage(cookie, order.id, context, first.message.id), 404, 'ORDER_NOT_FOUND');
  }
  for (const context of ['buyer', 'seller']) {
    expectApiError(await request('GET', 'inbox?context='+context, undefined, operator.cookie), 403, 'FORBIDDEN');
    expectApiError(await sendMessage(operator.cookie, order.id, context, 'Forbidden'), 403, 'FORBIDDEN');
  }
  expectApiError(await request('GET', 'orders/'+order.id+'/messages?context=buyer'), 401, 'AUTH_REQUIRED');
  assert.equal((await thread(person.cookie, order.id)).messages.length, 1);
});

test('owner and staff keep personal conversation access separate from their store workspace', async () => {
  const personalOwner = await tradingActor('owner', 'demo-riyadh');
  const personalStaff = await tradingActor('staff', 'demo-riyadh');
  const jeddahSeller = await tradingActor('owner', 'demo-jeddah');
  for (const person of [personalOwner, personalStaff]) {
    const order = await placeOrder(person.cookie, 'fixture-2');
    await sent(person.cookie, order.id, 'buyer', 'A personal purchase outside my store.');
    assert.equal((await thread(person.cookie, order.id, 'buyer')).messages.length, 1);
    expectApiError(await request('GET', 'orders/'+order.id+'/messages?context=seller', undefined, person.storeCookie), 404, 'ORDER_NOT_FOUND');
    assert.equal((await request('GET', 'orders/'+order.id+'/messages?context=seller', undefined, person.cookie)).response.status, 403);
    assert.equal((await thread(jeddahSeller.storeCookie, order.id, 'seller')).messages.length, 1);
    expectApiError(await request('GET', 'orders/'+order.id+'/messages?context=buyer', undefined, jeddahSeller.cookie), 404, 'ORDER_NOT_FOUND');
    assert.ok(!(await inbox(person.storeCookie, 'seller')).threads.some((item: {orderId:string}) => item.orderId === order.id));
  }
});

test('message retry is durable, concurrent and idempotent; changed text cannot reuse its key', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const key = randomUUID();
  const replies = await Promise.all([
    sent(person.cookie, order.id, 'buyer', '  Original text  ', key),
    sent(person.cookie, order.id, 'buyer', 'Original text', key),
  ]);
  assert.equal(replies[0].message.id, replies[1].message.id);
  assert.deepEqual(replies.map(item => item.replayed).sort(), [false,true]);
  expectApiError(await sendMessage(person.cookie, order.id, 'buyer', 'Changed text', key), 409, 'MESSAGE_KEY_CONFLICT');
  const replay = await sent(person.cookie, order.id, 'buyer', 'Original text', key);
  assert.equal(replay.replayed, true);
  assert.equal(replay.message.id, replies[0].message.id);
  assert.equal((await thread(person.cookie, order.id)).messages.length, 1);
});

test('message keys are scoped to sender, order and context without merging unrelated messages', async () => {
  const person = await tradingActor('owner', 'demo-riyadh');
  const otherStaff = await tradingActor('staff', 'demo-riyadh');
  const one = await placeOrder(person.cookie);
  const two = await placeOrder(person.cookie);
  const key = randomUUID();
  const messages = [
    await sent(person.cookie, one.id, 'buyer', 'Personal question', key),
    await sent(person.storeCookie, one.id, 'seller', 'Store reply', key),
    await sent(otherStaff.storeCookie, one.id, 'seller', 'Another staff reply', key),
    await sent(person.cookie, two.id, 'buyer', 'Another order', key),
  ];
  assert.equal(new Set(messages.map(item => item.message.id)).size, 4);
  assert.equal((await thread(person.cookie, one.id)).messages.length, 3);
  assert.equal((await thread(person.cookie, two.id)).messages.length, 1);
});

test('message boundaries count Unicode code points, preserve mixed text and reject oversized text', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const mixed = '\u0645\u0631\u062D\u0628\u0627 001234-AB \u06F1\u06F2\nHello \u{1F680}';
  assert.equal((await sent(person.cookie, order.id, 'buyer', '  '+mixed+'  ')).message.text, mixed);
  const boundary = '\u{1F680}'.repeat(4000);
  assert.equal((await sent(person.cookie, order.id, 'buyer', boundary)).message.text, boundary);
  expectApiError(await sendMessage(person.cookie, order.id, 'buyer', boundary+'\u{1F680}'), 422, 'INVALID_MESSAGE');
  assert.equal((await thread(person.cookie, order.id)).messages.length, 2);
});

test('malformed message text and forged author fields never create or rewrite history', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  for (const value of ['', ' \n\t ', 'bad\u0000text', '\uD800', '\uDC00', 123, null, {}]) {
    expectApiError(await sendMessage(person.cookie, order.id, 'buyer', value), 422, 'INVALID_MESSAGE');
  }
  expectApiError(await request('POST', 'orders/'+order.id+'/messages', {
    context:'buyer', text:'Forged author', idempotencyKey:randomUUID(), senderId:'demo-owner', senderContext:'seller',
  }, person.cookie), 422, 'INVALID_INPUT');
  assert.equal((await thread(person.cookie, order.id)).thread, null);
  const original = await sent(person.cookie, order.id, 'buyer', 'Price is a question, not a new quote.');
  for (const method of ['PATCH','DELETE']) {
    const result = await request(method, 'orders/'+order.id+'/messages/'+original.message.id, {text:'Changed'}, person.cookie);
    assert.equal(result.response.status, 404);
  }
  assert.equal((await thread(person.cookie, order.id)).messages[0].text, original.message.text);
  const unchanged = await request('GET', 'orders/'+order.id, undefined, person.cookie);
  assert.equal(unchanged.payload.order.version, 1);
  assert.equal(unchanged.payload.order.status, 'submitted');
  assert.deepEqual(unchanged.payload.order.quotes, order.quotes);
});


test('message history paginates without gaps and fetching older pages does not mark new arrivals as seen', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const ids: string[] = [];
  for (let i=1;i<=13;i++) ids.push((await sent(owner, order.id, 'seller', 'History '+i)).message.id);
  let page = await thread(person.cookie, order.id, 'buyer', {limit:5});
  assert.deepEqual(page.messages.map((m:{id:string})=>m.id), ids.slice(-5));
  const unseen = await sent(owner, order.id, 'seller', 'A later arrival');
  const collected = page.messages.map((m:{id:string})=>m.id);
  while (page.nextBefore) {
    page = await thread(person.cookie, order.id, 'buyer', {limit:5,before:page.nextBefore});
    collected.unshift(...page.messages.map((m:{id:string})=>m.id));
  }
  assert.deepEqual(collected, ids);
  assert.equal(page.latestMessageId, unseen.message.id);
  expectApiError(await readMessage(person.cookie, order.id, 'buyer', unseen.message.id), 409, 'MESSAGE_NOT_SEEN');
  const forward: string[] = [];
  let after = ids[0];
  do {
    page = await thread(person.cookie, order.id, 'buyer', {limit:4,after});
    forward.push(...page.messages.map((m:{id:string})=>m.id));
    after = page.nextAfter;
  } while (after);
  assert.deepEqual(forward, [...ids.slice(1),unseen.message.id]);
});

test('inbox snapshot pagination does not lose a thread when it receives a newer message between pages', async () => {
  const person = await tradingActor();
  const created: Array<{id:string,messageId:string}> = [];
  for (let i=0;i<6;i++) {
    const order = await placeOrder(person.cookie);
    const message = await sent(owner, order.id, 'seller', 'Initial '+i);
    created.push({id:order.id,messageId:message.message.id});
  }
  let page = await inbox(person.cookie, 'buyer', {limit:2});
  const initial = page.threads.slice();
  await sent(owner, created[0].id, 'seller', 'Newest update must not move the old snapshot');
  while (page.nextCursor) {
    page = await inbox(person.cookie, 'buyer', {limit:2,cursor:page.nextCursor});
    initial.push(...page.threads);
  }
  assert.deepEqual(initial.map((item:{orderId:string})=>item.orderId), created.map(item=>item.id).reverse());
  assert.equal(initial.at(-1).latestMessage.id, created[0].messageId);
  assert.equal((await inbox(person.cookie, 'buyer', {limit:2})).threads[0].orderId, created[0].id);
});

test('reading is explicit and per staff user; own and same-party messages are not incoming unread', async () => {
  const person = await tradingActor();
  const firstStaff = await tradingActor('staff','demo-riyadh');
  const secondStaff = await tradingActor('staff','demo-riyadh');
  const order = await placeOrder(person.cookie);
  const question = await sent(person.cookie, order.id, 'buyer', 'Question for the store');
  const count = async(cookie:string,context:string) => (await inbox(cookie, context)).threads.find((item:{orderId:string})=>item.orderId===order.id).unreadCount;
  assert.equal(await count(person.cookie,'buyer'),0);
  assert.equal(await count(firstStaff.storeCookie,'seller'),1);
  assert.equal(await count(secondStaff.storeCookie,'seller'),1);
  await thread(firstStaff.storeCookie,order.id,'seller');
  assert.equal(await count(firstStaff.storeCookie,'seller'),1);
  const read = await readMessage(firstStaff.storeCookie,order.id,'seller',question.message.id);
  assert.equal(read.response.status,200);
  assert.equal(read.payload.unreadCount,0);
  assert.equal(await count(secondStaff.storeCookie,'seller'),1);
  await sent(firstStaff.storeCookie,order.id,'seller','We will check.');
  assert.equal(await count(firstStaff.storeCookie,'seller'),0);
  assert.equal(await count(secondStaff.storeCookie,'seller'),1);
  assert.equal(await count(person.cookie,'buyer'),1);
});

test('one owner buying from their own store has separate read contexts and never sees their own messages as unread', async () => {
  const person = await tradingActor('owner','demo-riyadh');
  const coworker = await tradingActor('staff','demo-riyadh');
  const order = await placeOrder(person.cookie);
  await sent(person.cookie,order.id,'buyer','My personal question.');
  assert.equal((await inbox(person.storeCookie,'seller')).threads.find((t:{orderId:string})=>t.orderId===order.id).unreadCount,0);
  assert.equal((await inbox(coworker.storeCookie,'seller')).threads.find((t:{orderId:string})=>t.orderId===order.id).unreadCount,1);
  const reply = await sent(coworker.storeCookie,order.id,'seller','A colleague reply.');
  const sellerBefore = await thread(person.storeCookie,order.id,'seller');
  await thread(person.cookie,order.id,'buyer');
  assert.equal((await readMessage(person.cookie,order.id,'buyer',reply.message.id)).response.status,200);
  assert.equal((await thread(person.storeCookie,order.id,'seller')).readUpTo,sellerBefore.readUpTo);
  assert.equal((await inbox(person.cookie,'buyer')).threads.find((t:{orderId:string})=>t.orderId===order.id).unreadCount,0);
});

test('read cursor cannot consume an unseen arrival and never moves backward under concurrent stale requests', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const first = await sent(owner,order.id,'seller','First response');
  await thread(person.cookie,order.id);
  const second = await sent(owner,order.id,'seller','A response after the screen loaded');
  expectApiError(await readMessage(person.cookie,order.id,'buyer',second.message.id),409,'MESSAGE_NOT_SEEN');
  const oldRead = await readMessage(person.cookie,order.id,'buyer',first.message.id);
  assert.equal(oldRead.payload.unreadCount,1);
  await thread(person.cookie,order.id);
  const reads = await Promise.all([
    readMessage(person.cookie,order.id,'buyer',second.message.id),
    readMessage(person.cookie,order.id,'buyer',first.message.id),
  ]);
  assert.ok(reads.every(r=>r.response.status===200));
  assert.equal((await thread(person.cookie,order.id)).readUpTo,second.message.id);
  const again = await readMessage(person.cookie,order.id,'buyer',first.message.id);
  assert.equal(again.payload.readUpTo,second.message.id);
  assert.equal(again.payload.unreadCount,0);
});

test('foreign message IDs, malformed cursors and invalid query context cannot bypass conversation boundaries', async () => {
  const person = await tradingActor();
  const one = await placeOrder(person.cookie);
  const two = await placeOrder(person.cookie);
  const own = await sent(owner,one.id,'seller','Own thread');
  const foreign = await sent(owner,two.id,'seller','Other thread');
  await thread(person.cookie,one.id);
  expectApiError(await readMessage(person.cookie,one.id,'buyer',foreign.message.id),404,'MESSAGE_NOT_FOUND');
  expectApiError(await request('GET','orders/'+one.id+'/messages?context=buyer&before='+foreign.message.id,undefined,person.cookie),422,'INVALID_CURSOR');
  for (const cursor of ['0','-1','1.5','NaN','9223372036854775808']) {
    expectApiError(await readMessage(person.cookie,one.id,'buyer',cursor),422,'INVALID_CURSOR');
  }
  for (const query of ['context=buyer&limit=0','context=buyer&limit=101','context=buyer&before='+own.message.id+'&after='+own.message.id]) {
    expectApiError(await request('GET','orders/'+one.id+'/messages?'+query,undefined,person.cookie),422,'INVALID_PAGINATION');
  }
  expectApiError(await request('GET','inbox?context=buyer&cursor=not-a-valid-cursor',undefined,person.cookie),422,'INVALID_CURSOR');
  expectApiError(await request('GET','inbox?context=administrator',undefined,person.cookie),422,'INVALID_CONTEXT');
  expectApiError(await request('GET','inbox?context=buyer&context=seller',undefined,person.cookie),422,'INVALID_INPUT');
  assert.equal((await thread(person.cookie,one.id)).readUpTo,null);
});

test('role revocation, organization changes and disabling an account apply to the next messaging request', async () => {
  const person = await tradingActor();
  const employee = await tradingActor('staff','demo-riyadh');
  const personalOrder = await placeOrder(employee.cookie,'fixture-2');
  const order = await placeOrder(person.cookie);
  const question = await sent(person.cookie,order.id,'buyer','Private question');
  await thread(employee.storeCookie,order.id,'seller');
  await pool.query("UPDATE demo_users SET organization_id='demo-jeddah' WHERE id=$1",[employee.id]);
  expectApiError(await request('GET','orders/'+order.id+'/messages?context=seller',undefined,employee.storeCookie),403,'WORKSPACE_ACCESS_REVOKED');
  await pool.query("UPDATE demo_users SET role='buyer',organization_id=NULL WHERE id=$1",[employee.id]);
  expectApiError(await sendMessage(employee.storeCookie,order.id,'seller','Revoked role'),403,'WORKSPACE_ACCESS_REVOKED');
  expectApiError(await readMessage(employee.storeCookie,order.id,'seller',question.message.id),403,'WORKSPACE_ACCESS_REVOKED');
  assert.equal((await sent(employee.cookie,personalOrder.id,'buyer','Personal access remains')).message.senderContext,'buyer');
  await pool.query('UPDATE demo_users SET enabled=false WHERE id=$1',[person.id]);
  expectApiError(await request('GET','orders/'+order.id+'/messages?context=buyer',undefined,person.cookie),401,'AUTH_REQUIRED');
  expectApiError(await sendMessage(person.cookie,order.id,'buyer','Disabled'),401,'AUTH_REQUIRED');
});

test('restricted store preserves readable history and personal discussion but blocks seller sending', async () => {
  const person = await tradingActor();
  const order = await placeOrder(person.cookie);
  const message = await sent(person.cookie,order.id,'buyer','Existing conversation');
  await pool.query("UPDATE organizations SET restricted=true WHERE id='demo-riyadh'");
  try {
    assert.equal((await thread(owner,order.id,'seller')).messages.length,1);
    assert.equal((await readMessage(owner,order.id,'seller',message.message.id)).response.status,200);
    expectApiError(await sendMessage(owner,order.id,'seller','Blocked store reply'),403,'STORE_RESTRICTED');
    assert.equal((await sent(person.cookie,order.id,'buyer','A personal clarification remains possible')).message.senderContext,'buyer');
    assert.equal((await thread(person.cookie,order.id)).messages.length,2);
  } finally { await pool.query("UPDATE organizations SET restricted=false WHERE id='demo-riyadh'"); }
});

test('discussion remains available on final order states without reopening or changing the order', async () => {
  const person = await tradingActor();
  for (const action of ['confirm','reject','cancel']) {
    const order = await placeOrder(person.cookie);
    const changed = await orderAction(action==='cancel'?person.cookie:owner,order.id,action,1,action==='reject'?{reason:'Unavailable'}:{});
    assert.equal(changed.response.status,200);
    await sent(person.cookie,order.id,'buyer','Clarification about a final request.');
    await sent(owner,order.id,'seller','A factual reply.');
    const after = await request('GET','orders/'+order.id,undefined,person.cookie);
    assert.equal(after.payload.order.status,changed.payload.order.status);
    assert.deepEqual(after.payload.order.history,changed.payload.order.history);
  }
});

test('inbox and message cursors preserve bigint IDs beyond JavaScript safe integer range', async () => {
  const last = BigInt((await pool.query('SELECT last_value::text FROM order_messages_id_seq')).rows[0].last_value);
  if (last < 9007199254740992n) await pool.query("SELECT setval('order_messages_id_seq',9007199254740992,true)");
  const person = await tradingActor();
  const one = await placeOrder(person.cookie);
  const two = await placeOrder(person.cookie);
  const first = await sent(owner,one.id,'seller','Big integer first');
  const second = await sent(owner,two.id,'seller','Big integer second');
  assert.ok(BigInt(first.message.id)>9007199254740991n);
  const page = await inbox(person.cookie,'buyer',{limit:1});
  assert.equal(page.threads[0].latestMessage.id,second.message.id);
  const next = await inbox(person.cookie,'buyer',{limit:1,cursor:page.nextCursor});
  assert.equal(next.threads[0].latestMessage.id,first.message.id);
  assert.equal((await thread(person.cookie,one.id)).latestMessageId,first.message.id);
});
