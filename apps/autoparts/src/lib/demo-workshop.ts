import type {PoolClient} from 'pg';
import {workshopOwnerPermissions} from './workspaces';
import {marketplaceEnabled} from './demo-marketplace';
import {createWorkshopOrder,dispatchTrade} from './trading';
import type {DemoUser} from './server';

export const DEMO_WORKSHOP_USER='demo-workshop-owner';
export const DEMO_WORKSHOP_ORG='demo-workshop';
export const DEMO_WORKSHOP_MEMBERSHIP='demo-workshop-membership';
export const WORKSHOP_DATASET='demo-workshop-cabinet-v1';
const branch='demo-workshop-main';
const note='Учебные данные NurTech. Клиент, автомобиль и операции вымышлены.';

/** Called under setupDatabase's transaction and lock. Never overwrites existing edits or re-enables accounts. */
export async function seedDemoWorkshop(db:PoolClient):Promise<void>{
 if(!(process.env.NODE_ENV!=='production'&&process.env.NURTECH_LOCAL_DEMO==='true')&&process.env.NURTECH_PREVIEW_MODE!=='closed-demo')return;
 // The basic one-click account must not depend on the optional 100-store dataset.
 await db.query(`INSERT INTO organizations(id,name,city,activities,review_status,work_phone,description,accounting_mode)
 VALUES($1,$2,'Riyadh',ARRAY['workshop'],'active','+966500000000',$3,'nurtech') ON CONFLICT DO NOTHING`,[DEMO_WORKSHOP_ORG,{ru:'Учебный автосервис NurTech',en:'NurTech Demo Workshop',ar:'مركز نورتيك التجريبي'},note]);
 await db.query(`INSERT INTO demo_users(id,name,role,organization_id,initial_path,login_contact) VALUES($1,'Demo workshop owner','owner',$2,'workshop','workshop@example.invalid') ON CONFLICT DO NOTHING`,[DEMO_WORKSHOP_USER,DEMO_WORKSHOP_ORG]);
 await db.query(`INSERT INTO organization_branches(id,organization_id,name,city,address,is_primary) VALUES($1,$2,'Demo Workshop · Main','Riyadh','Учебный адрес, не для посещения',true) ON CONFLICT DO NOTHING`,[branch,DEMO_WORKSHOP_ORG]);
 await db.query(`INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,branch_scope_configured) VALUES($1,$2,$3,'workshop','owner',$4,true) ON CONFLICT DO NOTHING`,[DEMO_WORKSHOP_MEMBERSHIP,DEMO_WORKSHOP_USER,DEMO_WORKSHOP_ORG,workshopOwnerPermissions]);
 if(!marketplaceEnabled()||(await db.query('SELECT 1 FROM audit_events WHERE id=$1',[WORKSHOP_DATASET])).rowCount)return;
 if((await db.query("SELECT 1 FROM workshop_records WHERE id LIKE 'demo-cabinet-%' LIMIT 1")).rowCount)throw new Error('Workshop demo namespace collision');
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const historyDay=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
 const user:DemoUser={id:DEMO_WORKSHOP_USER,name:'Demo workshop owner',role:'owner',organizationId:DEMO_WORKSHOP_ORG,workspace:{key:DEMO_WORKSHOP_MEMBERSHIP,membershipId:DEMO_WORKSHOP_MEMBERSHIP,kind:'workshop',organizationId:DEMO_WORKSHOP_ORG,name:'Учебный автосервис NurTech',status:'active',permissions:workshopOwnerPermissions,selectedBranchId:branch}};
 async function record(id:string,kind:string,data:Record<string,unknown>){
  await db.query('INSERT INTO workshop_records(id,organization_id,branch_id,kind,data,created_by) VALUES($1,$2,$3,$4,$5,$6)',[id,DEMO_WORKSHOP_ORG,branch,kind,data,DEMO_WORKSHOP_USER]);
  await db.query("INSERT INTO workshop_events(organization_id,record_id,actor_id,actor_name,action,reason,current) VALUES($1,$2,$3,$4,'created',$5,$6)",[DEMO_WORKSHOP_ORG,id,user.id,user.name,note,data]);
 }
 const names=['Ахмад · тестовый клиент','Омар · тестовый клиент','Сара · тестовый клиент','Гость без телефона · тест'];
 for(let i=0;i<names.length;i++)await record(`demo-cabinet-customer-${i+1}`,'customer',{name:names[i],phone:i===3?'':`+96650000000${i+1}`,phoneKey:i===3?'':`96650000000${i+1}`,note});
 const models=['Sedan A','Crossover B','Compact C','Family Van','City Car'];
 for(let i=0;i<5;i++){
  const vehicle=`demo-cabinet-vehicle-${i+1}`,visit=`demo-cabinet-visit-${i+1}`;
  const description=`NurTech Demo ${models[i]} · ${2024-i}`;
  await record(vehicle,'vehicle',{customerId:`demo-cabinet-customer-${i%4+1}`,description,vin:`ZZZ${String(i+1).padStart(14,'0')}`,plate:`DEMO ${101+i}`,country:'SA',make:'NurTech Demo',model:models[i],year:2024-i,note});
  await record(visit,'visit',{vehicleId:vehicle,reason:['Замена масла и фильтра','Диагностика тормозов','Замена свечей','Плановое обслуживание','Проверка подвески'][i],date:day,mileage:i===4?null:45000+i*15000,unit:'km',assigneeId:user.id,status:['open','in_progress','in_progress','completed','open'][i],waiting:i===1?'Ожидаем тормозные колодки':'',dueDate:day,note});
  await record(`demo-cabinet-service-${i+1}`,'service',{vehicleId:vehicle,visitId:visit,date:i===3?historyDay:day,mileage:45000+i*15000,unit:'km',work:['Замена масла','Проверка тормозов','Замена свечей','Замена фильтра','Диагностика подвески'][i],materials:'Учебные расходные материалы',source:'manual',status:i<2?'recommended':'performed',orderId:null,note});
  await record(`demo-cabinet-need-${i+1}`,'need',{vehicleId:vehicle,visitId:visit,description:['DEMO-OIL-001 · Масляный фильтр','DEMO-PADS-001 · Колодки','DEMO-SPARK-001 · Свечи','DEMO-AIR-001 · Воздушный фильтр','DEMO-SHOCK-001 · Амортизатор'][i],quantity:i===2?4:1,status:['needed','ordered','received','received','needed'][i],note});
  await db.query(`INSERT INTO workshop_jobs(id,organization_id,branch_id,customer_name,vehicle_label,service,parts_query,status,scheduled_at,notes,created_by) VALUES($1,$2,$3,$4,$5,'Учебное обслуживание','DEMO-OIL-001',$6,now(),$7,$8)`,[`demo-cabinet-job-${i+1}`,DEMO_WORKSHOP_ORG,branch,names[i%4],description,['scheduled','diagnosis','waiting_parts','completed','repair'][i],note,user.id]);
  await db.query('INSERT INTO workshop_job_events(job_id,actor_id,status,version) VALUES($1,$2,$3,1)',[`demo-cabinet-job-${i+1}`,user.id,['scheduled','diagnosis','waiting_parts','completed','repair'][i]]);
 }
 // A private sample attachment, generated locally; no real document or customer image.
 await record('demo-cabinet-file-1','file',{vehicleId:'demo-cabinet-vehicle-1',name:'Demo-inspection.png',mime:'image/png',content:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII='});
 const store='market-demo-001',storeBranch=store+'-branch-1';
 const seller:DemoUser={id:'demo-owner',name:'Demo store owner',role:'owner',organizationId:store,workspace:{key:store+'-persona-owner-store',membershipId:store+'-persona-owner-store',kind:'store',organizationId:store,name:'Demo store',status:'active',permissions:['seller.orders'],selectedBranchId:storeBranch}};
 const terms={rateBps:500,start:historyDay,end:null,storeBranches:[{id:storeBranch,name:'Demo 001 · Main'}],workshopBranches:[{id:branch,name:'Demo Workshop · Main'}],reviewDays:0,schedule:'Учебная сверка раз в неделю',note,demoOnly:true,policy:'demo-parts-after-discount-v1'};
 const partnership='demo-cabinet-partnership';
 await db.query(`INSERT INTO workshop_partnerships(id,store_id,workshop_id,version,status,terms,created_by) VALUES($1,$2,$3,2,'accepted',$4,$5)`,[partnership,store,DEMO_WORKSHOP_ORG,terms,seller.id]);
 for(const [action,who,version] of [['proposed',seller,1],['accepted',user,2]] as const)await db.query('INSERT INTO workshop_partnership_events(partnership_id,actor_id,actor_name,action,version,terms) VALUES($1,$2,$3,$4,$5,$6)',[partnership,who.id,who.name,action,version,terms]);
 for(let i=0;i<5;i++){
  const offerId=`market-demo-001-offer-${String(i*2+1).padStart(2,'0')}`;
  const offer=(await db.query('SELECT price FROM offers WHERE id=$1',[offerId])).rows[0];
  const vehicleId=`demo-cabinet-vehicle-${i+1}`,visitId=`demo-cabinet-visit-${i+1}`;
  const context={vehicleId,vehicleVersion:1,visitId,description:`NurTech Demo ${models[i]}`,vin:`ZZZ${String(i+1).padStart(14,'0')}`,plate:`DEMO ${101+i}`,make:'NurTech Demo',model:models[i],year:2024-i,branchName:'Demo Workshop · Main',fitment:'needs_check',workPhone:'+966500000000'};
  const order=await createWorkshopOrder(db,user,{offerId,quantity:2,reviewedPrice:offer.price,availabilityAcknowledged:false,context,branchId:branch});
  if(i===1)await dispatchTrade(db,'POST',['orders',String(order.id),'quote'],{expectedVersion:1,items:[{offerId,quantity:2,price:(Number(offer.price)+5).toFixed(2)}],fitmentConfirmed:true},seller,new URLSearchParams());
  if(i>=2)await dispatchTrade(db,'POST',['orders',String(order.id),'confirm'],{expectedVersion:1,fitmentConfirmed:true},seller,new URLSearchParams());
  const quote=(await db.query('SELECT items FROM order_quotes WHERE order_id=$1 ORDER BY version DESC LIMIT 1',[order.id])).rows[0],lineId=quote.items[0].lineId;
  if(i>=3){
   await db.query("INSERT INTO workshop_order_events(order_id,actor_id,actor_name,action,data) VALUES($1,$2,$3,'receipt',$4)",[order.id,user.id,user.name,{lineId,quantity:i===3?1:2,note}]);
   await db.query('UPDATE trade_orders SET reward_snapshot=$2 WHERE id=$1',[order.id,{...terms,partnershipId:partnership,version:2}]);
   const base=(await db.query("INSERT INTO workshop_finance_events(partnership_id,actor_id,actor_name,action,data) VALUES($1,$2,$3,'base',$4) RETURNING id::text",[partnership,seller.id,seller.name,{orderId:order.id,lineId,base:'60.00',excludesTaxAndFees:true,note}])).rows[0].id;
   for(const [action,who,data] of [['base_accepted',user,{orderId:order.id,lineId,baseId:base}],['goods_paid',seller,{orderId:order.id,lineId,quantity:i===3?1:2,note}]] as const)await db.query('INSERT INTO workshop_finance_events(partnership_id,actor_id,actor_name,action,data) VALUES($1,$2,$3,$4,$5)',[partnership,who.id,who.name,action,data]);
   if(i===4)await db.query("INSERT INTO workshop_order_events(order_id,actor_id,actor_name,action,data) VALUES($1,$2,$3,'return_request',$4)",[order.id,user.id,user.name,{lineId,quantity:1,note:'Учебный возврат: требуется другой вариант'}]);
  }
  const thread=`demo-cabinet-thread-${i+1}`;
  await db.query('INSERT INTO order_threads(id,order_id) VALUES($1,$2)',[thread,order.id]);
  for(const [who,ctx,text] of [[user,'buyer','Учебный запрос: когда можно забрать детали?'],[seller,'seller','Учебный ответ: уточняем наличие, оплаты не было.']] as const)await db.query('INSERT INTO order_messages(thread_id,order_id,sender_id,sender_name,sender_role,sender_context,text,idempotency_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[thread,order.id,who.id,who.name,who.role,ctx,text,thread+'-'+ctx]);
 }
 await db.query("INSERT INTO audit_events(id,user_id,action,entity_id) VALUES($1,$2,'synthetic.workshop.seed',$3)",[WORKSHOP_DATASET,user.id,DEMO_WORKSHOP_ORG]);
}
