import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {before,after,test} from 'node:test';
import {randomUUID} from 'node:crypto';
delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_marketplace_release_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true',NURTECH_DEMO_DATASET:'marketplace-v1'});
let pool:import('pg').Pool,api:typeof import('../src/lib/server').handleRequest;
async function call(cookie:string,method:string,path:string,body?:unknown){const r=await api(new Request('http://localhost:3000/api/'+path,{method,headers:{host:'localhost:3000',origin:'http://localhost:3000',cookie,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),path.split('?')[0].split('/'));return{status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??cookie};}
function ok(r:{status:number;data:unknown}){assert.equal(r.status,200,JSON.stringify(r.data));}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;assert.equal(db.connectionOptions.database,testDatabase('nurtech_autoparts_marketplace_release_test'));await db.setupDatabase();api=(await import('../src/lib/server')).handleRequest;});
after(async()=>{await pool?.end();});
test('complete synthetic dataset has stock, accounts, branches, histories, photos and missing-data cases',async()=>{
 for(const [table,expected] of [['organizations',100],['offers',2400],['organization_branches',200],['trade_orders',800],['fitment_requests',400],['workshop_jobs',700]] as const){assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE id LIKE 'market-demo-%'`)).rows[0].n,expected,table);}
 assert.equal((await pool.query("SELECT count(*)::int n FROM local_account_credentials WHERE user_id LIKE 'market-demo-%'")).rows[0].n,230);
 assert.equal((await pool.query("SELECT count(*)::int n FROM order_messages WHERE order_id LIKE 'market-demo-%'")).rows[0].n,1600);
 const counts=(await pool.query("SELECT count(*) FILTER(WHERE photos<>'[]')::int photos,count(*) FILTER(WHERE price IS NULL)::int no_price,count(DISTINCT category)::int categories FROM offers WHERE id LIKE 'market-demo-%'")).rows[0];assert.deepEqual(counts,{photos:1800,no_price:100,categories:6});
});
test('seed reruns preserve edits and credentials; production without explicit demo is rejected',async()=>{
 const {seedDemoMarketplace,marketplaceEnabled}=await import('../src/lib/demo-marketplace');const db=await pool.connect();
 try{await db.query('BEGIN');await db.query("UPDATE offers SET price=777.00 WHERE id='market-demo-001-offer-01'");await seedDemoMarketplace(db);assert.equal((await db.query("SELECT price FROM offers WHERE id='market-demo-001-offer-01'")).rows[0].price,'777.00');await db.query('ROLLBACK');}finally{db.release();}
 Object.assign(process.env,{NODE_ENV:'production'});assert.throws(()=>marketplaceEnabled());Object.assign(process.env,{NODE_ENV:'test'});delete process.env.NURTECH_DEMO_DATASET;assert.equal(marketplaceEnabled(),false);process.env.NURTECH_DEMO_DATASET='marketplace-v1';
});
test('buyer and store personas open populated dashboards; private staff cannot cross organizations or branches',async()=>{
 const buyer=await call('','POST','session',{persona:'buyer'});ok(buyer);const orders=await call(buyer.cookie,'GET','orders');ok(orders);assert.ok(orders.data.orders.length>=20);
 const owner=await call('','POST','session',{persona:'owner'});ok(owner);const dashboard=await call(owner.cookie,'GET','seller/dashboard');ok(dashboard);assert.ok(dashboard.data.queue.length>=5);assert.equal(dashboard.data.inventory.count,12);
 const staff=await call('','POST','auth/login',{loginContact:'staff001@example.invalid',password:'DemoParts2026!'});ok(staff);
 assert.equal((await call(staff.cookie,'GET','orders/market-demo-002-order-1')).status,404);
 assert.equal((await call(staff.cookie,'GET','orders/market-demo-001-order-2')).status,404);
 const inv=await call(staff.cookie,'GET','seller/inventory');ok(inv);assert.equal(inv.data.offers.length,12);
 const boot=await call(owner.cookie,'GET','bootstrap');ok(boot);assert.equal(boot.data.connector.privateOfferCount,1);assert.equal(boot.data.connector.recentRuns.length,1);
});
test('workshop is a separate persona with usable jobs, guarded transitions and organization isolation',async()=>{
 const workshop=await call('','POST','session',{persona:'workshop'});ok(workshop);
 const jobs=await call(workshop.cookie,'GET','workshop/jobs');ok(jobs);assert.ok(jobs.data.jobs.length>=4);
 const created=await call(workshop.cookie,'POST','workshop/jobs',{customerName:'QA synthetic',vehicleLabel:'Demo vehicle',service:'Diagnosis',partsQuery:'DEMO-OIL-001',scheduledAt:new Date().toISOString()});ok(created);
 const id=created.data.job.id;
 try{
  const changed=await call(workshop.cookie,'PATCH',`workshop/jobs/${id}`,{expectedVersion:1,status:'diagnosis'});ok(changed);
  assert.equal((await call(workshop.cookie,'PATCH',`workshop/jobs/${id}`,{expectedVersion:1,status:'repair'})).status,409);
  assert.equal((await call(workshop.cookie,'PATCH',`workshop/jobs/${id}`,{expectedVersion:2,status:'completed'})).status,409);
  assert.equal((await call(workshop.cookie,'PATCH','workshop/jobs/market-demo-002-job-1',{expectedVersion:1,status:'diagnosis'})).status,404);
  const buyer=await call('','POST','session',{persona:'buyer'});assert.equal((await call(buyer.cookie,'GET','workshop/jobs')).status,403);
  assert.equal((await call(workshop.cookie,'GET','seller/inventory')).status,403);
 }finally{await pool.query('DELETE FROM workshop_jobs WHERE id=$1',[id]);}
});
test('catalog can page, filter oils, show mixed media/location and still find the requested VIN',async()=>{
 const oils=await call('','POST','fitment/search',{query:'',category:'oils'});ok(oils);assert.ok(oils.data.offers.length>0);assert.ok(oils.data.offers.every((o:any)=>o.category==='oils'));
 const first=await call('','GET','public/branches/market-demo-001-branch-1');ok(first);assert.equal(first.data.branch.locationAvailable,true);assert.equal(first.data.store.photos.length,2);assert.ok(first.data.offers.some((o:any)=>o.photos.length));
 const missing=await call('','GET','public/branches/market-demo-004-branch-1');ok(missing);assert.equal(missing.data.branch.locationAvailable,false);assert.deepEqual(missing.data.store.photos,[]);
 const vin=await call('','POST','fitment/search',{query:'LGWDCF192RJ619187'});ok(vin);assert.equal(vin.data.offers.length,4);
});
test('seeded order quotes, messages and fulfillment are usable through application routes',async()=>{
 const owner=await call('','POST','session',{persona:'owner'});ok(owner);
 const order=await call(owner.cookie,'GET','orders/market-demo-001-order-1');ok(order);assert.ok(order.data.order.quote.items[0].price);assert.equal(order.data.order.paid,false);
 const messages=await call(owner.cookie,'GET','orders/market-demo-001-order-1/messages?context=seller');ok(messages);
 const buyer=await call('','POST','session',{persona:'buyer'});const detail=await call(buyer.cookie,'GET','seller/orders/market-demo-001-order-6/fulfillment?context=buyer');ok(detail);
});

test('normally registered workshop permission can create and read jobs without seller permissions',async()=>{
 const registered=await call('','POST','registration',{participant:'workshop',name:'Workshop permission QA',loginContact:randomUUID()+'@example.invalid',password:'Test1234',idempotencyKey:randomUUID(),organization:{name:'Synthetic workshop QA',city:'Riyadh',workPhone:'0500000000',branch:{name:'Main',pickupAvailable:false}}});ok(registered);
 try{const jobs=await call(registered.cookie,'GET','workshop/jobs');ok(jobs);assert.deepEqual(jobs.data.jobs,[]);const created=await call(registered.cookie,'POST','workshop/jobs',{customerName:'QA',vehicleLabel:'QA car',service:'Diagnosis',scheduledAt:new Date().toISOString()});ok(created);await pool.query('DELETE FROM workshop_jobs WHERE id=$1',[created.data.job.id]);}finally{const identity=await call(registered.cookie,'GET','bootstrap');const id=identity.data.user.id,org=identity.data.user.workspace.organizationId;await pool.query('DELETE FROM organization_events WHERE organization_id=$1',[org]);await pool.query('DELETE FROM audit_events WHERE organization_id=$1',[org]);await pool.query('DELETE FROM onboarding_requests WHERE user_id=$1',[id]);await pool.query('DELETE FROM sessions WHERE user_id=$1',[id]);await pool.query('DELETE FROM store_drafts WHERE organization_id=$1',[org]);await pool.query('DELETE FROM connectors WHERE organization_id=$1',[org]);await pool.query('UPDATE organizations SET created_by=NULL WHERE id=$1',[org]);await pool.query('DELETE FROM organizations WHERE id=$1',[org]);await pool.query('DELETE FROM demo_users WHERE id=$1',[id]);}
});

test('workshop CRM demo links clients, vehicles, visits, purchases and partner reconciliation',async()=>{
 const workshop=await call('','POST','session',{persona:'workshop'});ok(workshop);
 const cabinet=await call(workshop.cookie,'GET','workshop');ok(cabinet);
 const records=cabinet.data.records;
 for(const [kind,count] of [['customer',4],['vehicle',5],['visit',5],['service',5],['need',5],['file',1]])assert.equal(records.filter((r:any)=>r.kind===kind).length,count);
 for(const vehicle of records.filter((r:any)=>r.kind==='vehicle'))assert.ok(records.some((r:any)=>r.kind==='customer'&&r.id===vehicle.data.customerId));
 const purchases=await call(workshop.cookie,'GET','workshop-trade');ok(purchases);assert.equal(purchases.data.orders.length,5);
 assert.deepEqual([...new Set(purchases.data.orders.map((o:any)=>o.status))].sort(),['awaiting_customer','confirmed','submitted']);
 const owner=await call('','POST','session',{persona:'owner'});ok(owner);
 const sellerDashboard=await call(owner.cookie,'GET','seller/dashboard');ok(sellerDashboard);
 for(const order of purchases.data.orders){
  const queued=sellerDashboard.data.queue.find((item:any)=>item.id===order.id);
  assert.equal(queued.vehicle.nickname,order.context.description);
  assert.equal(queued.vehicle.vinLast4,order.context.vin.slice(-4));
  assert.deepEqual(Object.keys(queued.vehicle).sort(),['nickname','vinLast4']);
  assert.ok(records.some((r:any)=>r.id===order.context.vehicleId));
  ok(await call(owner.cookie,'GET','orders/'+order.id));
  const messages=await call(workshop.cookie,'GET',`workshop-messages/${order.id}?context=buyer`);ok(messages);assert.equal(messages.data.messages.length,2);
 }
 const partners=await call(workshop.cookie,'GET','workshop-partners/demo-cabinet-partnership');ok(partners);
 assert.equal(partners.data.ledger.lines.length,2);
 assert.ok(partners.data.ledger.lines.some((l:any)=>l.payable==='1.50'));
 assert.ok(partners.data.ledger.lines.some((l:any)=>l.payable==='3.00'));
 const buyer=await call('','POST','session',{persona:'buyer'});ok(buyer);
 assert.equal((await call(buyer.cookie,'GET','workshop/records/demo-cabinet-vehicle-1')).status,403);
 assert.equal((await call(buyer.cookie,'GET','orders/'+purchases.data.orders[0].id)).status,404);
});

test('workshop seed preserves edits, disabled accounts and original commercial history on repeated setup',async()=>{
 const {seedDemoWorkshop}=await import('../src/lib/demo-workshop');const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const count=(await db.query("SELECT count(*)::int n FROM trade_orders WHERE buyer_organization_id='demo-workshop'")).rows[0].n;
  await db.query("UPDATE workshop_records SET data=jsonb_set(data,'{description}','\"My edited demo car\"') WHERE id='demo-cabinet-vehicle-1'");
  await db.query("UPDATE demo_users SET enabled=false WHERE id='demo-workshop-owner'");
  await seedDemoWorkshop(db);
  assert.equal((await db.query("SELECT data->>'description' value FROM workshop_records WHERE id='demo-cabinet-vehicle-1'")).rows[0].value,'My edited demo car');
  assert.equal((await db.query("SELECT enabled FROM demo_users WHERE id='demo-workshop-owner'")).rows[0].enabled,false);
  assert.equal((await db.query("SELECT count(*)::int n FROM trade_orders WHERE buyer_organization_id='demo-workshop'")).rows[0].n,count);
 }finally{await db.query('ROLLBACK');db.release();}
});

test('private buyer review set adds 45 VIN orders without replacing workshop or legacy history',async()=>{
 const rows=(await pool.query("SELECT * FROM trade_orders WHERE id LIKE 'private-demo-v1-order-%' ORDER BY id")).rows;
 assert.equal(rows.length,45);assert.equal(new Set(rows.map(r=>r.buyer_id)).size,9);
 assert.ok(rows.every(r=>r.buyer_organization_id===null&&r.context_mode==='vehicle'&&/^[A-HJ-NPR-Z0-9]{17}$/.test(r.vehicle_snapshot.vin)));
 assert.deepEqual([...new Set(rows.map(r=>r.status))].sort(),['awaiting_customer','cancelled','confirmed','rejected','submitted']);
 for(const row of rows){const vehicle=(await pool.query('SELECT owner_id FROM vehicles WHERE id=$1',[row.vehicle_snapshot.id])).rows[0];assert.equal(vehicle.owner_id,row.buyer_id);}
 const buyer=await call('','POST','session',{persona:'buyer'});ok(buyer);
 const saved=await call(buyer.cookie,'GET','saved-stores');ok(saved);assert.ok(saved.data.stores.length>=3);
 const history=await call(buyer.cookie,'GET','orders');ok(history);assert.equal(history.data.orders.filter((r:any)=>r.id.startsWith('private-demo-v1-')).length,5);
 assert.equal((await call(buyer.cookie,'GET','orders/private-demo-v1-order-02')).status,404);
 const own=await call(buyer.cookie,'GET','orders/private-demo-v1-order-01');ok(own);assert.equal(own.data.order.quote.items[0].quantity,1);assert.ok(own.data.order.vehicle.vin);
 const completed=await call(buyer.cookie,'GET','seller/orders/private-demo-v1-order-37/fulfillment?context=buyer');ok(completed);assert.equal(completed.data.fulfillment.status,'completed');
});

test('private demo is idempotent and does not overwrite edited messages or orders',async()=>{
 const {seedPrivateBuyers}=await import('../src/lib/demo-private-buyers');const db=await pool.connect();
 try{await db.query('BEGIN');await db.query("UPDATE order_messages SET text='Manual test edit' WHERE order_id='private-demo-v1-order-01'");await db.query("UPDATE trade_orders SET buyer_name='Manual buyer name' WHERE id='private-demo-v1-order-01'");await seedPrivateBuyers(db);
 assert.equal((await db.query("SELECT buyer_name FROM trade_orders WHERE id='private-demo-v1-order-01'")).rows[0].buyer_name,'Manual buyer name');assert.equal((await db.query("SELECT text FROM order_messages WHERE order_id='private-demo-v1-order-01'")).rows[0].text,'Manual test edit');assert.equal((await db.query("SELECT count(*)::int n FROM trade_orders WHERE id LIKE 'private-demo-v1-order-%'")).rows[0].n,45);
 }finally{await db.query('ROLLBACK');db.release();}
});

test('seeded inbox has translated unread messages, reading leaves pending order unchanged',async()=>{
 const owner=await call('','POST','session',{persona:'owner'});ok(owner);const inbox=await call(owner.cookie,'GET','inbox?context=seller&limit=100');ok(inbox);
 const row=inbox.data.threads.find((r:any)=>r.orderId==='private-demo-v1-order-02');assert.ok(row);assert.equal(row.unreadCount,1);assert.ok(row.latestMessage.demoText.ar);assert.ok(row.latestMessage.demoText.ru);
 ok(await call(owner.cookie,'GET','orders/'+row.orderId+'/messages?context=seller'));
 const read=await call(owner.cookie,'POST','orders/'+row.orderId+'/messages/read',{context:'seller',messageId:row.latestMessage.id});ok(read);assert.equal(read.data.unreadCount,0);
 const detail=await call(owner.cookie,'GET','orders/'+row.orderId);ok(detail);assert.equal(detail.data.order.status,'submitted');
 await pool.query("DELETE FROM message_receipts WHERE user_id='demo-owner' AND context='seller' AND thread_id=$1",[row.orderId+'-thread']);
});
