import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import type {PoolClient} from 'pg';
import type {DemoUser} from './server';
import type {BranchSummary,BranchState,WarehouseSummary,InvitationSummary,TeamMember,FirstBranchInput} from './branch-types';
import {WorkspaceError} from './workspaces';
import {normalizeSearch} from './search';
type DB=Pick<PoolClient,'query'>;
type Actor={user:DemoUser;raw:Record<string,any>};
import {branchPermissions,assignablePermissions} from './branch-types';
export {branchPermissions,assignablePermissions} from './branch-types';
function fail(code:string,status=422):never{throw new WorkspaceError(code,status);}
function fields(input:Record<string,unknown>,allowed:string[]){if(Object.keys(input).some(key=>!allowed.includes(key)))fail('INVALID_INPUT');}
function text(value:unknown,max=120,optional=false){if(optional&&(value===undefined||value===null))return '';if(typeof value!=='string'||(!optional&&!value.trim())||value.length>max||/[\u0000-\u001f\u007f]/.test(value))fail('INVALID_BRANCH_INPUT');return value.trim();}
function phone(value:unknown){const raw=normalizeSearch(text(value,40,true));if(!raw)return '';const parsed=parsePhoneNumberFromString(raw,'SA');if(!parsed?.isValid()||parsed.country!=='SA')fail('INVALID_PHONE');return parsed.number;}
function expectedVersion(value:unknown,actual:number){if(!Number.isInteger(value)||Number(value)<1)fail('INVALID_VERSION');if(value!==actual)fail('VERSION_CONFLICT',409);}
function uniqueStrings(value:unknown,max=100):string[]{if(!Array.isArray(value)||value.length>max||value.some(x=>typeof x!=='string'||!x||x.length>120))fail('INVALID_INPUT');return [...new Set(value)] as string[];}
function validatePermissions(value:unknown){const values=uniqueStrings(value,40);if(values.some(p=>!assignablePermissions.includes(p)))fail('INVALID_PERMISSION');return values;}
function toBranch(row:Record<string,any>):BranchSummary{return{id:row.id,organizationId:row.organization_id,name:row.name,city:row.city,address:row.address,latitude:row.latitude===null?null:Number(row.latitude),longitude:row.longitude===null?null:Number(row.longitude),district:row.district??'',entranceNote:row.entrance_note??'',locationConfirmed:row.location_confirmed===true,locationConfirmedAt:row.location_confirmed_at?new Date(row.location_confirmed_at).toISOString():null,locationUpdatedAt:row.location_updated_at?new Date(row.location_updated_at).toISOString():null,locationUpdatedBy:row.location_updated_by??null,workPhone:row.work_phone,hours:row.hours,pickupAvailable:row.pickup_available,status:row.status,version:row.version,isPrimary:row.is_primary};}
async function audit(db:DB,org:string,user:string|null,action:string,snapshot:unknown,branch:string|null=null){await db.query('INSERT INTO branch_events(id,organization_id,branch_id,actor_id,action,snapshot) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),org,branch,user,action,snapshot]);}
/** Creates only location metadata: never copies quantities or offer rows. */
export async function ensureOrganizationBranches(db:DB,organizationId:string,first?:FirstBranchInput){
 const org=(await db.query('SELECT * FROM organizations WHERE id=$1 FOR UPDATE',[organizationId])).rows[0];if(!org)fail('ORGANIZATION_NOT_FOUND',404);
 const existing=(await db.query('SELECT id FROM organization_branches WHERE organization_id=$1 AND is_primary',[organizationId])).rows[0];if(existing)return existing.id as string;
 const id='branch-'+organizationId,warehouseId='warehouse-'+organizationId;
 const location=locationInput(first??{});const hasLocation=Boolean(first&&(first.address||first.latitude!==undefined||first.longitude!==undefined));
 await db.query(`INSERT INTO organization_branches(id,organization_id,name,city,address,work_phone,pickup_available,is_primary,hours,district,entrance_note,latitude,longitude,location_confirmed,location_confirmed_at,location_updated_at,location_updated_by)
 VALUES($1,$2,$3,$4,$5,$6,$7,true,$8,$9,$10,$11,$12,$13,CASE WHEN $13 THEN now() ELSE NULL END,CASE WHEN $14 THEN now() ELSE NULL END,$15)`,[id,organizationId,first?.name??org.name.en??org.name.ar??org.name.ru,org.city,location.address,first?.workPhone??org.work_phone,first?.pickupAvailable??false,first?.hours??'',location.district,location.entranceNote,location.latitude,location.longitude,location.locationConfirmed,hasLocation,hasLocation?org.created_by:null]);
 await db.query('INSERT INTO organization_warehouses(id,organization_id,name) VALUES($1,$2,$3)',[warehouseId,organizationId,'Main warehouse']);
 await db.query('INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) VALUES($1,$2,$3)',[organizationId,id,warehouseId]);
 // Initial legacy fixtures are seeded after migrations on a fresh database.
 await db.query("UPDATE organization_memberships SET permissions=ARRAY(SELECT DISTINCT unnest(permissions||$2::text[])) WHERE organization_id=$1 AND role='owner'",[organizationId,branchPermissions]);
 await db.query("UPDATE organization_memberships SET permissions=ARRAY(SELECT DISTINCT unnest(permissions||ARRAY['branches.read','stock.read'])) WHERE organization_id=$1 AND role='staff'",[organizationId]);
 return id;
}
export async function bootstrapOrganizationBranches(db:DB){const rows=(await db.query('SELECT id FROM organizations WHERE NOT EXISTS(SELECT 1 FROM organization_branches b WHERE b.organization_id=organizations.id AND b.is_primary) ORDER BY id')).rows;for(const row of rows)await ensureOrganizationBranches(db,row.id);}
export function parseFirstBranch(value:unknown):FirstBranchInput|undefined{
 if(value===undefined)return undefined;if(!value||typeof value!=='object'||Array.isArray(value))fail('INVALID_BRANCH_INPUT');const input=value as Record<string,unknown>;fields(input,['name','address','pickupAvailable','workPhone','hours','district','entranceNote','latitude','longitude','locationConfirmed']);if(typeof input.pickupAvailable!=='boolean')fail('INVALID_BRANCH_INPUT');
 const location=locationInput(input);const result:FirstBranchInput={name:text(input.name),address:location.address,pickupAvailable:input.pickupAvailable,...(input.workPhone===undefined?{}:{workPhone:phone(input.workPhone)})};
 for(const key of ['district','entranceNote','latitude','longitude','locationConfirmed'] as const)if(input[key]!==undefined)Object.assign(result,{[key]:location[key]});
 if(input.hours!==undefined)result.hours=text(input.hours,400,true);return result;
}
/** Decimal coordinates retain seven stored decimal places and accept Arabic/Persian digits. Empty means absent, never zero. */
function coordinate(value:unknown,limit:number):number|null{
 if(value===undefined||value===null||value==='')return null;
 let parsed:unknown=value;
 if(typeof value==='string'){const raw=normalizeSearch(value).replace(/[٫,]/g,'.');if(!/^-?\d{1,3}(?:\.\d{1,7})?$/.test(raw))fail('INVALID_COORDINATES');parsed=Number(raw);}
 if(typeof parsed!=='number'||!Number.isFinite(parsed)||Math.abs(parsed)>limit)fail('INVALID_COORDINATES');return Number(parsed.toFixed(7));
}
function locationInput(input:Record<string,unknown>|FirstBranchInput,old?:Record<string,any>){
 const value=input as Record<string,unknown>,pick=(key:string,dbKey=key)=>value[key]===undefined?old?.[dbKey]:value[key];
 const address=text(pick('address'),400,true),district=text(pick('district'),120,true),entranceNote=text(pick('entranceNote','entrance_note'),400,true);
 const latitude=coordinate(pick('latitude'),90),longitude=coordinate(pick('longitude'),180);if((latitude===null)!==(longitude===null))fail('INVALID_COORDINATES');
 if(value.locationConfirmed!==undefined&&typeof value.locationConfirmed!=='boolean')fail('INVALID_LOCATION_CONFIRMATION');
 const changed=!old||address!==old.address||district!==(old.district??'')||entranceNote!==(old.entrance_note??'')||latitude!==(old.latitude===null?null:Number(old.latitude))||longitude!==(old.longitude===null?null:Number(old.longitude))||value.city!==undefined&&value.city!==old.city;
 const locationConfirmed=value.locationConfirmed===undefined?Boolean(old?.location_confirmed&&!changed):value.locationConfirmed===true;
 if(locationConfirmed&&(!address||latitude===null||longitude===null||latitude===0&&longitude===0))fail('LOCATION_CONFIRMATION_REQUIRED');
 return{address,district,entranceNote,latitude,longitude,locationConfirmed,locationChanged:changed||value.locationConfirmed!==undefined&&value.locationConfirmed!==old?.location_confirmed};
}

async function membership(db:DB,user:DemoUser,lock=false){
 if(!user.workspace.membershipId||!user.workspace.organizationId)fail('WORKSPACE_REQUIRED',403);
 const row=(await db.query(`SELECT m.*,o.activities,u.role AS actor_role,u.organization_id AS actor_organization_id,u.enabled AS actor_enabled FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id JOIN demo_users u ON u.id=m.user_id WHERE m.id=$1 AND m.user_id=$2 AND m.organization_id=$3 ${lock?'FOR SHARE OF m':''}`,[user.workspace.membershipId,user.id,user.workspace.organizationId])).rows[0];
 if(!row?.enabled||!row.actor_enabled||!row.activities.includes(row.activity)||row.legacy_bound&&(row.actor_organization_id!==row.organization_id||!['owner','staff'].includes(row.actor_role)))fail('WORKSPACE_ACCESS_REVOKED',403);if(row.legacy_bound){const downgraded=row.role==='owner'&&row.actor_role==='staff';row.role=row.actor_role;if(downgraded)row.permissions=row.permissions.filter((p:string)=>['branches.read','stock.read','seller.orders','seller.inventory','seller.messages'].includes(p));}return row;
}
async function allowedRows(db:DB,member:Record<string,any>){
 if(member.role==='owner')return(await db.query('SELECT b.*,$2::text[] AS granted_permissions FROM organization_branches b WHERE organization_id=$1 ORDER BY is_primary DESC,created_at,id',[member.organization_id,member.permissions])).rows;
 if(!member.branch_scope_configured)return(await db.query('SELECT b.*,$2::text[] AS granted_permissions FROM organization_branches b WHERE organization_id=$1 AND is_primary ORDER BY id',[member.organization_id,member.permissions])).rows;
 return(await db.query('SELECT b.*,g.permissions AS granted_permissions FROM organization_branches b JOIN membership_branch_grants g ON g.branch_id=b.id AND g.organization_id=b.organization_id WHERE g.membership_id=$1 AND b.organization_id=$2 ORDER BY b.is_primary DESC,b.created_at,b.id',[member.id,member.organization_id])).rows;
}
export async function readBranchState(db:DB,member:Record<string,any>,sessionHash:string|null):Promise<BranchState>{
 const rows=await allowedRows(db,member);const saved=sessionHash?(await db.query('SELECT branch_id FROM session_branch_contexts WHERE session_hash=$1 AND workspace_key=$2',[sessionHash,member.id])).rows[0]:undefined;
 const selected=saved?saved.branch_id:(rows.find(row=>row.is_primary&&row.status==='active')??rows.find(row=>row.status==='active')??rows[0])?.id??null;
 if(!saved&&sessionHash)await db.query('INSERT INTO session_branch_contexts(session_hash,workspace_key,organization_id,branch_id) VALUES($1,$2,$3,$4) ON CONFLICT(session_hash,workspace_key) DO NOTHING',[sessionHash,member.id,member.organization_id,selected]);
 const current=rows.find(row=>row.id===selected);const effective=(selected===null?rows.flatMap(row=>row.granted_permissions):current?.granted_permissions??[]).filter((p:string)=>member.permissions.includes(p));
 return{branches:rows.map(toBranch),selectedBranchId:selected,branchPermissions:[...new Set<string>(effective)],...(selected!==null&&!current?{branchAccessLost:true as const}:{})};
}
export async function allowedBranchIds(db:DB,user:DemoUser,permission?:string):Promise<string[]>{const member=await membership(db,user,true);return(await allowedRows(db,member)).filter(row=>!permission||(member.permissions.includes(permission)&&row.granted_permissions.includes(permission))).map(row=>row.id);}
/** Call inside the document transaction; membership and branch shared locks serialize live revocation/archive. */
export async function branchAccess(db:DB,user:DemoUser,options:{branchId?:string|null;permission?:string;expectedBranch?:string|null;newOperation?:boolean;allowNetwork?:boolean}={}){
 const member=await membership(db,user,true);const selected=user.workspace.selectedBranchId??null;
 if(options.expectedBranch!==undefined&&options.expectedBranch!==null&&options.expectedBranch!==(selected??'network'))fail('BRANCH_CHANGED',409);
 if(user.workspace.branchAccessLost)fail('BRANCH_ACCESS_REVOKED',403);
 const id=options.branchId===undefined?selected:options.branchId;
 if(id===null){if(!options.allowNetwork)fail('BRANCH_REQUIRED',409);return{branch:null,branchIds:await allowedBranchIds(db,user,options.permission)};}
 const permitted=(await allowedRows(db,member)).find(row=>row.id===id);if(!permitted)fail('BRANCH_NOT_FOUND',404);
 if(options.permission&&(!member.permissions.includes(options.permission)||!permitted.granted_permissions.includes(options.permission)))fail('FORBIDDEN',403);
 const row=(await db.query('SELECT * FROM organization_branches WHERE id=$1 AND organization_id=$2 FOR SHARE',[id,member.organization_id])).rows[0];if(!row)fail('BRANCH_NOT_FOUND',404);
 if(options.newOperation&&row.status!=='active')fail('BRANCH_CLOSED',409);return{branch:toBranch(row),branchIds:[id]};
}
function business(user:DemoUser){if(!user.workspace.organizationId||!user.workspace.membershipId)fail('WORKSPACE_REQUIRED',403);return user.workspace.organizationId;}
async function owner(db:DB,user:DemoUser,permission:string){const member=await membership(db,user,true);if(member.role!=='owner'||!member.permissions.includes(permission)||!user.workspace.permissions.includes(permission))fail('FORBIDDEN',403);return member;}
async function validBranchIds(db:DB,org:string,value:unknown,activeOnly=true){const ids=uniqueStrings(value);if(!ids.length)fail('BRANCH_REQUIRED');const rows=(await db.query("SELECT id FROM organization_branches WHERE organization_id=$1 AND id=ANY($2::text[]) AND (NOT $3::boolean OR status='active') FOR SHARE",[org,ids,activeOnly])).rows;if(rows.length!==ids.length)fail('BRANCH_NOT_FOUND',404);return ids;}
async function branchList(db:DB,user:DemoUser){const member=await membership(db,user,true);return{branches:(await allowedRows(db,member)).map(toBranch)};}
function branchInput(input:Record<string,unknown>,old?:Record<string,any>){
 const pick=(key:string,dbKey=key)=>input[key]===undefined?old?.[dbKey]:input[key];const pickup=pick('pickupAvailable','pickup_available');if(typeof pickup!=='boolean')fail('INVALID_BRANCH_INPUT');
 const location=locationInput(input,old);
 return{name:text(pick('name')),city:text(pick('city'),80),...location,workPhone:phone(pick('workPhone','work_phone')),hours:text(pick('hours'),400,true),pickupAvailable:pickup};
}

async function warehouses(db:DB,user:DemoUser):Promise<{warehouses:WarehouseSummary[]}>{
 const ids=await allowedBranchIds(db,user);const rows=(await db.query('SELECT DISTINCT w.* FROM organization_warehouses w JOIN branch_warehouse_links l ON l.warehouse_id=w.id AND l.organization_id=w.organization_id WHERE w.organization_id=$1 AND l.branch_id=ANY($2::text[]) ORDER BY w.created_at,w.id',[business(user),ids])).rows;
 const result:WarehouseSummary[]=[];for(const row of rows){const links=(await db.query('SELECT branch_id FROM branch_warehouse_links WHERE warehouse_id=$1 AND branch_id=ANY($2::text[]) ORDER BY branch_id',[row.id,ids])).rows;const locations=(await db.query('SELECT id,name FROM warehouse_locations WHERE warehouse_id=$1 ORDER BY name,id',[row.id])).rows;result.push({id:row.id,organizationId:row.organization_id,name:row.name,status:row.status,version:row.version,branchIds:links.map(x=>x.branch_id),locations});}return{warehouses:result};
}
async function createWarehouse(db:DB,user:DemoUser,input:Record<string,unknown>){
 fields(input,['name','branchIds','locations']);const org=business(user),ids=await validBranchIds(db,org,input.branchIds),name=text(input.name),locations=input.locations===undefined?[]:uniqueStrings(input.locations);const id=randomUUID();
 await db.query('INSERT INTO organization_warehouses(id,organization_id,name) VALUES($1,$2,$3)',[id,org,name]);for(const branch of ids)await db.query('INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) VALUES($1,$2,$3)',[org,branch,id]);for(const name of locations)await db.query('INSERT INTO warehouse_locations(id,organization_id,warehouse_id,name) VALUES($1,$2,$3,$4)',[randomUUID(),org,id,text(name)]);await audit(db,org,user.id,'warehouse_created',{id,name,branchIds:ids,locations});return id;
}
async function team(db:DB,user:DemoUser):Promise<{members:TeamMember[]}>{const org=business(user);const rows=(await db.query('SELECT m.*,u.name FROM organization_memberships m JOIN demo_users u ON u.id=m.user_id WHERE m.organization_id=$1 ORDER BY m.created_at,m.id',[org])).rows;const members:TeamMember[]=[];for(const row of rows)members.push({id:row.id,userId:row.user_id,name:row.name,activity:row.activity,role:row.role,permissions:row.permissions,enabled:row.enabled,version:row.version,branchIds:(await allowedRows(db,row)).map(b=>b.id)});return{members};}
function invitation(row:Record<string,any>):InvitationSummary{return{branchNames:row.branch_names??[],id:row.id,organizationId:row.organization_id,organizationName:row.organization_name.en??row.organization_name.ar??row.organization_name.ru,recipientUserId:row.recipient_user_id,recipientName:row.recipient_name,activity:row.activity,permissions:row.permissions,branchIds:row.branch_ids,status:row.status==='pending'&&new Date(row.expires_at).valueOf()<Date.now()?'expired':row.status,expiresAt:new Date(row.expires_at).toISOString(),createdAt:new Date(row.created_at).toISOString()};}
const invitationSelect='SELECT i.*,o.name AS organization_name,u.name AS recipient_name,ARRAY(SELECT b.name FROM organization_branches b WHERE b.id=ANY(i.branch_ids) AND b.organization_id=i.organization_id ORDER BY b.name) AS branch_names FROM organization_invitations i JOIN organizations o ON o.id=i.organization_id JOIN demo_users u ON u.id=i.recipient_user_id';
async function invitationOne(db:DB,id:string){return invitation((await db.query(invitationSelect+' WHERE i.id=$1',[id])).rows[0]);}
async function assign(db:DB,memberId:string,org:string,permissions:string[],ids:string[]){await db.query('DELETE FROM membership_branch_grants WHERE membership_id=$1',[memberId]);for(const branch of ids)await db.query('INSERT INTO membership_branch_grants(membership_id,organization_id,branch_id,permissions) VALUES($1,$2,$3,$4)',[memberId,org,branch,permissions]);}
/** Returns undefined only when this route belongs to the existing workspace handler. */
async function dispatchBranchRoute(db:DB,request:Request,path:string[],input:Record<string,unknown>,actor:Actor,sessionHash:string|null):Promise<unknown|undefined>{
 const user=actor.user,route=path.slice(1).join('/'),method=request.method;
 if(!['branches','branch-context','warehouses','team','invitations','accounting-mode'].includes(path[1]))return undefined;
 if(path[1]!=='invitations'&&user.workspace.accessLost)fail('WORKSPACE_ACCESS_REVOKED',403);
 const expected=request.headers.get('x-nurtech-branch');if(expected&&expected!==(user.workspace.selectedBranchId??'network')&&route!=='branch-context')fail('BRANCH_CHANGED',409);
 if(route==='branch-context'&&method==='POST'){
  fields(input,['branchId']);if(input.branchId!==null&&typeof input.branchId!=='string')fail('INVALID_BRANCH_INPUT');const org=business(user);const ids=await allowedBranchIds(db,user);if(input.branchId!==null&&!ids.includes(input.branchId as string))fail('BRANCH_NOT_FOUND',404);
  await db.query('INSERT INTO session_branch_contexts(session_hash,workspace_key,organization_id,branch_id) VALUES($1,$2,$3,$4) ON CONFLICT(session_hash,workspace_key) DO UPDATE SET branch_id=EXCLUDED.branch_id,updated_at=now()',[sessionHash,user.workspace.key,org,input.branchId]);return{branchContextChanged:true};
 }
 if(route==='branches'&&method==='GET')return branchList(db,user);
 if(route==='branches'&&method==='POST'){
  await owner(db,user,'branches.manage');fields(input,['name','city','address','workPhone','hours','pickupAvailable','latitude','longitude','district','entranceNote','locationConfirmed','warehouseName']);const org=business(user),data=branchInput(input),id=randomUUID();
  await db.query(`INSERT INTO organization_branches(id,organization_id,name,city,address,work_phone,hours,pickup_available,latitude,longitude,district,entrance_note,location_confirmed,location_confirmed_at,location_updated_at,location_updated_by)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,CASE WHEN $13 THEN now() ELSE NULL END,now(),$14)`,[id,org,data.name,data.city,data.address,data.workPhone,data.hours,data.pickupAvailable,data.latitude,data.longitude,data.district,data.entranceNote,data.locationConfirmed,user.id]);
  if(input.warehouseName!==undefined)await createWarehouse(db,user,{name:input.warehouseName,branchIds:[id]});await audit(db,org,user.id,'branch_created',data,id);return{...await branchList(db,user),branch:toBranch((await db.query('SELECT * FROM organization_branches WHERE id=$1',[id])).rows[0])};
 }
 if(path[1]==='branches'&&path.length===3&&method==='PATCH'){
  await branchAccess(db,user,{branchId:path[2],permission:'branches.manage'});if(input.status!==undefined)await owner(db,user,'branches.manage');fields(input,['expectedVersion','name','city','address','workPhone','hours','pickupAvailable','latitude','longitude','district','entranceNote','locationConfirmed','status']);const org=business(user),row=(await db.query('SELECT * FROM organization_branches WHERE id=$1 AND organization_id=$2 FOR UPDATE',[path[2],org])).rows[0];if(!row)fail('BRANCH_NOT_FOUND',404);expectedVersion(input.expectedVersion,row.version);const data=branchInput(input,row);let status=input.status??row.status;if(!['active','closing','archived'].includes(String(status)))fail('INVALID_STATUS');if(row.status==='archived'&&status!=='archived')fail('INVALID_TRANSITION',409);
  if(status==='archived'){
   const pending=(await db.query("SELECT 1 FROM trade_orders t WHERE organization_id=$1 AND (to_jsonb(t)->>'branch_id'=$2 OR (to_jsonb(t)->>'branch_id' IS NULL AND $3::boolean)) AND (status IN ('submitted','awaiting_customer') OR (status='confirmed' AND NOT EXISTS(SELECT 1 FROM seller_fulfillments f WHERE f.order_id=t.id AND f.status='completed'))) LIMIT 1",[org,row.id,row.is_primary])).rowCount;
   const requests=(await db.query("SELECT 1 FROM fitment_requests r WHERE organization_id=$1 AND (to_jsonb(r)->>'branch_id'=$2 OR (to_jsonb(r)->>'branch_id' IS NULL AND $3::boolean)) AND linked_order_id IS NULL AND status IN ('submitted','need_info','confirmed') LIMIT 1",[org,row.id,row.is_primary])).rowCount;
   const workshopOpen=(await db.query("SELECT 1 FROM workshop_records WHERE organization_id=$1 AND branch_id=$2 AND kind='visit' AND NOT archived AND data->>'status' IN ('open','in_progress') LIMIT 1",[org,row.id])).rowCount;
   const workshopOrders=(await db.query("SELECT 1 FROM trade_orders t JOIN order_quotes q ON q.order_id=t.id AND q.version=t.current_version WHERE t.buyer_organization_id=$1 AND t.buyer_branch_id=$2 AND (t.status IN ('submitted','awaiting_customer') OR (t.status='confirmed' AND EXISTS(SELECT 1 FROM jsonb_array_elements(q.items) l WHERE (l->>'quantity')::integer>COALESCE((SELECT sum((e.data->>'quantity')::integer) FROM workshop_order_events e WHERE e.order_id=t.id AND e.action='receipt' AND e.data->>'lineId'=l->>'lineId'),0)))) LIMIT 1",[org,row.id])).rowCount;
   if(pending||requests||workshopOpen||workshopOrders)status='closing';
  }
  const locationChanged=data.locationChanged||data.workPhone!==row.work_phone||data.hours!==row.hours||data.pickupAvailable!==row.pickup_available;
  const next=(await db.query(`UPDATE organization_branches SET name=$1,city=$2,address=$3,work_phone=$4,hours=$5,pickup_available=$6,latitude=$7,longitude=$8,status=$9,version=version+1,updated_at=now(),district=$11,entrance_note=$12,location_confirmed=$13,
   location_confirmed_at=CASE WHEN NOT $13 THEN NULL WHEN $16 OR location_confirmed_at IS NULL THEN now() ELSE location_confirmed_at END,
   location_updated_at=CASE WHEN $14 THEN now() ELSE location_updated_at END,location_updated_by=CASE WHEN $14 THEN $15 ELSE location_updated_by END
   WHERE id=$10 RETURNING *`,[data.name,data.city,data.address,data.workPhone,data.hours,data.pickupAvailable,data.latitude,data.longitude,status,row.id,data.district,data.entranceNote,data.locationConfirmed,locationChanged,user.id,data.locationChanged])).rows[0];await audit(db,org,user.id,'branch_updated',{before:toBranch(row),after:toBranch(next)},row.id);return{branch:toBranch(next),...await branchList(db,user)};
 }
 if(route==='warehouses'&&method==='GET')return warehouses(db,user);
 if(route==='warehouses'&&method==='POST'){await owner(db,user,'branches.manage');const id=await createWarehouse(db,user,input);return{warehouseId:id,...await warehouses(db,user)};}
 if(path[1]==='warehouses'&&path.length===3&&method==='PATCH'){
  await owner(db,user,'branches.manage');fields(input,['expectedVersion','name','branchIds']);const org=business(user),row=(await db.query('SELECT * FROM organization_warehouses WHERE id=$1 AND organization_id=$2 FOR UPDATE',[path[2],org])).rows[0];if(!row)fail('WAREHOUSE_NOT_FOUND',404);expectedVersion(input.expectedVersion,row.version);const name=input.name===undefined?row.name:text(input.name);
  if(input.branchIds!==undefined){const ids=await validBranchIds(db,org,input.branchIds);await db.query('DELETE FROM branch_warehouse_links WHERE warehouse_id=$1',[row.id]);for(const branch of ids)await db.query('INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) VALUES($1,$2,$3)',[org,branch,row.id]);}
  await db.query('UPDATE organization_warehouses SET name=$1,version=version+1 WHERE id=$2',[name,row.id]);await audit(db,org,user.id,'warehouse_updated',{id:row.id,name,branchIds:input.branchIds});return warehouses(db,user);
 }
 if(path[1]==='warehouses'&&path.length===4&&path[3]==='locations'&&method==='POST'){
  await owner(db,user,'branches.manage');fields(input,['name']);const org=business(user),row=(await db.query('SELECT id FROM organization_warehouses WHERE id=$1 AND organization_id=$2 FOR UPDATE',[path[2],org])).rows[0];if(!row)fail('WAREHOUSE_NOT_FOUND',404);const name=text(input.name);await db.query('INSERT INTO warehouse_locations(id,organization_id,warehouse_id,name) VALUES($1,$2,$3,$4) ON CONFLICT(warehouse_id,name) DO NOTHING',[randomUUID(),org,row.id,name]);await audit(db,org,user.id,'warehouse_location_added',{warehouseId:row.id,name});return warehouses(db,user);
 }
 if(route==='team'&&method==='GET'){await owner(db,user,'team.manage');return team(db,user);}
 if(path[1]==='team'&&path.length===3&&method==='PATCH'){
  await owner(db,user,'team.manage');fields(input,['expectedVersion','permissions','branchIds','enabled']);const org=business(user);if(path[2]===user.workspace.membershipId)fail('OWNER_MEMBERSHIP_PROTECTED',409);const row=(await db.query('SELECT * FROM organization_memberships WHERE id=$1 AND organization_id=$2 FOR UPDATE',[path[2],org])).rows[0];if(!row)fail('MEMBER_NOT_FOUND',404);if(row.role==='owner')fail('OWNER_MEMBERSHIP_PROTECTED',409);expectedVersion(input.expectedVersion,row.version);
  const permissions=input.permissions===undefined?row.permissions:validatePermissions(input.permissions),ids=input.branchIds===undefined?(await allowedRows(db,row)).map(b=>b.id):await validBranchIds(db,org,input.branchIds,false);const enabled=input.enabled===undefined?row.enabled:input.enabled;if(typeof enabled!=='boolean')fail('INVALID_INPUT');if(enabled&&permissions.some((p:string)=>!user.workspace.permissions.includes(p)))fail('FORBIDDEN',403);
  await db.query('UPDATE organization_memberships SET permissions=$1,enabled=$2,branch_scope_configured=true,version=version+1 WHERE id=$3',[permissions,enabled,row.id]);await assign(db,row.id,org,permissions,ids);await audit(db,org,user.id,'member_access_updated',{membershipId:row.id,permissions,branchIds:ids,enabled});return team(db,user);
 }
 if(route==='invitations'&&method==='GET'){
  if(!user.workspace.organizationId){const rows=(await db.query(invitationSelect+" WHERE i.recipient_user_id=$1 AND i.status='pending' AND i.expires_at>now() ORDER BY i.created_at DESC",[user.id])).rows;return{invitations:rows.map(invitation)};}
  await owner(db,user,'team.manage');return{invitations:(await db.query(invitationSelect+' WHERE i.organization_id=$1 ORDER BY i.created_at DESC',[business(user)])).rows.map(invitation)};
 }
 if(route==='invitations'&&method==='POST'){
  await owner(db,user,'team.manage');fields(input,['recipientUserId','recipientContact','permissions','branchIds','activity']);const org=business(user),permissions=validatePermissions(input.permissions),ids=await validBranchIds(db,org,input.branchIds);if(permissions.some(p=>!user.workspace.permissions.includes(p)))fail('FORBIDDEN',403);
  if((input.recipientContact===undefined)===(input.recipientUserId===undefined))fail('INVALID_INPUT');let recipient;
  if(input.recipientContact!==undefined){const raw=text(input.recipientContact,254),normalized=raw.includes('@')?raw.toLowerCase():phone(raw);recipient=(await db.query('SELECT id,name FROM demo_users WHERE login_contact=$1 AND enabled=true AND role<>\'operator\' FOR SHARE',[normalized])).rows[0];}
  else recipient=(await db.query('SELECT id,name FROM demo_users WHERE id=$1 AND enabled=true AND role<>\'operator\' FOR SHARE',[text(input.recipientUserId)])).rows[0];
  if(!recipient||recipient.id===user.id)fail('INVITATION_RECIPIENT_UNAVAILABLE',422);const activity=input.activity??user.workspace.kind;const orgRow=(await db.query('SELECT activities FROM organizations WHERE id=$1',[org])).rows[0];if(!orgRow.activities.includes(activity))fail('INVALID_ACTIVITY');
  if((await db.query('SELECT 1 FROM organization_memberships WHERE organization_id=$1 AND user_id=$2 AND activity=$3 AND enabled',[org,recipient.id,activity])).rowCount)fail('ALREADY_A_MEMBER',409);
  const id=randomUUID(),token=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(token).digest('hex');await db.query('INSERT INTO organization_invitations(id,organization_id,recipient_user_id,activity,permissions,branch_ids,token_hash,invited_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,org,recipient.id,activity,permissions,ids,hash,user.id]);await audit(db,org,user.id,'invitation_created',{invitationId:id,recipientUserId:recipient.id,branchIds:ids,permissions});return{invitation:await invitationOne(db,id),token};
 }
 if(path[1]==='invitations'&&path.length===3&&path[2]!=='accept'&&method==='PATCH'){
  await owner(db,user,'team.manage');fields(input,['action']);if(input.action!=='revoke')fail('INVALID_INPUT');const org=business(user),row=(await db.query('SELECT * FROM organization_invitations WHERE id=$1 AND organization_id=$2 FOR UPDATE',[path[2],org])).rows[0];if(!row)fail('INVITATION_NOT_FOUND',404);if(row.status==='accepted')fail('INVITATION_ALREADY_ACCEPTED',409);await db.query("UPDATE organization_invitations SET status='revoked',updated_at=now() WHERE id=$1",[row.id]);await audit(db,org,user.id,'invitation_revoked',{invitationId:row.id});return{invitation:await invitationOne(db,row.id)};
 }
 if(route==='invitations/accept'&&method==='POST'){
  fields(input,['token','invitationId']);if((input.token===undefined)===(input.invitationId===undefined))fail('INVALID_INPUT');let lookup:string,column:string;if(input.token!==undefined){const token=text(input.token,100);if(!/^[A-Za-z0-9_-]{43}$/.test(token))fail('INVITATION_NOT_FOUND',404);lookup=createHash('sha256').update(token).digest('hex');column='token_hash';}else{lookup=text(input.invitationId,100);column='id';}const row=(await db.query(`SELECT * FROM organization_invitations WHERE ${column}=$1 AND recipient_user_id=$2 FOR UPDATE`,[lookup,user.id])).rows[0];if(!row)fail('INVITATION_NOT_FOUND',404);
  if(row.status==='accepted'){const member=(await db.query('SELECT id FROM organization_memberships WHERE id=$1 AND user_id=$2 AND enabled FOR SHARE',[row.accepted_membership_id,user.id])).rows[0];if(!member)fail('WORKSPACE_ACCESS_REVOKED',403);return{accepted:true,workspaceKey:member.id};}
  if(row.status!=='pending'||new Date(row.expires_at).valueOf()<Date.now())fail('INVITATION_UNAVAILABLE',409);
  const inviter=(await db.query("SELECT m.* FROM organization_memberships m WHERE m.organization_id=$1 AND m.user_id=$2 AND m.activity=$3 AND m.enabled AND m.role='owner' FOR SHARE",[row.organization_id,row.invited_by,row.activity])).rows[0];if(!inviter?.permissions.includes('team.manage')||row.permissions.some((p:string)=>!inviter.permissions.includes(p)))fail('INVITATION_UNAVAILABLE',409);
  const org=(await db.query('SELECT activities FROM organizations WHERE id=$1 FOR SHARE',[row.organization_id])).rows[0];if(!org?.activities.includes(row.activity))fail('INVITATION_UNAVAILABLE',409);await validBranchIds(db,row.organization_id,row.branch_ids);
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['invite-member:'+row.organization_id+':'+user.id+':'+row.activity]);
  const prior=(await db.query('SELECT * FROM organization_memberships WHERE user_id=$1 AND organization_id=$2 AND activity=$3 FOR UPDATE',[user.id,row.organization_id,row.activity])).rows[0];if(prior?.enabled)fail('ALREADY_A_MEMBER',409);const memberId=prior?.id??randomUUID();
  if(prior)await db.query("UPDATE organization_memberships SET role='staff',permissions=$1,enabled=true,branch_scope_configured=true,legacy_bound=false,version=version+1 WHERE id=$2",[row.permissions,memberId]);else await db.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,branch_scope_configured) VALUES($1,$2,$3,$4,'staff',$5,true)",[memberId,user.id,row.organization_id,row.activity,row.permissions]);
  await assign(db,memberId,row.organization_id,row.permissions,row.branch_ids);await db.query("UPDATE organization_invitations SET status='accepted',accepted_membership_id=$1,updated_at=now() WHERE id=$2",[memberId,row.id]);await audit(db,row.organization_id,user.id,'invitation_accepted',{invitationId:row.id,membershipId:memberId});return{accepted:true,workspaceKey:memberId};
 }
 if(route==='accounting-mode'&&(method==='PATCH'||method==='GET')){
  const org=business(user);if(method==='PATCH'){await owner(db,user,'organization.manage');fields(input,['mode','expectedVersion']);if(!['nurtech','external'].includes(String(input.mode)))fail('INVALID_ACCOUNTING_MODE');const current=(await db.query('SELECT version FROM organizations WHERE id=$1 FOR UPDATE',[org])).rows[0];expectedVersion(input.expectedVersion,current.version);await db.query('UPDATE organizations SET accounting_mode=$1,version=version+1,updated_at=now() WHERE id=$2',[input.mode,org]);await audit(db,org,user.id,'accounting_mode_selected',{mode:input.mode});}const row=(await db.query('SELECT accounting_mode,version FROM organizations WHERE id=$1',[org])).rows[0];return{accountingMode:row.accounting_mode,version:row.version};
 }
 fail('NOT_FOUND',404);
}

export async function branchRoute(db:DB,request:Request,path:string[],input:Record<string,unknown>,actor:Actor,sessionHash:string|null):Promise<unknown|undefined>{
 const expected=request.headers.get('x-nurtech-branch');if(expected&&expected!==(actor.user.workspace.selectedBranchId??'network')&&path[1]!=='branch-context')fail('BRANCH_CHANGED',409);
 const usesKey=request.method==='POST'&&path.length===2&&['branches','warehouses','invitations'].includes(path[1])&&input.idempotencyKey!==undefined;
 if(!usesKey)return dispatchBranchRoute(db,request,path,input,actor,sessionHash);
 const org=business(actor.user);await owner(db,actor.user,path[1]==='invitations'?'team.manage':'branches.manage');
 if(typeof input.idempotencyKey!=='string'||! /^[a-zA-Z0-9_-]{16,100}$/.test(input.idempotencyKey))fail('INVALID_IDEMPOTENCY_KEY');
 const {idempotencyKey,...payload}=input,key=createHash('sha256').update(idempotencyKey).digest('hex'),payloadHash=createHash('sha256').update(JSON.stringify(payload)).digest('hex'),route=path.join('/');
 await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['branch-mutation:'+actor.user.id+':'+org+':'+route+':'+key]);
 const prior=(await db.query('SELECT * FROM branch_mutation_requests WHERE user_id=$1 AND organization_id=$2 AND route=$3 AND key_hash=$4',[actor.user.id,org,route,key])).rows[0];
 if(prior){if(prior.payload_hash!==payloadHash)fail('IDEMPOTENCY_CONFLICT',409);return prior.response;}
 const result=await dispatchBranchRoute(db,request,path,payload,actor,sessionHash);const stored={...(result as Record<string,unknown>)};delete stored.token;
 await db.query('INSERT INTO branch_mutation_requests(user_id,organization_id,route,key_hash,payload_hash,response) VALUES($1,$2,$3,$4,$5,$6)',[actor.user.id,org,route,key,payloadHash,stored]);return result;
}
