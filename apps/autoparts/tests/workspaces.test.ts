import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {before,after,test} from 'node:test';

delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_workspaces_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool;
let handle:typeof import('../src/lib/server').handleRequest;
const origin='http://localhost:3000',run='workspaces-'+randomUUID();
const userIds=new Set<string>(),orgIds=new Set<string>(),sessionHashes=new Set<string>();
type Actor={cookie:string;userId:string;workspaceKey:string;organizationId:string|null;participant:string};
async function request(method:string,path:string,input?:unknown,cookie='',expected?:string,canonicalPath?:string[],expectedAccount?:string){const headers=new Headers({host:'localhost:3000',origin});if(input!==undefined)headers.set('content-type','application/json');if(cookie)headers.set('cookie',cookie);if(expected)headers.set('x-nurtech-workspace',expected);if(expectedAccount)headers.set('x-nurtech-account',expectedAccount);const response=await handle(new Request(origin+'/api/'+path,{method,headers,body:input===undefined?undefined:JSON.stringify(input)}),canonicalPath??path.split('?')[0].split('/'));return{status:response.status,data:await response.json(),response};}
function takeCookie(response:Response){const header=response.headers.get('set-cookie');assert.ok(header);assert.match(header,/HttpOnly/);const cookie=header.split(';')[0];sessionHashes.add(createHash('sha256').update(cookie.split('=')[1]).digest('hex'));return cookie;}
const registration=(participant='workshop')=>({participant,name:'Synthetic account '+run,loginContact:randomUUID()+'@example.invalid',idempotencyKey:randomUUID(),...(participant==='vehicle_owner'?{}:{organization:{name:'Synthetic '+participant+' '+run,city:'Riyadh',workPhone:'+966500000000'}})});
async function register(participant='workshop'):Promise<Actor>{const result=await request('POST','registration',registration(participant));assert.equal(result.status,200,JSON.stringify(result.data));userIds.add(result.data.user.id);if(result.data.active.organizationId)orgIds.add(result.data.active.organizationId);return{cookie:takeCookie(result.response),userId:result.data.user.id,workspaceKey:result.data.active.key,organizationId:result.data.active.organizationId,participant};}
async function switchTo(actor:Actor,key:string){const result=await request('POST','workspaces/switch',{workspaceKey:key},actor.cookie);assert.equal(result.status,200,JSON.stringify(result.data));return result.data;}
async function operator(){const result=await request('POST','session',{persona:'operator'});assert.equal(result.status,200);return takeCookie(result.response);}

before(async()=>{const db=await import('../src/lib/db');pool=db.pool;handle=(await import('../src/lib/server')).handleRequest;await db.setupDatabase();assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,testDatabase('nurtech_autoparts_workspaces_test'));await pool.query('DELETE FROM local_registration_limits');});
after(async()=>{if(!pool)return;try{const users=[...userIds],orgs=[...orgIds];await pool.query('DELETE FROM cart_items WHERE buyer_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM carts WHERE buyer_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM vehicle_contexts WHERE owner_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM vehicles WHERE owner_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM organization_events WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM audit_events WHERE user_id=ANY($1::text[]) OR organization_id=ANY($2::text[])',[users,orgs]);await pool.query('DELETE FROM onboarding_requests WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[]) OR token_hash=ANY($2::text[])',[users,[...sessionHashes]]);await pool.query('DELETE FROM store_drafts WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM connectors WHERE organization_id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM organizations WHERE id=ANY($1::text[])',[orgs]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[users]);await pool.query('DELETE FROM local_registration_limits');}finally{await pool.end();}});

test('three initial paths persist unverified contacts and never require VIN',async()=>{
 for(const participant of ['vehicle_owner','store','workshop']){const actor=await register(participant);const result=await request('GET','workspaces',undefined,actor.cookie);assert.equal(result.status,200);assert.equal(result.data.account.initialPath,participant);assert.equal(result.data.account.contactVerified,false);assert.equal(result.data.active.kind,participant==='vehicle_owner'?'personal':participant);assert.equal(result.data.workspaces[0].kind,'personal');const reload=await request('GET','bootstrap',undefined,actor.cookie);assert.equal(reload.data.workspaceState.active.key,actor.workspaceKey);assert.equal(reload.data.user.id,actor.userId);if(participant!=='vehicle_owner'){const profile=await request('GET','workspaces/organization',undefined,actor.cookie);assert.equal(profile.data.organization.status,'draft');assert.equal(profile.data.organization.contactPublished,false);assert.notEqual(profile.data.organization.workPhone,result.data.account.loginContact);assert.equal(profile.data.organization.history.length,1);}}
});

test('registration retries serialize to one identity; changed payload and contact takeover are rejected',async()=>{
 const input=registration('vehicle_owner');const results=await Promise.all([request('POST','registration',input),request('POST','registration',input)]);for(const result of results){assert.equal(result.status,200,JSON.stringify(result.data));takeCookie(result.response);userIds.add(result.data.user.id);}assert.equal(results[0].data.user.id,results[1].data.user.id);assert.equal((await pool.query('SELECT count(*)::int AS count FROM demo_users WHERE login_contact=$1',[input.loginContact])).rows[0].count,1);
 assert.equal((await request('POST','registration',{...input,name:'Changed'})).status,409);const takeover=await request('POST','registration',{...input,idempotencyKey:randomUUID()});assert.equal(takeover.status,409);assert.equal(takeover.data.error.code,'CONTACT_ALREADY_USED');
});

test('participant choice cannot grant operator rights or pass arbitrary membership fields',async()=>{
 for(const mutation of [{participant:'operator'},{role:'operator'},{organizationId:'demo-riyadh'}])assert.equal((await request('POST','registration',{...registration('vehicle_owner'),...mutation})).status,422);
 const bad=await request('POST','registration',{...registration('store'),organization:{name:'Synthetic',city:'Riyadh',workPhone:'invalid'}});assert.equal(bad.status,422);assert.equal(bad.data.error.fields[0].field,'organization.workPhone');
 const actor=await register('vehicle_owner');assert.equal((await request('POST','registration',registration('store'),actor.cookie)).status,409);assert.equal((await request('GET','workspaces/reviews',undefined,actor.cookie)).status,403);
});

test('one account owns multiple private organizations without duplicating personal cart or garage',async()=>{
 const actor=await register('vehicle_owner');const vehicle=await request('POST','vehicles',{vin:'ZZZ00000000000001',nickname:'Personal fixture'},actor.cookie);assert.equal(vehicle.status,200);
 const cart=await request('GET','cart',undefined,actor.cookie);const added=await request('POST','cart/items',{expectedVersion:cart.data.cart.version,offerId:'fixture-1',quantity:1},actor.cookie);assert.equal(added.status,200);
 const input={activity:'workshop',name:'Second workspace '+run,city:'Jeddah',workPhone:'+966500000000',idempotencyKey:randomUUID()};const created=await Promise.all([request('POST','workspaces',input,actor.cookie),request('POST','workspaces',input,actor.cookie)]);for(const result of created)assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(created[0].data.active.key,created[1].data.active.key);const workshop=created[0].data.active;orgIds.add(workshop.organizationId);
 for(const path of ['cart','vehicles','orders','seller/dashboard','store','connector'])assert.equal((await request('GET',path,undefined,actor.cookie)).status,403,path);
 const general=await request('POST','fitment/search',{query:'04152'},actor.cookie);assert.equal(general.status,200);assert.ok(general.data.offers.length);assert.equal((await request('POST','fitment/search',{query:'04152',vehicleId:vehicle.data.vehicle.id,vehicleVersion:vehicle.data.vehicle.version},actor.cookie)).status,403);
 await switchTo(actor,'personal');const restored=await request('GET','cart',undefined,actor.cookie);assert.equal(restored.data.cart.items.length,1);assert.equal((await request('GET','vehicles',undefined,actor.cookie)).data.vehicles.length,1);
 const second=await request('POST','workspaces',{...input,activity:'store',name:'Personal second store',idempotencyKey:randomUUID()},actor.cookie);assert.equal(second.status,200);orgIds.add(second.data.active.organizationId);assert.equal(second.data.account.id,actor.userId);assert.equal(second.data.workspaces.length,3);assert.equal((await request('GET','cart',undefined,actor.cookie)).status,403);assert.equal((await request('GET','seller/dashboard',undefined,actor.cookie)).status,200);assert.equal((await request('GET','vehicles',undefined,actor.cookie)).status,403);
});

test('foreign workspace IDs, stale browser context and revoked memberships fail closed',async()=>{
 const a=await register(),b=await register();assert.equal((await request('POST','workspaces/switch',{workspaceKey:b.workspaceKey},a.cookie)).status,404);
 assert.equal((await request('GET','workspaces/organization',undefined,a.cookie,b.workspaceKey)).status,409);
 const before=(await request('GET','workspaces/organization',undefined,a.cookie)).data.organization;
 const altered=await request('PATCH','workspaces/organization',{expectedVersion:before.version,name:'Cross-tab overwrite',city:before.city,workPhone:before.workPhone,description:''},a.cookie,b.workspaceKey);assert.equal(altered.status,409);assert.equal((await request('GET','workspaces/organization',undefined,a.cookie)).data.organization.name,before.name);
 await pool.query('UPDATE organization_memberships SET enabled=false WHERE id=$1',[a.workspaceKey]);assert.equal((await request('GET','workspaces/organization',undefined,a.cookie)).status,403);assert.equal((await request('GET','cart',undefined,a.cookie)).status,403);const recovery=await request('GET','workspaces',undefined,a.cookie);assert.equal(recovery.status,200);assert.equal(recovery.data.active.accessLost,true);assert.equal(recovery.data.workspaces.length,1);await switchTo(a,'personal');assert.equal((await request('GET','vehicles',undefined,a.cookie)).status,200);
});

test('drafts stay out of public search before and after manual activation; review keeps actor and reason',async()=>{
 const actor=await register('store');let profile=(await request('GET','workspaces/organization',undefined,actor.cookie)).data.organization;const op=await operator();
 const anonymous=await request('GET','bootstrap');assert.equal(anonymous.data.organizations.some((o:{id:string})=>o.id===actor.organizationId),false);const search=await request('POST','fitment/search',{query:''});assert.equal(search.data.storesForCheck.some((o:{id:string})=>o.id===actor.organizationId),false);
 const submit=await request('POST','workspaces/organization/submit',{expectedVersion:profile.version},actor.cookie);assert.equal(submit.status,200);profile=submit.data.organization;assert.equal(profile.status,'in_review');
 assert.equal((await request('POST','workspaces/reviews/'+actor.organizationId,{expectedVersion:profile.version,status:'active',reason:'Self approval'},actor.cookie)).status,403);
 assert.equal((await request('PATCH','workspaces/organization',{expectedVersion:profile.version,name:profile.name,city:profile.city,workPhone:profile.workPhone,description:'Changed while under review'},actor.cookie)).status,409);
 const reviewed=await request('POST','workspaces/reviews/'+actor.organizationId,{expectedVersion:profile.version,status:'active',reason:'Synthetic operator review'},op);assert.equal(reviewed.status,200);profile=reviewed.data.organization;assert.equal(profile.status,'active');assert.equal(profile.contactPublished,false);assert.equal(profile.history.at(-1).reason,'Synthetic operator review');assert.equal(profile.history.at(-1).actorName,'Demo operator');
 assert.equal((await request('GET','bootstrap')).data.organizations.some((o:{id:string})=>o.id===actor.organizationId),false);assert.equal((await request('POST','fitment/search',{query:''})).data.storesForCheck.some((o:{id:string})=>o.id===actor.organizationId),false);
 const suspended=await request('POST','workspaces/reviews/'+actor.organizationId,{expectedVersion:profile.version,status:'suspended',reason:'Synthetic pause'},op);assert.equal(suspended.status,200);assert.equal(suspended.data.organization.status,'suspended');assert.equal((await pool.query('SELECT restricted FROM organizations WHERE id=$1',[actor.organizationId])).rows[0].restricted,true);
 const changes=await request('POST','workspaces/reviews/'+actor.organizationId,{expectedVersion:suspended.data.organization.version,status:'changes_requested',reason:'Synthetic correction'},op);assert.equal(changes.status,200);assert.equal(changes.data.organization.status,'changes_requested');
});

test('concurrent organization edits by separate authorized members yield one version conflict, never a lost update',async()=>{
 const owner=await register(),employee=await register('vehicle_owner');const member=randomUUID();await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions) VALUES($1,$2,$3,'workshop','staff',ARRAY['organization.manage'])",[member,employee.userId,owner.organizationId]);await switchTo(employee,member);const profile=(await request('GET','workspaces/organization',undefined,owner.cookie)).data.organization;const input={expectedVersion:profile.version,name:profile.name,city:profile.city,workPhone:profile.workPhone,description:'Version one'};
 const results=await Promise.all([request('PATCH','workspaces/organization',input,owner.cookie),request('PATCH','workspaces/organization',{...input,description:'Version two'},employee.cookie)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409],JSON.stringify(results.map(r=>r.data)));const final=(await request('GET','workspaces/organization',undefined,owner.cookie)).data.organization;assert.equal(final.version,profile.version+1);assert.equal(final.history.length,2);
 await pool.query("UPDATE organization_memberships SET permissions='{}' WHERE id=$1",[member]);assert.equal((await request('PATCH','workspaces/organization',{...input,expectedVersion:final.version},employee.cookie)).status,403);
});

test('legacy store workspaces deny personal actions and permission revocation affects an existing cookie',async()=>{
 const result=await request('POST','session',{persona:'owner'});const cookie=takeCookie(result.response);assert.equal(result.data.active.kind,'store');for(const path of ['cart','vehicles','orders','inbox?context=buyer'])assert.equal((await request('GET',path,undefined,cookie)).status,403,path);
 assert.equal((await request('POST','workspaces/switch',{workspaceKey:'personal'},cookie)).status,200);assert.equal((await request('GET','store',undefined,cookie)).status,403);assert.equal((await request('GET','cart',undefined,cookie)).status,200);
 assert.equal((await request('POST','workspaces/switch',{workspaceKey:'membership-demo-owner'},cookie)).status,200);const saved=(await pool.query('SELECT permissions FROM organization_memberships WHERE id=$1',['membership-demo-owner'])).rows[0].permissions;
 try{await pool.query("UPDATE organization_memberships SET permissions=ARRAY['seller.orders'] WHERE id='membership-demo-owner'");assert.equal((await request('GET','connector',undefined,cookie)).status,403);assert.equal((await request('GET','seller/inventory',undefined,cookie)).status,403);}finally{await pool.query('UPDATE organization_memberships SET permissions=$1 WHERE id=$2',[saved,'membership-demo-owner']);}
});

test('registration is disabled in production and missing origin never creates an identity',async()=>{
 const count=(await pool.query('SELECT count(*)::int AS count FROM demo_users')).rows[0].count;const input=registration('vehicle_owner');const headers={host:'localhost:3000','content-type':'application/json'};const noOrigin=await handle(new Request(origin+'/api/registration',{method:'POST',headers,body:JSON.stringify(input)}),['registration']);assert.equal(noOrigin.status,403);
 Object.assign(process.env,{NODE_ENV:'production'});try{assert.equal((await request('POST','registration',input)).status,403);}finally{Object.assign(process.env,{NODE_ENV:'test'});}assert.equal((await pool.query('SELECT count(*)::int AS count FROM demo_users')).rows[0].count,count);
});


test('decoded dispatch and workspace authorization use identical path segments',async()=>{
 const login=await request('POST','session',{persona:'owner'});assert.equal(login.status,200);const cookie=takeCookie(login.response);
 for(const [urlPath,dispatchPath] of [['%63art',['cart']],['%76ehicles',['vehicles']],['%6frders',['orders']]] as const){const result=await request('GET',urlPath,undefined,cookie,undefined,[...dispatchPath]);assert.equal(result.status,403,JSON.stringify(result.data));assert.equal(result.data.error.code,'WORKSPACE_REQUIRED');}
 const saved=(await pool.query('SELECT permissions FROM organization_memberships WHERE id=$1',['membership-demo-owner'])).rows[0].permissions;
 try{await pool.query("UPDATE organization_memberships SET permissions=ARRAY['seller.orders'] WHERE id='membership-demo-owner'");const result=await request('GET','%63onnector',undefined,cookie,undefined,['connector']);assert.equal(result.status,403);assert.equal(result.data.error.code,'FORBIDDEN');}finally{await pool.query('UPDATE organization_memberships SET permissions=$1 WHERE id=$2',[saved,'membership-demo-owner']);}
 const workshop=await register();const workshopResult=await request('GET','%63art',undefined,workshop.cookie,undefined,['cart']);assert.equal(workshopResult.status,403);assert.equal(workshopResult.data.error.code,'WORKSPACE_REQUIRED');
});


test('an old personal tab cannot act on a different account after a cross-tab login',async()=>{
 const a=await register('vehicle_owner'),b=await register('vehicle_owner');
 const cart=await request('GET','cart',undefined,b.cookie);assert.equal(cart.status,200);
 const added=await request('POST','cart/items',{expectedVersion:cart.data.cart.version,offerId:'fixture-1',quantity:1},b.cookie);assert.equal(added.status,200);
 const staleCheckout=await request('POST','orders',{cartVersion:added.data.cart.version,idempotencyKey:randomUUID()},b.cookie,'personal',undefined,a.userId);assert.equal(staleCheckout.status,409);assert.equal(staleCheckout.data.error.code,'WORKSPACE_CHANGED');
 assert.equal((await request('GET','cart',undefined,b.cookie)).data.cart.items.length,1);assert.equal((await pool.query('SELECT count(*)::int AS count FROM trade_orders WHERE buyer_id=$1',[b.userId])).rows[0].count,0);
 const orgInput={activity:'workshop',name:'Blocked cross-account organization',city:'Riyadh',workPhone:'+966500000000',idempotencyKey:randomUUID()};
 assert.equal((await request('POST','workspaces',orgInput,b.cookie,'personal',undefined,a.userId)).status,409);
 assert.equal((await request('POST','workspaces/switch',{workspaceKey:'personal'},b.cookie,'personal',undefined,a.userId)).status,409);
 const recovered=await request('GET','workspaces',undefined,b.cookie,'personal',undefined,a.userId);assert.equal(recovered.status,200);assert.equal(recovered.data.account.id,b.userId);
 assert.equal((await pool.query('SELECT count(*)::int AS count FROM organization_memberships WHERE user_id=$1',[b.userId])).rows[0].count,0);
});
