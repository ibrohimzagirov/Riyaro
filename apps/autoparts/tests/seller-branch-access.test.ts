import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {before,after,test} from 'node:test';

delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_seller_branch_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool,handle:typeof import('../src/lib/server').handleRequest;
const org='demo-riyadh',primary='branch-demo-riyadh',secondary='branch-'+randomUUID(),third='branch-'+randomUUID(),secondaryOffer='branch-offer-'+randomUUID();
const origin='http://localhost:3000',users:string[]=[],orders:string[]=[],picks:string[]=[],issues:string[]=[],previews:string[]=[],sourceEvents:string[]=[],externalOffers:string[]=[];
const permissions=['branches.read','branches.manage','organization.manage','team.manage','seller.orders','seller.inventory','seller.messages','seller.connector'];
type Actor={id:string;cookie:string;membership:string|null;hash:string};
let owner:Actor,staffA:Actor,staffB:Actor,buyer:Actor;
let databaseReady=false;
async function actor(role:'buyer'|'owner'|'staff',branch=primary):Promise<Actor>{
 const id=randomUUID(),raw=randomBytes(32).toString('hex'),hash=createHash('sha256').update(raw).digest('hex'),membership=role==='buyer'?null:randomUUID();users.push(id);
 await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)',[id,'Synthetic branch '+role,role,role==='buyer'?null:org]);
 if(membership){
  await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,branch_scope_configured) VALUES($1,$2,$3,'store',$4,$5,true)",[membership,id,org,role,permissions]);
  if(role==='staff')await pool.query('INSERT INTO membership_branch_grants(membership_id,organization_id,branch_id,permissions) VALUES($1,$2,$3,$4)',[membership,org,branch,permissions]);
 }
 await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)",[hash,id,membership??'personal']);
 const result={id,cookie:'nurtech_local_session='+raw,membership,hash};if(membership)await select(result,branch);return result;
}
async function select(actor:Actor,branch:string|null){await pool.query('INSERT INTO session_branch_contexts(session_hash,workspace_key,organization_id,branch_id) VALUES($1,$2,$3,$4) ON CONFLICT(session_hash,workspace_key) DO UPDATE SET branch_id=EXCLUDED.branch_id',[actor.hash,actor.membership,org,branch]);}
async function call(actor:Actor,method:string,path:string,input?:unknown,expectedBranch?:string){
 const headers=new Headers({host:'localhost:3000',origin,cookie:actor.cookie});if(input!==undefined)headers.set('content-type','application/json');if(expectedBranch)headers.set('x-nurtech-branch',expectedBranch);
 const response=await handle(new Request(origin+'/api/'+path,{method,headers,body:input===undefined?undefined:JSON.stringify(input)}),path.split('?')[0].split('/'));
 return {status:response.status,data:await response.json()};
}
function ok(result:{status:number;data:unknown}){assert.equal(result.status,200,JSON.stringify(result.data));}
async function document(branch:string){
 const id=randomUUID(),pick=randomUUID(),issue=randomUUID();orders.push(id);picks.push(pick);issues.push(issue);
 await pool.query("INSERT INTO trade_orders(id,buyer_id,organization_id,branch_id,buyer_name,recipient_snapshot,status,context_mode) VALUES($1,$2,$3,$4,'Synthetic buyer',$5,'confirmed','general')",[id,buyer.id,org,branch,{storeName:'Synthetic branch',city:'Riyadh'}]);
 await pool.query("INSERT INTO order_quotes(order_id,version,items,total_halalas,created_by,created_by_role) VALUES($1,1,'[]',4200,$2,'buyer')",[id,buyer.id]);
 await pool.query("INSERT INTO order_events(order_id,action,actor_id,actor_role,version) VALUES($1,'confirmed',$2,'owner',1)",[id,owner.id]);
 await pool.query("INSERT INTO fitment_requests(id,buyer_id,buyer_name,organization_id,branch_id,recipient_snapshot,city,query,idempotency_key,payload_hash) VALUES($1,$2,'Synthetic buyer',$3,$4,'{}','Riyadh','Synthetic selection',$5,'synthetic')",[pick,buyer.id,org,branch,randomUUID()]);
 await pool.query("INSERT INTO order_issues(id,order_id,buyer_id,organization_id,reason,items,quote_version,idempotency_key,payload_hash) VALUES($1,$2,$3,$4,'other','[]',1,$5,'synthetic')",[issue,id,buyer.id,org,randomUUID()]);
 ok(await call(buyer,'POST',`orders/${id}/messages`,{context:'buyer',text:'Synthetic message for the assigned branch',idempotencyKey:randomUUID()}));
}
before(async()=>{
 const db=await import('../src/lib/db');pool=db.pool;await db.setupDatabase();assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,testDatabase('nurtech_autoparts_seller_branch_test'));databaseReady=true;handle=(await import('../src/lib/server')).handleRequest;
 for(const [id,name] of [[secondary,'Synthetic second branch'],[third,'Synthetic third branch']])await pool.query("INSERT INTO organization_branches(id,organization_id,name,city) VALUES($1,$2,$3,'Jeddah')",[id,org,name]);
 await pool.query("INSERT INTO offers SELECT (jsonb_populate_record(NULL::offers,to_jsonb(f)||jsonb_build_object('id',$1::text,'external_offer_id',$1::text,'branch_id',$2::text))).* FROM offers f WHERE id='fixture-1'",[secondaryOffer,secondary]);
 owner=await actor('owner');staffA=await actor('staff');staffB=await actor('staff',secondary);buyer=await actor('buyer');await document(primary);await document(secondary);
});
after(async()=>{
 if(!pool)return;if(!databaseReady){await pool.end();return;}try{
  await pool.query('DELETE FROM fitment_requests WHERE id=ANY($1::text[])',[picks]);await pool.query('DELETE FROM trade_orders WHERE id=ANY($1::text[])',[orders]);
  await pool.query('DELETE FROM import_runs WHERE preview_id=ANY($1::text[])',[previews]);await pool.query('DELETE FROM connector_previews WHERE id=ANY($1::text[])',[previews]);await pool.query('DELETE FROM connector_events WHERE event_id=ANY($1::text[])',[sourceEvents]);await pool.query('DELETE FROM offers WHERE external_offer_id=ANY($1::text[])',[externalOffers]);await pool.query('DELETE FROM audit_events WHERE user_id=ANY($1::text[])',[users]);
  await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM organization_memberships WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[users]);
  await pool.query('DELETE FROM offers WHERE id=$1',[secondaryOffer]);await pool.query('DELETE FROM organization_branches WHERE id=ANY($1::text[])',[[secondary,third]]);
 }finally{await pool.end();}
});

test('staff dashboard, metrics, inventory, issues and inbox contain only the granted branch',async()=>{
 for(const [actor,index] of [[staffA,0],[staffB,1]] as const){
  const dashboard=await call(actor,'GET','seller/dashboard');ok(dashboard);
  assert.deepEqual(new Set(dashboard.data.queue.map((row:{id:string})=>row.id)),new Set([orders[index],picks[index]]));
  assert.equal(dashboard.data.metrics.newOrders,1);assert.equal(dashboard.data.metrics.newSelections,1);assert.equal(dashboard.data.metrics.agreedOrders,1);assert.equal(dashboard.data.metrics.agreedTotal,'42.00');
  const inventory=await call(actor,'GET','seller/inventory');ok(inventory);assert.ok(inventory.data.offers.length>0);
  assert.equal(inventory.data.offers.some((offer:{id:string})=>offer.id===secondaryOffer),index===1);
  if(index===1)assert.equal(inventory.data.offers.length,1);
  const list=await call(actor,'GET','seller/issues');ok(list);assert.deepEqual(list.data.issues.map((issue:{id:string})=>issue.id),[issues[index]]);
  const inbox=await call(actor,'GET','inbox?context=seller');ok(inbox);assert.deepEqual(inbox.data.threads.map((thread:{orderId:string})=>thread.orderId),[orders[index]]);
 }
});
test('direct IDs cannot cross branches for fulfillment, issue replies, message reads or sends',async()=>{
 for(const [method,path,input] of [
  ['GET',`seller/orders/${orders[1]}/fulfillment`,undefined],
  ['POST',`seller/orders/${orders[1]}/fulfillment`,{expectedVersion:0,status:'preparing'}],
  ['POST',`seller/issues/${issues[1]}/reply`,{expectedVersion:1,status:'resolved',message:'Synthetic unauthorized reply'}],
  ['GET',`orders/${orders[1]}/messages?context=seller`,undefined],
  ['POST',`orders/${orders[1]}/messages`,{context:'seller',text:'Synthetic unauthorized reply',idempotencyKey:randomUUID()}],
  ['POST',`orders/${orders[1]}/messages/read`,{context:'seller',messageId:'1'}],
 ] as const)assert.equal((await call(staffA,method,path,input)).status,404,path);
 assert.equal((await pool.query('SELECT 1 FROM seller_fulfillments WHERE order_id=$1',[orders[1]])).rowCount,0);
 assert.equal((await pool.query('SELECT version FROM order_issues WHERE id=$1',[issues[1]])).rows[0].version,1);
 assert.equal((await pool.query("SELECT 1 FROM order_messages WHERE sender_context='seller' AND order_id=$1",[orders[1]])).rowCount,0);
});
test('network owner reads all branches, while a concrete branch is required before writes',async()=>{
 await select(owner,null);const dashboard=await call(owner,'GET','seller/dashboard');ok(dashboard);assert.equal(dashboard.data.metrics.newOrders,2);assert.equal(dashboard.data.metrics.agreedTotal,'84.00');
 const inbox=await call(owner,'GET','inbox?context=seller');ok(inbox);assert.equal(inbox.data.threads.length,2);
 ok(await call(owner,'GET',`seller/orders/${orders[1]}/fulfillment`));
 assert.equal((await call(owner,'POST',`seller/orders/${orders[1]}/fulfillment`,{expectedVersion:0,status:'preparing'})).status,409);
 await select(owner,secondary);ok(await call(owner,'POST',`seller/orders/${orders[1]}/fulfillment`,{expectedVersion:0,status:'preparing'}));
 assert.equal((await call(owner,'GET',`seller/orders/${orders[0]}/fulfillment`)).status,404);
 assert.equal((await call(owner,'POST',`seller/orders/${orders[1]}/fulfillment`,{expectedVersion:1,status:'ready'},primary)).status,409);
 assert.equal((await pool.query('SELECT version FROM seller_fulfillments WHERE order_id=$1',[orders[1]])).rows[0].version,1);
});
test('live branch permission removal and membership revocation affect an existing session immediately',async()=>{
 await select(owner,primary);
 const changed=await call(owner,'PATCH','workspaces/team/'+staffA.membership,{expectedVersion:1,permissions:permissions.filter(permission=>!['seller.messages','organization.manage','team.manage'].includes(permission)),branchIds:[primary]});ok(changed);
 assert.equal((await call(staffA,'GET','inbox?context=seller')).status,403);
 assert.equal((await call(staffA,'POST',`orders/${orders[0]}/messages`,{context:'seller',text:'Synthetic revoked message',idempotencyKey:randomUUID()})).status,403);
 ok(await call(staffA,'GET',`seller/orders/${orders[0]}/fulfillment`));
 ok(await call(owner,'PATCH','workspaces/team/'+staffA.membership,{expectedVersion:2,enabled:false}));
 assert.equal((await call(staffA,'GET','seller/dashboard')).status,403);
 assert.equal((await call(staffA,'POST',`seller/orders/${orders[0]}/fulfillment`,{expectedVersion:0,status:'preparing'})).status,403);
});


test('import previews stay bound to their original branch for apply and replay; dashboard errors and runs follow scope',async()=>{
 const template=(await import('../src/lib/connector')).sampleRecords()[0];
 function record(){const eventId=randomUUID(),externalOfferId=randomUUID();sourceEvents.push(eventId);externalOffers.push(externalOfferId);return {...template,eventId,externalOfferId,warehouseId:'synthetic-import-warehouse'};}
 async function preview(records:unknown[]){const result=await call(owner,'POST','connector/preview',{records});ok(result);previews.push(result.data.previewId);return result.data.previewId as string;}
 await select(owner,primary);const valid=record(),previewA=await preview([valid]);const problemA=await preview([{...record(),price:'invalid'}]);
 await select(owner,secondary);const denied=await call(owner,'POST','connector/apply',{previewId:previewA});assert.equal(denied.status,409);assert.equal(denied.data.error.code,'BRANCH_CHANGED');
 assert.equal((await pool.query('SELECT 1 FROM offers WHERE external_offer_id=$1',[valid.externalOfferId])).rowCount,0);
 const problemB=await preview([{...record(),price:'invalid'}]);const branchB=await call(owner,'GET','seller/dashboard');ok(branchB);
 assert.ok(branchB.data.importProblems.some((row:{id:string})=>row.id===problemB));assert.ok(!branchB.data.importProblems.some((row:{id:string})=>row.id===problemA));
 await select(owner,primary);const applied=await call(owner,'POST','connector/apply',{previewId:previewA});ok(applied);assert.equal(applied.data.changed,1);
 assert.equal((await pool.query('SELECT branch_id FROM offers WHERE external_offer_id=$1',[valid.externalOfferId])).rows[0].branch_id,primary);
 const branchA=await call(owner,'GET','seller/dashboard');ok(branchA);assert.ok(branchA.data.source.lastImportAt);assert.ok(branchA.data.importProblems.some((row:{id:string})=>row.id===problemA));assert.ok(!branchA.data.importProblems.some((row:{id:string})=>row.id===problemB));
 await select(owner,secondary);const replay=await call(owner,'POST','connector/apply',{previewId:previewA});assert.equal(replay.status,409);assert.equal(replay.data.error.code,'BRANCH_CHANGED');
 const refreshed=await call(owner,'GET','seller/dashboard');ok(refreshed);assert.equal(refreshed.data.source.lastImportAt,null);
 await select(owner,null);const network=await call(owner,'GET','seller/dashboard');ok(network);assert.ok(network.data.importProblems.some((row:{id:string})=>row.id===problemA));assert.ok(network.data.importProblems.some((row:{id:string})=>row.id===problemB));assert.ok(network.data.source.lastImportAt);
});
