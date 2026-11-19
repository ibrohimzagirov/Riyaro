import type {PoolClient} from 'pg';
import type {DemoUser} from './server';
import type {ProductStorage,StorageOptions} from './product-record';
import {documentBranchIds,requireDocumentBranch} from './document-branch';
import {WorkspaceError} from './workspaces';

export async function readProductStorage(db:PoolClient,offerId:string):Promise<ProductStorage>{
 const row=(await db.query(`SELECT s.version,s.warehouse_id AS "warehouseId",w.name AS "warehouseName",w.status AS "warehouseStatus",s.location_id AS "locationId",l.name AS "locationName"
 FROM offer_storage s LEFT JOIN organization_warehouses w ON w.id=s.warehouse_id
 LEFT JOIN warehouse_locations l ON l.id=s.location_id WHERE s.offer_id=$1`,[offerId])).rows[0];
 if(row)return row;
 // Unlinking a warehouse clears placement. Keep a monotonic version to reject stale editors.
 const last=(await db.query('SELECT max(version) AS version FROM offer_storage_events WHERE offer_id=$1',[offerId])).rows[0].version;
 return {version:last===null?0:Number(last)+1,warehouseId:null,warehouseName:null,warehouseStatus:null,locationId:null,locationName:null};
}
export async function productStorageRoute(db:PoolClient,user:DemoUser,offerId:string,method:string,input:Record<string,unknown>):Promise<StorageOptions>{
 if(!['GET','PUT'].includes(method))throw new WorkspaceError('NOT_FOUND',404);
 const ids=await documentBranchIds(db,user,'seller.inventory');
 const offer=(await db.query(`SELECT f.id,f.organization_id,f.branch_id,o.restricted,b.status AS branch_status FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id WHERE f.id=$1 AND f.organization_id=$2 AND f.branch_id=ANY($3::text[]) FOR UPDATE OF f`,[offerId,user.organizationId,ids])).rows[0];
 if(!offer)throw new WorkspaceError('OFFER_UNAVAILABLE',404);
 const editableIds:string[]=await documentBranchIds(db,user,'branches.manage').catch(e=>{if(e instanceof WorkspaceError&&e.status===403)return [];throw e;});
 const canEdit=editableIds.includes(offer.branch_id)&&user.workspace.selectedBranchId===offer.branch_id&&!offer.restricted&&offer.branch_status==='active';
 if(method==='PUT'){
  await requireDocumentBranch(db,user,offer.branch_id,'branches.manage',true);
  if(!canEdit)throw new WorkspaceError('FORBIDDEN',403);
  if(Object.keys(input).some(k=>!['warehouseId','locationId','expectedVersion'].includes(k))||!Number.isSafeInteger(input.expectedVersion)||Number(input.expectedVersion)<0||![input.warehouseId,input.locationId].every(v=>v===null||typeof v==='string'&&v.length>0&&v.length<=200)||input.locationId!==null&&input.warehouseId===null)throw new WorkspaceError('INVALID_INPUT',422);
  const previous=await readProductStorage(db,offerId);
  if(previous.version!==input.expectedVersion)throw new WorkspaceError('VERSION_CONFLICT',409);
  if(input.warehouseId!==null){
   const warehouse=(await db.query(`SELECT w.id FROM organization_warehouses w JOIN branch_warehouse_links bl ON bl.warehouse_id=w.id AND bl.organization_id=w.organization_id WHERE w.id=$1 AND w.organization_id=$2 AND bl.branch_id=$3 AND w.status='active' FOR SHARE OF w,bl`,[input.warehouseId,offer.organization_id,offer.branch_id])).rows[0];
   if(!warehouse)throw new WorkspaceError('WAREHOUSE_NOT_FOUND',404);
   if(input.locationId!==null&&!(await db.query('SELECT 1 FROM warehouse_locations WHERE id=$1 AND warehouse_id=$2 AND organization_id=$3 FOR SHARE',[input.locationId,input.warehouseId,offer.organization_id])).rowCount)throw new WorkspaceError('LOCATION_NOT_FOUND',404);
  }
  if(previous.warehouseId!==input.warehouseId||previous.locationId!==input.locationId){
   await db.query(`INSERT INTO offer_storage(offer_id,organization_id,branch_id,warehouse_id,location_id,version) VALUES($1,$2,$3,$4,$5,$6)
    ON CONFLICT(offer_id) DO UPDATE SET warehouse_id=EXCLUDED.warehouse_id,location_id=EXCLUDED.location_id,version=EXCLUDED.version,updated_at=now()`,[offerId,offer.organization_id,offer.branch_id,input.warehouseId,input.locationId,previous.version+1]);
   await db.query('INSERT INTO offer_storage_events(offer_id,actor_id,version,previous,current) VALUES($1,$2,$3,$4,$5)',[offerId,user.id,previous.version+1,previous,await readProductStorage(db,offerId)]);
  }
 }
 const warehouses=canEdit?(await db.query(`SELECT w.id,w.name,coalesce((SELECT json_agg(json_build_object('id',l.id,'name',l.name) ORDER BY l.name,l.id) FROM warehouse_locations l WHERE l.warehouse_id=w.id),'[]') AS locations FROM organization_warehouses w JOIN branch_warehouse_links bl ON bl.warehouse_id=w.id AND bl.organization_id=w.organization_id WHERE w.organization_id=$1 AND bl.branch_id=$2 AND w.status='active' ORDER BY w.name,w.id`,[offer.organization_id,offer.branch_id])).rows:[];
 return{storage:await readProductStorage(db,offerId),canEdit,warehouses};
}
