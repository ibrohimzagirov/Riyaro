import {testDatabase, testHost} from './test-database';
import {vinFixture,confirmFixture} from './vin-fixture';
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import type {CartItem} from '../src/lib/trading';
delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_price_trade_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool;let api:typeof import('../src/lib/server').handleRequest;
const run='price-trade-'+randomUUID();type Actor={id:string;cookie:string};const actors:Actor[]=[];const offers:string[]=[];let seller:Actor;
async function actor(owner=false){const id=run+'-'+actors.length,token=randomBytes(32).toString('hex'),membership=owner?'membership-'+id:null;
 await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)',[id,'Price trade QA',owner?'owner':'buyer',owner?'demo-riyadh':null]);
 if(membership)await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,'demo-riyadh','store','owner',$3,true)",[membership,id,['organization.manage','price.edit','seller.orders']]);
 await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)",[createHash('sha256').update(token).digest('hex'),id,membership??'personal']);const result={id,cookie:'nurtech_local_session='+token};actors.push(result);return result;}
async function call(who:Actor,method:string,path:string,body?:unknown){const headers=new Headers({host:'localhost:3000',origin:'http://localhost:3000',cookie:who.cookie});if(body!==undefined)headers.set('content-type','application/json');const response=await api(new Request('http://localhost:3000/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),path.split('/'));return{status:response.status,data:await response.json()};}
const ok=(result:{status:number;data:unknown})=>assert.equal(result.status,200,JSON.stringify(result.data));
async function cart(who:Actor){const result=await call(who,'GET','cart');ok(result);return result.data.cart as {version:number;total:string;items:CartItem[]};}
async function insert(price:string|null='90.00',pack=2,minimum=1){const id=run+'-offer-'+offers.length;offers.push(id);await pool.query(`INSERT INTO offers(id,organization_id,connector_id,warehouse_id,external_offer_id,part_number,brand,name,category,price,vat_included,quantity,stock_status,source_updated_at,checked_at,is_fixture,published,sale_pack_quantity,minimum_sale_packs,part_kind,item_condition,sale_unit,offer_variant) VALUES($1,'demo-riyadh','connector-demo-riyadh','main',$1,'QA-PACK','QA',$2,'filters',$3,true,99,'in_stock',now(),now(),true,true,$4,$5,'analog','new','piece','qa')`,[id,{en:'QA pack',ru:'Учебная упаковка',ar:'عبوة تجريبية'},price,pack,minimum]);return id;}
async function add(who:Actor,offerId:string,amount=1,extra:Record<string,unknown>={}){if(offerId!=='fixture-1'&&(await pool.query('SELECT price FROM offers WHERE id=$1',[offerId])).rows[0]?.price>0)await confirmFixture((m,p,b)=>call(who,m,p,b),(m,p,b)=>call(seller,m,p,b),offerId);return call(who,'POST','cart/items',{...await vinFixture((m,p,b)=>call(who,m,p,b)),expectedVersion:(await cart(who)).version,offerId,quantity:amount,...extra});}
async function checkout(who:Actor){return call(who,'POST','orders',{cartVersion:(await cart(who)).version,idempotencyKey:randomUUID()});}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;await db.setupDatabase();assert.equal((await pool.query('SELECT current_database() name')).rows[0].name,testDatabase('nurtech_autoparts_price_trade_test'));api=(await import('../src/lib/server')).handleRequest;seller=await actor(true);});
after(async()=>{if(!pool)return;try{const ids=actors.map(a=>a.id);for(const [table,column] of [['checkout_requests','buyer_id'],['trade_orders','buyer_id'],['carts','buyer_id'],['fitment_requests','buyer_id'],['vehicle_contexts','owner_id'],['vehicles','owner_id'],['sessions','user_id'],['organization_memberships','user_id'],['demo_users','id']])await pool.query(`DELETE FROM ${table} WHERE ${column}=ANY($1::text[])`,[ids]);await pool.query('DELETE FROM offers WHERE id=ANY($1::text[])',[offers]);}finally{await pool.end();}});

test('search purchase volume reaches cart and immutable order with the same exact pack total',async()=>{
 const who=await actor(),id=await insert();const search=await call(who,'POST','fitment/search',{offerId:id,requestedQuantity:2});ok(search);const selected=search.data.offers[0];
 assert.equal(selected.purchaseTerms.totalPrice,'90.00');const added=await add(who,id,selected.purchaseTerms.salePacks,{reviewedOffer:selected,idempotencyKey:randomUUID()});ok(added);
 assert.equal(added.data.cart.total,'90.00');assert.equal(added.data.cart.items[0].quantity,1);assert.equal(added.data.cart.items[0].salePackQuantity,2);assert.equal(added.data.cart.items[0].comparisonIdentity.packQuantity,2);
 const submitted=await checkout(who);ok(submitted);const order=submitted.data.orders[0];assert.equal(order.quote.total,'90.00');
 await pool.query('UPDATE offers SET sale_pack_quantity=3,price=100 WHERE id=$1',[id]);const history=await call(who,'GET','orders/'+order.id);ok(history);assert.equal(history.data.order.quote.items[0].salePackQuantity,2);assert.equal(history.data.order.quote.total,'90.00');
});
test('price on request and zero price cannot be purchased or become a zero order',async()=>{
 const who=await actor();for(const price of [null,'0.00']){const id=await insert(price),result=await add(who,id);assert.equal(result.data.error.code,price===null?'PRICE_ON_REQUEST':'INVALID_PRICE');assert.equal((await cart(who)).items.length,0);}
 const id=await insert();ok(await add(who,id));await pool.query('UPDATE offers SET price=NULL WHERE id=$1',[id]);assert.equal((await checkout(who)).data.error.code,'PRICE_ON_REQUEST');assert.equal((await cart(who)).total,'90.00');
 assert.equal((await pool.query('SELECT count(*)::int n FROM trade_orders WHERE buyer_id=$1',[who.id])).rows[0].n,0);
});
test('minimum sale packs apply to cart creation, editing, refresh and checkout per line',async()=>{
 const who=await actor(),id=await insert('49.50',2,2);assert.equal((await add(who,id,1)).data.error.code,'MINIMUM_PURCHASE_REQUIRED');ok(await add(who,id,2));let saved=await cart(who);assert.equal(saved.total,'99.00');
 assert.equal((await call(who,'PATCH','cart/items/'+saved.items[0].lineId,{expectedVersion:saved.version,quantity:1})).data.error.code,'MINIMUM_PURCHASE_REQUIRED');
 // A pre-existing insufficient snapshot must also be rejected when refreshed or submitted.
 await pool.query("UPDATE cart_items SET snapshot=jsonb_set(snapshot,'{quantity}','1') WHERE buyer_id=$1",[who.id]);saved=await cart(who);
 assert.equal((await call(who,'POST','cart/refresh',{expectedVersion:saved.version})).data.error.code,'MINIMUM_PURCHASE_REQUIRED');assert.equal((await checkout(who)).data.error.code,'MINIMUM_PURCHASE_REQUIRED');
});
test('pack, minimum and kind changes require renewed approval before guest add or existing-cart checkout',async()=>{
 for(const field of ['sale_pack_quantity','minimum_sale_packs','part_kind']){const who=await actor(),id=await insert('10.00',1,1);const selected=(await call(who,'POST','fitment/search',{offerId:id})).data.offers[0];ok(await add(who,id,2));
  await pool.query(`UPDATE offers SET ${field}=$1 WHERE id=$2`,[field==='part_kind'?'original':2,id]);
  assert.equal((await checkout(who)).data.error.code,'FITMENT_CONFIRMATION_REQUIRED');const guest=await actor();assert.equal((await add(guest,id,2,{reviewedOffer:selected})).data.error.code,'OFFER_CHANGED');
 }
});
test('legacy one-piece cart snapshots still match default terms and can be submitted',async()=>{
 const who=await actor();ok(await add(who,'fixture-1'));await pool.query("UPDATE cart_items SET snapshot=snapshot-'salePackQuantity'-'minimumSalePacks'-'partKind'-'itemCondition'-'saleUnit'-'offerVariant' WHERE buyer_id=$1",[who.id]);ok(await checkout(who));
});
test('guest retry is idempotent for the exact selected pack count after lost response',async()=>{
 const who=await actor(),id=await insert('49.50',2,1);const selected=(await call(who,'POST','fitment/search',{offerId:id,requestedQuantity:3})).data.offers[0];
 const body={offerId:id,quantity:selected.purchaseTerms.salePacks,reviewedOffer:selected,expectedVersion:(await cart(who)).version,idempotencyKey:randomUUID()};
 const added=await call(who,'POST','cart/items',body);ok(added);const retry=await call(who,'POST','cart/items',body);ok(retry);assert.equal(retry.data.replayed,true);assert.equal(retry.data.cart.items[0].quantity,2);assert.equal(retry.data.cart.total,'99.00');
 assert.equal((await call(who,'POST','cart/items',{...body,quantity:3})).data.error.code,'IDEMPOTENCY_CONFLICT');
});
test('seller quote retains packaging and rejects a positive line smaller than its agreed minimum',async()=>{
 const who=await actor(),id=await insert('49.50',2,2);ok(await add(who,id,2));const submitted=await checkout(who);ok(submitted);const order=submitted.data.orders[0];
 const invalid=await call(seller,'POST','orders/'+order.id+'/quote',{expectedVersion:1,fitmentConfirmed:true,items:[{offerId:id,quantity:1,price:'49.00'}]});assert.equal(invalid.data.error.code,'MINIMUM_PURCHASE_REQUIRED');
 const quoted=await call(seller,'POST','orders/'+order.id+'/quote',{expectedVersion:1,fitmentConfirmed:true,items:[{offerId:id,quantity:3,price:'49.50'}]});ok(quoted);assert.equal(quoted.data.order.quote.total,'148.50');assert.equal(quoted.data.order.quote.items[0].salePackQuantity,2);assert.equal(quoted.data.order.quote.items[0].minimumSalePacks,2);
});
