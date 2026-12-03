import {testDatabase, testHost} from './test-database';
import {vinFixture,confirmFixture} from './vin-fixture';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { CartItem } from '../src/lib/trading';

// Never inherit a developer/production connection, and assert the dedicated database before writes.
delete process.env.DATABASE_URL;
const database = testDatabase('nurtech_autoparts_audit_cart_test');
Object.assign(process.env, { PGDATABASE: database, PGHOST: testHost, NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
let pool: import('pg').Pool;
let api: typeof import('../src/lib/server').handleRequest;
const run = `audit-cart-${randomUUID()}`;
type Actor = { id: string; cookie: string };
const actors: Actor[] = [];
let seller: Actor;
const origin = 'http://localhost:3000';
async function actor(organization: string | null = null) {
  const id = `${run}-${actors.length}`;
  const token = randomBytes(32).toString('hex');
  const role = organization ? 'owner' : 'buyer';
  await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)', [id, 'Audit cart QA', role, organization]);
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
async function cart(who: Actor) { const result = await call(who,'GET','cart'); ok(result); return result.data.cart as {version:number;items:CartItem[]}; }
async function add(who: Actor, extra: Record<string,unknown> = {}) { return call(who,'POST','cart/items',{...await vinFixture((m,p,b)=>call(who,m,p,b)),expectedVersion:(await cart(who)).version,offerId:'fixture-1',quantity:1,...extra}); }
async function checkout(who: Actor) { return call(who,'POST','orders',{cartVersion:(await cart(who)).version,idempotencyKey:randomUUID()}); }
test('F09 quantity change and repeated add cannot accept changed offer terms', async () => {
  const who = await actor(); ok(await add(who)); const saved = await cart(who);
  const original = (await pool.query("SELECT price::text,part_number,quantity,name,item_condition,sale_unit,offer_variant FROM offers WHERE id='fixture-1'")).rows[0];
  try {
    await pool.query("UPDATE offers SET price=price+2,part_number='DIFFERENT-PACK',item_condition='new',sale_unit='piece',offer_variant='test changed pack' WHERE id='fixture-1'");
    let changes: {current:CartItem;previous:CartItem}[] = [];
    for (const command of [{method:'PATCH',path:`cart/items/${saved.items[0].lineId}`,body:{quantity:3}},{method:'POST',path:'cart/items',body:{...await vinFixture((m,p,b)=>call(who,m,p,b)),offerId:'fixture-1',quantity:1}}]) {
      const result = await call(who,command.method,command.path,{expectedVersion:saved.version,...command.body});
      assert.equal(result.status,409); assert.equal(result.data.error.code,'CART_OFFERS_CHANGED'); changes = result.data.error.details.changes;
      assert.deepEqual(changes[0].previous,saved.items[0]); assert.equal(changes[0].current.partNumber,'DIFFERENT-PACK'); assert.equal(changes[0].current.comparisonIdentity?.variant,'test changed pack');
      assert.deepEqual(await cart(who),saved);
    }
    await pool.query("UPDATE offers SET price=price+3 WHERE id='fixture-1'");
    const changedAgain = await call(who,'POST','cart/refresh',{expectedVersion:saved.version,reviewedOffers:[changes[0].current]});
    assert.equal(changedAgain.status,409); assert.equal(changedAgain.data.error.code,'CART_OFFERS_CHANGED'); assert.deepEqual(await cart(who),saved);
    const reviewed = changedAgain.data.error.details.changes[0].current;
    await confirmFixture((m,p,b)=>call(who,m,p,b),(m,p,b)=>call(seller,m,p,b),'fixture-1');
    const accepted = await call(who,'POST','cart/refresh',{expectedVersion:saved.version,reviewedOffers:[reviewed]}); ok(accepted);
    assert.equal(accepted.data.cart.items[0].quantity,1); assert.equal(accepted.data.cart.items[0].partNumber,'DIFFERENT-PACK');
    const modified = await call(who,'PATCH',`cart/items/${saved.items[0].lineId}`,{expectedVersion:accepted.data.cart.version,quantity:3}); ok(modified); assert.equal(modified.data.cart.items[0].quantity,3);
    const sent = await checkout(who); ok(sent); assert.equal(sent.data.orders[0].quote.items[0].quantity,3); assert.equal(sent.data.orders[0].quote.items[0].price,reviewed.price);
  } finally { await pool.query("UPDATE offers SET price=$1,part_number=$2,quantity=$3,name=$4,item_condition=$5,sale_unit=$6,offer_variant=$7 WHERE id='fixture-1'",[original.price,original.part_number,original.quantity,original.name,original.item_condition,original.sale_unit,original.offer_variant]); }
});
test('F04 retrying the same explicit cart add is idempotent across stale versions and concurrent responses', async () => {
  const who = await actor(); const key = randomUUID(); const expectedVersion = (await cart(who)).version;
  const body = {expectedVersion,idempotencyKey:key,offerId:'fixture-1',quantity:1};
  const results = await Promise.all([call(who,'POST','cart/items',body),call(who,'POST','cart/items',body)]);
  results.forEach(ok); assert.deepEqual(results.map(r=>r.data.replayed).sort(),[false,true]);
  assert.equal((await cart(who)).items[0].quantity,1); assert.equal((await cart(who)).version,expectedVersion+1);
  ok(await call(who,'POST','cart/items',{...body,expectedVersion:999})); assert.equal((await cart(who)).items[0].quantity,1);
  const changed = await call(who,'POST','cart/items',{...body,quantity:2}); assert.equal(changed.status,409); assert.equal(changed.data.error.code,'IDEMPOTENCY_CONFLICT');
  const another = await actor(); ok(await call(another,'POST','cart/items',{...body,expectedVersion:1})); assert.equal((await cart(another)).items[0].quantity,1);
  const first = await cart(who); ok(await call(who,'DELETE',`cart/items/${first.items[0].lineId}`,{expectedVersion:first.version}));
  const replayAfterRemove = await call(who,'POST','cart/items',body); ok(replayAfterRemove); assert.equal(replayAfterRemove.data.cart.items.length,0);
});
test('F06 keyset history reaches all 150 records without duplicates after newer inserts and denies foreign detail access', async () => {
  const who = await actor(); const outsider = await actor(); const wrongSeller = await actor('demo-jeddah');
  const orderIds: string[] = []; const requestIds: string[] = [];
  for (let i=0;i<150;i++) {
    ok(await add(who)); const order = await checkout(who); ok(order); orderIds.push(order.data.orders[0].id);
    const request = await call(who,'POST','fitment/requests',{...await vinFixture((m,p,b)=>call(who,m,p,b)),organizationId:'demo-riyadh',offerId:'fixture-1',idempotencyKey:randomUUID()}); ok(request); requestIds.push(request.data.request.id);
  }
  // Deliberately exercise ties and microseconds that JavaScript Date would otherwise truncate.
  for (const [table,ids] of [['trade_orders',orderIds],['fitment_requests',requestIds]] as const) {
    await pool.query(`UPDATE ${table} SET created_at='2020-01-01T00:00:00.123456Z' WHERE id=ANY($1::text[])`,[ids]);
    await pool.query(`UPDATE ${table} SET created_at='2020-01-01T00:00:00.123455Z' WHERE id=$1`,[ids[0]]);
  }
  async function pages(actor:Actor,path:string,key:'orders'|'requests',expected:string[],insertNew=false) {
    let cursor:string|null = null; const ids:string[]=[]; let first=true;
    do {
      const result = await call(actor,'GET',`${path}${path.includes('?')?'&':'?'}limit=17${cursor?'&cursor='+encodeURIComponent(cursor):''}`); ok(result);
      assert.ok(result.data[key].length<=17); ids.push(...result.data[key].map((row:{id:string})=>row.id)); cursor=result.data.nextCursor;
      if(first && insertNew) {
        if(key==='orders'){ok(await add(who));ok(await checkout(who));}
        else ok(await call(who,'POST','fitment/requests',{...await vinFixture((m,p,b)=>call(who,m,p,b)),organizationId:'demo-riyadh',offerId:'fixture-1',idempotencyKey:randomUUID()}));
        const foreign = await call(outsider,'GET',`${path.split('?')[0]}?limit=17&cursor=${cursor}`); assert.equal(foreign.status,422);
      }
      first=false;
    } while(cursor);
    assert.equal(new Set(ids).size,ids.length); assert.deepEqual(ids.filter(id=>expected.includes(id)).sort(),[...expected].sort());
  }
  await pages(who,'orders','orders',orderIds,true); await pages(seller,'orders?view=seller','orders',orderIds);
  await pages(who,'fitment/requests?context=buyer','requests',requestIds,true); await pages(seller,'fitment/requests?context=seller','requests',requestIds);
  for (const [path,id] of [['orders',orderIds[0]],['fitment/requests',requestIds[0]]]) {
    ok(await call(who,'GET',`${path}/${id}`)); const ownSeller = await call(seller,'GET',`${path}/${id}${path==='fitment/requests'?'?context=seller':''}`); ok(ownSeller);
    if(path==='fitment/requests') assert.ok(ownSeller.data.sellerOffers.some((offer:{id:string})=>offer.id==='fixture-1'));
    assert.equal((await call(outsider,'GET',`${path}/${id}`)).status,404); assert.equal((await call(wrongSeller,'GET',`${path}/${id}`)).status,404);
  }
  for (const path of ['orders','fitment/requests']) for (const query of ['limit=0','limit=101','limit=2.5','cursor=not_a_cursor']) assert.equal((await call(who,'GET',`${path}?${query}`)).status,422);
});
test('F04 adding after guest sign-in requires the exact reviewed live terms under lock', async () => {
  const who = await actor(); const search = await call(who,'POST','fitment/search',{query:'04152'}); ok(search);
  const reviewedOffer = search.data.offers.find((offer:{id:string})=>offer.id==='fixture-1'); const idempotencyKey=randomUUID();
  const body={expectedVersion:1,offerId:'fixture-1',quantity:1,idempotencyKey,reviewedOffer};
  const original = (await pool.query("SELECT price::text FROM offers WHERE id='fixture-1'")).rows[0].price;
  try {
    await pool.query("UPDATE offers SET price=price+1 WHERE id='fixture-1'");
    const changed = await call(who,'POST','cart/items',body); assert.equal(changed.status,409); assert.equal(changed.data.error.code,'OFFER_CHANGED');
    assert.equal((await cart(who)).items.length,0); assert.equal((await cart(who)).version,1);
    const acceptedBody={...body,reviewedOffer:{...reviewedOffer,...changed.data.error.details.current}};
    const accepted = await call(who,'POST','cart/items',acceptedBody); ok(accepted); assert.equal(accepted.data.cart.items[0].quantity,1);
    await pool.query("UPDATE offers SET price=price+1 WHERE id='fixture-1'");
    const replay = await call(who,'POST','cart/items',acceptedBody); ok(replay); assert.equal(replay.data.replayed,true); assert.equal(replay.data.cart.items[0].quantity,1); assert.equal(replay.data.cart.items[0].price,accepted.data.cart.items[0].price);
    const unrelatedKey = await call(who,'POST','cart/items',{...body,expectedVersion:accepted.data.cart.version,idempotencyKey:randomUUID()});
    assert.equal(unrelatedKey.status,409); assert.equal(unrelatedKey.data.error.code,'CART_OFFERS_CHANGED');
  } finally { await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'",[original]); }
});
