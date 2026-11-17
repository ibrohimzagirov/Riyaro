import type {PoolClient} from 'pg';
import {pool} from './db';
import type {DemoUser} from './server';
import {TradingError} from './trading';
type Deps={currentUser:(r:Request,db:PoolClient,lock:boolean)=>Promise<DemoUser|null>};
export async function savedStoresRoute(request:Request,path:string[],deps:Deps){
 const db=await pool.connect();try{await db.query('BEGIN');const user=await deps.currentUser(request,db,true);
 if(!user)throw new TradingError('AUTH_REQUIRED',401);
 if(!['personal','workshop'].includes(user.workspace.kind)||user.workspace.kind==='workshop'&&!user.workspace.permissions.includes('workshop.purchase'))throw new TradingError('FORBIDDEN',403);
 const scope=[user.id,user.workspace.key];
 if(path.length===2&&['PUT','DELETE'].includes(request.method)){
  if(!path[1]||path[1].length>100)throw new TradingError('INVALID_INPUT',422);
  if(request.method==='PUT'){
   const visible=await db.query("SELECT b.id FROM organization_branches b JOIN organizations o ON o.id=b.organization_id WHERE b.id=$1 AND b.status='active' AND o.public_listing AND NOT o.restricted AND EXISTS(SELECT 1 FROM offers f WHERE f.branch_id=b.id AND f.published AND f.is_fixture) FOR SHARE OF b,o",[path[1]]);
   if(!visible.rowCount)throw new TradingError('STORE_UNAVAILABLE',404);
   await db.query('INSERT INTO saved_stores(user_id,workspace_key,branch_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[...scope,path[1]]);
  }else await db.query('DELETE FROM saved_stores WHERE user_id=$1 AND workspace_key=$2 AND branch_id=$3',[...scope,path[1]]);
 }else if(path.length!==1||request.method!=='GET')throw new TradingError('NOT_FOUND',404);
 const stores=(await db.query("SELECT s.branch_id AS id,b.name AS branch,o.name,b.city,(b.status='active' AND o.public_listing AND NOT o.restricted) AS available FROM saved_stores s JOIN organization_branches b ON b.id=s.branch_id JOIN organizations o ON o.id=b.organization_id WHERE s.user_id=$1 AND s.workspace_key=$2 ORDER BY s.created_at DESC,s.branch_id",scope)).rows;
 await db.query('COMMIT');return {stores};
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
