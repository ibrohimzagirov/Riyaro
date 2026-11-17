import {availableStockSql,availableStockStatusSql} from './reservation-stock';
import {createHash,randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {pool} from './db';
import type {DemoUser} from './server';
import {MessagingError,normalizeMessageText} from './messaging';
import {documentBranchIds,requireDocumentBranch} from './document-branch';
import {getVehicleSnapshot,getFitmentEvidence} from './vehicles';
import {publicBranchSql} from './public-branch';
import type {ProductSnapshot} from './product-message-types';
const fail=(code:string,status=422):never=>{throw new MessagingError(code,status);};
function keys(input:Record<string,unknown>,allowed:string[]){if(Object.keys(input).some(k=>!allowed.includes(k)))fail('INVALID_INPUT');}
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function cursor(value:unknown):string{if(typeof value!=='string'||!/^\d{1,19}$/.test(value)||BigInt(value)<1n||BigInt(value)>9223372036854775807n)fail('INVALID_CURSOR');return value as string;}
function context(user:DemoUser):'buyer'|'seller'{
 if(user.workspace.kind==='personal'&&['buyer','owner','staff'].includes(user.role))return 'buyer';
 if(user.workspace.kind==='store'&&user.workspace.permissions.includes('seller.messages'))return 'seller';
 return fail('FORBIDDEN',403);
}
function message(row:any){return{id:String(row.id),text:row.text,senderName:row.sender_name,context:row.sender_context,createdAt:new Date(row.created_at).toISOString()};}
function conversation(row:any){return{id:row.id,buyerName:row.buyer_name,snapshot:row.snapshot,createdAt:new Date(row.created_at).toISOString()};}
async function member(db:PoolClient,user:DemoUser,id:string,writing=false){
 const side=context(user);
 const row=(await db.query(`SELECT * FROM product_conversations WHERE id=$1 AND ${side==='buyer'?'buyer_id':'organization_id'}=$2 FOR SHARE`,[id,side==='buyer'?user.id:user.organizationId])).rows[0];
 if(!row)fail('THREAD_NOT_FOUND',404);
 if(side==='seller'){
  await requireDocumentBranch(db,user,row.branch_id,'seller.messages',writing);
  if(writing&&(await db.query('SELECT restricted FROM organizations WHERE id=$1',[row.organization_id])).rows[0]?.restricted)fail('STORE_RESTRICTED',403);
 }
 return row;
}
async function send(db:PoolClient,user:DemoUser,id:string|null,input:Record<string,unknown>){
 const side=context(user);
 keys(input,id?['text','idempotencyKey']:['offerId','vehicleId','vehicleVersion','quantity','text','idempotencyKey']);
 if(!id&&side!=='buyer')fail('FORBIDDEN',403);
 const text=normalizeMessageText(input.text),key=input.idempotencyKey;
 if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(key))fail('INVALID_IDEMPOTENCY_KEY');
 const hash=digest({id,text,...(id?{}:{offerId:input.offerId,vehicleId:input.vehicleId??null,vehicleVersion:input.vehicleVersion??null,quantity:input.quantity})});
 await db.query('SELECT pg_advisory_xact_lock(740027,hashtext($1))',[user.id]);
 const previous=(await db.query('SELECT * FROM product_messages WHERE sender_id=$1 AND idempotency_key=$2',[user.id,key])).rows[0];
 if(previous){if(previous.payload_hash!==hash)fail('MESSAGE_KEY_CONFLICT',409);await member(db,user,previous.conversation_id,true);return{conversationId:previous.conversation_id,message:message(previous),replayed:true};}
 let row;
 if(id)row=await member(db,user,id,true);
 else{
  if(typeof input.offerId!=='string'||input.offerId.length>100)fail('INVALID_OFFER');
  if(!Number.isInteger(input.quantity)||Number(input.quantity)<1||Number(input.quantity)>999)fail('INVALID_QUANTITY');
  if(!input.vehicleId&&input.vehicleVersion!=null)fail('INVALID_INPUT');
  const offer=(await db.query(`SELECT f.id,f.name,f.part_number,f.brand,f.price::text,f.currency,f.vat_included,f.stock_status,f.checked_at,f.photos,f.organization_id,f.branch_id,o.name AS store_name,${publicBranchSql} AS branch
   FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=o.id
   WHERE f.id=$1 AND f.published AND o.public_listing AND NOT o.restricted AND o.review_status='active' AND b.status='active' FOR SHARE OF f,o,b`,[input.offerId])).rows[0];
  if(!offer)fail('OFFER_UNAVAILABLE',404);
  const vehicle=input.vehicleId?await getVehicleSnapshot(db,user.id,input.vehicleId,input.vehicleVersion):null;
  const fitment=vehicle?(await getFitmentEvidence(db,user.id,vehicle,offer.id)).status:'not_checked';
  const snapshot:ProductSnapshot={offerId:offer.id,name:offer.name,partNumber:offer.part_number,brand:offer.brand,price:offer.price,currency:offer.currency,vatIncluded:offer.vat_included,stockStatus:offer.stock_status,checkedAt:new Date(offer.checked_at).toISOString(),quantity:Number(input.quantity),photos:offer.photos,storeName:offer.store_name,branch:offer.branch,vehicle:vehicle?{nickname:vehicle.nickname,details:vehicle.details,vinLast4:vehicle.vinLast4}:null,fitment};
  const contextHash=digest({snapshot,vehicleId:vehicle?.id??null,vehicleVersion:vehicle?.version??null});
  row=(await db.query('SELECT * FROM product_conversations WHERE buyer_id=$1 AND context_hash=$2',[user.id,contextHash])).rows[0];
  if(!row)row=(await db.query('INSERT INTO product_conversations(id,buyer_id,buyer_name,organization_id,branch_id,offer_id,context_hash,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[randomUUID(),user.id,user.name,offer.organization_id,offer.branch_id,offer.id,contextHash,snapshot])).rows[0];
 }
 const saved=(await db.query('INSERT INTO product_messages(conversation_id,sender_id,sender_name,sender_context,text,idempotency_key,payload_hash) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[row.id,user.id,user.name,side,text,key,hash])).rows[0];
 await db.query('INSERT INTO audit_events(id,user_id,action,entity_id) VALUES($1,$2,$3,$4)',[randomUUID(),user.id,id?'product.message.sent':'product.question.sent',row.id]);
 return{conversationId:row.id,message:message(saved),replayed:false};
}
type Dependencies={body:(r:Request)=>Promise<Record<string,unknown>>;currentUser:(r:Request,db:PoolClient,lock:boolean)=>Promise<DemoUser|null>};
export async function productMessagingRoute(request:Request,path:string[],deps:Dependencies){
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const user=await deps.currentUser(request,db,true);if(!user)fail('AUTH_REQUIRED',401);
  const actor=user!,side=context(actor),params=new URL(request.url).searchParams;
  if(request.method!=='GET'&&params.size)fail('INVALID_INPUT');
  for(const key of params.keys())if(key!=='before'||params.getAll(key).length!==1)fail('INVALID_INPUT');
  const before=params.has('before')?cursor(params.get('before')):null;
  let result:unknown;
  if(request.method==='POST'&&path.length===1)result=await send(db,actor,null,await deps.body(request));
  else if(request.method==='POST'&&path.length===3&&path[2]==='messages')result=await send(db,actor,path[1],await deps.body(request));
  else if(request.method==='GET'&&path.length===1){
   const branches=side==='seller'?await documentBranchIds(db,actor,'seller.messages'):null;
   const rows=(await db.query(`SELECT c.*,to_jsonb(m)||jsonb_build_object('id',m.id::text) AS latest,
    (SELECT count(*)::int FROM product_messages n WHERE n.conversation_id=c.id AND n.sender_context<>$2 AND n.id>COALESCE(r.read_up_to,0)) AS unread
    FROM product_conversations c JOIN LATERAL(SELECT * FROM product_messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1)m ON true
    LEFT JOIN product_message_reads r ON r.conversation_id=c.id AND r.user_id=$1 AND r.context=$2
    WHERE (($2='buyer' AND c.buyer_id=$1) OR ($2='seller' AND c.organization_id=$3::text AND c.branch_id=ANY($4::text[]))) AND ($5::bigint IS NULL OR m.id<$5::bigint)
    ORDER BY m.id DESC LIMIT 51`,[actor.id,side,actor.organizationId,branches,before])).rows;
   result={threads:rows.slice(0,50).map(r=>({...conversation(r),latest:message(r.latest),unreadCount:r.unread})),nextBefore:rows.length>50?String(rows[49].latest.id):null};
  }else if(request.method==='GET'&&path.length===2){
   const row=await member(db,actor,path[1]);
   if(before&&!(await db.query('SELECT 1 FROM product_messages WHERE conversation_id=$1 AND id=$2',[row.id,before])).rowCount)fail('INVALID_CURSOR');
   const rows=(await db.query('SELECT * FROM product_messages WHERE conversation_id=$1 AND ($2::bigint IS NULL OR id<$2::bigint) ORDER BY id DESC LIMIT 51',[row.id,before])).rows;
   result={conversation:conversation(row),messages:rows.slice(0,50).reverse().map(message),nextBefore:rows.length>50?String(rows[49].id):null};
  }else if(request.method==='GET'&&path.length===3&&path[2]==='product'){
   if(params.size)fail('INVALID_INPUT');
   const row=await member(db,actor,path[1]);
   const offer=(await db.query(`SELECT f.id AS "offerId",f.name,f.part_number AS "partNumber",f.brand,f.price::text,f.currency,f.vat_included AS "vatIncluded",
    ${availableStockStatusSql} AS "stockStatus",${availableStockSql} AS "availableQuantity",f.sale_pack_quantity AS "salePackQuantity",f.checked_at AS "checkedAt",f.photos,o.name AS "storeName",${publicBranchSql} AS branch
    FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=o.id
    WHERE f.id=$1 AND f.organization_id=$2 AND f.branch_id=$3 AND f.published AND o.public_listing AND NOT o.restricted AND o.review_status='active' AND b.status='active'`,[row.offer_id,row.organization_id,row.branch_id])).rows[0];
   result={product:offer?{...offer,checkedAt:new Date(offer.checkedAt).toISOString()}:null};
  }else if(request.method==='POST'&&path.length===3&&path[2]==='read'){
   const row=await member(db,actor,path[1]),input=await deps.body(request);keys(input,['messageId']);const id=cursor(input.messageId);
   if(!(await db.query('SELECT 1 FROM product_messages WHERE conversation_id=$1 AND id=$2',[row.id,id])).rowCount)fail('MESSAGE_NOT_FOUND',404);
   await db.query('INSERT INTO product_message_reads(conversation_id,user_id,context,read_up_to) VALUES($1,$2,$3,$4) ON CONFLICT(conversation_id,user_id,context) DO UPDATE SET read_up_to=GREATEST(product_message_reads.read_up_to,EXCLUDED.read_up_to)',[row.id,actor.id,side,id]);result={ok:true};
  }else fail('NOT_FOUND',404);
  await db.query('COMMIT');return result;
 }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
}
