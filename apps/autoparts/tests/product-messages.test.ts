import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {before,after,test} from 'node:test';
delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_product_messages_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool,handle:typeof import('../src/lib/server').handleRequest;
const users:string[]=[],threads:string[]=[],origin='http://localhost:3000';
let buyer='',stranger='',owner='',otherStore='',workshop='',vehicle:any,threadId='',branch='';
async function call(cookie:string,method:string,path:string,body?:unknown,extra:Record<string,string>={}){const headers=new Headers({host:'localhost:3000',origin,cookie,...extra});if(body!==undefined)headers.set('content-type','application/json');const res=await handle(new Request(origin+'/api/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),path.split('?')[0].split('/'));return{status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]??cookie};}
function ok(r:{status:number,data:any}){assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
async function actor(role='buyer',org:string|null=null){const id=randomUUID(),token=randomBytes(32).toString('hex');users.push(id);await pool.query('INSERT INTO demo_users(id,name,role,organization_id) VALUES($1,$2,$3,$4)',[id,'Synthetic chat tester',role,org]);const member=org?'membership-'+id:null;if(member)await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,legacy_bound) VALUES($1,$2,$3,'store',$4,$5,true)",[member,id,org,role,['seller.messages','organization.manage']]);await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour',$3)",[createHash('sha256').update(token).digest('hex'),id,member??'personal']);return 'nurtech_local_session='+token;}
const payload=(extra:Record<string,unknown>={})=>({offerId:'fixture-1',vehicleId:vehicle?.id??null,vehicleVersion:vehicle?.version??null,quantity:2,text:'Assalamu alaikum! Is this exact part available?',idempotencyKey:randomUUID(),...extra});
async function question(extra:Record<string,unknown>={}){const r=ok(await call(buyer,'POST','product-conversations',payload(extra)));threads.push(r.conversationId);return r;}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;assert.equal(db.connectionOptions.database,testDatabase('nurtech_autoparts_product_messages_test'));await db.setupDatabase();handle=(await import('../src/lib/server')).handleRequest;buyer=await actor();stranger=await actor();otherStore=await actor('owner','demo-jeddah');owner=(await call('','POST','session',{persona:'owner'})).cookie;workshop=(await call('','POST','session',{persona:'workshop'})).cookie;vehicle=ok(await call(buyer,'POST','vehicles',{vin:'ZZZ00000000000001',nickname:'Synthetic Toyota'})).vehicle;});
after(async()=>{if(!pool)return;try{await pool.query('DELETE FROM product_message_reads WHERE conversation_id IN(SELECT id FROM product_conversations WHERE buyer_id=ANY($1::text[]))',[users]);await pool.query('DELETE FROM product_messages WHERE conversation_id IN(SELECT id FROM product_conversations WHERE buyer_id=ANY($1::text[]))',[users]);await pool.query('DELETE FROM product_conversations WHERE buyer_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM audit_events WHERE user_id=ANY($1::text[]) OR entity_id=ANY($2::text[])',[users,threads]);await pool.query('DELETE FROM vehicle_contexts WHERE owner_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM vehicles WHERE owner_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM organization_memberships WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[users]);if(branch)await pool.query('DELETE FROM organization_branches WHERE id=$1',[branch]);}finally{await pool.end();}});
test('a question attaches exact offer, recipient branch and owned vehicle without placing an order or leaking full VIN',async()=>{const count=(await pool.query('SELECT count(*) FROM trade_orders')).rows[0].count;const q=await question();threadId=q.conversationId;const detail=ok(await call(owner,'GET','product-conversations/'+threadId));assert.equal(detail.conversation.snapshot.offerId,'fixture-1');assert.equal(detail.conversation.snapshot.branch.id,'branch-demo-riyadh');assert.equal(detail.conversation.snapshot.vehicle.nickname,'Synthetic Toyota');assert.equal(detail.conversation.snapshot.quantity,2);assert.equal(detail.messages[0].text,payload().text);assert.ok(!JSON.stringify(detail).includes(vehicle.vin));assert.equal((await pool.query('SELECT count(*) FROM trade_orders')).rows[0].count,count);assert.equal((await pool.query("SELECT count(*)::int n FROM audit_events WHERE entity_id=$1 AND action='product.question.sent'",[threadId])).rows[0].n,1);});
test('concurrent retries send once; same context reuses conversation; changing retry payload fails',async()=>{const input=payload();const results=await Promise.all([call(buyer,'POST','product-conversations',input),call(buyer,'POST','product-conversations',input)]);results.forEach(ok);assert.equal(results[0].data.message.id,results[1].data.message.id);assert.equal(results[0].data.conversationId,threadId);assert.equal((await call(buyer,'POST','product-conversations',{...input,text:'Different'})).status,409);});
test('seller reply reaches buyer, unread and monotonic read receipts belong to the exact thread',async()=>{const list=ok(await call(owner,'GET','product-conversations'));assert.ok(list.threads.find((t:any)=>t.id===threadId).unreadCount>0);const reply=ok(await call(owner,'POST','product-conversations/'+threadId+'/messages',{text:'Available for collection at this branch.',idempotencyKey:randomUUID()}));let inbox=ok(await call(buyer,'GET','product-conversations'));assert.equal(inbox.threads.find((t:any)=>t.id===threadId).unreadCount,1);ok(await call(buyer,'POST','product-conversations/'+threadId+'/read',{messageId:reply.message.id}));const history=ok(await call(buyer,'GET','product-conversations/'+threadId));ok(await call(buyer,'POST','product-conversations/'+threadId+'/read',{messageId:history.messages[0].id}));inbox=ok(await call(buyer,'GET','product-conversations'));assert.equal(inbox.threads.find((t:any)=>t.id===threadId).unreadCount,0);const another=await question({quantity:3});assert.equal((await call(buyer,'POST','product-conversations/'+threadId+'/read',{messageId:another.message.id})).status,404);});
test('foreign buyers, other stores, workshops, stale account headers and tampered recipients cannot access or send',async()=>{for(const cookie of [stranger,otherStore]){assert.equal((await call(cookie,'GET','product-conversations/'+threadId)).status,404);assert.equal((await call(cookie,'POST','product-conversations/'+threadId+'/messages',{text:'stolen',idempotencyKey:randomUUID()})).status,404);const list=ok(await call(cookie,'GET','product-conversations'));assert.ok(!list.threads.some((t:any)=>t.id===threadId));}assert.equal((await call('','POST','product-conversations',payload())).status,401);assert.equal((await call(workshop,'POST','product-conversations',payload())).status,403);assert.equal((await call(owner,'POST','product-conversations',payload())).status,403);assert.equal((await call(buyer,'POST','product-conversations',payload({organizationId:'demo-jeddah'}))).status,422);assert.equal((await call(buyer,'GET','product-conversations',undefined,{'x-nurtech-account':'someone-else'})).status,409);assert.equal((await call(stranger,'POST','product-conversations',payload())).status,404);assert.equal((await call(buyer,'POST','product-conversations',payload({vehicleVersion:999}))).status,409);});
test('invalid text, quantities and hidden offers are rejected',async()=>{for(const extra of [{text:''},{text:'   '},{text:'x'.repeat(4001)},{text:'\u0000'},{quantity:0},{quantity:1.5},{quantity:1000}])assert.ok((await call(buyer,'POST','product-conversations',payload(extra))).status>=400);await pool.query("UPDATE offers SET published=false WHERE id='fixture-1'");try{assert.equal((await call(buyer,'POST','product-conversations',payload())).status,404);ok(await call(buyer,'GET','product-conversations/'+threadId));}finally{await pool.query("UPDATE offers SET published=true WHERE id='fixture-1'");}});
test('snapshot persists when listing and car change; an updated product starts a separate context',async()=>{const original=ok(await call(buyer,'GET','product-conversations/'+threadId)).conversation.snapshot;const price=(await pool.query("SELECT price FROM offers WHERE id='fixture-1'")).rows[0].price;try{await pool.query("UPDATE offers SET price=123 WHERE id='fixture-1'");vehicle=ok(await call(buyer,'PATCH','vehicles/'+vehicle.id,{expectedVersion:vehicle.version,nickname:'Revised car'})).vehicle;const next=await question();assert.notEqual(next.conversationId,threadId);assert.deepEqual(ok(await call(owner,'GET','product-conversations/'+threadId)).conversation.snapshot,original);}finally{await pool.query("UPDATE offers SET price=$1 WHERE id='fixture-1'",[price]);}});
test('selected branch confines messages; network mode reads but cannot reply',async()=>{branch=ok(await call(owner,'POST','workspaces/branches',{name:'Chat test branch',city:'Jeddah',address:'Synthetic',pickupAvailable:false})).branch.id;ok(await call(owner,'POST','workspaces/branch-context',{branchId:branch}));assert.equal((await call(owner,'GET','product-conversations/'+threadId)).status,404);assert.ok(!ok(await call(owner,'GET','product-conversations')).threads.some((t:any)=>t.id===threadId));ok(await call(owner,'POST','workspaces/branch-context',{branchId:null}));ok(await call(owner,'GET','product-conversations/'+threadId));assert.equal((await call(owner,'POST','product-conversations/'+threadId+'/messages',{text:'network',idempotencyKey:randomUUID()})).data.error.code,'BRANCH_REQUIRED');ok(await call(owner,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));});
test('history and inbox pagination remain bounded and contain no duplicates',async()=>{for(let i=0;i<52;i++)ok(await call(buyer,'POST','product-conversations/'+threadId+'/messages',{text:'History '+i,idempotencyKey:randomUUID()}));const first=ok(await call(buyer,'GET','product-conversations/'+threadId));assert.equal(first.messages.length,50);assert.ok(first.nextBefore);const older=ok(await call(buyer,'GET','product-conversations/'+threadId+'?before='+first.nextBefore));assert.ok(older.messages.length>0);assert.equal(new Set([...first.messages,...older.messages].map(m=>m.id)).size,first.messages.length+older.messages.length);for(let i=10;i<62;i++)await question({quantity:i});const page=ok(await call(buyer,'GET','product-conversations'));assert.equal(page.threads.length,50);const next=ok(await call(buyer,'GET','product-conversations?before='+page.nextBefore));assert.ok(next.threads.length>0);assert.equal(new Set([...page.threads,...next.threads].map(t=>t.id)).size,page.threads.length+next.threads.length);});
test('revoked store membership loses access immediately, including retries',async()=>{const colleague=await actor('owner','demo-riyadh');const actorId=users.at(-1);ok(await call(colleague,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));const input={text:'Access check',idempotencyKey:randomUUID()};ok(await call(colleague,'POST','product-conversations/'+threadId+'/messages',input));await pool.query('UPDATE organization_memberships SET enabled=false WHERE user_id=$1',[actorId]);assert.equal((await call(colleague,'GET','product-conversations/'+threadId)).status,403);assert.equal((await call(colleague,'POST','product-conversations/'+threadId+'/messages',input)).status,403);});

test('without a car both participants see the same product and greeting, with no order or reservation',async()=>{
 const counts=async()=>(await pool.query('SELECT (SELECT count(*) FROM trade_orders) AS orders,(SELECT count(*) FROM selection_reservations) AS reservations')).rows[0];
 const before=await counts(),q=await question({vehicleId:null,vehicleVersion:null,text:'Assalamu alaikum, a question without a reservation'});
 const detail=ok(await call(buyer,'GET','product-conversations/'+q.conversationId));
 assert.deepEqual(detail,ok(await call(owner,'GET','product-conversations/'+q.conversationId)));
 assert.equal(detail.conversation.snapshot.vehicle,null);assert.equal(detail.conversation.snapshot.offerId,'fixture-1');
 assert.equal(detail.messages[0].text,'Assalamu alaikum, a question without a reservation');
 assert.deepEqual(await counts(),before);
});
test('product details use current stock and price and preserve the original shared card',async()=>{
 const path='product-conversations/'+threadId;
 const original=ok(await call(buyer,'GET',path)).conversation.snapshot;
 const saved=(await pool.query("SELECT price,quantity,stock_status,published FROM offers WHERE id='fixture-1'")).rows[0];
 try{
  await pool.query("UPDATE offers SET price=321,quantity=7,stock_status='in_stock' WHERE id='fixture-1'");
  const current=ok(await call(owner,'GET',path+'/product')).product;
  assert.equal(current.offerId,'fixture-1');assert.equal(Number(current.price),321);assert.equal(current.availableQuantity,7);assert.equal(current.stockStatus,'in_stock');
  assert.equal(current.branch.id,'branch-demo-riyadh');assert.equal(current.salePackQuantity,1);
  assert.deepEqual(ok(await call(buyer,'GET',path+'/product')).product,current);
  assert.deepEqual(ok(await call(buyer,'GET',path)).conversation.snapshot,original);
  await pool.query("UPDATE offers SET quantity=0,stock_status='out_of_stock' WHERE id='fixture-1'");
  const empty=ok(await call(owner,'GET',path+'/product')).product;
  assert.equal(empty.availableQuantity,0);assert.equal(empty.stockStatus,'out_of_stock');
  await pool.query("UPDATE offers SET quantity=NULL,stock_status='unknown' WHERE id='fixture-1'");
  const unknown=ok(await call(buyer,'GET',path+'/product')).product;
  assert.equal(unknown.availableQuantity,null);assert.equal(unknown.stockStatus,'unknown');
  await pool.query("UPDATE offers SET published=false WHERE id='fixture-1'");
  assert.equal(ok(await call(owner,'GET',path+'/product')).product,null);
  assert.deepEqual(ok(await call(owner,'GET',path)).conversation.snapshot,original);
 }finally{await pool.query("UPDATE offers SET price=$1,quantity=$2,stock_status=$3,published=$4 WHERE id='fixture-1'",[saved.price,saved.quantity,saved.stock_status,saved.published]);}
});
test('live card requires conversation membership and correct store branch',async()=>{
 const path='product-conversations/'+threadId+'/product';
 assert.equal((await call('','GET',path)).status,401);
 for(const cookie of [stranger,otherStore])assert.equal((await call(cookie,'GET',path)).status,404);
 assert.equal((await call(workshop,'GET',path)).status,403);
 assert.equal((await call(buyer,'GET',path+'?before=1')).status,422);
 ok(await call(owner,'POST','workspaces/branch-context',{branchId:branch}));
 try{assert.equal((await call(owner,'GET',path)).status,404);}
 finally{ok(await call(owner,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));}
 const colleague=await actor('owner','demo-riyadh');
 ok(await call(colleague,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));ok(await call(colleague,'GET',path));
 await pool.query('UPDATE organization_memberships SET enabled=false WHERE user_id=$1',[users.at(-1)]);
 assert.equal((await call(colleague,'GET',path)).status,403);
});

test('order chat opens only products belonging to the authorized order and original branch',async()=>{
 const id=randomUUID(),ownerId=users[0];
 await pool.query("INSERT INTO trade_orders(id,buyer_id,organization_id,buyer_name,recipient_snapshot,branch_id,status) VALUES($1,$2,'demo-riyadh','Synthetic buyer',$3,'branch-demo-riyadh','submitted')",[id,ownerId,{storeName:{en:'Synthetic store',ru:'Тест',ar:'اختبار'},city:'Riyadh'}]);
 try{
  await pool.query("INSERT INTO order_quotes(order_id,version,items,total_halalas,created_by,created_by_role) VALUES($1,1,$2,4200,$3,'buyer')",[id,JSON.stringify([{offerId:'fixture-1'}]),ownerId]);
  const path='orders/'+id+'/products/fixture-1';
  const original=ok(await call(buyer,'GET',path)).product;
  assert.equal(original.offerId,'fixture-1');assert.equal(original.branch.id,'branch-demo-riyadh');
  assert.equal(typeof original.availableQuantity,'number');
  assert.deepEqual(ok(await call(owner,'GET',path)).product,original);
  assert.equal((await call(stranger,'GET',path)).status,404);
  assert.equal((await call(otherStore,'GET',path)).status,403);
  assert.equal((await call('','GET',path)).status,401);
  assert.equal((await call(buyer,'GET','orders/'+id+'/products/fixture-2')).status,404);
  assert.equal((await call(buyer,'GET',path+'?view=seller')).status,422);
  ok(await call(owner,'POST','workspaces/branch-context',{branchId:branch}));
  try{assert.equal((await call(owner,'GET',path)).status,404);}
  finally{ok(await call(owner,'POST','workspaces/branch-context',{branchId:'branch-demo-riyadh'}));}
  await pool.query("UPDATE offers SET published=false WHERE id='fixture-1'");
  try{assert.equal(ok(await call(buyer,'GET',path)).product,null);}
  finally{await pool.query("UPDATE offers SET published=true WHERE id='fixture-1'");}
  assert.equal((await pool.query('SELECT status,current_version FROM trade_orders WHERE id=$1',[id])).rows[0].status,'submitted');
 }finally{await pool.query('DELETE FROM trade_orders WHERE id=$1',[id]);}
});
