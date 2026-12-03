import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {before,after,test} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_product_record_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool,handle:typeof import('../src/lib/server').handleRequest;
const org='demo-riyadh',branch='branch-demo-riyadh',offerId='record-'+randomUUID(),warehouseId='warehouse-'+randomUUID(),otherWarehouse='warehouse-'+randomUUID(),locationId=randomUUID(),otherLocation=randomUUID();
const actors:string[]=[];let owner='',staff='',foreign='',buyer='';
async function call(cookie:string,method:string,path:string,body?:unknown){const headers=new Headers({host:'localhost:3000',origin:'http://localhost:3000',cookie});if(body!==undefined)headers.set('content-type','application/json');const response=await handle(new Request('http://localhost:3000/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),path.split('/'));return{status:response.status,data:await response.json()};}
function ok(r:{status:number;data:any}){assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
async function actor(role:string,organization:string|null,permissions:string[]){const id=randomUUID(),raw=randomBytes(32).toString('hex'),hash=createHash('sha256').update(raw).digest('hex');actors.push(id);await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)',[id,'Synthetic product record tester',role,organization]);if(organization)await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$1,$2,'store',$3,$4,true)",[id,organization,role,permissions]);await pool.query("INSERT INTO sessions(token_hash,user_id,workspace_key,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[hash,id,organization?id:'personal']);if(organization)await pool.query('INSERT INTO session_branch_contexts(session_hash,workspace_key,organization_id,branch_id) VALUES($1,$2,$3,$4)',[hash,id,organization,'branch-'+organization]);return'nurtech_local_session='+raw;}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;assert.equal(db.connectionOptions.database,testDatabase('nurtech_autoparts_product_record_test'));await db.setupDatabase();handle=(await import('../src/lib/server')).handleRequest;
 await pool.query("INSERT INTO offers SELECT (jsonb_populate_record(NULL::offers,to_jsonb(f)||jsonb_build_object('id',$1::text,'external_offer_id',$1::text,'is_fixture',false,'item_condition','used','sale_unit','set','sale_pack_quantity',2))).* FROM offers f WHERE id='fixture-1'",[offerId]);
 for(const id of [warehouseId,otherWarehouse]){await pool.query("INSERT INTO organization_warehouses(id,organization_id,name) VALUES($1,$2,'Synthetic internal warehouse')",[id,org]);await pool.query('INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) VALUES($1,$2,$3)',[org,branch,id]);}
 await pool.query("INSERT INTO warehouse_locations(id,organization_id,warehouse_id,name) VALUES($1,$2,$3,'A-01'),($4,$2,$5,'B-02')",[locationId,org,warehouseId,otherLocation,otherWarehouse]);
 owner=await actor('owner',org,['seller.inventory','seller.messages','branches.manage']);staff=await actor('staff',org,['seller.inventory']);foreign=await actor('owner','demo-jeddah',['seller.inventory','branches.manage']);buyer=await actor('buyer',null,[]);
});
after(async()=>{if(!pool)return;try{await pool.query('DELETE FROM offers WHERE id=$1',[offerId]);await pool.query('DELETE FROM organization_warehouses WHERE id=ANY($1::text[])',[[warehouseId,otherWarehouse]]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])',[actors]);await pool.query('DELETE FROM organization_memberships WHERE user_id=ANY($1::text[])',[actors]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[actors]);}finally{await pool.end();}});
const path=()=>`seller/inventory/${offerId}/storage`;
test('shared live card returns declared facts and does not invent imported condition or storage',async()=>{
 const product=ok(await call(owner,'GET',`seller/inventory/${offerId}`)).product;
 assert.equal(product.category,'filters');assert.equal(product.itemCondition,'used');assert.equal(product.saleUnit,'set');assert.equal(product.salePackQuantity,2);
 const db=await pool.connect();try{const {readConversationProduct}=await import('../src/lib/conversation-product');assert.deepEqual(await readConversationProduct(db,offerId,org,branch),product);}finally{db.release();}
 assert.equal('warehouseId' in product,false);assert.equal('locationId' in product,false);
 const placement=ok(await call(owner,'GET',path()));assert.equal(placement.storage.warehouseId,null);assert.equal(placement.storage.version,0);assert.equal(placement.canEdit,true);
 await pool.query('UPDATE offers SET item_condition=null,sale_unit=null WHERE id=$1',[offerId]);const unknown=ok(await call(owner,'GET',`seller/inventory/${offerId}`)).product;assert.equal(unknown.itemCondition,null);assert.equal(unknown.saleUnit,null);
});
test('placement is branch scoped, versioned, audited and independent of price, stock and source warehouse',async()=>{
 const before=(await pool.query('SELECT price,quantity,warehouse_id,source_revision FROM offers WHERE id=$1',[offerId])).rows[0];
 const placed=ok(await call(owner,'PUT',path(),{warehouseId,locationId,expectedVersion:0}));assert.equal(placed.storage.locationName,'A-01');assert.equal(placed.storage.version,1);
 const reopened=ok(await call(owner,'GET',path()));assert.deepEqual(reopened.storage,placed.storage);
 assert.equal((await call(owner,'PUT',path(),{warehouseId:otherWarehouse,locationId:otherLocation,expectedVersion:0})).status,409);
 ok(await call(owner,'PUT',path(),{warehouseId,locationId,expectedVersion:1}));assert.equal((await pool.query('SELECT count(*)::int AS n FROM offer_storage_events WHERE offer_id=$1',[offerId])).rows[0].n,1);
 assert.equal((await call(owner,'PUT',path(),{warehouseId,locationId:otherLocation,expectedVersion:1})).status,404);
 assert.equal((await call(owner,'PUT',path(),{warehouseId:null,locationId,expectedVersion:1})).status,422);
 await pool.query('UPDATE organization_warehouses SET status=$1 WHERE id=$2',['archived',otherWarehouse]);assert.equal((await call(owner,'PUT',path(),{warehouseId:otherWarehouse,locationId:null,expectedVersion:1})).status,404);
 assert.deepEqual((await pool.query('SELECT price,quantity,warehouse_id,source_revision FROM offers WHERE id=$1',[offerId])).rows[0],before);
});
test('read-only staff can see placement; buyers, foreign stores and revoked permissions cannot modify it',async()=>{
 const r=ok(await call(staff,'GET',path()));assert.equal(r.canEdit,false);assert.equal(r.storage.locationName,'A-01');assert.deepEqual(r.warehouses,[]);
 assert.equal((await call(staff,'PUT',path(),{warehouseId:null,locationId:null,expectedVersion:1})).status,403);
 assert.equal((await call(foreign,'GET',path())).status,404);assert.equal((await call(buyer,'GET',path())).status,403);assert.equal((await call('','GET',path())).status,401);
 await pool.query("UPDATE organization_memberships SET permissions=ARRAY['seller.inventory'] WHERE user_id=$1",[actors[0]]);
 assert.equal((await call(owner,'PUT',path(),{warehouseId:null,locationId:null,expectedVersion:1})).status,403);
 await pool.query("UPDATE organization_memberships SET permissions=ARRAY['seller.inventory','branches.manage'] WHERE user_id=$1",[actors[0]]);
 const cleared=ok(await call(owner,'PUT',path(),{warehouseId:null,locationId:null,expectedVersion:1}));assert.equal(cleared.storage.version,2);assert.equal(cleared.storage.warehouseId,null);
});
test('database prevents attaching a shelf from another warehouse even outside the API',async()=>{
 await assert.rejects(pool.query('UPDATE offer_storage SET warehouse_id=$1,location_id=$2 WHERE offer_id=$3',[warehouseId,otherLocation,offerId]),(e:any)=>e.code==='23503');
});

test('unlinking and relinking a warehouse clears placement without reviving stale editor versions',async()=>{
 const start=ok(await call(owner,'GET',path())).storage.version;
 const placed=ok(await call(owner,'PUT',path(),{warehouseId,locationId,expectedVersion:start}));
 await pool.query('DELETE FROM branch_warehouse_links WHERE branch_id=$1 AND warehouse_id=$2',[branch,warehouseId]);
 const unlinked=ok(await call(owner,'GET',path()));assert.equal(unlinked.storage.warehouseId,null);assert.ok(unlinked.storage.version>placed.storage.version);
 await pool.query('INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) VALUES($1,$2,$3)',[org,branch,warehouseId]);
 assert.equal((await call(owner,'PUT',path(),{warehouseId,locationId,expectedVersion:placed.storage.version})).status,409);
 ok(await call(owner,'PUT',path(),{warehouseId,locationId,expectedVersion:unlinked.storage.version}));
});
