import {seedDemoImportExamples} from './demo-imports';
import type {PoolClient} from 'pg';
import {hashLocalPassword} from './local-auth';
import {workshopOwnerPermissions,storeOwnerPermissions,storeStaffPermissions} from './workspaces';
import {seedDemoWorkflows} from './demo-workflows';

export const MARKETPLACE_VERSION='market-demo-v1';
export const MARKETPLACE_PASSWORD='DemoParts2026!'; // Synthetic accounts only, behind the closed-demo gate.
export function marketplaceEnabled():boolean {
 if(process.env.NURTECH_DEMO_DATASET!=='marketplace-v1')return false;
 if(process.env.NURTECH_PREVIEW_MODE==='closed-demo'||process.env.NODE_ENV!=='production'&&process.env.NURTECH_LOCAL_DEMO==='true')return true;
 throw new Error('Marketplace fixtures require an explicitly enabled private or local demo');
}
export const demoProducts=[
 ['filters','OIL','Масляный фильтр','Oil filter','فلتر زيت',45],
 ['filters','AIR','Воздушный фильтр','Air filter','فلتر هواء',65],
 ['filters','CABIN','Салонный фильтр','Cabin filter','فلتر مكيف',38],
 ['filters','FUEL','Топливный фильтр','Fuel filter','فلتر وقود',90],
 ['oils','OIL5W30','Моторное масло 5W-30','Engine oil 5W-30','زيت محرك',120],
 ['oils','COOLANT','Охлаждающая жидкость','Coolant','سائل تبريد',48],
 ['oils','BRAKEFLUID','Тормозная жидкость','Brake fluid','سائل فرامل',35],
 ['oils','ATF','Трансмиссионное масло','Transmission fluid','زيت ناقل الحركة',78],
 ['brakes','PADS','Передние колодки','Front brake pads','فحمات أمامية',180],
 ['brakes','DISC','Тормозной диск','Brake disc','قرص فرامل',240],
 ['brakes','REARPADS','Задние колодки','Rear brake pads','فحمات خلفية',155],
 ['brakes','CALIPER','Тормозной суппорт','Brake caliper','كليبر فرامل',320],
 ['engine','SPARK','Свеча зажигания','Spark plug','شمعة إشعال',50],
 ['engine','BELT','Приводной ремень','Drive belt','سير محرك',95],
 ['engine','PUMP','Водяной насос','Water pump','مضخة ماء',210],
 ['engine','GASKET','Прокладка клапанной крышки','Valve cover gasket','حشية غطاء الصمامات',85],
 ['electrical','BATTERY','Аккумулятор','Battery','بطارية',390],
 ['electrical','LAMP','Лампа фары','Headlamp bulb','مصباح أمامي',32],
 ['electrical','SENSOR','Датчик кислорода','Oxygen sensor','حساس أكسجين',180],
 ['electrical','STARTER','Стартер','Starter motor','بادئ الحركة',480],
 ['suspension','SHOCK','Амортизатор','Shock absorber','مساعد',290],
 ['suspension','ARM','Рычаг подвески','Control arm','ذراع تعليق',230],
 ['suspension','LINK','Стойка стабилизатора','Stabilizer link','وصلة توازن',75],
 ['suspension','BEARING','Ступичный подшипник','Wheel bearing','رمان عجل',160],
] as const;

/** Called inside db.ts's transaction/advisory lock. Never resets any existing data. */
export async function seedDemoMarketplace(db:PoolClient):Promise<void>{
 if(!marketplaceEnabled())return;
 if((await db.query('SELECT 1 FROM audit_events WHERE id=$1',[MARKETPLACE_VERSION])).rowCount){await seedDemoImportExamples(db);return;}
 // A partial/colliding namespace must be investigated, never overwritten or adopted.
 if((await db.query("SELECT 1 FROM organizations WHERE id LIKE 'market-demo-%' UNION ALL SELECT 1 FROM demo_users WHERE id LIKE 'market-demo-%' LIMIT 1")).rowCount)throw new Error('Demo namespace collision');
 const passwordHash=await hashLocalPassword(MARKETPLACE_PASSWORD);
 const now=new Date();
 for(let i=1;i<=100;i++){
  const n=String(i).padStart(3,'0'),org=`market-demo-${n}`,city=['Riyadh','Jeddah','Dammam'][(i-1)%3];
  const name={ru:`Тестовый автосервис ${n}`,en:`Demo Auto Service ${n}`,ar:`مركز سيارات تجريبي ${n}`};
  await db.query(`INSERT INTO organizations(id,name,city,public_listing,review_status,activities,description,accounting_mode) VALUES($1,$2,$3,true,'active',ARRAY['store','workshop'],'Synthetic demo only / Тестовые данные / بيانات تجريبية','nurtech')`,[org,name,city]);
  if(i%4!==0)await db.query('UPDATE organizations SET photos=$2 WHERE id=$1',[org,JSON.stringify(['/demo/workshop.jpg','/demo/parts.jpg'])]);
  await db.query('INSERT INTO connectors(id,organization_id) VALUES($1,$2)',[`${org}-connector`,org]);
  await db.query('INSERT INTO store_drafts(id,organization_id,name,city,description) VALUES($1,$2,$3,$4,$5)',[`${org}-draft`,org,name.ru,city,'Учебный профиль для проверки редактирования. Не реальная организация.']);
  for(let b=1;b<=2;b++){
   const branch=`${org}-branch-${b}`,warehouse=`${org}-warehouse-${b}`;
   await db.query(`INSERT INTO organization_branches(id,organization_id,name,city,address,hours,pickup_available,is_primary,district,entrance_note) VALUES($1,$2,$3,$4,$5,'09:00–21:00',true,$6,$7,$8)`,[branch,org,`Demo ${n} · ${b===1?'Main':'North'}`,city,`Тестовый адрес ${n}/${b} — не для посещения`,b===1,'Demo district','Synthetic location; coordinates intentionally not confirmed']);
   if(i%4!==0&&b===1){
    const center=city==='Riyadh'?[24.7136,46.6753]:city==='Jeddah'?[21.4858,39.1925]:[26.4207,50.0888];
    await db.query("UPDATE organization_branches SET latitude=$2,longitude=$3,location_confirmed=true,location_confirmed_at=$4,address=$5 WHERE id=$1",[branch,center[0]+(i%10)*0.0001,center[1],now,'DEMO: city reference point, not a real workshop / Тестовая точка, не реальный магазин']);
   }
   await db.query('INSERT INTO organization_warehouses(id,organization_id,name) VALUES($1,$2,$3)',[warehouse,org,`Demo warehouse ${n}/${b}`]);
   await db.query('INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) VALUES($1,$2,$3)',[org,branch,warehouse]);
   await db.query('INSERT INTO warehouse_locations(id,organization_id,warehouse_id,name) VALUES($1,$2,$3,$4)',[`${warehouse}-shelf`,org,warehouse,'A-01 · Demo shelf']);
  }
  for(const role of ['owner','staff'] as const){
   const user=`${org}-${role}`,permissions=role==='owner'?[...storeOwnerPermissions,'workshop.crm']:[...storeStaffPermissions,'workshop.crm'];
   await db.query('INSERT INTO demo_users(id,name,role,organization_id,initial_path,login_contact) VALUES($1,$2,$3,$4,$5,$6)',[user,`Demo ${role} ${n}`,role,org,'store',`${role}${n}@example.invalid`]);
   await db.query('INSERT INTO local_account_credentials(user_id,password_hash) VALUES($1,$2)',[user,passwordHash]);
   for(const activity of ['store','workshop']){
    const membership=`${user}-${activity}`;
    await db.query(`INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,branch_scope_configured) VALUES($1,$2,$3,$4,$5,$6,true)`,[membership,user,org,activity,role,activity==='workshop'&&role==='owner'?workshopOwnerPermissions:permissions]);
    if(role==='staff')await db.query('INSERT INTO membership_branch_grants(membership_id,organization_id,branch_id,permissions) VALUES($1,$2,$3,$4)',[membership,org,`${org}-branch-1`,permissions]);
   }
  }
  // Existing one-click personas can inspect representative organizations without new login.
  if(i<=3)for(const role of ['owner','staff'] as const)for(const activity of ['store','workshop']){
   const membership=`${org}-persona-${role}-${activity}`,permissions=role==='owner'?[...storeOwnerPermissions,'workshop.crm']:[...storeStaffPermissions,'workshop.crm'];
   await db.query('INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions,branch_scope_configured) VALUES($1,$2,$3,$4,$5,$6,true)',[membership,`demo-${role}`,org,activity,role,activity==='workshop'&&role==='owner'?workshopOwnerPermissions:permissions]);
   if(role==='staff')await db.query('INSERT INTO membership_branch_grants(membership_id,organization_id,branch_id,permissions) VALUES($1,$2,$3,$4)',[membership,org,`${org}-branch-1`,permissions]);
  }
  for(let j=0;j<demoProducts.length;j++){
   const [category,code,ru,en,ar,base]=demoProducts[j],b=j%2+1;
   const stock=j===21?'out_of_stock':j===22?'preorder':j===23?'unknown':'in_stock';
   const qty=stock==='out_of_stock'?0:stock==='in_stock'?5+(i+j)%46:null;
   const price=j===20?null:((base*100+(i%11-5)*150)/100).toFixed(2);
   const checked=new Date(now.getTime()-(j===19?10*86400000:0));
   await db.query(`INSERT INTO offers(id,organization_id,connector_id,warehouse_id,external_offer_id,part_number,brand,name,category,price,vat_included,quantity,stock_status,source_updated_at,checked_at,is_fixture,published,branch_id,sale_pack_quantity,minimum_sale_packs,part_kind,item_condition,sale_unit,offer_variant)
    VALUES($1,$2,$3,$4,$1,$5,'NurTech Demo',$6,$7,$8,true,$9,$10,$11,$11,true,$12,$13,$14,$15,$16,$17,$18,'Synthetic universal demo; real fitment unverified')`,
    [`${org}-offer-${String(j+1).padStart(2,'0')}`,org,`${org}-connector`,`${org}-warehouse-${b}`,`DEMO-${code}-001`,{ru:`Тестовый: ${ru}`,en:`Demo: ${en}`,ar:`تجريبي: ${ar}`},category,price,qty,stock,checked,j!==18,`${org}-branch-${b}`,j===12?4:1,j===12?2:1,j%3===0?'original':'analog',j===11?'remanufactured':j===15?'used':'new',category==='brakes'?'set':'piece']);
   await db.query('UPDATE offers SET photos=$2,description=$3 WHERE id=$1',[`${org}-offer-${String(j+1).padStart(2,'0')}`,JSON.stringify(j%4===0?[]:j%3===0?['/demo/engine.jpg','/demo/parts.jpg']:['/demo/parts.jpg']),{ru:`${ru}. Учебный образец для проверки заказа, остатков и сравнения цен. Фотографии иллюстративные; совместимость с реальным автомобилем не подтверждена.`,en:`${en}. Synthetic sample for orders, stock and price comparison. Illustrative photos; real vehicle fitment is not confirmed.`,ar:`${ar}. نموذج تجريبي للطلبات والمخزون ومقارنة الأسعار. الصور توضيحية والتوافق الحقيقي غير مؤكد.`}]);
  }
 }
 await seedDemoWorkflows(db,passwordHash,now);
 await seedDemoImportExamples(db);
 await db.query("INSERT INTO audit_events(id,user_id,action,entity_id) VALUES($1,'demo-operator','synthetic.marketplace.seed',$1)",[MARKETPLACE_VERSION]);
}
