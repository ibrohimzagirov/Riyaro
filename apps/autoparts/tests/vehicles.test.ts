import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { FitmentRequest, Vehicle } from '../src/lib/vehicle-types';

delete process.env.DATABASE_URL;
Object.assign(process.env, { PGDATABASE: testDatabase('nurtech_autoparts_vin_test'), PGHOST: testHost, NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
let pool: import('pg').Pool;
let api: typeof import('../src/lib/server').handleRequest;
let normalizeVin: typeof import('../src/lib/vehicles').normalizeVin;
let getFitmentEvidence: typeof import('../src/lib/vehicles').getFitmentEvidence;
let getVehicleSnapshot: typeof import('../src/lib/vehicles').getVehicleSnapshot;
const run = `vin-${randomUUID()}`;
const users: string[] = [];
let buyer = ''; let stranger = ''; let owner = ''; let staff = ''; let otherStore = '';
const vins = Array.from({ length: 6 }, (_, i) => `ZZZ${String(i + 1).padStart(14, '0')}`);
const origin = 'http://localhost:3000';
async function call(method: string, path: string, body?: unknown, cookie = buyer) {
  const headers = new Headers({ host: 'localhost:3000', origin });
  if (cookie) headers.set('cookie', cookie);
  if (body !== undefined) headers.set('content-type', 'application/json');
  const response = await api(new Request(`${origin}/api/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), path.split('?')[0].split('/'));
  return { status: response.status, data: await response.json(), response };
}
async function actor(role: 'buyer' | 'owner' | 'staff', organization: string | null = null) {
  const id = `${run}-${users.length}`; users.push(id);
  const token = randomBytes(32).toString('hex');
  await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)', [id, 'VIN QA', role, organization]);
  const membershipId = organization ? `membership-${id}` : null;
  if (membershipId) await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,$3,'store',$4,$5,true)", [membershipId, id, organization, role, role === 'owner' ? ['organization.manage','team.manage','seller.orders','seller.inventory','seller.messages','seller.connector'] : ['seller.orders','seller.inventory','seller.messages']]);
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)", [createHash('sha256').update(token).digest('hex'), id, membershipId ?? 'personal']);
  return `nurtech_local_session=${token}`;
}
async function add(vin: string, nickname = 'QA vehicle', cookie = buyer, manualDetails?: unknown): Promise<Vehicle> {
  const result = await call('POST', 'vehicles', { vin, nickname, ...(manualDetails === undefined ? {} : { manualDetails }) }, cookie);
  assert.equal(result.status, 200, JSON.stringify(result.data)); return result.data.vehicle;
}
async function createRequest(vehicle: Vehicle, extra: Record<string, unknown> = {}): Promise<FitmentRequest> {
  const result = await call('POST', 'fitment/requests', { vehicleId: vehicle.id, vehicleVersion: vehicle.version, city: 'Riyadh', organizationId: 'demo-riyadh', query: 'Filter', idempotencyKey: randomUUID(), ...extra });
  assert.equal(result.status, 200, JSON.stringify(result.data)); return result.data.request;
}
async function evidence(vehicle: Vehicle, offerId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const saved = await getVehicleSnapshot(client, users[0], vehicle.id, vehicle.version);
    const result = await getFitmentEvidence(client, users[0], saved, offerId);
    await client.query('COMMIT'); return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
before(async () => {
  const db = await import('../src/lib/db'); pool = db.pool; await db.setupDatabase();
  assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name, testDatabase('nurtech_autoparts_vin_test'));
  api = (await import('../src/lib/server')).handleRequest;
  ({ normalizeVin, getFitmentEvidence, getVehicleSnapshot } = await import('../src/lib/vehicles'));
  buyer = await actor('buyer'); stranger = await actor('buyer'); owner = await actor('owner', 'demo-riyadh');
  staff = await actor('staff', 'demo-riyadh'); otherStore = await actor('staff', 'demo-jeddah');
});
after(async () => {
  if (!pool) return;
  try {
    await pool.query('DELETE FROM fitment_requests WHERE buyer_id=ANY($1::text[])', [users]);
    await pool.query('DELETE FROM vehicle_contexts WHERE owner_id=ANY($1::text[])', [users]);
    await pool.query('DELETE FROM vehicles WHERE owner_id=ANY($1::text[])', [users]);
    await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])', [users]);
    await pool.query('DELETE FROM organization_memberships WHERE user_id=ANY($1::text[])', [users]);
    await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])', [users]);
  } finally { await pool.end(); }
});
let cars: Vehicle[];
test('VIN syntax preserves original, normalizes case and trim without checksum assumptions or substitutions', () => {
  assert.deepEqual(normalizeVin('  zzz00000000000001  '), { original: '  zzz00000000000001  ', normalized: vins[0] });
  assert.equal(normalizeVin('11111111111111111').normalized, '11111111111111111');
  for (const value of ['ZZZ0000000000000I', 'ZZZ0000000000000O', 'ZZZ0000000000000Q', 'ZZZ 0000000000001', '123', null, 123]) assert.throws(() => normalizeVin(value), /INVALID_VIN/);
});
test('three private vehicles, owner-only duplicate protection, persistent active context', async () => {
  cars = await Promise.all(vins.slice(0, 3).map((vin, index) => add(vin, `Car ${index + 1}`)));
  const garage = await call('GET', 'vehicles');
  assert.equal(garage.status, 200); assert.equal(garage.data.vehicles.length, 3);
  assert.equal(garage.data.provider.realProviderConnected, false); assert.equal(garage.data.provider.sendsVinExternally, false);
  assert.equal(garage.data.demoScenarios.length, 6);
  assert.match(garage.response.headers.get('cache-control')!, /no-store/);
  const duplicate = await call('POST', 'vehicles', { vin: vins[0].toLowerCase(), nickname: 'Duplicate' });
  assert.equal(duplicate.status, 409); assert.equal(duplicate.data.error.code, 'VEHICLE_EXISTS'); assert.equal(duplicate.data.error.details.vehicleId, cars[0].id);
  const other = await add(vins[0], 'Other owner same synthetic VIN', stranger); assert.notEqual(other.id, cars[0].id);
  assert.equal((await call('GET', `vehicles/${cars[0].id}`, undefined, stranger)).status, 404);
  assert.equal((await call('PATCH', `vehicles/${cars[0].id}`, { expectedVersion: 1, nickname: 'Stolen' }, stranger)).status, 404);
  assert.equal((await call('POST', 'vehicle-context', { vehicleId: cars[0].id, city: 'Riyadh' }, stranger)).status, 404);
  for (const car of cars) assert.equal((await call('POST', 'vehicle-context', { vehicleId: car.id, city: 'Riyadh' })).status, 200);
  const selected = await call('GET', 'vehicles'); assert.equal(selected.data.activeVehicleId, cars[2].id); assert.equal(selected.data.city, 'Riyadh');
});
test('provider separates unsupported, ambiguous, unavailable; arbitrary valid VIN never obtains fabricated details', async () => {
  for (const [index, status] of [[3, 'ambiguous'], [4, 'unavailable'], [5, 'unsupported']] as const) {
    const result = await call('POST', 'vehicles/resolve', { vin: vins[index] });
    assert.equal(result.data.resolution.status, status); assert.equal(result.data.resolution.configurationId, null);
    assert.deepEqual(result.data.resolution.details, {});
  }
  const realUnknown = await call('POST', 'vehicles/resolve', { vin: '11111111111111111' });
  assert.equal(realUnknown.data.resolution.reason, 'REAL_PROVIDER_NOT_CONNECTED');
  assert.deepEqual(realUnknown.data.resolution.details, {});
});
test('fitment requires owned version while city is optional; exact fixture mapping, filters and separate store list', async () => {
  const base = { vehicleId: cars[0].id, vehicleVersion: cars[0].version, city: 'Riyadh' };
  const allCities = await call('POST', 'fitment/search', { ...base, city: '' }); assert.equal(allCities.status, 200); assert.equal(allCities.data.city, null); assert.equal(new Set(allCities.data.offers.map((o: {city:string})=>o.city)).size, 3);
  assert.equal((await call('POST', 'fitment/search', { ...base, vehicleVersion: 99 })).status, 409);
  assert.equal((await call('POST', 'fitment/search', base, stranger)).status, 404);
  const found = await call('POST', 'fitment/search', { ...base, category: 'filters', query: '04152' });
  assert.deepEqual(found.data.offers.map((o: { id: string }) => o.id), ['fixture-1']);
  assert.equal(found.data.offers[0].fitment.status, 'source_confirmed');
  assert.equal(found.data.offers[0].fitment.evidence[0].offer.offerId, 'fixture-1');
  assert.equal(found.data.offers[0].fitment.evidence[0].demo, true);
  assert.deepEqual(found.data.storesForCheck.map((s: { id: string }) => s.id), ['demo-riyadh']);
  const wrongCategory = await call('POST', 'fitment/search', { ...base, category: 'brakes' }); assert.equal(wrongCategory.data.offers.length, 0);
  const wrongCity = await call('POST', 'fitment/search', { ...base, city: 'Dammam', category: 'brakes' }); assert.equal(wrongCity.data.offers.length, 0);
  assert.equal((await evidence(cars[0], 'fixture-4')).status, 'incompatible');
  assert.equal((await evidence(cars[0], 'fixture-7')).status, 'needs_check');
  assert.equal((await call('GET', 'fitment/requests')).data.requests.length, 0, 'search must not transmit VIN to a seller');
});
test('manual corrections keep provenance and invalidate automatic configuration fitment', async () => {
  const manualOwner = await actor('buyer');
  const corrected = await add(vins[0], 'Manual correction', manualOwner, { engine: 'Different engine' });
  assert.equal(corrected.resolution.status, 'ambiguous'); assert.equal(corrected.resolution.configurationId, null);
  assert.equal(corrected.resolution.fieldSources.engine, 'manual'); assert.equal(corrected.details.engine, 'Different engine');
  const reread = await call('PATCH', `vehicles/${corrected.id}`, { expectedVersion: 1, vin: corrected.vin, sourceFields: ['engine'] }, manualOwner);
  assert.equal(reread.status, 200); assert.equal(reread.data.vehicle.resolution.status, 'resolved');
  assert.equal(reread.data.vehicle.details.engine, 'Synthetic engine A');
  const unresolved = await add(vins[5], 'Manually described', buyer, { make: 'Toyota', model: 'Unknown model' });
  assert.equal(unresolved.resolution.status, 'unsupported'); assert.equal(unresolved.resolution.configurationId, null);
});
let unknown: Vehicle; let check: FitmentRequest;
test('explicit request sends immutable VIN only to selected store, idempotency does not cross owners', async () => {
  unknown = await add('11111111111111111', 'Unresolved VIN');
  const key = randomUUID();
  const body = { vehicleId: unknown.id, vehicleVersion: unknown.version, city: 'Riyadh', organizationId: 'demo-riyadh', query: 'Oil filter', idempotencyKey: key };
  const first = await call('POST', 'fitment/requests', body); assert.equal(first.status, 200); check = first.data.request;
  assert.equal(check.vehicle!.vin, unknown.vin);
  const retry = await call('POST', 'fitment/requests', body); assert.equal(retry.status, 200); assert.equal(retry.data.replayed, true); assert.equal(retry.data.request.id, check.id);
  assert.equal((await call('POST', 'fitment/requests', { ...body, query: 'Changed' })).status, 409);
  assert.equal((await call('GET', `fitment/requests/${check.id}`, undefined, stranger)).status, 404);
  assert.equal((await call('GET', `fitment/requests/${check.id}`, undefined, otherStore)).status, 404);
  assert.equal((await call('GET', 'fitment/requests?context=seller', undefined, otherStore)).data.requests.length, 0);
  const seller = await call('GET', 'fitment/requests?context=seller', undefined, owner);
  assert.ok(seller.data.requests.some((r: FitmentRequest) => r.id === check.id));
  assert.ok(seller.data.sellerOffers.every((o: { organizationId: string; comparisonIdentity: unknown }) => o.organizationId === 'demo-riyadh' && o.comparisonIdentity));
  assert.equal((await call('POST', 'fitment/requests', { ...body, idempotencyKey: randomUUID(), city: 'Jeddah' })).status, 422);
});
test('only own store seller can confirm an exact current offer with condition, packaging and source revision', async () => {
  const reply = { expectedVersion: 1, decision: 'confirmed', offerId: 'fixture-1', message: 'Checked synthetic VIN and exact filter.' };
  assert.equal((await call('POST', `fitment/requests/${check.id}/reply`, reply, buyer)).status, 403);
  assert.equal((await call('POST', `fitment/requests/${check.id}/reply`, reply, otherStore)).status, 404);
  assert.equal((await call('POST', `fitment/requests/${check.id}/reply`, { ...reply, offerId: 'fixture-2' }, owner)).status, 422);
  assert.equal((await call('POST', `fitment/requests/${check.id}/reply`, { ...reply, offerId: 'fixture-12' }, owner)).status, 422);
  const confirmed = await call('POST', `fitment/requests/${check.id}/reply`, reply, staff); assert.equal(confirmed.status, 200);
  const entry = confirmed.data.request.history[1];
  assert.equal(entry.evidence.authorId, users[3]); assert.equal(entry.offer.sourceRevision, 1); assert.equal(entry.offer.comparisonIdentity.condition, 'new'); assert.equal(entry.offer.comparisonIdentity.packQuantity, 1);
  assert.equal((await call('POST', `fitment/requests/${check.id}/reply`, reply, owner)).status, 409);
  assert.equal((await evidence(unknown, 'fixture-1')).status, 'seller_confirmed');
  assert.equal((await evidence(unknown, 'fixture-7')).status, 'needs_check');
  const search = await call('POST', 'fitment/search', { vehicleId: unknown.id, vehicleVersion: unknown.version, city: 'Riyadh' });
  assert.deepEqual(search.data.offers.map((o: { id: string }) => o.id), ['fixture-1']);
});
test('seller approval expires when exact offer terms change and conflicts never stay green', async () => {
  const price = (await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try {
    await pool.query("UPDATE offers SET price=price+1 WHERE id='fixture-1'");
    assert.equal((await evidence(unknown, 'fixture-1')).status, 'needs_check');
  } finally { await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'", [price]); }
  const conflict = await createRequest(cars[0], { offerId: 'fixture-4' });
  const confirmed = await call('POST', `fitment/requests/${conflict.id}/reply`, { expectedVersion: 1, decision: 'confirmed', offerId: 'fixture-4', message: 'Synthetic conflicting seller answer.' }, owner);
  assert.equal(confirmed.status, 200);
  const result = await evidence(cars[0], 'fixture-4'); assert.equal(result.status, 'needs_check'); assert.equal(result.reason, 'CONFLICTING_EVIDENCE'); assert.equal(result.evidence.length, 2);
});
test('withdrawn confirmation keeps the precise offer scope of a general request', async () => {
  const request = await createRequest(cars[2], { query: 'Spark plug' });
  const reply = await call('POST', `fitment/requests/${request.id}/reply`, { expectedVersion: 1, decision: 'confirmed', offerId: 'fixture-7', message: 'Synthetic confirmation' }, owner);
  assert.equal(reply.status, 200);
  assert.equal((await evidence(cars[2], 'fixture-7')).status, 'seller_confirmed');
  const withdrawn = await call('POST', `fitment/requests/${request.id}/reply`, { expectedVersion: 2, decision: 'need_info', message: 'Need more configuration information' }, owner);
  assert.equal(withdrawn.status, 200);
  assert.equal(withdrawn.data.request.history[2].offer.offerId, 'fixture-7');
  assert.equal((await evidence(cars[2], 'fixture-7')).status, 'needs_check');
});
test('restricted sellers retain read access but cannot reply and roles are reread from session', async () => {
  try {
    await pool.query("UPDATE organizations SET restricted=true WHERE id='demo-riyadh'");
    assert.equal((await call('GET', `fitment/requests/${check.id}`, undefined, owner)).status, 200);
    assert.equal((await call('POST', `fitment/requests/${check.id}/reply`, { expectedVersion: 2, decision: 'need_info', message: 'Question' }, owner)).status, 403);
  } finally { await pool.query("UPDATE organizations SET restricted=false WHERE id='demo-riyadh'"); }
  try {
    await pool.query("UPDATE demo_users SET role='buyer',organization_id=NULL WHERE id=$1", [users[3]]);
    const revoked = await call('GET', `fitment/requests/${check.id}`, undefined, staff);
    assert.equal(revoked.status, 403);
    assert.equal(revoked.data.error.code, 'WORKSPACE_ACCESS_REVOKED');
  } finally { await pool.query("UPDATE demo_users SET role='staff',organization_id='demo-riyadh' WHERE id=$1", [users[3]]); }
});
test('correction and deletion preserve already sent VIN snapshot and invalidate future old-version fitment', async () => {
  const updated = await call('PATCH', `vehicles/${unknown.id}`, { expectedVersion: 1, vin: '22222222222222222', nickname: 'Corrected VIN' });
  assert.equal(updated.status, 200); assert.equal(updated.data.vehicle.version, 2);
  assert.equal((await call('POST', 'fitment/search', { vehicleId: unknown.id, vehicleVersion: 1, city: 'Riyadh' })).status, 409);
  assert.equal((await call('GET', `fitment/requests/${check.id}`, undefined, owner)).data.request.vehicle.vin, '11111111111111111');
  assert.equal((await call('DELETE', `vehicles/${unknown.id}`, { expectedVersion: 2 })).status, 200);
  assert.equal((await call('GET', `vehicles/${unknown.id}`)).status, 404);
  assert.equal((await call('GET', `fitment/requests/${check.id}`)).data.request.vehicle.vin, '11111111111111111');
});
test('concurrent same-owner VIN creation yields one record and one explicit existing-car response', async () => {
  const payload = { vin: '33333333333333333', nickname: 'Concurrent VIN' };
  const results = await Promise.all([call('POST', 'vehicles', payload), call('POST', 'vehicles', payload)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal(results.find(r => r.status === 409)!.data.error.code, 'VEHICLE_EXISTS');
});

test('public general search works without a garage, city or available VIN provider and never claims fitment', async () => {
  const general = await call('POST','fitment/search',{query:'04152'},'');
  assert.equal(general.status,200); assert.equal(general.data.status,'general');
  assert.equal(general.data.vehicleId,null); assert.equal(general.data.vehicleVersion,null); assert.equal(general.data.city,null); assert.equal(general.data.resolution,null);
  assert.deepEqual(general.data.offers.map((o:{id:string})=>o.id),['fixture-2','fixture-1','fixture-3']);
  for(const offer of general.data.offers){ assert.equal(offer.fitment.status,'not_checked'); assert.deepEqual(offer.fitment.evidence,[]); }
  const byCity = await call('POST','fitment/search',{query:'04152',city:'Jeddah'},'');
  assert.deepEqual(byCity.data.offers.map((o:{id:string})=>o.id),['fixture-2']);
  assert.equal((await call('POST','fitment/search',{city:'wrong'},'')).status,422);
  assert.equal((await call('POST','fitment/search',{vehicleId:'private-id',vehicleVersion:1},'')).status,401);
  assert.ok(!JSON.stringify(general.data).includes('vinOriginal'));
  assert.ok(!JSON.stringify(general.data).includes('vinLast4'));
});
test('general search ignores saved active car and provider failure; city-only context remains separate', async () => {
  const isolated = await actor('buyer'); const car = await add(vins[4],'Provider unavailable',isolated);
  assert.equal((await call('POST','vehicle-context',{vehicleId:car.id,city:'Riyadh'},isolated)).status,200);
  const scoped = await call('POST','fitment/search',{vehicleId:car.id,vehicleVersion:car.version},isolated);
  assert.equal(scoped.data.status,'unavailable'); assert.equal(scoped.data.offers.length,0);
  const general = await call('POST','fitment/search',{vehicleId:null,city:'Jeddah',query:'04152'},isolated);
  assert.equal(general.data.status,'general'); assert.equal(general.data.offers[0].id,'fixture-2');
  assert.equal((await call('POST','vehicle-context',{vehicleId:null,city:'Dammam'},isolated)).status,200);
  const garage = await call('GET','vehicles',undefined,isolated);
  assert.equal(garage.data.activeVehicleId,null); assert.equal(garage.data.city,'Dammam'); assert.equal(garage.data.vehicles.length,1);
});

test('requested VIN returns four synthetic offers from general search and a saved demo vehicle', async()=>{
 const {DEMO_SEARCH_VIN,demoVinOffers}=await import('../src/lib/demo-vin-fixtures');
 const expected=demoVinOffers.map(offer=>offer.id).sort();
 const general=await call('POST','fitment/search',{query:DEMO_SEARCH_VIN,city:''},'');
 assert.equal(general.status,200);assert.deepEqual(general.data.offers.map((offer:{id:string})=>offer.id).sort(),expected);
 assert.ok(general.data.offers.every((offer:{fitment:{status:string}})=>offer.fitment.status==='not_checked'));
 const car=await add(DEMO_SEARCH_VIN,'Explicit VIN demonstration');
 assert.equal(car.resolution.demo,true);assert.equal(car.details.make,'NurTech Demo');assert.equal(car.details.year,undefined);
 const scoped=await call('POST','fitment/search',{query:DEMO_SEARCH_VIN,vehicleId:car.id,vehicleVersion:car.version,city:''});
 assert.equal(scoped.status,200);assert.deepEqual(scoped.data.offers.map((offer:{id:string})=>offer.id).sort(),expected);
 assert.ok(scoped.data.offers.every((offer:{fitment:{evidence:{demo:boolean}[]}})=>offer.fitment.evidence.every(item=>item.demo)));
 const missing=await call('POST','fitment/search',{query:'LGWDCF192RJ619188',city:''},'');assert.equal(missing.data.offers.length,0);
});

test('selection chat keeps messages separate from decisions, enforces access and retries safely',async()=>{
 const car=await add('55555555555555555');
 const created=await call('POST','fitment/requests',{vehicleId:car.id,vehicleVersion:car.version,city:'Riyadh',organizationId:'demo-riyadh',query:'Chat test part',message:'Original message',idempotencyKey:randomUUID()});
 assert.equal(created.status,200);const id=created.data.request.id;const basePath=`fitment/requests/${id}/messages`;
 const key=randomUUID();const send={message:'Is it available?',idempotencyKey:key};
 assert.equal((await call('POST',basePath+'?context=buyer',send)).status,200);
 assert.equal((await call('POST',basePath+'?context=buyer',send)).status,200);
 assert.equal((await call('POST',basePath+'?context=buyer',{...send,message:'Changed'})).status,409);
 assert.equal((await call('POST',basePath+'?context=buyer',{message:' ',idempotencyKey:randomUUID()})).status,422);
 assert.equal((await call('GET',basePath+'?context=buyer',undefined,stranger)).status,404);
 assert.ok((await call('GET',basePath+'?context=seller',undefined,otherStore)).status>=400);
 const seller=await call('GET',basePath+'?context=seller',undefined,owner);assert.equal(seller.status,200);assert.equal(seller.data.messages.length,1);assert.equal(seller.data.request.status,'submitted');assert.equal(seller.data.request.version,1);assert.equal(seller.data.request.message,'Original message');
 assert.equal((await call('POST',basePath+'?context=seller',{message:'Yes, checking the part.',idempotencyKey:randomUUID()},owner)).status,200);
 await pool.query("UPDATE selection_messages SET id=id+CASE WHEN sender_context='buyer' THEN 9000000000000000 ELSE 10000000000000000 END WHERE request_id=$1",[id]);
 const page=await call('GET',basePath+'?context=buyer');assert.equal(page.data.messages.length,2);assert.equal(page.data.messages[1].senderContext,'seller');assert.equal(page.data.request.version,1);
 assert.equal(page.data.request.chatLatest.text,'Yes, checking the part.');
 const older=await call('GET',basePath+'?context=buyer&before='+page.data.messages[1].id);assert.equal(older.status,200);assert.equal(older.data.messages.length,1);assert.equal(older.data.messages[0].text,'Is it available?');
 assert.equal((await call('GET',basePath)).status,422);
 assert.equal((await call('POST',`fitment/requests/${id}/reply`,{expectedVersion:1,decision:'unavailable'},owner)).status,200);
 const final=await call('GET',basePath+'?context=buyer');assert.equal(final.data.request.status,'unavailable');assert.equal(final.data.messages.length,2);
});

test('selection requests persist explicit quantity, validate it and keep legacy quantity unknown',async()=>{
 const car=await add('66666666666666666');
 const payload={vehicleId:car.id,vehicleVersion:car.version,city:'Riyadh',organizationId:'demo-riyadh',query:'Quantity test',idempotencyKey:randomUUID(),requestedQuantity:2};
 const created=await call('POST','fitment/requests',payload);assert.equal(created.status,200);assert.equal(created.data.request.requestedQuantity,2);
 assert.equal((await call('GET',`fitment/requests/${created.data.request.id}?context=seller`,undefined,owner)).data.request.requestedQuantity,2);
 assert.equal((await call('POST','fitment/requests',payload)).data.replayed,true);
 assert.equal((await call('POST','fitment/requests',{...payload,requestedQuantity:3})).status,409);
 for(const requestedQuantity of [0,-1,1.5,1000,'2',null])assert.equal((await call('POST','fitment/requests',{...payload,idempotencyKey:randomUUID(),requestedQuantity})).status,422);
 const {requestedQuantity,...legacy}=payload;void requestedQuantity;const old=await call('POST','fitment/requests',{...legacy,idempotencyKey:randomUUID()});assert.equal(old.status,200);assert.equal(old.data.request.requestedQuantity,null);
});
