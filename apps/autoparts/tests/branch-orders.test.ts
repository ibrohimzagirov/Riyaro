import {testDatabase, testHost} from './test-database';
import {vinFixture,confirmFixture} from './vin-fixture';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {before,after,test} from 'node:test';
delete process.env.DATABASE_URL;
const database=testDatabase('nurtech_autoparts_branch_orders_test');
Object.assign(process.env,{PGDATABASE:database,PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool,api:typeof import('../src/lib/server').handleRequest;
let buyer='',owner='',branch='',orderId='',oldBranch:Record<string,unknown>;
const origin='http://localhost:3000';
const extraOrderIds:string[]=[],requestIds:string[]=[];
async function call(cookie:string,method:string,path:string,body?:unknown,branchHeader?:string){const headers=new Headers({host:'localhost:3000',origin,cookie});if(body!==undefined)headers.set('content-type','application/json');if(branchHeader)headers.set('x-nurtech-branch',branchHeader);const response=await api(new Request(origin+'/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),path.split('?')[0].split('/'));return{status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]??cookie};}
function ok(r:{status:number,data:unknown}){assert.equal(r.status,200,JSON.stringify(r.data));}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;assert.equal(db.connectionOptions.database,database);await db.setupDatabase();api=(await import('../src/lib/server')).handleRequest;buyer=(await call('','POST','session',{persona:'buyer'})).cookie;owner=(await call('','POST','session',{persona:'owner'})).cookie;await pool.query("DELETE FROM fitment_requests WHERE offer_id='fixture-branch-test'");await pool.query("DELETE FROM offers WHERE id='fixture-branch-test'");await pool.query("UPDATE organization_branches SET status='active' WHERE id='branch-demo-riyadh'");oldBranch=(await pool.query("SELECT * FROM organization_branches WHERE id='branch-demo-riyadh'")).rows[0];await pool.query("DELETE FROM cart_items WHERE buyer_id='demo-buyer'");const created=await call(owner,'POST','workspaces/branches',{name:'Second pickup fixture',city:'Jeddah',address:'Synthetic address B',pickupAvailable:true,latitude:21.5,longitude:39.2,locationConfirmed:true});ok(created);branch=created.data.branch.id;});
after(async()=>{if(!pool)return;try{await pool.query('DELETE FROM fitment_requests WHERE id=ANY($1::text[])',[requestIds]);const allOrders=[orderId,...extraOrderIds].filter(Boolean);await pool.query('DELETE FROM checkout_requests WHERE order_ids ?| $1::text[]',[allOrders]);await pool.query('DELETE FROM trade_orders WHERE id=ANY($1::text[])',[allOrders]);await pool.query("DELETE FROM cart_items WHERE buyer_id='demo-buyer'");await pool.query("DELETE FROM fitment_requests WHERE offer_id='fixture-branch-test'");await pool.query("DELETE FROM offers WHERE id='fixture-branch-test'");await pool.query("UPDATE organization_branches SET name=$1,address=$2,pickup_available=$3,status=$4,latitude=$5,longitude=$6,location_confirmed=$7,location_confirmed_at=$8 WHERE id='branch-demo-riyadh'",[oldBranch.name,oldBranch.address,oldBranch.pickup_available,oldBranch.status,oldBranch.latitude,oldBranch.longitude,oldBranch.location_confirmed,oldBranch.location_confirmed_at]);if(branch)await pool.query('DELETE FROM organization_branches WHERE id=$1',[branch]);}finally{await pool.end();}});
async function cart(){const r=await call(buyer,'GET','cart');ok(r);return r.data.cart;}
test('public offers expose a concrete branch and hide nonpickup address; warehouse addresses never enter payload',async()=>{await pool.query("UPDATE organization_branches SET address='PRIVATE BACK OFFICE',pickup_available=false WHERE id='branch-demo-riyadh'");const search=await call('','POST','fitment/search',{city:'Riyadh',query:'04152',vehicleId:null});ok(search);const offer=search.data.offers.find((x:any)=>x.id==='fixture-1');assert.equal(offer.branch.id,'branch-demo-riyadh');assert.equal(offer.branch.address,null);assert.ok(!JSON.stringify(search.data).includes('PRIVATE BACK OFFICE'));await pool.query("UPDATE organization_branches SET address='Synthetic public address A',pickup_available=true,latitude=24.7,longitude=46.7,location_confirmed=true,location_confirmed_at=now() WHERE id='branch-demo-riyadh'");});
test('cart requires fresh consent after branch address changes, and an order keeps its original address',async()=>{let c=await cart();ok(await call(buyer,'POST','cart/items',{...await vinFixture((m,p,b)=>call(buyer,m,p,b)),offerId:'fixture-1',quantity:1,expectedVersion:c.version}));c=await cart();await pool.query("UPDATE organization_branches SET address='Synthetic revised address A' WHERE id='branch-demo-riyadh'");const changed=await call(buyer,'POST','orders',{cartVersion:c.version,idempotencyKey:randomUUID()});assert.equal(changed.status,409);assert.equal(changed.data.error.code,'CART_OFFERS_CHANGED');ok(await call(buyer,'POST','cart/refresh',{expectedVersion:c.version,reviewedOffers:[changed.data.error.details.changes[0].current]}));c=await cart();const order=await call(buyer,'POST','orders',{cartVersion:c.version,idempotencyKey:randomUUID()});ok(order);orderId=order.data.orders[0].id;assert.equal(order.data.orders[0].branch.address,'Synthetic revised address A');await pool.query("UPDATE organization_branches SET address='Synthetic future address A' WHERE id='branch-demo-riyadh'");const history=await call(buyer,'GET','orders/'+orderId);ok(history);assert.equal(history.data.order.branch.address,'Synthetic revised address A');});
test('orders and fitment direct IDs are confined to selected branch; all-network reads do not enable writes',async()=>{ok(await call(owner,'POST','workspaces/branch-context',{branchId:branch}));let denied=await call(owner,'GET','orders/'+orderId);assert.equal(denied.status,404);const list=await call(owner,'GET','orders?view=seller');ok(list);assert.ok(!list.data.orders.some((o:any)=>o.id===orderId));const stale=await call(owner,'POST','orders/'+orderId+'/confirm',{expectedVersion:1},'branch-demo-riyadh');assert.equal(stale.status,409);assert.equal(stale.data.error.code,'BRANCH_CHANGED');ok(await call(owner,'POST','workspaces/branch-context',{branchId:null}));ok(await call(owner,'GET','orders/'+orderId));denied=await call(owner,'POST','orders/'+orderId+'/confirm',{expectedVersion:1});assert.equal(denied.data.error.code,'BRANCH_REQUIRED');ok(await call(owner,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));ok(await call(owner,'POST','orders/'+orderId+'/confirm',{expectedVersion:1,fitmentConfirmed:true}));});
test('closing branch stops new carts and requests while existing order history remains readable',async()=>{await pool.query("UPDATE organization_branches SET status='closing' WHERE id='branch-demo-riyadh'");const search=await call('','POST','fitment/search',{city:'Riyadh',query:'04152',vehicleId:null});ok(search);assert.ok(!search.data.offers.some((x:any)=>x.id==='fixture-1'));const unavailable=await call(buyer,'POST','cart/items',{...await vinFixture((m,p,b)=>call(buyer,m,p,b)),offerId:'fixture-1',quantity:1,expectedVersion:(await cart()).version});assert.equal(unavailable.status,409);const request=await call(buyer,'POST','fitment/requests',{...await vinFixture((m,p,b)=>call(buyer,m,p,b)),organizationId:'demo-riyadh',branchId:'branch-demo-riyadh',query:'filter',idempotencyKey:randomUUID()});assert.equal(request.status,409);ok(await call(buyer,'GET','orders/'+orderId));});


test('a hidden organization cannot be purchased through a known public fixture ID',async()=>{
 const original=(await pool.query("SELECT public_listing FROM organizations WHERE id='demo-riyadh'")).rows[0].public_listing;
 const status=(await pool.query("SELECT status FROM organization_branches WHERE id='branch-demo-riyadh'")).rows[0].status;
 try{
  await pool.query("UPDATE organization_branches SET status='active' WHERE id='branch-demo-riyadh'");
  await pool.query("UPDATE organizations SET public_listing=false WHERE id='demo-riyadh'");
  const before=await cart();const rejected=await call(buyer,'POST','cart/items',{...await vinFixture((m,p,b)=>call(buyer,m,p,b)),offerId:'fixture-1',quantity:1,expectedVersion:before.version});
  assert.equal(rejected.status,409);assert.equal(rejected.data.error.code,'OFFER_UNAVAILABLE');
  const after=await cart();assert.equal(after.version,before.version);assert.deepEqual(after.items,before.items);
 }finally{
  await pool.query("UPDATE organizations SET public_listing=$1 WHERE id='demo-riyadh'",[original]);
  await pool.query("UPDATE organization_branches SET status=$1 WHERE id='branch-demo-riyadh'",[status]);
 }
});

test('a request opened while active can be confirmed and converted during closing, while new requests are rejected',async()=>{
 const status=(await pool.query("SELECT status FROM organization_branches WHERE id='branch-demo-riyadh'")).rows[0].status;
 try{
  await pool.query("UPDATE organization_branches SET status='active' WHERE id='branch-demo-riyadh'");
  ok(await call(owner,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));
  const input={...await vinFixture((m,p,b)=>call(buyer,m,p,b)),organizationId:'demo-riyadh',branchId:'branch-demo-riyadh',city:'Riyadh',query:'Synthetic existing filter request',idempotencyKey:randomUUID()};
  const created=await call(buyer,'POST','fitment/requests',input);ok(created);requestIds.push(created.data.request.id);
  await pool.query("UPDATE organization_branches SET status='closing' WHERE id='branch-demo-riyadh'");
  const fresh=await call(buyer,'POST','fitment/requests',{...input,idempotencyKey:randomUUID()});assert.equal(fresh.status,409);assert.equal(fresh.data.error.code,'STORE_UNAVAILABLE');
  const confirmed=await call(owner,'POST',`fitment/requests/${created.data.request.id}/reply`,{expectedVersion:created.data.request.version,decision:'confirmed',offerId:'fixture-1',message:'Synthetic confirmation for the existing request'});ok(confirmed);
  const accepted=await call(buyer,'POST',`fitment/requests/${created.data.request.id}/accept`,{expectedVersion:confirmed.data.request.version,idempotencyKey:randomUUID(),quantity:1});ok(accepted);extraOrderIds.push(accepted.data.order.id);
  assert.equal(accepted.data.order.branchId,'branch-demo-riyadh');assert.equal(accepted.data.order.sourceRequestId,created.data.request.id);assert.equal(accepted.data.order.status,'submitted');assert.equal(accepted.data.order.reserved,false);assert.equal(accepted.data.order.paid,false);
  assert.equal(accepted.data.request.linkedOrderId,accepted.data.order.id);
 }finally{await pool.query("UPDATE organization_branches SET status=$1 WHERE id='branch-demo-riyadh'",[status]);}
});

test('checkout splits one organization across two branches and keeps each original pickup address',async()=>{
 const original=(await pool.query("SELECT status,address,pickup_available FROM organization_branches WHERE id='branch-demo-riyadh'")).rows[0];
 const other=(await pool.query('SELECT address,pickup_available FROM organization_branches WHERE id=$1',[branch])).rows[0];
 try{
  await pool.query("UPDATE organization_branches SET status='active',address='Synthetic checkout address A',pickup_available=true WHERE id='branch-demo-riyadh'");
  await pool.query("UPDATE organization_branches SET address='Synthetic checkout address B',pickup_available=true WHERE id=$1",[branch]);
  await pool.query("INSERT INTO offers SELECT (jsonb_populate_record(NULL::offers,to_jsonb(f)||jsonb_build_object('id','fixture-branch-test','external_offer_id','fixture-branch-test','branch_id',$1::text,'item_condition','new','sale_unit','piece','offer_variant','test branch'))).* FROM offers f WHERE id='fixture-1'",[branch]);
  ok(await call(owner,'POST','workspaces/branch-context',{branchId:branch}));
  const fixture=await confirmFixture((m,p,b)=>call(buyer,m,p,b),(m,p,b)=>call(owner,m,p,b),'fixture-branch-test');
  const reqs=(await pool.query("SELECT id FROM fitment_requests WHERE offer_id='fixture-branch-test'")).rows;requestIds.push(...reqs.map(r=>r.id));
  for(const offerId of ['fixture-1','fixture-branch-test'])ok(await call(buyer,'POST','cart/items',{...fixture,offerId,quantity:1,expectedVersion:(await cart()).version}));
  const submitted=await call(buyer,'POST','orders',{cartVersion:(await cart()).version,idempotencyKey:randomUUID()});ok(submitted);
  extraOrderIds.push(...submitted.data.orders.map((order:{id:string})=>order.id));assert.equal(submitted.data.orders.length,2);
  assert.ok(submitted.data.orders.every((order:{organizationId:string})=>order.organizationId==='demo-riyadh'));
  assert.deepEqual(new Set(submitted.data.orders.map((order:{branchId:string})=>order.branchId)),new Set(['branch-demo-riyadh',branch]));
  await pool.query("UPDATE organization_branches SET address='Synthetic address changed later' WHERE id=ANY($1::text[])",[['branch-demo-riyadh',branch]]);
  for(const order of submitted.data.orders){
   const history=await call(buyer,'GET','orders/'+order.id);ok(history);const expected=order.branchId===branch?'Synthetic checkout address B':'Synthetic checkout address A';
   assert.equal(history.data.order.branch.address,expected);assert.equal(history.data.order.quote.items.length,1);assert.equal(history.data.order.quote.items[0].branch.address,expected);
  }
 }finally{
  await pool.query("UPDATE organization_branches SET status=$1,address=$2,pickup_available=$3 WHERE id='branch-demo-riyadh'",[original.status,original.address,original.pickup_available]);
  await pool.query('UPDATE organization_branches SET address=$1,pickup_available=$2 WHERE id=$3',[other.address,other.pickup_available,branch]);
 }
});
