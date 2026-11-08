import {createHash,randomUUID} from 'node:crypto';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import type {PoolClient} from 'pg';
import {pool} from './db';
import {branchRoute,ensureOrganizationBranches,parseFirstBranch,readBranchState} from './branches';
import {branchPermissions} from './branch-types';
import {validateLocalPassword,createCredential,credentialMatches,consumeLocalAuthAttempt} from './local-auth';
import type {DemoUser} from './server';
import type {Activity,Participant,Workspace,WorkspaceState,OrganizationProfile,OrganizationStatus,AccountProfile} from './workspace-types';

export class WorkspaceError extends Error {
  constructor(public code:string,public status=400,public fields?:{field:string;code:string}[],public details?:unknown){super(code);}
}
export const storeOwnerPermissions=[...branchPermissions,'organization.manage','team.manage','seller.orders','seller.inventory','seller.messages','seller.connector','partnership.manage','partnership.finance'];
export const storeStaffPermissions=['branches.read','stock.read','seller.orders','seller.inventory','seller.messages'];
export const workshopOwnerPermissions=[...branchPermissions,'organization.manage','team.manage','workshop.crm','workshop.work','workshop.purchase','workshop.partnership','workshop.finance'];
const personal=(name:string):Workspace=>({key:'personal',kind:'personal',organizationId:null,membershipId:null,name,status:null,permissions:[]});
const operator=(name:string):Workspace=>({key:'operator',kind:'operator',organizationId:null,membershipId:null,name,status:null,permissions:['organization.review']});
type Queryable=Pick<PoolClient,'query'>;
type Identity={user:DemoUser;account:AccountProfile;raw:Record<string,any>};
function validMember(row:Record<string,any>,actor:Record<string,any>){return row.enabled&&row.activities.includes(row.activity)&&(!row.legacy_bound||(actor.organization_id===row.organization_id&&['owner','staff'].includes(actor.role)));}
async function memberWorkspace(row:Record<string,any>,actor:Record<string,any>,db:Queryable,hash:string|null):Promise<Workspace>{
 const permissions=row.legacy_bound&&row.role==='owner'&&actor.role==='staff'?row.permissions.filter((p:string)=>storeStaffPermissions.includes(p)):row.permissions;
 const branchState=await readBranchState(db,{...row,role:row.legacy_bound?actor.role:row.role,permissions},hash);
 return {key:row.id,kind:row.activity,organizationId:row.organization_id,membershipId:row.id,name:row.name.en??row.name.ar??row.name.ru,status:row.review_status,permissions:row.role==='owner'?permissions:permissions.filter((p:string)=>branchState.branchPermissions.includes(p)||['organization.manage','team.manage'].includes(p)),...branchState};
}
const membershipSelect=`SELECT m.*,o.name,o.activities,o.review_status,o.restricted FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id`;
export async function workspaceIdentity(hash:string|null,client?:PoolClient,lock=false,allowLost=false):Promise<Identity|null>{
 if(!hash)return null;const db=client??pool;
 const actor=(await db.query(`SELECT u.*,s.workspace_key FROM sessions s JOIN demo_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.enabled=true ${lock?'FOR SHARE OF s,u':''}`,[hash])).rows[0];
 if(!actor)return null;
 const account:AccountProfile={id:actor.id,name:actor.name,initialPath:actor.initial_path,loginContact:actor.login_contact,contactVerified:false};
 let workspace:Workspace;let role:DemoUser['role']='buyer';let organizationId:string|null=null;
 if(actor.workspace_key==='personal'&&actor.role!=='operator')workspace=personal(actor.name);
 else if(actor.workspace_key==='operator'&&actor.role==='operator'){workspace=operator(actor.name);role='operator';}
 else {
  const member=(await db.query(membershipSelect+` WHERE m.id=$1 AND m.user_id=$2 ${lock?'FOR SHARE OF m':''}`,[actor.workspace_key,actor.id])).rows[0];
  if(!member||!validMember(member,actor)){
   if(!allowLost)throw new WorkspaceError('WORKSPACE_ACCESS_REVOKED',403);
   workspace={...personal(actor.name),key:actor.workspace_key,accessLost:true};role=actor.role==='operator'?'operator':'buyer';
  }else{workspace=await memberWorkspace(member,actor,db,hash);if(member.activity==='store'){role=member.legacy_bound?actor.role:member.role;organizationId=member.organization_id;}}
 }
 return {user:{id:actor.id,name:actor.name,role,organizationId,workspace},account,raw:actor};
}
export async function readWorkspaceState(hash:string|null,client?:PoolClient):Promise<WorkspaceState>{
 const identity=await workspaceIdentity(hash,client,false,true);if(!identity)throw new WorkspaceError('AUTH_REQUIRED',401);
 const db=client??pool;const rows=(await db.query(membershipSelect+' WHERE m.user_id=$1 ORDER BY m.created_at,m.id',[identity.user.id])).rows;
 const workspaces=identity.raw.role==='operator'?[operator(identity.user.name)]:[personal(identity.user.name),...await Promise.all(rows.filter(row=>validMember(row,identity.raw)).map(row=>memberWorkspace(row,identity.raw,db,hash)))];
 return {account:identity.account,active:identity.user.workspace,workspaces};
}
function keys(input:Record<string,unknown>,allowed:string[]){if(Object.keys(input).some(k=>!allowed.includes(k)))throw new WorkspaceError('INVALID_INPUT',422);}
function fieldError(field:string,code='INVALID_TEXT'):never{throw new WorkspaceError('INVALID_REGISTRATION',422,[{field,code}]);}
function text(value:unknown,field:string,max:number,optional=false):string{
 if(optional&&(value===undefined||value===null))return '';
 if(typeof value!=='string'||value.length>max||(!optional&&!value.trim())||/[\u0000-\u001f\u007f]/.test(value))fieldError(field);
 const result=value.trim();for(let i=0;i<result.length;i++){const c=result.charCodeAt(i);if(c>=0xd800&&c<=0xdbff){const n=result.charCodeAt(++i);if(!(n>=0xdc00&&n<=0xdfff))fieldError(field);}else if(c>=0xdc00&&c<=0xdfff)fieldError(field);}return result;
}
function phone(value:unknown,field:string){const raw=text(value,field,40);const parsed=parsePhoneNumberFromString(raw,'SA');if(!parsed?.isValid()||parsed.country!=='SA')fieldError(field,'INVALID_PHONE');return parsed.number;}
function contact(value:unknown){const raw=text(value,'loginContact',254);if(raw.includes('@')){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw))fieldError('loginContact','INVALID_CONTACT');return raw.toLowerCase();}return phone(raw,'loginContact');}
function idempotency(value:unknown){if(typeof value!=='string'||! /^[a-zA-Z0-9_-]{16,100}$/.test(value))throw new WorkspaceError('INVALID_IDEMPOTENCY_KEY',422);return createHash('sha256').update(value).digest('hex');}
function payloadHash(value:unknown){return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function version(input:unknown,actual:number){if(!Number.isInteger(input)||Number(input)<1)throw new WorkspaceError('INVALID_VERSION',422);if(input!==actual)throw new WorkspaceError('VERSION_CONFLICT',409,undefined,{currentVersion:actual});}
function orgInput(input:Record<string,unknown>,prefix=''){return {name:text(input.name,prefix+'name',120),city:text(input.city,prefix+'city',80),workPhone:phone(input.workPhone,prefix+'workPhone'),branch:parseFirstBranch(input.branch)};}
async function event(db:Queryable,organizationId:string,user:Pick<DemoUser,'id'|'name'>,action:string,from:OrganizationStatus|null,to:OrganizationStatus,reason:string|null=null){await db.query('INSERT INTO organization_events(id,organization_id,actor_id,actor_name,action,from_status,to_status,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),organizationId,user.id,user.name,action,from,to,reason]);await db.query('INSERT INTO audit_events(id,user_id,organization_id,action,entity_id) VALUES($1,$2,$3,$4,$3)',[randomUUID(),user.id,organizationId,action]);}
async function createOrganization(db:Queryable,user:Pick<DemoUser,'id'|'name'>,activity:Activity,input:{name:string;city:string;workPhone:string;branch?:ReturnType<typeof parseFirstBranch>}){
 const orgId=randomUUID(),memberId=randomUUID();const localized={ar:input.name,en:input.name,ru:input.name};
 await db.query(`INSERT INTO organizations(id,name,city,restricted,activities,work_phone,created_by) VALUES($1,$2,$3,true,$4,$5,$6)`,[orgId,localized,input.city,[activity],input.workPhone,user.id]);
 await db.query('INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions) VALUES($1,$2,$3,$4,\'owner\',$5)',[memberId,user.id,orgId,activity,activity==='store'?storeOwnerPermissions:workshopOwnerPermissions]);
 if(activity==='store'){await db.query('INSERT INTO store_drafts(id,organization_id,name,city,public_phone) VALUES($1,$2,$3,$4,$5)',['draft-'+orgId,orgId,input.name,input.city,input.workPhone]);await db.query('INSERT INTO connectors(id,organization_id) VALUES($1,$2)',['connector-'+orgId,orgId]);}
 await ensureOrganizationBranches(db,orgId,input.branch);
 await event(db,orgId,user,'organization_created',null,'draft');return {organizationId:orgId,workspaceKey:memberId};
}
async function registrationLimit(db:Queryable){
 const result=await db.query(`INSERT INTO local_registration_limits(bucket,count) VALUES(date_trunc('hour',now()),1) ON CONFLICT(bucket) DO UPDATE SET count=local_registration_limits.count+1 RETURNING count`);
 if(result.rows[0].count>30)throw new WorkspaceError('REGISTRATION_RATE_LIMIT',429);
}
/** This creates an unverified local demo identity only. The shared HTTP gate disables it outside loopback and in production. */
export async function registerLocalAccount(input:Record<string,unknown>,sessionHash:string|null):Promise<{userId:string;workspaceKey:string}>{
 keys(input,['participant','name','loginContact','organization','idempotencyKey','password']);
 const password=input.password===undefined?undefined:validateLocalPassword(input.password);
 if(!['vehicle_owner','store','workshop'].includes(String(input.participant)))fieldError('participant');
 const participant=input.participant as Participant,name=text(input.name,'name',100),loginContact=contact(input.loginContact),key=idempotency(input.idempotencyKey);
 let organization:ReturnType<typeof orgInput>|null=null;
 if(participant==='vehicle_owner'){if(input.organization!==undefined)throw new WorkspaceError('INVALID_INPUT',422);}
 else{if(!input.organization||typeof input.organization!=='object'||Array.isArray(input.organization))fieldError('organization');const raw=input.organization as Record<string,unknown>;keys(raw,['name','city','workPhone','branch']);organization=orgInput(raw,'organization.');}
 const hash=payloadHash({participant,name,loginContact,organization});if(password!==undefined)await consumeLocalAuthAttempt(loginContact);const db=await pool.connect();
 try{await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['register:'+key]);
  const prior=(await db.query("SELECT * FROM onboarding_requests WHERE scope='registration' AND key_hash=$1",[key])).rows[0];
  if(prior){if(prior.payload_hash!==hash||!await credentialMatches(db,prior.user_id,password))throw new WorkspaceError('IDEMPOTENCY_CONFLICT',409);const allowed=(await db.query('SELECT enabled FROM demo_users WHERE id=$1 FOR SHARE',[prior.user_id])).rows[0];if(!allowed?.enabled)throw new WorkspaceError('ACCOUNT_DISABLED',403);await db.query('COMMIT');return {userId:prior.user_id,workspaceKey:prior.workspace_key};}
  if(await workspaceIdentity(sessionHash,db,true,true))throw new WorkspaceError('ALREADY_SIGNED_IN',409);
  await registrationLimit(db);
  // A supplied contact never signs into or merges an existing unverified identity.
  if((await db.query('SELECT 1 FROM demo_users WHERE login_contact=$1',[loginContact])).rowCount)throw new WorkspaceError('CONTACT_ALREADY_USED',409,[{field:'loginContact',code:'CONTACT_ALREADY_USED'}]);
  const userId=randomUUID();await db.query('INSERT INTO demo_users(id,name,role,initial_path,login_contact) VALUES($1,$2,\'buyer\',$3,$4)',[userId,name,participant,loginContact]);
  if(password!==undefined)await createCredential(db,userId,password);
  const workspaceKey=organization?(await createOrganization(db,{id:userId,name},participant as Activity,organization)).workspaceKey:'personal';
  await db.query('INSERT INTO onboarding_requests(scope,key_hash,payload_hash,user_id,workspace_key) VALUES(\'registration\',$1,$2,$3,$4)',[key,hash,userId,workspaceKey]);
  await db.query('COMMIT');return {userId,workspaceKey};
 }catch(error){await db.query('ROLLBACK');if((error as {code?:string}).code==='23505')throw new WorkspaceError('CONTACT_ALREADY_USED',409,[{field:'loginContact',code:'CONTACT_ALREADY_USED'}]);throw error;}finally{db.release();}
}
async function profile(db:Queryable,id:string):Promise<OrganizationProfile>{
 const row=(await db.query('SELECT * FROM organizations WHERE id=$1',[id])).rows[0];if(!row)throw new WorkspaceError('ORGANIZATION_NOT_FOUND',404);
 const history=(await db.query('SELECT id,action,from_status AS "fromStatus",to_status AS "toStatus",reason,actor_name AS "actorName",created_at AS "createdAt" FROM organization_events WHERE organization_id=$1 ORDER BY created_at,id',[id])).rows.map(x=>({...x,createdAt:new Date(x.createdAt).toISOString()}));
 return {id:row.id,name:row.name.en??row.name.ar??row.name.ru,city:row.city,workPhone:row.work_phone,description:row.description,activities:row.activities,status:row.review_status,version:row.version,contactPublished:false,history,accountingMode:row.accounting_mode};
}
function permission(user:DemoUser,name:string){if(!user.workspace.permissions.includes(name))throw new WorkspaceError('FORBIDDEN',403);}
export async function workspaceRoute(request:Request,path:string[],input:Record<string,unknown>,hash:string|null):Promise<unknown>{
 const db=await pool.connect();try{await db.query('BEGIN');
 if(request.method!=='GET')await db.query('SELECT token_hash FROM sessions WHERE token_hash=$1 FOR UPDATE',[hash]);
 const identity=await workspaceIdentity(hash,db,true,true);if(!identity)throw new WorkspaceError('AUTH_REQUIRED',401);const user=identity.user;const route=path.join('/');
 const expectedAccount=request.headers.get('x-nurtech-account');if(expectedAccount&&expectedAccount!==user.id&&!(request.method==='GET'&&route==='workspaces'))throw new WorkspaceError('WORKSPACE_CHANGED',409);
 const expected=request.headers.get('x-nurtech-workspace');if(expected&&expected!==user.workspace.key&&!['workspaces','workspaces/switch'].includes(route))throw new WorkspaceError('WORKSPACE_CHANGED',409);
 let result:unknown;
 if(request.method==='GET'&&route==='workspaces')result=await readWorkspaceState(hash,db);
 else if(request.method==='POST'&&route==='workspaces/switch'){
  keys(input,['workspaceKey']);if(typeof input.workspaceKey!=='string'||input.workspaceKey.length>100)throw new WorkspaceError('INVALID_WORKSPACE',422);
  const state=await readWorkspaceState(hash,db);if(!state.workspaces.some(w=>w.key===input.workspaceKey))throw new WorkspaceError('WORKSPACE_NOT_FOUND',404);
  if(!['personal','operator'].includes(input.workspaceKey)){const target=(await db.query(membershipSelect+' WHERE m.id=$1 AND m.user_id=$2 FOR SHARE OF m',[input.workspaceKey,user.id])).rows[0];if(!target||!validMember(target,identity.raw))throw new WorkspaceError('WORKSPACE_NOT_FOUND',404);}
  await db.query('UPDATE sessions SET workspace_key=$1 WHERE token_hash=$2',[input.workspaceKey,hash]);result=await readWorkspaceState(hash,db);
 }else if(request.method==='POST'&&route==='workspaces'){
  keys(input,['activity','name','city','workPhone','idempotencyKey','branch']);if(identity.raw.role==='operator')throw new WorkspaceError('FORBIDDEN',403);
  if(!['store','workshop'].includes(String(input.activity)))fieldError('activity');const activity=input.activity as Activity;const data=orgInput(input);const key=idempotency(input.idempotencyKey);const payload=payloadHash({activity,...data});
  // Serialize account onboarding independently of the currently selected organization.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['organization-create:'+user.id]);
  const prior=(await db.query('SELECT * FROM onboarding_requests WHERE scope=$1 AND key_hash=$2',[user.id,key])).rows[0];let workspaceKey:string;
  if(prior){if(prior.payload_hash!==payload)throw new WorkspaceError('IDEMPOTENCY_CONFLICT',409);workspaceKey=prior.workspace_key;const allowed=(await db.query(membershipSelect+' WHERE m.id=$1 AND m.user_id=$2 FOR SHARE OF m',[workspaceKey,user.id])).rows[0];if(!allowed||!validMember(allowed,identity.raw))throw new WorkspaceError('WORKSPACE_ACCESS_REVOKED',403);}
  else{if((await db.query('SELECT count(*)::int AS count FROM organization_memberships WHERE user_id=$1',[user.id])).rows[0].count>=10)throw new WorkspaceError('ORGANIZATION_LIMIT',422);workspaceKey=(await createOrganization(db,user,activity,data)).workspaceKey;await db.query('INSERT INTO onboarding_requests(scope,key_hash,payload_hash,user_id,workspace_key) VALUES($1,$2,$3,$4,$5)',[user.id,key,payload,user.id,workspaceKey]);}
  await db.query('UPDATE sessions SET workspace_key=$1 WHERE token_hash=$2',[workspaceKey,hash]);result=await readWorkspaceState(hash,db);
 }else{
  if(user.workspace.accessLost)throw new WorkspaceError('WORKSPACE_ACCESS_REVOKED',403);
  const branchResult=await branchRoute(db,request,path,input,identity,hash);
  if(branchResult!==undefined)result=(branchResult as {branchContextChanged?:boolean}).branchContextChanged?await readWorkspaceState(hash,db):branchResult;
  else if(route==='workspaces/reviews'&&request.method==='GET'){permission(user,'organization.review');const rows=(await db.query("SELECT id FROM organizations WHERE created_by IS NOT NULL AND review_status<>'draft' ORDER BY updated_at DESC LIMIT 100")).rows;result={organizations:await Promise.all(rows.map(r=>profile(db,r.id)))};}
  else if(path[1]==='reviews'&&path.length===3&&request.method==='POST'){
   permission(user,'organization.review');keys(input,['expectedVersion','status','reason']);if(!['active','changes_requested','suspended'].includes(String(input.status)))throw new WorkspaceError('INVALID_STATUS',422);const reason=text(input.reason,'reason',1000);const row=(await db.query('SELECT * FROM organizations WHERE id=$1 AND created_by IS NOT NULL FOR UPDATE',[path[2]])).rows[0];if(!row)throw new WorkspaceError('ORGANIZATION_NOT_FOUND',404);version(input.expectedVersion,row.version);
   const next=input.status as OrganizationStatus;const valid=next==='suspended'?['active'].includes(row.review_status):['in_review','suspended'].includes(row.review_status);if(!valid)throw new WorkspaceError('INVALID_TRANSITION',409);
   await db.query('UPDATE organizations SET review_status=$1,restricted=$2,version=version+1,updated_at=now() WHERE id=$3',[next,next!=='active',row.id]);await event(db,row.id,user,'organization_reviewed',row.review_status,next,reason);result={organization:await profile(db,row.id)};
  }else if(path[1]==='organization'&&[2,3].includes(path.length)){
   if(!user.workspace.organizationId)throw new WorkspaceError('WORKSPACE_REQUIRED',403);const id=user.workspace.organizationId;
   if(request.method==='GET'&&path.length===2)result={organization:await profile(db,id)};
   else{permission(user,'organization.manage');const row=(await db.query('SELECT * FROM organizations WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!row.created_by)throw new WorkspaceError('LEGACY_PROFILE_REQUIRED',409);version(input.expectedVersion,row.version);
    if(request.method==='PATCH'&&path.length===2){keys(input,['expectedVersion','name','city','workPhone','description']);if(row.review_status==='in_review')throw new WorkspaceError('ORGANIZATION_UNDER_REVIEW',409);const data=orgInput(input),description=text(input.description,'description',1200,true);const next:OrganizationStatus=row.review_status==='active'?'draft':row.review_status;
     await db.query('UPDATE organizations SET name=$1,city=$2,work_phone=$3,description=$4,review_status=$5,restricted=CASE WHEN $5=\'active\' THEN restricted ELSE true END,version=version+1,updated_at=now() WHERE id=$6',[{ar:data.name,en:data.name,ru:data.name},data.city,data.workPhone,description,next,id]);
     await db.query('UPDATE store_drafts SET name=$1,city=$2,public_phone=$3,description=$4,updated_at=now() WHERE organization_id=$5',[data.name,data.city,data.workPhone,description,id]);await event(db,id,user,'organization_saved',row.review_status,next);result={organization:await profile(db,id)};
    }else if(request.method==='POST'&&path.length===3&&path[2]==='submit'){keys(input,['expectedVersion']);if(!['draft','changes_requested'].includes(row.review_status))throw new WorkspaceError('INVALID_TRANSITION',409);orgInput({name:row.name.en,city:row.city,workPhone:row.work_phone});await db.query("UPDATE organizations SET review_status='in_review',restricted=true,version=version+1,updated_at=now() WHERE id=$1",[id]);await event(db,id,user,'organization_submitted',row.review_status,'in_review');result={organization:await profile(db,id)};
    }else throw new WorkspaceError('NOT_FOUND',404);
   }
  }else throw new WorkspaceError('NOT_FOUND',404);
 }
 await db.query('COMMIT');return result;
 }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
}
