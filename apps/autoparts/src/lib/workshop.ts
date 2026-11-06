import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import type {DemoUser} from './server';
import {pool} from './db';
import {branchAccess} from './branches';
import {WorkspaceError} from './workspaces';
export const jobStatuses=['scheduled','diagnosis','waiting_parts','repair','ready','completed','cancelled'] as const;
export type WorkshopJob={id:string;customerName:string;vehicleLabel:string;service:string;partsQuery:string;status:typeof jobStatuses[number];scheduledAt:string;notes:string;version:number};
const columns='id,customer_name AS "customerName",vehicle_label AS "vehicleLabel",service,parts_query AS "partsQuery",status,scheduled_at AS "scheduledAt",notes,version';
type Deps={body:(r:Request)=>Promise<Record<string,unknown>>;currentUser:(r:Request,c:PoolClient,lock:boolean)=>Promise<DemoUser|null>};
function fail(code:string,status=422):never{throw new WorkspaceError(code,status);}
function text(value:unknown,max:number){if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u001f]/.test(value))fail('INVALID_INPUT');return value.trim();}
export async function workshopRoute(request:Request,path:string[],deps:Deps){
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const user=await deps.currentUser(request,db,true);if(!user)fail('AUTH_REQUIRED',401);
  if(user.workspace.kind!=='workshop')fail('WORKSPACE_REQUIRED',403);
  const access=await branchAccess(db,user,{expectedBranch:request.headers.get('x-nurtech-branch'),allowNetwork:request.method==='GET',permission:'workshop.crm',newOperation:request.method==='POST'});
  const org=user.workspace.organizationId;
  let result:unknown;
  if(path.length===2&&path[1]==='jobs'&&request.method==='GET'){
   result={jobs:(await db.query(`SELECT ${columns} FROM workshop_jobs WHERE organization_id=$1 AND branch_id=ANY($2::text[]) ORDER BY scheduled_at DESC,id LIMIT 500`,[org,access.branchIds])).rows};
  }else if(path.length===2&&path[1]==='jobs'&&request.method==='POST'){
   const input=await deps.body(request);if(Object.keys(input).some(k=>!['customerName','vehicleLabel','service','partsQuery','scheduledAt','notes'].includes(k)))fail('INVALID_INPUT');
   const time=new Date(String(input.scheduledAt));if(!Number.isFinite(time.getTime()))fail('INVALID_INPUT');
   const id=randomUUID();
   const job=(await db.query(`INSERT INTO workshop_jobs(id,organization_id,branch_id,customer_name,vehicle_label,service,parts_query,status,scheduled_at,notes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,'scheduled',$8,$9,$10) RETURNING ${columns}`,[id,org,access.branch!.id,text(input.customerName,100),text(input.vehicleLabel,160),text(input.service,500),input.partsQuery?text(input.partsQuery,200):'',time,input.notes?text(input.notes,2000):'',user.id])).rows[0];
   await db.query("INSERT INTO workshop_job_events(job_id,actor_id,status,version) VALUES($1,$2,'scheduled',1)",[id,user.id]);result={job};
  }else if(path.length===3&&path[1]==='jobs'&&request.method==='PATCH'){
   const input=await deps.body(request);if(Object.keys(input).some(k=>!['status','expectedVersion','notes'].includes(k))||!jobStatuses.includes(input.status as typeof jobStatuses[number]))fail('INVALID_INPUT');
   const prior=(await db.query('SELECT * FROM workshop_jobs WHERE id=$1 AND organization_id=$2 AND branch_id=$3 FOR UPDATE',[path[2],org,access.branch!.id])).rows[0];if(!prior)fail('NOT_FOUND',404);
   if(!Number.isInteger(input.expectedVersion)||input.expectedVersion!==prior.version)fail('VERSION_CONFLICT',409);
   const transitions:Record<string,readonly string[]>={scheduled:['diagnosis','cancelled'],diagnosis:['waiting_parts','repair','cancelled'],waiting_parts:['repair','cancelled'],repair:['waiting_parts','ready','cancelled'],ready:['repair','completed'],completed:[],cancelled:[]};
   if(!transitions[prior.status].includes(String(input.status)))fail('INVALID_TRANSITION',409);
   const job=(await db.query(`UPDATE workshop_jobs SET status=$2,notes=$3,version=version+1,updated_at=now() WHERE id=$1 RETURNING ${columns}`,[path[2],input.status,input.notes===undefined?prior.notes:input.notes===''?'':text(input.notes,2000)])).rows[0];
   await db.query('INSERT INTO workshop_job_events(job_id,actor_id,status,version) VALUES($1,$2,$3,$4)',[job.id,user.id,job.status,job.version]);result={job};
  }else fail('NOT_FOUND',404);
  await db.query('COMMIT');return result;
 }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
}
