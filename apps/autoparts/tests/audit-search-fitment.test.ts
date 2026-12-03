import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { Vehicle } from '../src/lib/vehicle-types';

// Never inherit a developer/production connection, and assert the dedicated database before writes.
delete process.env.DATABASE_URL;
const database = testDatabase('nurtech_autoparts_audit_fitment_test');
Object.assign(process.env, { PGDATABASE: database, PGHOST: testHost, NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
let pool: import('pg').Pool;
let api: typeof import('../src/lib/server').handleRequest;
const run = `audit-fitment-${randomUUID()}`;
type Actor = { id: string; cookie: string };
const actors: Actor[] = [];
let seller: Actor;
const origin = 'http://localhost:3000';
async function actor(organization: string | null = null) {
  const id = `${run}-${actors.length}`;
  const token = randomBytes(32).toString('hex');
  const role = organization ? 'owner' : 'buyer';
  await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)', [id, 'Audit fitment QA', role, organization]);
  const membership = organization ? `membership-${id}` : null;
  if (membership) await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,$3,'store','owner',$4,true)", [membership,id,organization,['organization.manage','team.manage','seller.orders','seller.inventory','seller.messages','seller.connector']]);
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)", [createHash('sha256').update(token).digest('hex'),id,membership ?? 'personal']);
  const value = {id,cookie:`nurtech_local_session=${token}`}; actors.push(value); return value;
}
async function call(who: Actor, method: string, path: string, body?: unknown) {
  const headers = new Headers({host:'localhost:3000',origin,cookie:who.cookie});
  if (body !== undefined) headers.set('content-type','application/json');
  const response = await api(new Request(`${origin}/api/${path}`, {method,headers,body:body === undefined ? undefined : JSON.stringify(body)}),path.split('?')[0].split('/'));
  return {status:response.status,data:await response.json()};
}
function ok(result: {status:number;data:unknown}) { assert.equal(result.status,200,JSON.stringify(result.data)); }
async function vehicle(who: Actor, vin = '44444444444444444') {
  const response = await call(who,'POST','vehicles',{vin,nickname:'Audit vehicle'}); ok(response); return response.data.vehicle as Vehicle;
}
async function approve(who: Actor, car: Vehicle) {
  const created = await call(who,'POST','fitment/requests',{vehicleId:car.id,vehicleVersion:car.version,organizationId:'demo-riyadh',offerId:'fixture-1',idempotencyKey:randomUUID()}); ok(created);
  const id = created.data.request.id as string;
  ok(await call(seller,'POST',`fitment/requests/${id}/reply`,{expectedVersion:1,decision:'confirmed',offerId:'fixture-1',message:'Checked exact synthetic offer and vehicle.'}));
  return id;
}
async function accept(who: Actor, id: string) { return call(who,'POST',`fitment/requests/${id}/accept`,{expectedVersion:2,idempotencyKey:randomUUID(),quantity:1}); }
before(async () => {
  const db = await import('../src/lib/db'); pool = db.pool;
  assert.equal(db.connectionOptions.database,database); assert.equal(db.connectionOptions.host,testHost);
  await db.setupDatabase(); assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,database);
  api = (await import('../src/lib/server')).handleRequest; seller = await actor('demo-riyadh');
});
after(async () => {
  if (!pool) return;
  const ids = actors.map(a=>a.id);
  try {
    assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,database);
    for (const [table,column] of [['checkout_requests','buyer_id'],['trade_orders','buyer_id'],['carts','buyer_id'],['fitment_requests','buyer_id'],['vehicle_contexts','owner_id'],['vehicles','owner_id'],['sessions','user_id'],['organization_memberships','user_id'],['demo_users','id']]) await pool.query(`DELETE FROM ${table} WHERE ${column}=ANY($1::text[])`,[ids]);
  } finally { await pool.end(); }
});
test('F03 expired converted confirmation does not block a fresh exact confirmation and preserves the old order', async () => {
  const who = await actor(); const car = await vehicle(who); const oldId = await approve(who,car);
  const old = await accept(who,oldId); ok(old); const order = old.data.order;
  await pool.query("UPDATE fitment_request_events SET valid_until=now()-interval '1 second' WHERE request_id=$1 AND decision='confirmed'",[oldId]);
  const noLive = await call(who,'POST','fitment/search',{vehicleId:car.id,vehicleVersion:car.version,query:'04152'}); ok(noLive);
  assert.ok(!noLive.data.offers.some((o:{id:string})=>o.id==='fixture-1'),'expired converted approval must not remain positive');
  const freshId = await approve(who,car); const fresh = await accept(who,freshId); ok(fresh);
  assert.notEqual(fresh.data.order.id,order.id);
  const saved = await call(who,'GET',`orders/${order.id}`); ok(saved); assert.deepEqual(saved.data.order.quote,order.quote);
});
test('F01 general and vehicle search normalize Arabic/Persian digits and article spacing without changing stored article', async () => {
  const who = await actor(); const car = await vehicle(who,'ZZZ00000000000001');
  for (const context of [{},{vehicleId:car.id,vehicleVersion:car.version}]) {
    const latin = await call(who,'POST','fitment/search',{...context,query:'04152-YZZA6'}); ok(latin);
    assert.ok(latin.data.offers.length>0);
    for (const query of ['٠٤١٥٢-YZZA٦','۰۴۱۵۲-YZZA۶','04152 yzza6','04152YZZA6','04152‑YZZA6']) {
      const found = await call(who,'POST','fitment/search',{...context,query}); ok(found);
      assert.deepEqual(found.data.offers.map((o:{id:string})=>o.id),latin.data.offers.map((o:{id:string})=>o.id),query);
      assert.ok(found.data.offers.every((o:{partNumber:string})=>o.partNumber==='04152-YZZA6'));
    }
  }
  const leadingZero = await call(who,'POST','fitment/search',{query:'٠٠١٢٣٤AB'}); ok(leadingZero); assert.equal(leadingZero.data.offers[0].partNumber,'001234-AB');
  const noTextMerge = await call(who,'POST','fitment/search',{query:'engineoil'}); ok(noTextMerge); assert.equal(noTextMerge.data.offers.length,0);
});
test('F03 valid converted approvals remain usable, stale converted bindings do not poison fresh approvals', async () => {
  const who = await actor(); const car = await vehicle(who); const converted = await approve(who,car); ok(await accept(who,converted));
  const search = async () => { const result = await call(who,'POST','fitment/search',{vehicleId:car.id,vehicleVersion:car.version,query:'04152'}); ok(result); return result.data; };
  assert.equal((await search()).offers.find((o:{id:string})=>o.id==='fixture-1').fitment.status,'seller_confirmed');
  const price = (await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try {
    await pool.query("UPDATE offers SET price=price+1 WHERE id='fixture-1'");
    assert.ok(!(await search()).offers.some((o:{id:string})=>o.id==='fixture-1'));
    const fresh = await approve(who,car); ok(await accept(who,fresh));
  } finally { await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'",[price]); }
});
test('F03 unconverted withdrawal and source conflict still require rechecking', async () => {
  const who = await actor(); const car = await vehicle(who); const pending = await approve(who,car);
  ok(await call(seller,'POST',`fitment/requests/${pending}/reply`,{expectedVersion:2,decision:'need_info',message:'Need another check.'}));
  const fresh = await approve(who,car); const blocked = await accept(who,fresh);
  assert.equal(blocked.status,409); assert.equal(blocked.data.error.code,'FITMENT_CONFIRMATION_REQUIRED');
  const other = await actor(); const incompatible = await vehicle(other,'ZZZ00000000000002');
  const conflicting = await approve(other,incompatible); const conflict = await accept(other,conflicting);
  assert.equal(conflict.status,409); assert.equal(conflict.data.error.code,'FITMENT_CONFIRMATION_REQUIRED');
});
test('F10 explicit unknown persists on partial updates and source restoration restores provenance', async () => {
  const who = await actor(); let car = await vehicle(who,'ZZZ00000000000001'); const source = car;
  async function patch(body: Record<string,unknown>) {
    const result = await call(who,'PATCH',`vehicles/${car.id}`,{expectedVersion:car.version,...body}); ok(result); car = result.data.vehicle; return car;
  }
  await patch({manualDetails:{engine:'Manual engine',body:'Manual body'}});
  assert.equal(car.resolution.status,'ambiguous'); assert.equal(car.resolution.configurationId,null);
  await patch({vin:car.vin,nickname:'Same VIN partial edit'});
  assert.equal(car.details.engine,'Manual engine'); assert.equal(car.details.body,'Manual body');
  await patch({manualDetails:{engine:null}});
  assert.equal(car.details.engine,undefined); assert.equal(car.resolution.fieldSources.engine,'manual_unknown'); assert.equal(car.details.body,'Manual body');
  await patch({nickname:'Unknown persists'}); assert.equal(car.details.engine,undefined); assert.equal(car.resolution.fieldSources.engine,'manual_unknown');
  await patch({sourceFields:['engine']});
  assert.equal(car.details.engine,source.details.engine); assert.equal(car.resolution.fieldSources.engine,'demo_source'); assert.equal(car.details.body,'Manual body'); assert.equal(car.resolution.status,'ambiguous');
  await patch({sourceFields:['body']}); assert.deepEqual(car.details,source.details); assert.equal(car.resolution.status,'resolved'); assert.equal(car.resolution.configurationId,source.resolution.configurationId);
  await patch({manualDetails:{year:null}}); assert.equal(car.details.year,undefined); assert.equal(car.resolution.fieldSources.year,'manual_unknown'); assert.equal(car.resolution.status,'ambiguous');
  const search = await call(who,'POST','fitment/search',{vehicleId:car.id,vehicleVersion:car.version,query:'04152'}); ok(search); assert.equal(search.data.offers.length,0);
  for (const body of [{manualDetails:{engine:''}},{sourceFields:['not_a_field']},{manualDetails:{year:'2024'}},{manualDetails:{engine:null},sourceFields:['engine']}]) {
    const rejected = await call(who,'PATCH',`vehicles/${car.id}`,{expectedVersion:car.version,...body}); assert.equal(rejected.status,422);
    const saved = await call(who,'GET',`vehicles/${car.id}`); ok(saved); assert.deepEqual(saved.data.vehicle,car);
  }
  const outsider = await actor(); assert.equal((await call(outsider,'PATCH',`vehicles/${car.id}`,{expectedVersion:car.version,sourceFields:['year']})).status,404);
});
