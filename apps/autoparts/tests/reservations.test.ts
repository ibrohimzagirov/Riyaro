import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { Vehicle } from '../src/lib/vehicle-types';

// Never inherit a developer/production connection, and assert the dedicated database before writes.
delete process.env.DATABASE_URL;
const database = 'nurtech_autoparts_reservation_test';
Object.assign(process.env, { PGDATABASE: database, PGHOST: '/tmp', NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
let pool: import('pg').Pool;
let api: typeof import('../src/lib/server').handleRequest;
const run = `reservation-${randomUUID()}`;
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
  assert.equal(db.connectionOptions.database,database); assert.equal(db.connectionOptions.host,'/tmp');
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

async function request(who:Actor,quantity:number|null=1,offerId:string|null='fixture-1',car?:Vehicle){
 const result=await call(who,'POST','fitment/requests',{organizationId:'demo-riyadh',...(car?{vehicleId:car.id,vehicleVersion:car.version}:{}),...(offerId?{offerId}:{}),city:'Riyadh',query:'Test stock reservation',...(quantity===null?{}:{requestedQuantity:quantity}),idempotencyKey:randomUUID()});ok(result);return result.data.request;
}
async function reserve(id:string,version=1,key=randomUUID(),who=seller,offerId?:string){return call(who,'POST',`fitment/requests/${id}/reserve`,{expectedVersion:version,idempotencyKey:key,...(offerId?{offerId}:{})});}
async function stock(){const result=await call(seller,'GET','seller/inventory');ok(result);return result.data.offers.find((o:{id:string})=>o.id==='fixture-1').quantity;}
test('reservation holds stock, is idempotent, has a Saudi day boundary and does not assert VIN fitment',async()=>{
 const who=await actor();const car=await vehicle(who);const row=await request(who,2,'fixture-1',car);const before=await stock();const key=randomUUID();
 const saved=await reserve(row.id,1,key);ok(saved);const hold=saved.data.request.reservation;
 assert.equal(hold.status,'active');assert.equal(hold.quantity,2);assert.equal(new Date(hold.expiresAt).getUTCHours(),21);assert.equal(new Date(hold.expiresAt).getUTCMinutes(),0);
 assert.equal(await stock(),before-2);assert.equal(saved.data.request.history.at(-1).evidence,null);
 const replay=await reserve(row.id,1,key);ok(replay);assert.equal(replay.data.replayed,true);assert.equal(replay.data.request.version,2);assert.equal(await stock(),before-2);
 const accepted=await call(who,'POST',`fitment/requests/${row.id}/accept`,{expectedVersion:2,quantity:1,idempotencyKey:randomUUID()});assert.equal(accepted.status,409);
 const dashboard=await call(seller,'GET','seller/dashboard');ok(dashboard);assert.equal(dashboard.data.queue.find((x:{id:string})=>x.id===row.id).reservation.status,'active');
 await pool.query("UPDATE selection_reservations SET expires_at=now()-interval '1 second' WHERE request_id=$1",[row.id]);
 assert.equal(await stock(),before);const expired=await call(seller,'GET',`fitment/requests/${row.id}?context=seller`);ok(expired);assert.equal(expired.data.request.reservation.status,'expired');
 ok(await reserve(row.id,2));assert.equal(await stock(),before-2);
 ok(await call(seller,'POST',`fitment/requests/${row.id}/reply`,{expectedVersion:3,decision:'unavailable'}));assert.equal(await stock(),before);
});
test('concurrent reservations cannot promise more pieces than are available',async()=>{
 const who=await actor();const before=await stock();assert.ok(before>0);const a=await request(who,before);const b=await request(who,before);
 const result=await Promise.all([reserve(a.id),reserve(b.id)]);assert.deepEqual(result.map(r=>r.status).sort(),[200,409]);assert.equal(await stock(),0);const search=await call(who,'POST','fitment/search',{query:'04152',stockOnly:true});ok(search);assert.ok(!search.data.offers.some((o:{id:string})=>o.id==='fixture-1'));
 const winner=result.find(r=>r.status===200)!.data.request;ok(await call(seller,'POST',`fitment/requests/${winner.id}/reply`,{expectedVersion:winner.version,decision:'unavailable'}));assert.equal(await stock(),before);
});
test('reservation rejects buyers, other stores, missing quantities and wrong exact product',async()=>{
 const who=await actor();const row=await request(who);assert.equal((await reserve(row.id,1,randomUUID(),who)).status,404);
 const other=await actor('demo-jeddah');assert.equal((await reserve(row.id,1,randomUUID(),other)).status,404);
 assert.equal((await reserve(row.id,1,randomUUID(),seller,'fixture-2')).status,422);
 const unknown=await request(who,null);assert.equal((await reserve(unknown.id)).status,409);
 const general=await request(who,1,null);assert.equal((await reserve(general.id)).status,409);
 const selected=await reserve(general.id,1,randomUUID(),seller,'fixture-1');ok(selected);
 ok(await call(seller,'POST',`fitment/requests/${general.id}/reply`,{expectedVersion:2,decision:'unavailable'}));
});
