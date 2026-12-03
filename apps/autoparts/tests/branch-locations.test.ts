import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {before,after,test} from 'node:test';
delete process.env.DATABASE_URL;
const database=testDatabase('nurtech_autoparts_locations_test');
Object.assign(process.env,{PGDATABASE:database,PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool,ws:typeof import('../src/lib/workspaces'),publicStore:typeof import('../src/lib/public-store');
const users:string[]=[],orgs:string[]=[],orders:string[]=[];
type Actor={id:string;hash:string;workspace:string;org:string|null;contact:string;branch:string|null};
const confirmed={address:'Synthetic customer pickup address',district:'Synthetic district',latitude:24.1234567,longitude:46.7654321,locationConfirmed:true,pickupAvailable:true,workPhone:'+966500000000',hours:'08:00–18:00',entranceNote:'Synthetic entrance'};
async function account(participant='store',branch:Record<string,unknown>={}):Promise<Actor>{const contact=randomUUID()+'@example.invalid';const result=await ws.registerLocalAccount({participant,name:'Location fixture',loginContact:contact,idempotencyKey:randomUUID(),...(participant==='vehicle_owner'?{}:{organization:{name:'Synthetic location '+randomUUID(),city:'Riyadh',workPhone:'+966500000001',branch:{name:'Primary point',address:'',pickupAvailable:false,...branch}}})},null);users.push(result.userId);const hash=createHash('sha256').update(randomUUID()).digest('hex');await pool.query("INSERT INTO sessions(token_hash,user_id,workspace_key,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[hash,result.userId,result.workspaceKey]);const state=await ws.readWorkspaceState(hash);if(state.active.organizationId)orgs.push(state.active.organizationId);return{id:result.userId,hash,workspace:result.workspaceKey,org:state.active.organizationId,contact,branch:state.active.selectedBranchId??null};}
async function call(actor:Actor,method:string,path:string,input:Record<string,unknown>={}){return await ws.workspaceRoute(new Request('http://localhost:3000/api/'+path,{method}),path.split('/'),input,actor.hash) as any;}
async function fails(action:Promise<unknown>,code:string){await assert.rejects(action,(error:any)=>error.code===code);}
async function branch(actor:Actor,id=actor.branch){return(await call(actor,'GET','workspaces/branches')).branches.find((row:any)=>row.id===id);}
async function patch(actor:Actor,fields:Record<string,unknown>,id=actor.branch){const current=await branch(actor,id);return(await call(actor,'PATCH','workspaces/branches/'+id,{expectedVersion:current.version,...fields})).branch;}
async function offer(actor:Actor,branchId:string,price:string|null='50.00'){const id=randomUUID();await pool.query("INSERT INTO offers SELECT (jsonb_populate_record(NULL::offers,to_jsonb(f)||jsonb_build_object('id',$1::text,'external_offer_id',$1::text,'organization_id',$2::text,'connector_id',$3::text,'branch_id',$4::text,'price',$5::numeric))).* FROM offers f WHERE id='fixture-1'",[id,actor.org,'connector-'+actor.org,branchId,price]);return id;}
async function publish(actor:Actor){await pool.query("UPDATE organizations SET public_listing=true,restricted=false,review_status='active',description='Approved synthetic public description' WHERE id=$1",[actor.org]);}
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;assert.equal(db.connectionOptions.database,database);await db.setupDatabase();ws=await import('../src/lib/workspaces');publicStore=await import('../src/lib/public-store');await pool.query('DELETE FROM local_registration_limits');});
after(async()=>{if(!pool)return;try{await pool.query('DELETE FROM trade_orders WHERE id=ANY($1::text[])',[orders]);await pool.query('DELETE FROM offers WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM organization_events WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM audit_events WHERE organization_id=ANY($1::text[]) OR user_id=ANY($2::text[])',[orgs,users]);await pool.query('DELETE FROM onboarding_requests WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM store_drafts WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM connectors WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM organizations WHERE id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[users]);await pool.query('DELETE FROM local_registration_limits');}finally{await pool.end();}});

test('an incomplete first branch stays a draft; explicit confirmation validates both coordinates and address',async()=>{
 const owner=await account();const saved=await branch(owner);assert.equal(saved.address,'');assert.equal(saved.latitude,null);assert.equal(saved.longitude,null);assert.equal(saved.locationConfirmed,false);
 for(const fields of [{latitude:91,longitude:46},{latitude:24,longitude:181},{latitude:'NaN',longitude:46},{latitude:24,longitude:null},{latitude:'',longitude:46},{latitude:0,longitude:0,locationConfirmed:true,address:'Synthetic'}])await fails(patch(owner,fields),fields.locationConfirmed?'LOCATION_CONFIRMATION_REQUIRED':'INVALID_COORDINATES');
 await fails(patch(owner,{latitude:24,longitude:46,locationConfirmed:true}),'LOCATION_CONFIRMATION_REQUIRED');
 await fails(patch(owner,{locationConfirmed:'true'}),'INVALID_LOCATION_CONFIRMATION');
 assert.equal((await branch(owner)).version,saved.version);
 const ready=await patch(owner,{...confirmed,latitude:'٢٤٫١٢٣٤٥٦٧',longitude:'۴۶٫۷۶۵۴۳۲۱',workPhone:'٠٥٠٠٠٠٠٠٠٠'});assert.equal(ready.latitude,24.1234567);assert.equal(ready.longitude,46.7654321);assert.equal(ready.workPhone,'+966500000000');assert.equal(ready.locationConfirmed,true);assert.equal(ready.locationUpdatedBy,owner.id);assert.ok(ready.locationConfirmedAt);assert.ok(ready.locationUpdatedAt);
});

test('store and workshop first branches retain their own confirmed locations, hours and explicit public phone after a new session',async()=>{
 const store=await account('store',confirmed),workshop=await account('workshop',{...confirmed,latitude:21.5,longitude:39.2,workPhone:'+966500000002'});
 for(const actor of [store,workshop]){const hash=createHash('sha256').update(randomUUID()).digest('hex');await pool.query("INSERT INTO sessions(token_hash,user_id,workspace_key,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[hash,actor.id,actor.workspace]);const state=await ws.readWorkspaceState(hash);const point=state.active.branches?.find(row=>row.id===actor.branch);assert.ok(point);assert.equal(point.hours,confirmed.hours);assert.equal(point.locationConfirmed,true);assert.equal(point.latitude,actor===store?confirmed.latitude:21.5);assert.equal(point.workPhone,actor===store?confirmed.workPhone:'+966500000002');assert.notEqual(point.workPhone,actor.contact);}
 const draft=await account('store');assert.equal((await branch(draft)).locationConfirmed,false);await fails(publicStore.getPublicStoreBranch(store.branch!),'BRANCH_UNAVAILABLE');await fails(publicStore.getPublicStoreBranch(workshop.branch!),'BRANCH_UNAVAILABLE');
});

test('location changes need new confirmation, preserve precision and audit actor, and never rewrite an old order snapshot',async()=>{
 const owner=await account('store',confirmed),buyer=await account('vehicle_owner');const original=await branch(owner);const orderId=randomUUID();orders.push(orderId);await pool.query("INSERT INTO trade_orders(id,buyer_id,organization_id,branch_id,buyer_name,recipient_snapshot,status,current_version) VALUES($1,$2,$3,$4,'Synthetic buyer',$5,'submitted',1)",[orderId,buyer.id,owner.org,owner.branch,{branch:{id:owner.branch,address:original.address,latitude:original.latitude,longitude:original.longitude}}]);
 const renamed=await patch(owner,{name:'Renamed point'});assert.equal(renamed.locationConfirmed,true);assert.equal(renamed.locationConfirmedAt,original.locationConfirmedAt);
 const phoneChanged=await patch(owner,{workPhone:'+966500000002'});assert.equal(phoneChanged.locationConfirmedAt,original.locationConfirmedAt);
 const moved=await patch(owner,{latitude:24.1234568});assert.equal(moved.locationConfirmed,false);assert.equal(moved.locationConfirmedAt,null);assert.equal(moved.latitude,24.1234568);
 await fails(call(owner,'PATCH','workspaces/branches/'+owner.branch,{expectedVersion:original.version,locationConfirmed:true}),'VERSION_CONFLICT');
 let restored=await patch(owner,{locationConfirmed:true});assert.equal(restored.locationConfirmed,true);
 for(const fields of [{address:'Moved address'},{district:'Moved district'},{entranceNote:'Different entrance'},{city:'Jeddah'}]){assert.equal((await patch(owner,fields)).locationConfirmed,false);restored=await patch(owner,{locationConfirmed:true});assert.equal(restored.locationUpdatedBy,owner.id);}
 const events=(await pool.query("SELECT actor_id,snapshot FROM branch_events WHERE branch_id=$1 AND action='branch_updated'",[owner.branch])).rows;assert.ok(events.length>=10);assert.ok(events.every(row=>row.actor_id===owner.id));
 const snapshot=(await pool.query('SELECT recipient_snapshot FROM trade_orders WHERE id=$1',[orderId])).rows[0].recipient_snapshot.branch;assert.equal(snapshot.address,original.address);assert.equal(snapshot.latitude,original.latitude);
});

test('an explicitly authorized employee can edit only their assigned location; role management and revoked scopes stay denied',async()=>{
 const owner=await account('store',confirmed),staff=await account('vehicle_owner');const second=(await call(owner,'POST','workspaces/branches',{name:'Second',city:'Jeddah',...confirmed,latitude:21.5,longitude:39.2})).branch;
 const invite=await call(owner,'POST','workspaces/invitations',{recipientContact:staff.contact,branchIds:[owner.branch],permissions:['branches.read','branches.manage']});const accepted=await call(staff,'POST','workspaces/invitations/accept',{invitationId:invite.invitation.id});await call(staff,'POST','workspaces/switch',{workspaceKey:accepted.workspaceKey});staff.workspace=accepted.workspaceKey;staff.org=owner.org;staff.branch=owner.branch;
 const changed=await patch(staff,{entranceNote:'Authorized staff entrance'});assert.equal(changed.locationUpdatedBy,staff.id);assert.equal(changed.locationConfirmed,false);
 await fails(call(staff,'PATCH','workspaces/branches/'+second.id,{expectedVersion:second.version,address:'Foreign branch'}),'BRANCH_NOT_FOUND');
 await fails(call(staff,'PATCH','workspaces/branches/'+owner.branch,{expectedVersion:changed.version,status:'archived'}),'FORBIDDEN');
 let member=(await call(owner,'GET','workspaces/team')).members.find((row:any)=>row.id===staff.workspace);await call(owner,'PATCH','workspaces/team/'+staff.workspace,{expectedVersion:member.version,branchIds:[second.id],permissions:['branches.read','branches.manage']});
 await fails(call(staff,'PATCH','workspaces/branches/'+owner.branch,{expectedVersion:changed.version,address:'Old tab'}),'BRANCH_ACCESS_REVOKED');
 await call(staff,'POST','workspaces/branch-context',{branchId:second.id});staff.branch=second.id;assert.equal((await patch(staff,{entranceNote:'Assigned second entrance'})).locationUpdatedBy,staff.id);
 member=(await call(owner,'GET','workspaces/team')).members.find((row:any)=>row.id===staff.workspace);await call(owner,'PATCH','workspaces/team/'+staff.workspace,{expectedVersion:member.version,permissions:['branches.read']});await fails(patch(staff,{address:'Permission removed'}),'FORBIDDEN');
});

test('public profile binds exactly to the offered branch and uses its own prices and contact, excluding private data and unpublished points',async()=>{
 const owner=await account('store',confirmed);const first=await offer(owner,owner.branch!,'50.00');const second=(await call(owner,'POST','workspaces/branches',{name:'Synthetic branch B',city:'Jeddah',...confirmed,address:'Synthetic B pickup',workPhone:'+966500000002',latitude:21.5,longitude:39.2})).branch;const secondOffer=await offer(owner,second.id,'49.50'),onRequest=await offer(owner,second.id,null);const draft=(await call(owner,'POST','workspaces/branches',{name:'Unconfirmed hidden sibling',city:'Riyadh',address:'SECRET DRAFT ADDRESS',workPhone:'+966500000003',pickupAvailable:true})).branch;await offer(owner,draft.id);await publish(owner);
 await pool.query("UPDATE store_drafts SET description='SECRET UNREVIEWED DESCRIPTION' WHERE organization_id=$1",[owner.org]);
 const card=await publicStore.getPublicStoreBranch(second.id,secondOffer);assert.equal(card.branch.id,second.id);assert.equal(card.branch.address,'Synthetic B pickup');assert.equal(card.branch.workPhone,'+966500000002');assert.equal(card.branch.latitude,21.5);assert.equal(card.branch.locationStatus,'ready');assert.equal(card.branch.locationAvailable,true);assert.equal(card.offerId,secondOffer);assert.equal(card.store.description,'Approved synthetic public description');assert.deepEqual(card.store.specialization.brands,['Toyota']);assert.equal(card.offers[0].purchaseTerms.totalPrice,'49.50');assert.equal(card.offers.find(row=>row.id===onRequest)?.purchaseTerms.totalPrice,null);assert.equal(card.offers.find(row=>row.id===onRequest)?.purchaseTerms.priceState,'on_request');assert.ok(card.offers.every(row=>row.branchId===second.id));assert.ok(!card.offers.some(row=>row.id===first));assert.deepEqual(new Set(card.branches.map(row=>row.id)),new Set([owner.branch,second.id]));
 const json=JSON.stringify(card);for(const secret of [owner.contact,'SECRET DRAFT ADDRESS','SECRET UNREVIEWED DESCRIPTION','actor_id','locationUpdatedBy','warehouse','loginContact','source_payload'])assert.ok(!json.includes(secret),secret);
 await fails(publicStore.getPublicStoreBranch(second.id,first),'OFFER_BRANCH_MISMATCH');await fails(publicStore.getPublicStoreBranch(second.id,'missing-offer'),'OFFER_BRANCH_MISMATCH');
 const firstCard=await publicStore.getPublicStoreBranch(owner.branch!,first);assert.equal(firstCard.branch.address,confirmed.address);assert.equal(firstCard.offers[0].price,'50.00');
 await patch(owner,{status:'archived'},second.id);await fails(publicStore.getPublicStoreBranch(second.id,secondOffer),'BRANCH_UNAVAILABLE');
});

test('legacy or unconfirmed cards have no destination or contacts; private organizations and nonpickup warehouses never leak location',async()=>{
 const owner=await account('store',{...confirmed,locationConfirmed:false});const id=await offer(owner,owner.branch!);await publish(owner);
 const hidden=await publicStore.getPublicStoreBranch(owner.branch!,id);for(const key of ['address','latitude','longitude'] as const)assert.equal(hidden.branch[key],null);for(const key of ['district','entranceNote','workPhone','hours'] as const)assert.equal(hidden.branch[key],'');assert.equal(hidden.branch.locationStatus,'unconfirmed');assert.equal(hidden.offers.length,1);
 await patch(owner,{locationConfirmed:true});assert.equal((await publicStore.getPublicStoreBranch(owner.branch!,id)).branch.locationAvailable,true);
 await patch(owner,{pickupAvailable:false});const warehouse=await publicStore.getPublicStoreBranch(owner.branch!,id);assert.equal(warehouse.branch.locationStatus,'no_pickup');assert.equal(warehouse.branch.address,null);assert.equal(warehouse.branch.latitude,null);assert.equal(warehouse.branch.workPhone,'');
 await patch(owner,{pickupAvailable:true,address:'Moved unconfirmed address'});assert.equal((await publicStore.getPublicStoreBranch(owner.branch!,id)).branch.locationAvailable,false);
 await pool.query('UPDATE organizations SET public_listing=false WHERE id=$1',[owner.org]);await fails(publicStore.getPublicStoreBranch(owner.branch!,id),'BRANCH_UNAVAILABLE');await publish(owner);await pool.query("UPDATE organizations SET review_status='draft' WHERE id=$1",[owner.org]);await fails(publicStore.getPublicStoreBranch(owner.branch!,id),'BRANCH_UNAVAILABLE');
 const legacy=await publicStore.getPublicStoreBranch('branch-demo-riyadh','fixture-1');assert.equal(legacy.branch.latitude,null);assert.equal(legacy.branch.locationAvailable,false);assert.equal(legacy.branch.workPhone,'');
});


test('public offer keeps the requested quantity and recomputes each branch from its own current pack price',async()=>{
 const owner=await account('store',confirmed),first=await offer(owner,owner.branch!,'42.00');const second=(await call(owner,'POST','workspaces/branches',{name:'Quantity branch B',city:'Jeddah',...confirmed,latitude:21.5,longitude:39.2})).branch;const secondOffer=await offer(owner,second.id,'70.00');await pool.query('UPDATE offers SET sale_pack_quantity=2 WHERE id=$1',[secondOffer]);await publish(owner);
 const card=await publicStore.getPublicStoreBranch(owner.branch!,first,'٢');assert.equal(card.requestedQuantity,2);assert.equal(card.offers[0].purchaseTerms.totalPrice,'84.00');assert.equal(card.offers[0].purchaseTerms.purchaseQuantity,2);
 const other=await publicStore.getPublicStoreBranch(second.id,secondOffer,2);assert.equal(other.offers[0].purchaseTerms.totalPrice,'70.00');assert.equal(other.offers[0].purchaseTerms.salePacks,1);assert.equal(other.offers[0].purchaseTerms.purchaseQuantity,2);
 assert.equal((await publicStore.getPublicStoreBranch(owner.branch!,first)).offers[0].purchaseTerms.totalPrice,'42.00');
 for(const quantity of [0,-1,'1.5','1000',null,'invalid'])await fails(publicStore.getPublicStoreBranch(owner.branch!,first,quantity),'INVALID_QUANTITY');
});
