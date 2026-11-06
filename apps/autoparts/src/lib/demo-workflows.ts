import type {PoolClient} from 'pg';
import {resolveDemoVin,demoVehicleScenarios} from './vin-provider';
import {DEMO_SEARCH_VIN} from './demo-vin-fixtures';
import {publicBranchSql} from './public-branch';
import {priceColumnsSql,offerComparison} from './offer-purchase';
import {moneyToHalalas} from './trading';

/** Internal to the transactional, opt-in marketplace seeder. No transport or real customer data. */
export async function seedDemoWorkflows(db:PoolClient,passwordHash:string,seededAt:Date):Promise<void>{
 const buyers=['demo-buyer'];
 for(let i=1;i<=30;i++){
  const n=String(i).padStart(3,'0'),id=`market-demo-buyer-${n}`;buyers.push(id);
  await db.query("INSERT INTO demo_users(id,name,role,initial_path,login_contact) VALUES($1,$2,'buyer','vehicle_owner',$3)",[id,`Тестовый покупатель ${n}`,`buyer${n}@example.invalid`]);
  await db.query('INSERT INTO local_account_credentials(user_id,password_hash) VALUES($1,$2)',[id,passwordHash]);
 }
 for(const buyer of buyers){
  const scenarios=buyer==='demo-buyer'?[...demoVehicleScenarios,{vin:DEMO_SEARCH_VIN,nickname:'Тест VIN 619187'}]:demoVehicleScenarios.slice(0,3);
  for(const [index,scenario] of scenarios.entries()){
   const resolution=resolveDemoVin(scenario.vin);
   await db.query('INSERT INTO vehicles(id,owner_id,vin_original,vin_normalized,nickname,details,resolution) VALUES($1,$2,$3,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[
    `market-demo-vehicle-${buyer}-${index}`,buyer,scenario.vin,scenario.nickname,resolution.details,resolution]);
  }
 }
 for(let i=1;i<=100;i++){
  const n=String(i).padStart(3,'0'),org=`market-demo-${n}`,owner=`${org}-owner`;
  const buyer=i<=3?'demo-buyer':buyers[1+(i-1)%30];
  const buyerName=(await db.query('SELECT name FROM demo_users WHERE id=$1',[buyer])).rows[0].name;
  const rows=(await db.query(`SELECT f.id AS "offerId",f.organization_id AS "organizationId",o.name AS "storeName",b.city,f.branch_id AS "branchId",${publicBranchSql} AS branch,
   f.part_number AS "partNumber",f.brand,f.name,f.category,f.price::text,f.quantity AS "availableQuantity",f.stock_status AS "stockStatus",f.checked_at AS "checkedAt",f.vat_included AS "vatIncluded",${priceColumnsSql}
   FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id WHERE f.organization_id=$1 ORDER BY f.id LIMIT 8`,[org])).rows;
  for(let j=0;j<8;j++){
   const row=rows[j],id=`${org}-order-${j+1}`,date=new Date(seededAt.getTime()-(i%14+1)*86400000+j*3600000);
   const status=['submitted','awaiting_customer','confirmed','confirmed','confirmed','confirmed','rejected','cancelled'][j];
   const v=j===1?2:1,quantity=1+(i%3);
   const item={...row,checkedAt:new Date(row.checkedAt).toISOString(),lineId:`${id}-line`,quantity,availabilityAcknowledged:false,contextMode:'general',fitment:{status:'not_checked',evidence:[],reason:'NO_VEHICLE_SELECTED'},comparisonIdentity:offerComparison({...row,id:row.offerId})};
   delete item.category;
   const recipient={storeName:row.storeName,city:row.city,branch:row.branch};
   await db.query(`INSERT INTO trade_orders(id,buyer_id,organization_id,buyer_name,recipient_snapshot,status,current_version,created_at,updated_at,context_mode,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,'general',$9)`,[id,buyer,org,buyerName,recipient,status,v,date,row.branchId]);
   for(let quote=1;quote<=v;quote++){
    const quoted=quote===2?{...item,price:(Number(item.price)+5).toFixed(2)}:item;
    await db.query('INSERT INTO order_quotes(order_id,version,items,total_halalas,created_by,created_by_role,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,quote,JSON.stringify([quoted]),(moneyToHalalas(quoted.price)*BigInt(quantity)).toString(),quote===1?buyer:owner,quote===1?'buyer':'owner',date]);
    await db.query('INSERT INTO order_events(order_id,action,actor_id,actor_role,version,reason,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,quote===1?'submitted':'quoted',quote===1?buyer:owner,quote===1?'buyer':'owner',quote,'Учебный сценарий: заявка и предложение продавца',date]);
   }
   if(!['submitted','awaiting_customer'].includes(status))await db.query('INSERT INTO order_events(order_id,action,actor_id,actor_role,version,reason,created_at) VALUES($1,$2,$3,$4,1,$5,$6)',[id,status,status==='cancelled'?buyer:owner,status==='cancelled'?'buyer':'owner','Учебный сценарий; реальной оплаты и резерва нет',date]);
   if(j>=3&&j<=5){
    const stages=['preparing','ready','completed'].slice(0,j-2);
    await db.query('INSERT INTO seller_fulfillments(order_id,status,version,updated_at) VALUES($1,$2,$3,$4)',[id,stages.at(-1),stages.length,date]);
    for(const [k,stage] of stages.entries())await db.query('INSERT INTO seller_fulfillment_events(order_id,version,status,actor_id,actor_name,message,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,k+1,stage,owner,`Demo owner ${n}`,'Учебная подготовка/выдача, без платежей',date]);
   }
   await db.query('INSERT INTO order_threads(id,order_id,created_at) VALUES($1,$2,$3)',[`${id}-thread`,id,date]);
   for(const context of ['buyer','seller'])await db.query('INSERT INTO order_messages(thread_id,order_id,sender_id,sender_name,sender_role,sender_context,text,idempotency_key,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[
    `${id}-thread`,id,context==='buyer'?buyer:owner,context==='buyer'?buyerName:`Demo owner ${n}`,context==='buyer'?'buyer':'owner',context,
    context==='buyer'?'Тестовое сообщение: уточните наличие и время получения.':'Тестовый ответ: проверяем остатки; реальные заказы не оформляются.',`${id}-${context}`,date]);
   if(j===5){
    const issue=`${id}-issue`;
    await db.query(`INSERT INTO order_issues(id,order_id,buyer_id,organization_id,reason,items,quote_version,idempotency_key,payload_hash) VALUES($1,$2,$3,$4,'return_request',$5,1,$1,$1)`,[issue,id,buyer,org,JSON.stringify([{lineId:item.lineId,offerId:item.offerId,quantity:1,name:item.name,partNumber:item.partNumber,brand:item.brand}])]);
    await db.query("INSERT INTO order_issue_events(issue_id,version,status,actor_id,actor_name,context,message) VALUES($1,1,'open',$2,$3,'buyer','Учебное обращение: хочу обсудить возврат одной детали')",[issue,buyer,buyerName]);
   }
  }
  for(let j=0;j<7;j++){
   const id=`${org}-job-${j+1}`,status=['scheduled','diagnosis','waiting_parts','repair','ready','completed','cancelled'][j];
   const date=new Date(seededAt.getTime()+(j-3)*3600000);
   await db.query(`INSERT INTO workshop_jobs(id,organization_id,branch_id,customer_name,vehicle_label,service,parts_query,status,scheduled_at,notes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[id,org,`${org}-branch-${j%2+1}`,`Тестовый клиент ${n}/${j+1}`,`Demo Sedan ${j+1} · 2024`,['Замена масла и фильтров','Диагностика тормозов','Замена свечей','Обслуживание подвески'][j%4],['DEMO-OIL-001','DEMO-PADS-001','DEMO-SPARK-001','DEMO-SHOCK-001'][j%4],status,date,'Учебная запись: проверить приёмку, поиск деталей и передачу автомобиля.',owner]);
   await db.query('INSERT INTO workshop_job_events(job_id,actor_id,status,version) VALUES($1,$2,$3,1)',[id,owner,status]);
  }
  for(let j=0;j<4;j++){
   const row=rows[j],id=`${org}-selection-${j+1}`,status=['submitted','need_info','unavailable','submitted'][j],version=status==='submitted'?1:2;
   await db.query(`INSERT INTO fitment_requests(id,buyer_id,buyer_name,organization_id,recipient_snapshot,city,query,category,message,status,version,idempotency_key,payload_hash,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$1,$1,$12)`,
    [id,buyer,buyerName,org,{storeName:row.storeName,city:row.city,branch:row.branch},row.city,j===3?'Тест: подбор по фото/описанию':row.partNumber,row.category,'Учебная заявка: проверьте артикул и предложите деталь.',status,version,row.branchId]);
   await db.query("INSERT INTO fitment_request_events(request_id,version,decision,actor_id,actor_name,actor_role,message) VALUES($1,1,'submitted',$2,$3,'buyer','Учебный запрос подбора')",[id,buyer,buyerName]);
   if(version===2)await db.query("INSERT INTO fitment_request_events(request_id,version,decision,actor_id,actor_name,actor_role,message) VALUES($1,2,$2,$3,$4,'owner',$5)",[id,status,owner,`Demo owner ${n}`,status==='need_info'?'Уточните модификацию автомобиля. Тестовый запрос.':'Учебный ответ: деталь временно недоступна.']);
  }
 }
}
