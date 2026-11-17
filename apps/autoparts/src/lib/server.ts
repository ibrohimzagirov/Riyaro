import {navigationNotifications} from './navigation-notifications';
import {availableStockSql,availableStockStatusSql} from './reservation-stock';
import {unexpectedErrorResponse} from './unexpected-error';
import {productMessagingRoute} from './product-messaging';
import {DEMO_WORKSHOP_USER,DEMO_WORKSHOP_MEMBERSHIP} from './demo-workshop';
import {workshopRoute} from './workshop';
import {workshopPartnersRoute} from './workshop-partners';
import {actor as workshopActor,need as workshopNeed} from './workshop-common';
import {workshopTradeRoute} from './workshop-trade';
import {workshopCabinetRoute} from './workshop-cabinet';
import { previewAccess } from './preview-access';
import {authenticateLocalAccount,LocalAuthError} from './local-auth';
import {branchAccess} from './branches';
import {publicBranchSql} from './public-branch';
import {WorkspaceError,workspaceIdentity,readWorkspaceState,workspaceRoute,registerLocalAccount} from './workspaces';
import type {Workspace} from './workspace-types';
import {sellerRoute,SellerError} from './seller';
import { vehicleRoute, VehicleError } from './vehicles';
import {offerComparison,priceColumnsSql} from './offer-purchase';
import {getPublicStoreBranch,PublicStoreError} from './public-store';
import {searchMapAddresses,GeocodingError} from './geocoding';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import type { PoolClient } from 'pg';
import { pool } from './db';
import {savedStoresRoute} from './saved-stores';
import { tradingRoute, TradingError } from './trading';
import { messagingRoute, MessagingError } from './messaging';
import { sampleRecords, validateConnectorRecords, type ConnectorRecord } from './connector';

export type DemoUser = { id: string; name: string; role: 'buyer' | 'owner' | 'staff' | 'operator'; organizationId: string | null; workspace: Workspace };
const COOKIE = 'nurtech_local_session';
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_BODY = 256 * 1024;
const loopback = (hostname: string) => ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);
class ApiError extends Error {
  constructor(public code: string, public status = 400, public fields?: unknown) { super(code); }
}
function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  const headers = new Headers(extra);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  headers.set('x-content-type-options', 'nosniff');
  return new Response(JSON.stringify(data), { status, headers });
}
function requireLocalDemo(request: Request): void {
  const url = new URL(request.url);
  const hostHeader = request.headers.get('host');
  let externalOrigin: string | null = null;
  // Next dev may normalize request.url to localhost even when the browser uses 127.0.0.1.
  // Host is browser-controlled authority; accept only explicit loopback hosts on the actual port.
  // This demo is served over local HTTP. Next may derive request.url's scheme from
  // X-Forwarded-Proto, so HTTPS cannot be inferred from that untrusted forwarded value.
  if (hostHeader && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(hostHeader) && url.protocol === 'http:') {
    try {
      const external = new URL(url.protocol + '//' + hostHeader);
      const effectivePort = (value: URL) => value.port || '80';
      if (loopback(external.hostname) && effectivePort(external) === effectivePort(url)) externalOrigin = external.origin;
    } catch { /* Invalid or out-of-range ports never enable local demo. */ }
  }
  if (process.env.NURTECH_LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production' || !loopback(url.hostname) || !externalOrigin) throw new ApiError('DEMO_DISABLED', 403);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    if (request.headers.get('origin') !== externalOrigin) throw new ApiError('INVALID_ORIGIN', 403);
  }
}
const parsedBodies=new WeakMap<Request,Promise<Record<string,unknown>>>();
// Route handlers receive decoded segments from Next. Authorization must use those exact segments.
const canonicalPaths=new WeakMap<Request,readonly string[]>();
async function body(request:Request):Promise<Record<string,unknown>>{let parsed=parsedBodies.get(request);if(!parsed){parsed=parseBody(request);parsedBodies.set(request,parsed);}return parsed;}
async function parseBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new ApiError('INVALID_JSON', 400);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw new ApiError('BODY_TOO_LARGE', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError('INVALID_JSON');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY) { await reader.cancel(); throw new ApiError('BODY_TOO_LARGE', 413); }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new ApiError('INVALID_JSON');
    return parsed as Record<string, unknown>;
  } catch (error) { if (error instanceof ApiError) throw error; throw new ApiError('INVALID_JSON'); }
  finally { reader.releaseLock(); }
}
function tokenHash(request: Request): string | null {
  const raw = request.headers.get('cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
  return createHash('sha256').update(raw).digest('hex');
}
async function currentUser(request: Request, client?: PoolClient, lock = false): Promise<DemoUser | null> {
  const identity=await workspaceIdentity(tokenHash(request),client,lock);
  if(!identity)return null;
  const user=identity.user;
  const expectedAccount=request.headers.get('x-nurtech-account');
  if(expectedAccount&&expectedAccount!==user.id)throw new WorkspaceError('WORKSPACE_CHANGED',409);
  const expected=request.headers.get('x-nurtech-workspace');
  if(expected&&expected!==user.workspace.key)throw new WorkspaceError('WORKSPACE_CHANGED',409);
  await authorizeLegacyRequest(request,user,client);
  if(user.workspace.kind==='store'){
    const path=canonicalPaths.get(request)??[],route=path.join('/');
    if(route!=='fitment/search')await branchAccess(client??pool,user,{expectedBranch:request.headers.get('x-nurtech-branch'),allowNetwork:request.method==='GET',permission:path[0]==='connector'?'seller.connector':path[0]==='store'?'seller.inventory':undefined});
  }
  if(user.workspace.kind==='workshop'&&(canonicalPaths.get(request)??[]).join('/')==='navigation-notifications')await branchAccess(client??pool,user,{expectedBranch:request.headers.get('x-nurtech-branch'),allowNetwork:true});
  return user;
}
/** Enforce workspace boundaries inside the same transaction that holds live session and membership locks. */
async function authorizeLegacyRequest(request:Request,user:DemoUser,client?:PoolClient){
 const url=new URL(request.url),path=canonicalPaths.get(request);
 if(!path)throw new ApiError('NOT_FOUND',404);
 const route=path.join('/');
 const mode=user.workspace.kind;
 const input=['GET','HEAD'].includes(request.method)?{}:await body(request);
 const deny=()=>{throw new WorkspaceError('WORKSPACE_REQUIRED',403);};
 const need=(permission:string)=>{if(!user.workspace.permissions.includes(permission))throw new WorkspaceError('FORBIDDEN',403);};
 if(route==='fitment/search'){
  if(mode!=='personal'&&input.vehicleId)deny();
  return;
 }
 if(path[0]==='product-conversations'){if(mode==='store')need('seller.messages');else if(mode!=='personal')deny();return;}
 if(path[0]==='workshop'){if(mode!=='workshop')deny();return;}
 if(route==='navigation-notifications')return;
 if(path[0]==='saved-stores'){if(mode==='workshop')need('workshop.purchase');else if(mode!=='personal')deny();return;}
 if(mode==='workshop')deny();
 if(mode!=='store')return;
 if(path[0]==='cart'||path[0]==='vehicles'||path[0]==='vehicle-context')deny();
 if(path[0]==='store'){need(request.method==='GET'?'seller.inventory':'organization.manage');return;}
 if(path[0]==='connector'){need('seller.connector');return;}
 if(path[0]==='inbox'||(path[0]==='orders'&&path[2]==='messages')){
  need('seller.messages');const context=request.method==='GET'?url.searchParams.get('context'):input.context;
  if(context==='buyer')deny();return;
 }
 if(path[0]==='fitment'){
  if((path.length===4||path.length===5&&path[4]==='read')&&path[3]==='messages'){need('seller.messages');need('seller.orders');return;}
  need('seller.orders');if(request.method==='GET'&&path.length===2&&url.searchParams.get('context')==='seller')return;
  if(request.method==='GET'&&path.length===3){const own=(await (client??pool).query('SELECT 1 FROM fitment_requests WHERE id=$1 AND organization_id=$2',[path[2],user.organizationId])).rowCount;if(!own)throw new WorkspaceError('REQUEST_NOT_FOUND',404);return;}
  if(request.method==='POST'&&path.length===4&&['reply','reserve'].includes(path[3]))return;deny();
 }
 if(path[0]==='orders'){
  need('seller.orders');
  if(path.length===1){if(request.method!=='GET'||url.searchParams.get('view')!=='seller')deny();return;}
  if(request.method!=='GET'&&!['quote','confirm','reject'].includes(path[2]))deny();
  const own=(await (client??pool).query('SELECT 1 FROM trade_orders WHERE id=$1 AND organization_id=$2',[path[1],user.organizationId])).rowCount;
  if(!own)throw new WorkspaceError('ORDER_NOT_FOUND',404);return;
 }
 if(path[0]==='seller'){
  need(path[1]==='inventory'?'seller.inventory':'seller.orders');
  if(path[1]==='dashboard')need('seller.inventory');
  if(path[1]==='issues'){
   if(request.method==='GET'&&url.searchParams.get('context')==='buyer')deny();
   if(request.method==='POST'&&(path.length===2||input.context==='buyer'))deny();
  }
  if(path[1]==='orders'&&request.method==='GET'&&url.searchParams.get('context')==='buyer')deny();
 }
}
async function requireOwner(request: Request, client?: PoolClient, lock = false): Promise<DemoUser & { organizationId: string }> {
  const user = await currentUser(request, client, lock);
  if (!user) throw new ApiError('AUTH_REQUIRED', 401);
  if (user.role !== 'owner' || !user.organizationId) throw new ApiError('FORBIDDEN', 403);
  return user as DemoUser & { organizationId: string };
}
const offerSelect = `SELECT f.id, f.photos, f.description, f.part_number AS "partNumber", f.brand, f.name, f.category, ${priceColumnsSql}, f.price::text, f.currency, ${availableStockSql} AS quantity,
  ${availableStockStatusSql} AS "stockStatus", b.city, f.branch_id AS "branchId", ${publicBranchSql} AS branch, o.name AS "storeName", f.organization_id AS "organizationId", f.checked_at AS "checkedAt", f.vat_included AS "vatIncluded"
  FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=f.organization_id`;

async function connectorSummary(user:DemoUser) {
  const organizationId=user.organizationId!;const branchIds=(await branchAccess(pool,user,{permission:'seller.connector',allowNetwork:true})).branchIds;
  const connector = (await pool.query('SELECT id,last_import_at AS "lastImportAt" FROM connectors WHERE organization_id=$1 ORDER BY id LIMIT 1', [organizationId])).rows[0];
  if (!connector) throw new ApiError('CONNECTOR_NOT_FOUND', 404);
  const privateOffers = (await pool.query(offerSelect + ' WHERE f.organization_id=$1 AND f.connector_id=$2 AND f.is_fixture=false AND f.branch_id=ANY($3::text[]) ORDER BY f.checked_at DESC, f.id LIMIT 100', [organizationId, connector.id,branchIds])).rows;
  const count = (await pool.query('SELECT count(*)::integer AS count FROM offers WHERE organization_id=$1 AND connector_id=$2 AND is_fixture=false AND branch_id=ANY($3::text[])', [organizationId, connector.id,branchIds])).rows[0].count;
  const recentRuns = (await pool.query('SELECT id,received,changed,skipped,completed_at AS "completedAt" FROM import_runs WHERE organization_id=$1 AND connector_id=$2 AND branch_id=ANY($3::text[]) ORDER BY completed_at DESC LIMIT 5', [organizationId, connector.id,branchIds])).rows;
  return { id: connector.id, type: 'synthetic', status: 'not_connected', mode: 'manual_delta', realCrmConnected: false, publicationEnabled: false,
    lastImportAt: recentRuns[0]?.completedAt??null, privateOfferCount: count, privateOffers, recentRuns, sampleRecords: sampleRecords() };
}
function cookie(value: string, request: Request, clear = false) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : SESSION_SECONDS}${(process.env.NURTECH_PREVIEW_MODE === 'closed-demo' || new URL(request.url).protocol === 'https:') ? '; Secure' : ''}`;
}
async function getStore(request: Request) {
  const user = await currentUser(request);
  if (!user) throw new ApiError('AUTH_REQUIRED', 401);
  if (!['owner', 'staff'].includes(user.role) || !user.organizationId) throw new ApiError('FORBIDDEN', 403);
  const row = (await pool.query('SELECT id,organization_id AS "organizationId",name,city,public_phone AS "publicPhone",description,status,updated_at AS "updatedAt" FROM store_drafts WHERE organization_id=$1', [user.organizationId])).rows[0];
  if (!row) throw new ApiError('STORE_NOT_FOUND', 404);
  return { store: row };
}

async function applyPreview(request: Request, previewId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await requireOwner(request, client, true);
    const access=await branchAccess(client,user,{permission:'seller.connector',newOperation:true});
    const preview = (await client.query('SELECT * FROM connector_previews WHERE id=$1 AND organization_id=$2 FOR UPDATE', [previewId, user.organizationId])).rows[0];
    if (!preview) throw new ApiError('PREVIEW_NOT_FOUND', 404);
    if(preview.branch_id!==access.branch!.id)throw new WorkspaceError('BRANCH_CHANGED',409);
    const organization = (await client.query('SELECT restricted FROM organizations WHERE id=$1 FOR UPDATE', [user.organizationId])).rows[0];
    if (!organization || organization.restricted) throw new ApiError('STORE_RESTRICTED', 403);
    // Serialize all delta runs for a source, not just repeated clicks on one preview.
    await client.query('SELECT id FROM connectors WHERE id=$1 AND organization_id=$2 FOR UPDATE', [preview.connector_id, user.organizationId]);
    const existingRun = (await client.query('SELECT id,received,changed,skipped FROM import_runs WHERE preview_id=$1 AND organization_id=$2', [previewId, user.organizationId])).rows[0];
    if (existingRun) {
      await client.query('COMMIT');
      return { runId: existingRun.id, status: 'already_applied', received: existingRun.received, changed: existingRun.changed, skipped: existingRun.skipped, private: true };
    }
    if (!preview.valid) throw new ApiError('INVALID_PREVIEW', 422);
    if (new Date(preview.expires_at).getTime() <= Date.now()) throw new ApiError('PREVIEW_EXPIRED', 409);
    const records = preview.records as ConnectorRecord[];
    let changed = 0;
    let skipped = 0;
    for (const record of records) {
      const hash = createHash('sha256').update(JSON.stringify(record)).digest('hex');
      const event = (await client.query('SELECT payload_hash FROM connector_events WHERE connector_id=$1 AND event_id=$2', [preview.connector_id, record.eventId])).rows[0];
      if (event) {
        if (event.payload_hash !== hash) throw new ApiError('EVENT_CONFLICT', 409);
        skipped++; continue;
      }
      const prior = (await client.query('SELECT id,source_revision,is_fixture,branch_id FROM offers WHERE connector_id=$1 AND warehouse_id=$2 AND external_offer_id=$3 FOR UPDATE', [preview.connector_id, record.warehouseId, record.externalOfferId])).rows[0];
      if(prior&&prior.branch_id!==access.branch!.id)throw new WorkspaceError('BRANCH_CHANGED',409);
      if (prior?.is_fixture) throw new ApiError('RESERVED_EXTERNAL_ID', 409);
      const stale = !!prior && prior.source_revision >= record.revision;
      if (stale) skipped++;
      else {
        await client.query(`INSERT INTO offers(id,organization_id,connector_id,warehouse_id,external_offer_id,part_number,brand,name,category,price,currency,vat_included,quantity,stock_status,source_revision,source_updated_at,checked_at,is_fixture,published,branch_id)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,now(),false,false,$17)
          ON CONFLICT (connector_id,warehouse_id,external_offer_id) DO UPDATE SET part_number=EXCLUDED.part_number,brand=EXCLUDED.brand,name=EXCLUDED.name,category=EXCLUDED.category,
          price=EXCLUDED.price,currency=EXCLUDED.currency,vat_included=EXCLUDED.vat_included,quantity=EXCLUDED.quantity,stock_status=EXCLUDED.stock_status,
          source_revision=EXCLUDED.source_revision,source_updated_at=EXCLUDED.source_updated_at,checked_at=now(),published=false,is_fixture=false`,
          [prior?.id ?? randomUUID(), user.organizationId, preview.connector_id, record.warehouseId, record.externalOfferId, record.partNumber, record.brand, record.name, record.category, record.price, record.currency, record.vatIncluded, record.quantity, record.stockStatus, record.revision, record.sourceUpdatedAt,access.branch!.id]);
        changed++;
      }
      await client.query('INSERT INTO connector_events(connector_id,event_id,payload_hash,record,disposition) VALUES($1,$2,$3,$4,$5)', [preview.connector_id, record.eventId, hash, record, stale ? 'stale' : 'applied']);
    }
    const runId = randomUUID();
    await client.query('INSERT INTO import_runs(id,preview_id,organization_id,connector_id,received,changed,skipped,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [runId, previewId, user.organizationId, preview.connector_id, records.length, changed, skipped,access.branch!.id]);
    await client.query('UPDATE connector_previews SET applied_at=now() WHERE id=$1 AND organization_id=$2', [previewId, user.organizationId]);
    await client.query('UPDATE connectors SET last_import_at=now() WHERE id=$1 AND organization_id=$2', [preview.connector_id, user.organizationId]);
    await client.query('INSERT INTO audit_events(id,user_id,organization_id,action,entity_id) VALUES($1,$2,$3,$4,$5)', [randomUUID(), user.id, user.organizationId, 'synthetic_import_applied', runId]);
    await client.query('COMMIT');
    return { runId, status: 'applied', received: records.length, changed, skipped, private: true };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function establishSession(request:Request,userId:string,workspaceKey:string):Promise<Response>{
 const raw=randomBytes(32).toString('hex'),hash=createHash('sha256').update(raw).digest('hex');const previous=tokenHash(request);const client=await pool.connect();
 try{await client.query('BEGIN');const allowed=(await client.query('SELECT id FROM demo_users WHERE id=$1 AND enabled=true FOR SHARE',[userId])).rowCount;if(!allowed)throw new ApiError('ACCOUNT_DISABLED',403);
 if(previous)await client.query('DELETE FROM sessions WHERE token_hash=$1',[previous]);
 await client.query('DELETE FROM sessions WHERE expires_at<=now()');
 await client.query("INSERT INTO sessions(token_hash,user_id,workspace_key,expires_at) VALUES($1,$2,$3,now()+$4::integer*interval '1 second')",[hash,userId,workspaceKey,SESSION_SECONDS]);
 const identity=await workspaceIdentity(hash,client,false,true);const state=await readWorkspaceState(hash,client);await client.query('COMMIT');return json({user:identity!.user,...state},200,{'set-cookie':cookie(raw,request)});
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

export async function handleRequest(request: Request, path: string[]): Promise<Response> {
  canonicalPaths.set(request,[...path]);
  try {
    if (process.env.NURTECH_PREVIEW_MODE || process.env.NODE_ENV === 'production') {
      if (!process.env.NURTECH_PREVIEW_MODE) throw new ApiError('DEMO_DISABLED', 403);
      const denied = previewAccess(request);
      if (denied) return denied;
    } else requireLocalDemo(request);
    const route = path.join('/');
    if (route === 'health/deep' && request.method === 'GET') {
      await pool.query('SELECT 1');
      return json({ db: true, mode: 'closed-demo', revision: process.env.REVISION ?? 'local' });
    }
    if(request.method==='GET'&&path.length===3&&path[0]==='public'&&path[1]==='branches')return json(await getPublicStoreBranch(path[2],new URL(request.url).searchParams.get('offerId'),new URL(request.url).searchParams.get('quantity')??undefined));
    if(request.method==='POST'&&route==='maps/search')return json(await searchMapAddresses((await body(request)).query));
    if(path[0]==='workshop-partners')return json(await workshopPartnersRoute(request,path,request.method==='GET'?{}:await body(request),tokenHash(request)));
    if(path[0]==='workshop-messages'&&(path.length===2||path.length===3&&path[2]==='read'))return json(await messagingRoute(request,['orders',path[1],'messages',...path.slice(2)],{body,currentUser:async(req,db)=>{const user=await workshopActor(db,req,tokenHash(req));workshopNeed(user,user.workspace.kind==='workshop'?'workshop.purchase':'seller.messages');return user;}}));
    if(path[0]==='workshop-trade')return json(await workshopTradeRoute(request,path,request.method==='GET'?{}:await body(request),tokenHash(request)));
    if(path[0]==='workshop'&&path[1]!=='jobs')return json(await workshopCabinetRoute(request,path,request.method==='GET'?{}:await body(request),tokenHash(request)));
    if(path[0]==='workspaces')return json(await workspaceRoute(request,path,request.method==='GET'?{}:await body(request),tokenHash(request)));
    if(route==='auth/login'&&request.method==='POST'){const result=await authenticateLocalAccount(await body(request));return await establishSession(request,result.userId,result.workspaceKey);}
    if(route==='registration'&&request.method==='POST'){
      const registered=await registerLocalAccount(await body(request),tokenHash(request));
      return await establishSession(request,registered.userId,registered.workspaceKey);
    }
    if(path[0]==='workshop')return json(await workshopRoute(request,path,{body,currentUser}));
    if(path[0]==='seller')return json(await sellerRoute(request,path,{body,currentUser}));
    if(['vehicles','vehicle-context','fitment'].includes(path[0])) return json(await vehicleRoute(request,path,{body,currentUser}));
    if(route==='navigation-notifications'&&request.method==='GET')return json(await navigationNotifications(request,{currentUser}));
    if(path[0]==='saved-stores')return json(await savedStoresRoute(request,path,{currentUser}));
    if(path[0]==='product-conversations')return json(await productMessagingRoute(request,path,{body,currentUser}));
    if (path[0] === 'inbox' || (path[0] === 'orders' && path[2] === 'messages')) return json(await messagingRoute(request, path, { body, currentUser }));
    if (['cart', 'orders'].includes(path[0])) return json(await tradingRoute(request, path, { body, currentUser }));
    if (request.method === 'GET' && route === 'bootstrap') {
      const identity=await workspaceIdentity(tokenHash(request),undefined,false,true);
      const user=identity?.user??null;
      const workspaceState=user?await readWorkspaceState(tokenHash(request)):null;
      const offers = (await pool.query(offerSelect + ' WHERE f.is_fixture=true AND f.published=true AND o.restricted=false AND o.public_listing=true AND b.status=\'active\' ORDER BY f.id')).rows;
      const organizations = (await pool.query('SELECT id,name,city,true AS demo FROM organizations WHERE restricted=false AND public_listing=true ORDER BY id')).rows;
      return json({ user, workspaceState, demo: true, offers: offers.map(offer => ({...offer, comparisonIdentity: offerComparison(offer)})), organizations, connector: user?.role === 'owner' && !user.workspace.accessLost && !user.workspace.branchAccessLost && user.workspace.permissions.includes('seller.connector') && user.organizationId ? await connectorSummary(user) : null });
    }
    if (route === 'session' && request.method === 'POST') {
      const input = await body(request);
      const personas = { buyer: 'demo-buyer', owner: 'demo-owner', staff: 'demo-staff', operator: 'demo-operator', workshop: DEMO_WORKSHOP_USER } as const;
      if (typeof input.persona !== 'string' || !Object.hasOwn(personas, input.persona)) throw new ApiError('INVALID_PERSONA');
      const id = personas[input.persona as keyof typeof personas];
      const user = (await pool.query('SELECT id,name,role,organization_id AS "organizationId" FROM demo_users WHERE id=$1 AND enabled=true', [id])).rows[0];
      if (!user) throw new ApiError('ACCOUNT_DISABLED', 403);
      const marketplace=Boolean((await pool.query("SELECT 1 FROM audit_events WHERE id='market-demo-v1'")).rowCount);
      const workspaceKey=input.persona==='workshop'?DEMO_WORKSHOP_MEMBERSHIP:marketplace&&input.persona==='owner'?'market-demo-001-persona-owner-store':marketplace&&input.persona==='staff'?'market-demo-001-persona-staff-store':input.persona==='operator'?'operator':input.persona==='owner'?'membership-demo-owner':input.persona==='staff'?'membership-demo-staff':'personal';
      return await establishSession(request,user.id,workspaceKey);
    }
    if (route === 'session' && request.method === 'DELETE') {
      const hash = tokenHash(request);
      if (hash) await pool.query('DELETE FROM sessions WHERE token_hash=$1', [hash]);
      return json({ ok: true }, 200, { 'set-cookie': cookie('', request, true) });
    }
    if (route === 'store' && request.method === 'GET') return json(await getStore(request));
    if (route === 'store' && request.method === 'PATCH') {
      const input = await body(request);
      const fields: { field: string; code: string }[] = [];
      for (const [key, limit] of [['name', 120], ['city', 80], ['description', 1200]] as const) {
        if (typeof input[key] !== 'string' || (key !== 'description' && !String(input[key]).trim()) || String(input[key]).length > limit) fields.push({ field: key, code: 'INVALID_TEXT' });
      }
      if (typeof input.publicPhone !== 'string' || input.publicPhone.length > 30) fields.push({ field: 'publicPhone', code: 'INVALID_PHONE' });
      else if (input.publicPhone.trim()) {
        const parsed = parsePhoneNumberFromString(input.publicPhone, 'SA');
        if (!parsed?.isValid() || parsed.country !== 'SA') fields.push({ field: 'publicPhone', code: 'INVALID_PHONE' });
      }
      if (fields.length) throw new ApiError('INVALID_STORE', 422, fields);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const user = await requireOwner(request, client, true);
        if((await client.query('SELECT created_by FROM organizations WHERE id=$1',[user.organizationId])).rows[0]?.created_by)throw new WorkspaceError('USE_ORGANIZATION_PROFILE',409);
        await client.query('UPDATE store_drafts SET name=$1,city=$2,public_phone=$3,description=$4,updated_at=now() WHERE organization_id=$5', [String(input.name).trim(), String(input.city).trim(), String(input.publicPhone).trim() ? parsePhoneNumberFromString(String(input.publicPhone), 'SA')!.number : '', input.description, user.organizationId]);
        await client.query('INSERT INTO audit_events(id,user_id,organization_id,action,entity_id) VALUES($1,$2,$3,$4,$5)', [randomUUID(), user.id, user.organizationId, 'store_draft_saved', 'draft-' + user.organizationId]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
      return json(await getStore(request));
    }
    if (route === 'connector' && request.method === 'GET') {
      const user = await requireOwner(request);
      return json({ connector: await connectorSummary(user) });
    }
    if (route === 'connector/preview' && request.method === 'POST') {
      const input = await body(request);
      // No full-snapshot marker is accepted; this foundation cannot delete absent records.
      if (input.syncType && input.syncType !== 'delta') throw new ApiError('UNSUPPORTED_SYNC_TYPE');
      const validated = validateConnectorRecords(input.records);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const user = await requireOwner(request, client, true);
        const access=await branchAccess(client,user,{permission:'seller.connector',newOperation:true});
        const connector = (await client.query('SELECT id FROM connectors WHERE organization_id=$1 ORDER BY id LIMIT 1', [user.organizationId])).rows[0];
        if (!connector) throw new ApiError('CONNECTOR_NOT_FOUND', 404);
        const id = randomUUID();
        await client.query('INSERT INTO connector_previews(id,organization_id,connector_id,created_by,records,errors,valid,total,accepted,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [id, user.organizationId, connector.id, user.id, JSON.stringify(validated.records), JSON.stringify(validated.errors), validated.valid, validated.total, validated.accepted,access.branch!.id]);
        await client.query('COMMIT');
        return json({ previewId: id, ...validated });
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    }
    if (route === 'connector/apply' && request.method === 'POST') {
      const input = await body(request);
      if (typeof input.previewId !== 'string' || input.previewId.length > 80) throw new ApiError('INVALID_PREVIEW');
      return json(await applyPreview(request, input.previewId));
    }
    throw new ApiError('NOT_FOUND', 404);
  } catch (error) {
    if(error instanceof PublicStoreError||error instanceof GeocodingError)return json({error:{code:error.code}},error.status);
    if(error instanceof LocalAuthError)return json({error:{code:error.code,...(error.fields?{fields:error.fields}:{})}},error.status);
    if(error instanceof WorkspaceError)return json({error:{code:error.code,...(error.fields?{fields:error.fields}:{}),...(error.details?{details:error.details}:{})}},error.status);
    if(error instanceof SellerError)return json({error:{code:error.code}},error.status);
    if(error instanceof VehicleError) return json({error:{code:error.code,...(error.details?{details:error.details}:{})}},error.status);
    if (error instanceof MessagingError) return json({ error: { code: error.code } }, error.status);
    if (error instanceof TradingError) return json({ error: { code: error.code, ...(error.details ? { details: error.details } : {}) } }, error.status);
    if (error instanceof ApiError) return json({ error: { code: error.code, ...(error.fields ? { fields: error.fields } : {}) } }, error.status);
    // Database diagnostics may contain credentials or private row values; never echo them to clients.
    return unexpectedErrorResponse(request.method);
  }
}
