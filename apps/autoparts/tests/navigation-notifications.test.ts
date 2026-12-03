import {testDatabase, testHost} from './test-database';
import {vinFixture,confirmFixture} from './vin-fixture';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {after,before,test} from 'node:test';
import type {OrderIssue,SellerDashboard} from '../src/lib/seller-types';
delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_navigation_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool;let api:typeof import('../src/lib/server').handleRequest;
const run=`notifications-${randomUUID()}`;const actors:{id:string;cookie:string}[]=[];
let buyer:{id:string;cookie:string};let stranger:{id:string;cookie:string};let owner:{id:string;cookie:string};let staff:{id:string;cookie:string};let other:{id:string;cookie:string};let operator:{id:string;cookie:string};
const origin='http://localhost:3000';
async function actor(role:'buyer'|'owner'|'staff'|'operator',org:string|null=null){const id=`${run}-${actors.length}`;const token=randomBytes(32).toString('hex');await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)',[id,'Seller QA',role,org]);const membershipId=org?`membership-${id}`:null;if(membershipId)await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,$3,'store',$4,$5,true)",[membershipId,id,org,role,role==='owner'?['organization.manage','team.manage','seller.orders','seller.inventory','seller.messages','seller.connector']:['seller.orders','seller.inventory','seller.messages']]);await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)",[createHash('sha256').update(token).digest('hex'),id,membershipId??(role==='operator'?'operator':'personal')]);const result={id,cookie:`nurtech_local_session=${token}`};actors.push(result);return result;}
async function call(who:{cookie:string},method:string,path:string,body?:unknown){const headers=new Headers({host:'localhost:3000',origin,cookie:who.cookie});if(body!==undefined)headers.set('content-type','application/json');const response=await api(new Request(`${origin}/api/${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),path.split('?')[0].split('/'));return{status:response.status,data:await response.json(),response};}
function ok(r:{status:number;data:unknown}){assert.equal(r.status,200,JSON.stringify(r.data));}
async function order(){const cart=await call(buyer,'GET','cart');ok(cart);const added=await call(buyer,'POST','cart/items',{...await vinFixture((m,p,b)=>call(buyer,m,p,b)),offerId:'fixture-1',quantity:1,expectedVersion:cart.data.cart.version});ok(added);const result=await call(buyer,'POST','orders',{cartVersion:added.data.cart.version,idempotencyKey:randomUUID()});ok(result);return result.data.orders[0];}
async function agree(id:string){const result=await call(owner,'POST',`orders/${id}/confirm`,{expectedVersion:1,fitmentConfirmed:true});ok(result);return result.data.order;}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;assert.equal(db.connectionOptions.database,testDatabase('nurtech_autoparts_navigation_test'));await db.setupDatabase();assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,testDatabase('nurtech_autoparts_navigation_test'));api=(await import('../src/lib/server')).handleRequest;buyer=await actor('buyer');stranger=await actor('buyer');owner=await actor('owner','demo-riyadh');staff=await actor('staff','demo-riyadh');other=await actor('staff','demo-jeddah');operator=await actor('operator');});
after(async()=>{if(!pool)return;assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,testDatabase('nurtech_autoparts_navigation_test'));const ids=(await pool.query("SELECT id FROM demo_users WHERE id LIKE 'notifications-%'")).rows.map(r=>r.id);try{await pool.query('UPDATE organizations SET restricted=false WHERE id=$1',['demo-riyadh']);await pool.query('DELETE FROM product_message_reads WHERE conversation_id IN(SELECT id FROM product_conversations WHERE buyer_id=ANY($1::text[]))',[ids]);await pool.query('DELETE FROM product_messages WHERE conversation_id IN(SELECT id FROM product_conversations WHERE buyer_id=ANY($1::text[]))',[ids]);await pool.query('DELETE FROM product_conversations WHERE buyer_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM checkout_requests WHERE buyer_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM trade_orders WHERE buyer_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM carts WHERE buyer_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM fitment_requests WHERE buyer_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM vehicle_contexts WHERE owner_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM vehicles WHERE owner_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM organization_memberships WHERE user_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM audit_events WHERE user_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM branch_events WHERE actor_id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[ids]);}finally{await pool.end();}});
async function counts(who=owner){const r=await call(who,'GET','navigation-notifications');ok(r);assert.match(r.response.headers.get('cache-control')!,/no-store/);return r.data as {pendingOrders:number;unreadMessages:number};}
test('order badge survives opening and reading; only a decision removes it, and history remains',async()=>{
 const baseline=await counts();const o=await order();
 assert.equal((await counts()).pendingOrders,baseline.pendingOrders+1);
 ok(await call(owner,'GET','orders/'+o.id));ok(await call(owner,'GET','seller/dashboard'));
 const sent=await call(buyer,'POST',`orders/${o.id}/messages`,{context:'buyer',text:'Please confirm',idempotencyKey:randomUUID()});ok(sent);
 assert.equal((await counts()).unreadMessages,baseline.unreadMessages+1);
 ok(await call(owner,'GET',`orders/${o.id}/messages?context=seller`));
 assert.equal((await counts()).unreadMessages,baseline.unreadMessages+1);
 ok(await call(owner,'POST',`orders/${o.id}/messages/read`,{context:'seller',messageId:sent.data.message.id}));
 assert.deepEqual(await counts(),{...baseline,pendingOrders:baseline.pendingOrders+1});
 await agree(o.id);assert.deepEqual(await counts(),baseline);
 assert.equal((await call(owner,'GET','orders/'+o.id)).data.order.status,'confirmed');
 const cancelled=await order();ok(await call(owner,'POST',`orders/${cancelled.id}/reject`,{expectedVersion:1,reason:'Not in stock'}));
 assert.equal((await counts()).pendingOrders,baseline.pendingOrders);
 assert.equal((await call(owner,'GET','orders/'+cancelled.id)).data.order.status,'rejected');
 const byBuyer=await order();ok(await call(buyer,'POST',`orders/${byBuyer.id}/cancel`,{expectedVersion:1,reason:'Changed plans'}));
 assert.equal((await counts()).pendingOrders,baseline.pendingOrders);
});
test('unread messages remain separate even on confirmed orders, and receipts are per employee',async()=>{
 const o=await order();await agree(o.id);const baseline=await counts();const staffBefore=await counts(staff);
 const sent=await call(buyer,'POST',`orders/${o.id}/messages`,{context:'buyer',text:'When can I collect?',idempotencyKey:randomUUID()});ok(sent);
 assert.deepEqual(await counts(),{pendingOrders:baseline.pendingOrders,unreadMessages:baseline.unreadMessages+1});
 ok(await call(owner,'GET',`orders/${o.id}/messages?context=seller`));ok(await call(owner,'POST',`orders/${o.id}/messages/read`,{context:'seller',messageId:sent.data.message.id}));
 assert.deepEqual(await counts(),baseline);assert.equal((await counts(staff)).unreadMessages,staffBefore.unreadMessages+1);
 const beforeBuyer=await counts(buyer);const reply=await call(owner,'POST',`orders/${o.id}/messages`,{context:'seller',text:'Today',idempotencyKey:randomUUID()});ok(reply);
 assert.equal((await counts(buyer)).unreadMessages,beforeBuyer.unreadMessages+1);assert.equal((await counts(stranger)).unreadMessages,0);
});
test('selection decisions, legacy replies and ordinary chat use independent read positions',async()=>{
 const baseline=await counts();const created=await call(buyer,'POST','fitment/requests',{...await vinFixture((m,p,b)=>call(buyer,m,p,b)),organizationId:'demo-riyadh',query:'Filter',message:'Hello, is it available?',idempotencyKey:randomUUID()});ok(created);const id=created.data.request.id;
 assert.deepEqual(await counts(),{pendingOrders:baseline.pendingOrders+1,unreadMessages:baseline.unreadMessages+1});
 ok(await call(owner,'GET','fitment/requests/'+id));
 assert.equal((await counts()).unreadMessages,baseline.unreadMessages+1);
 const read=(who:any,readUpTo='0',readVersion=1)=>call(who,'POST',`fitment/requests/${id}/messages/read?context=seller`,{readUpTo,readVersion});
 ok(await read(owner));assert.deepEqual(await counts(),{...baseline,pendingOrders:baseline.pendingOrders+1});
 ok(await call(owner,'POST',`fitment/requests/${id}/reply`,{expectedVersion:1,decision:'need_info',message:'Please clarify'}));
 assert.equal((await counts()).pendingOrders,baseline.pendingOrders+1);
 ok(await call(buyer,'POST',`fitment/requests/${id}/messages?context=buyer`,{message:'Here are the details',idempotencyKey:randomUUID()}));
 const page=await call(owner,'GET',`fitment/requests/${id}/messages?context=seller`);ok(page);const last=page.data.messages.at(-1).id;
 assert.equal((await counts()).unreadMessages,baseline.unreadMessages+1);
 const list=await call(owner,'GET','fitment/requests?context=seller');ok(list);assert.equal(list.data.requests.find((r:any)=>r.id===id).unreadCount,1);
 assert.ok([403,404].includes((await read(other,last,2)).status));assert.equal((await read(owner,last,999)).status,422);
 ok(await read(owner,last,2));ok(await read(owner,'0',1));assert.equal((await counts()).unreadMessages,baseline.unreadMessages);
 ok(await call(owner,'POST',`fitment/requests/${id}/reply`,{expectedVersion:2,decision:'confirmed',offerId:'fixture-1',message:'Available'}));
 assert.equal((await counts()).pendingOrders,baseline.pendingOrders);
 const accepted=await call(buyer,'POST',`fitment/requests/${id}/accept`,{expectedVersion:3,idempotencyKey:randomUUID(),quantity:1});ok(accepted);
 assert.equal((await counts()).pendingOrders,baseline.pendingOrders+1,'converted selection counts only as its order');
 await agree(accepted.data.order.id);assert.equal((await counts()).pendingOrders,baseline.pendingOrders);
});
test('counts include every message beyond list pagination and isolate ordinary product conversations',async()=>{
 const baseline=await counts();const created=await call(buyer,'POST','product-conversations',{offerId:'fixture-1',quantity:1,text:'Hello about this part',idempotencyKey:randomUUID()});ok(created);
 const id=created.data.conversationId;
 // A large synthetic thread exercises aggregation without imposing a 30/50-item UI page limit.
 await pool.query(`INSERT INTO product_messages(conversation_id,sender_id,sender_name,sender_context,text,idempotency_key,payload_hash)
 SELECT $1,$2,'Synthetic buyer','buyer','Unread message',gen_random_uuid()::text,'test' FROM generate_series(1,61)`,[id,buyer.id]);
 assert.equal((await counts()).unreadMessages,baseline.unreadMessages+62);
 assert.equal((await counts(other)).unreadMessages,0);
 const page=await call(owner,'GET','product-conversations/'+id);ok(page);
 const last=page.data.messages.at(-1).id;
 ok(await call(owner,'POST',`product-conversations/${id}/read`,{messageId:last}));
 assert.equal((await counts()).unreadMessages,baseline.unreadMessages);
});
test('counts honor membership permissions and selected branch, and reject unauthenticated access',async()=>{
 assert.equal((await call({cookie:''},'GET','navigation-notifications')).status,401);
 assert.equal((await call(operator,'GET','navigation-notifications')).status,403);
 const o=await order();ok(await call(buyer,'POST',`orders/${o.id}/messages`,{context:'buyer',text:'Pending decision',idempotencyKey:randomUUID()}));
 const baseline=await counts();assert.ok(baseline.pendingOrders>0);
 await pool.query("UPDATE organization_memberships SET permissions=array_remove(array_remove(permissions,'seller.orders'),'seller.messages') WHERE user_id=$1",[staff.id]);
 assert.deepEqual(await counts(staff),{pendingOrders:0,unreadMessages:0});
 const branch=run+'-empty';
 await pool.query("INSERT INTO organization_branches(id,organization_id,name,city) VALUES($1,'demo-riyadh','Synthetic empty branch','Riyadh')",[branch]);
 try{
  ok(await call(owner,'POST','workspaces/branch-context',{branchId:branch}));assert.deepEqual(await counts(),{pendingOrders:0,unreadMessages:0});
  ok(await call(owner,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));assert.deepEqual(await counts(),baseline);
 }finally{await pool.query('DELETE FROM organization_branches WHERE id=$1',[branch]);}
});
