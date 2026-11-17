import type {PoolClient} from 'pg';
import {hashLocalPassword} from './local-auth';
import {marketplaceEnabled,MARKETPLACE_PASSWORD} from './demo-marketplace';
import {PRIVATE_DEMO_PREFIX as prefix,privateDemoPeople,privateDemoMessages} from './private-demo-copy';
import {resolveDemoVin,demoVehicleScenarios} from './vin-provider';
import {publicBranchSql} from './public-branch';
import {priceColumnsSql,offerComparison} from './offer-purchase';
import {moneyToHalalas,halalasToMoney} from './trading';
import type {VehicleSnapshot} from './vehicle-types';
export const PRIVATE_BUYER_DATASET='private-buyers-v1';
/** Additive fixtures. setupDatabase owns the transaction and advisory lock. No existing row is reset. */
export async function seedPrivateBuyers(db:PoolClient):Promise<void>{
 if(!marketplaceEnabled()||(await db.query('SELECT 1 FROM audit_events WHERE id=$1',[PRIVATE_BUYER_DATASET])).rowCount)return;
 if((await db.query("SELECT 1 FROM trade_orders WHERE id LIKE 'private-demo-v1-%' UNION ALL SELECT 1 FROM demo_users WHERE id LIKE 'private-demo-v1-%' LIMIT 1")).rowCount)throw new Error('Private buyer demo namespace collision');
 const hash=await hashLocalPassword(MARKETPLACE_PASSWORD),now=new Date();
 const buyers:string[]=[],vehicles:VehicleSnapshot[][]=[];
 for(let b=0;b<privateDemoPeople.length;b++){
  const id=b===0?'demo-buyer':`${prefix}buyer-${b}`;buyers.push(id);vehicles.push([]);
  if(b>0){
   await db.query("INSERT INTO demo_users(id,name,role,initial_path,login_contact) VALUES($1,$2,'buyer','vehicle_owner',$3)",[id,privateDemoPeople[b].en,`private-buyer-${b}@example.invalid`]);
   await db.query('INSERT INTO local_account_credentials(user_id,password_hash) VALUES($1,$2)',[id,hash]);
  }
  for(let v=0;v<3;v++){
   const scenario=demoVehicleScenarios[v],resolution=resolveDemoVin(scenario.vin);
   const prior=(await db.query('SELECT * FROM vehicles WHERE owner_id=$1 AND vin_normalized=$2 AND deleted_at IS NULL',[id,scenario.vin])).rows[0];
   const row=prior??(await db.query('INSERT INTO vehicles(id,owner_id,vin_original,vin_normalized,nickname,details,resolution) VALUES($1,$2,$3,$3,$4,$5,$6) RETURNING *',[`${prefix}vehicle-${b}-${v}`,id,scenario.vin,scenario.nickname,resolution.details,resolution])).rows[0];
   vehicles[b].push({id:row.id,version:row.version,nickname:row.nickname,vin:row.vin_normalized,vinLast4:row.vin_normalized.slice(-4),details:row.details,resolution:row.resolution});
  }
  for(const branch of ['market-demo-001-branch-1','market-demo-001-branch-2','market-demo-002-branch-1'])await db.query("INSERT INTO saved_stores(user_id,workspace_key,branch_id) VALUES($1,'personal',$2) ON CONFLICT DO NOTHING",[id,branch]);
 }
 // 45 new private orders accompany the existing 5 workshop demo orders (90/10 review set).
 // The first one-click buyer receives every outcome; old orders and manual edits remain untouched.
 for(let i=0;i<45;i++){
  const b=i%9,buyer=buyers[b],vehicle=vehicles[b][Math.floor(i/9)%3],id=`${prefix}order-${String(i+1).padStart(2,'0')}`;
  const store=`market-demo-${i<36?'001':i<42?'002':'003'}`,owner=store+'-owner';
  const stage=Math.floor(i/9),status=stage===0?'submitted':stage===1?(b===8?'awaiting_customer':'confirmed'):stage===2?'rejected':stage===3?'cancelled':'confirmed';
  const product=stage===2?22:[1,3,5,7,9,11,13,15,17,2,4,6,8,10,12,14,16,18][i%18];
  const row=(await db.query(`SELECT f.id AS "offerId",f.organization_id AS "organizationId",o.name AS "storeName",b.city,f.branch_id AS "branchId",${publicBranchSql} AS branch,
    f.part_number AS "partNumber",f.brand,f.name,f.category,f.price::text,f.quantity AS "availableQuantity",f.stock_status AS "stockStatus",f.checked_at AS "checkedAt",f.vat_included AS "vatIncluded",${priceColumnsSql}
    FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id WHERE f.id=$1`,[`${store}-offer-${String(product).padStart(2,'0')}`])).rows[0];
  if(!row)throw new Error('Private buyer fixtures require the marketplace offers');
  const quantity=Math.max(row.minimumSalePacks,1+i%3),date=new Date(now.getTime()-i*60000),version=status==='awaiting_customer'?2:1;
  const buyerName=b===0?(await db.query('SELECT name FROM demo_users WHERE id=$1',[buyer])).rows[0].name:privateDemoPeople[b].en;
  const item={...row,checkedAt:new Date(row.checkedAt).toISOString(),lineId:id+'-line',quantity,vehicle,contextMode:'vehicle',fitment:{status:'needs_check',evidence:[],reason:'SYNTHETIC_DEMO_ONLY'},availabilityAcknowledged:true,comparisonIdentity:offerComparison({...row,id:row.offerId})};delete item.category;
  await db.query("INSERT INTO trade_orders(id,buyer_id,organization_id,buyer_name,recipient_snapshot,vehicle_snapshot,context_mode,branch_id,status,current_version,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,'vehicle',$7,$8,$9,$10,$10)",[id,buyer,store,buyerName,{storeName:row.storeName,city:row.city,branch:row.branch},vehicle,row.branchId,status,version,date]);
  for(let q=1;q<=version;q++){
   const quoted=q===2?{...item,price:halalasToMoney(moneyToHalalas(item.price)+500n)}:item;
   await db.query('INSERT INTO order_quotes(order_id,version,items,total_halalas,created_by,created_by_role,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,q,JSON.stringify([quoted]),(moneyToHalalas(quoted.price)*BigInt(quantity)).toString(),q===1?buyer:owner,q===1?'buyer':'owner',date]);
   await db.query('INSERT INTO order_events(order_id,action,actor_id,actor_role,version,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,q===1?'submitted':'quoted',q===1?buyer:owner,q===1?'buyer':'owner',q,date]);
  }
  if(['confirmed','rejected','cancelled'].includes(status))await db.query('INSERT INTO order_events(order_id,action,actor_id,actor_role,version,created_at) VALUES($1,$2,$3,$4,1,$5)',[id,status,status==='cancelled'?buyer:owner,status==='cancelled'?'buyer':'owner',date]);
  if(stage===4){
   await db.query("INSERT INTO seller_fulfillments(order_id,status,version,updated_at) VALUES($1,'completed',3,$2)",[id,date]);
   for(const [k,state] of ['preparing','ready','completed'].entries())await db.query('INSERT INTO seller_fulfillment_events(order_id,version,status,actor_id,actor_name,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,k+1,state,owner,'Demo store owner',date]);
  }
  const thread=id+'-thread';await db.query('INSERT INTO order_threads(id,order_id,created_at) VALUES($1,$2,$3)',[thread,id,date]);
  const keys=[i%2?'quantity':'ask',...(stage===0?[]:[stage===2?'unavailable':'ready']),...(stage===3?['cancelled']:stage===4?['collected']:[])];
  let last='';
  for(const [index,key] of keys.entries()){
   const side=['ready','unavailable'].includes(key)?'seller':'buyer';
   last=(await db.query('INSERT INTO order_messages(thread_id,order_id,sender_id,sender_name,sender_role,sender_context,text,idempotency_key,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id::text',[thread,id,side==='buyer'?buyer:owner,side==='buyer'?buyerName:'Demo store owner',side==='buyer'?'buyer':'owner',side,privateDemoMessages[key].en,`${id}-seed-${key}`,new Date(date.getTime()+index*1000)])).rows[0].id;
  }
  // Some conversations were already read; others wait for the buyer or the store.
  if(i%3===0||stage===4)for(const [reader,side] of [[buyer,'buyer'],['demo-owner','seller'],[owner,'seller']])await db.query('INSERT INTO message_receipts(thread_id,user_id,context,delivered_up_to,read_up_to) VALUES($1,$2,$3,$4,$4)',[thread,reader,side,last]);
 }
 await db.query("INSERT INTO saved_stores(user_id,workspace_key,branch_id) VALUES('demo-workshop-owner','demo-workshop-membership','market-demo-001-branch-1') ON CONFLICT DO NOTHING");
 await db.query("INSERT INTO audit_events(id,user_id,action,entity_id) VALUES($1,'demo-buyer','synthetic.private_buyers.seed',$1)",[PRIVATE_BUYER_DATASET]);
}
