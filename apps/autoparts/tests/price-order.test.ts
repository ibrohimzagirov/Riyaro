import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {exactSarHalalas,purchasingTerms,pricePage,searchQuantity} from '../src/lib/price-order';
import {offerComparison,hasUnchangedFixtureIdentity} from '../src/lib/offer-purchase';

delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_price_order_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool;let api:typeof import('../src/lib/server').handleRequest;
const run='price-'+randomUUID(),userId=run+'-buyer';let cookie='';const ids:string[]=[];
async function search(body:Record<string,unknown>={},authenticated=false){
 const headers=new Headers({host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json'});if(authenticated)headers.set('cookie',cookie);
 const response=await api(new Request('http://localhost:3000/api/fitment/search',{method:'POST',headers,body:JSON.stringify(body)}),['fitment','search']);
 return{status:response.status,data:await response.json()};
}
type Row={id:string;price:string|null;partNumber?:string;pack?:number;minimum?:number;vat?:boolean;stock?:string;quantity?:number|null;condition?:string;kind?:string;organization?:string;category?:string};
async function insert(rows:Row[],group:string){
 for(const row of rows){const id=run+'-'+row.id;ids.push(id);
  await pool.query(`INSERT INTO offers(id,organization_id,connector_id,warehouse_id,external_offer_id,part_number,brand,name,category,price,vat_included,quantity,stock_status,source_updated_at,checked_at,is_fixture,published,sale_pack_quantity,minimum_sale_packs,part_kind,item_condition,sale_unit,offer_variant)
   VALUES($1,$2,$3,'main',$1,$4,$5,$6,$7,$8,$9,$10,$11,now(),now(),true,true,$12,$13,$14,$15,'piece','qa')`,
   [id,row.organization??'demo-riyadh','connector-'+(row.organization??'demo-riyadh'),row.partNumber??'QA-'+group,run,{en:group,ar:group,ru:group},row.category??'filters',row.price,row.vat??true,row.quantity===undefined?(row.stock==='out_of_stock'?0:999):row.quantity,row.stock??'in_stock',row.pack??1,row.minimum??1,row.kind??'unspecified',row.condition??'new']);
 }
}
const shortIds=(rows:{id:string}[])=>rows.map(r=>r.id.replace(run+'-',''));
before(async()=>{const db=await import('../src/lib/db');pool=db.pool;await db.setupDatabase();api=(await import('../src/lib/server')).handleRequest;
 assert.equal((await pool.query('SELECT current_database() name')).rows[0].name,testDatabase('nurtech_autoparts_price_order_test'));
 await pool.query("INSERT INTO demo_users(id,name,role) VALUES($1,'Price QA','buyer')",[userId]);
 const token=randomBytes(32).toString('hex');cookie='nurtech_local_session='+token;
 await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at,workspace_key) VALUES($1,$2,now()+interval '1 hour','personal')",[createHash('sha256').update(token).digest('hex'),userId]);
});
after(async()=>{if(!pool)return;try{await pool.query('DELETE FROM offers WHERE id=ANY($1::text[])',[ids]);await pool.query('DELETE FROM vehicle_contexts WHERE owner_id=$1',[userId]);await pool.query('DELETE FROM vehicles WHERE owner_id=$1',[userId]);await pool.query('DELETE FROM sessions WHERE user_id=$1',[userId]);await pool.query('DELETE FROM demo_users WHERE id=$1',[userId]);}finally{await pool.end();}});

test('SAR amounts use exact halalas, normalize Arabic digits, and reject invalid numeric inputs',()=>{
 assert.equal(exactSarHalalas('٤٩٫٥٠'),4950n);assert.equal(exactSarHalalas('۵۰.۰۱'),5001n);assert.equal(exactSarHalalas('99999999.99'),9999999999n);
 for(const bad of [49.5,'NaN','-1','1.234','1e3','',undefined])assert.equal(exactSarHalalas(bad),null);
 assert.equal(searchQuantity('٢'),2);assert.equal(searchQuantity('۹۹۹'),999);
 for(const bad of [0,-1,1.5,'1.5','1000',null,'NaN'])assert.throws(()=>searchQuantity(bad),/INVALID_QUANTITY/);
 assert.equal(purchasingTerms('0.00',1),null);assert.equal(purchasingTerms('not-price',1),null);
 assert.equal(purchasingTerms('99999999.99',999)!.totalPrice,'99899999990.01');
});
test('declared packaging and identity override explicit synthetic defaults without invented fitment',()=>{
 const synthetic={id:'fixture-1',brand:'Toyota',partNumber:'04152-YZZA6',category:'filters'};
 assert.equal(offerComparison(synthetic)?.packQuantity,1);assert.equal(hasUnchangedFixtureIdentity(synthetic),true);
 assert.equal(offerComparison({...synthetic,salePackQuantity:2})?.packQuantity,2);assert.equal(hasUnchangedFixtureIdentity({...synthetic,salePackQuantity:2}),false);
 assert.equal(offerComparison({...synthetic,id:'imported'}),null);
 assert.equal(hasUnchangedFixtureIdentity({...synthetic,brand:'Changed',itemCondition:'new',saleUnit:'piece',offerVariant:'qa',salePackQuantity:1}),false);
});
test('global price order crosses condition and original/analog types; null prices follow exact decimals',async()=>{
 await insert([{id:'decimal-d',price:'50.01',condition:'new',kind:'original'},{id:'decimal-c',price:'50.00',condition:'used',kind:'original'},{id:'decimal-b',price:'49.50',condition:'remanufactured',kind:'analog'},{id:'decimal-a',price:'49.00',condition:'new',kind:'analog'},{id:'decimal-request',price:null},{id:'decimal-invalid',price:'0.00'},{id:'decimal-tax',price:'1.00',vat:false}],'decimals');
 const found=await search({brand:run,query:'decimals'});assert.equal(found.status,200,JSON.stringify(found.data));
 assert.deepEqual(shortIds(found.data.offers),['decimal-a','decimal-b','decimal-c','decimal-d','decimal-request']);assert.equal(found.data.minPrice,'49.00');
 assert.equal(found.data.offers.at(-1).purchaseTerms.totalPrice,null);assert.deepEqual(shortIds(found.data.taxUnspecifiedOffers),['decimal-tax']);
 assert.deepEqual(shortIds((await search({brand:run,query:'decimals',condition:'used'})).data.offers),['decimal-c']);
 assert.deepEqual(shortIds((await search({brand:run,query:'decimals',partKind:'analog'})).data.offers),['decimal-a','decimal-b']);
});
test('physical quantity compares actual minimum purchases and enough stock, not misleading unit prices',async()=>{
 await insert([{id:'pack-single',price:'50.00'},{id:'pack-double',price:'90.00',pack:2},{id:'pack-minimum',price:'10.00',minimum:12},{id:'pack-scarce',price:'1.00',quantity:1}],'packs');
 const one=(await search({brand:run,query:'packs',requestedQuantity:'١'})).data;assert.deepEqual(shortIds(one.offers),['pack-scarce','pack-single','pack-double','pack-minimum']);
 const two=(await search({brand:run,query:'packs',requestedQuantity:'٢'})).data;assert.deepEqual(shortIds(two.offers),['pack-double','pack-single','pack-minimum']);assert.equal(two.minPrice,'90.00');
 assert.deepEqual(two.offers[0].purchaseTerms,{requestedQuantity:2,packQuantity:2,minimumSalePacks:1,salePacks:1,purchaseQuantity:2,totalPrice:'90.00',priceState:'known'});
 assert.equal(two.offers[1].purchaseTerms.salePacks,2);assert.equal(two.offers[1].purchaseTerms.totalPrice,'100.00');assert.equal(two.offers[2].purchaseTerms.purchaseQuantity,12);
 assert.equal((await search({requestedQuantity:'١٫٥'})).status,422);
});
test('city, category, availability and identity filters apply before pagination and minimum price',async()=>{
 await insert([{id:'filter-riyadh',price:'20.00'},{id:'filter-jeddah',price:'10.00',organization:'demo-jeddah'},{id:'filter-category',price:'5.00',category:'brakes'},{id:'filter-out',price:'1.00',stock:'out_of_stock'}],'filterscope');
 const all=(await search({brand:run,query:'filterscope',city:'Riyadh',category:'filters',limit:1})).data;
 assert.equal(all.totalOffers,2);assert.deepEqual(shortIds(all.offers),['filter-out']);assert.equal(all.minPrice,'20.00');
 const available=(await search({brand:run,query:'filterscope',city:'Riyadh',category:'filters',stockOnly:true})).data;
 assert.deepEqual(shortIds(available.offers),['filter-riyadh']);assert.equal(available.minPrice,'20.00');
 assert.deepEqual(shortIds((await search({offerId:run+'-filter-jeddah',requestedQuantity:2})).data.offers),['filter-jeddah']);
});
test('pagination sorts all 137 matching rows before slicing, with stable ties and no duplicates',async()=>{
 await insert(Array.from({length:137},(_,i)=>({id:'page-'+String(i).padStart(3,'0'),price:String(200-Math.floor(i/2))+'.00'})),'multipage');
 const body={brand:run,query:'multipage',limit:17};let cursor:string|null=null;const all:{id:string;purchaseTerms:{totalPrice:string}}[]=[];
 do{const result=await search({...body,...(cursor?{cursor}:{})});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.totalOffers,137);assert.equal(result.data.minPrice,'132.00');all.push(...result.data.offers);cursor=result.data.nextCursor;}while(cursor);
 assert.equal(all.length,137);assert.equal(new Set(all.map(r=>r.id)).size,137);assert.equal(all[0].id,run+'-page-136');
 for(let i=1;i<all.length;i++){const before=exactSarHalalas(all[i-1].purchaseTerms.totalPrice)!,now=exactSarHalalas(all[i].purchaseTerms.totalPrice)!;assert.ok(before<=now);if(before===now)assert.ok(all[i-1].id<all[i].id);}
 const defaultPage=await search({brand:run,query:'multipage'});assert.equal(defaultPage.data.offers.length,100);assert.ok(defaultPage.data.nextCursor);
 const direct=await search({offerId:run+'-page-000'});assert.equal(direct.data.offers[0].id,run+'-page-000');
});
test('pagination rejects changed quantities, filters, prices, or malformed cursors before a stale next page',async()=>{
 const body={brand:run,query:'multipage',limit:17};const first=(await search(body)).data;
 for(const changed of [{requestedQuantity:2},{city:'Riyadh'},{stockOnly:true}]){const result=await search({...body,...changed,cursor:first.nextCursor});assert.equal(result.status,409);assert.equal(result.data.error.code,'SEARCH_RESULTS_CHANGED');}
 await pool.query('UPDATE offers SET price=price+0.01 WHERE id=$1',[run+'-page-000']);
 assert.equal((await search({...body,cursor:first.nextCursor})).data.error.code,'SEARCH_RESULTS_CHANGED');
 for(const changed of [{cursor:'bad cursor'},{limit:101},{limit:'x'}])assert.equal((await search({...body,...changed})).data.error.code,'INVALID_PAGINATION');
});
test('saved parts filter runs before pagination and accepts localized identity without losing a late result',async()=>{
 await pool.query('UPDATE offers SET part_number=$1 WHERE id=$2',['SAVED-٩٩٩',run+'-page-000']);
 const first=(await search({brand:run,query:'multipage',limit:30})).data;assert.ok(!first.offers.some((row:{id:string})=>row.id===run+'-page-000'));
 const saved=await search({brand:run,query:'multipage',limit:30,savedParts:[{brand:' '+run.toUpperCase()+' ',partNumber:'saved-999'}]});assert.equal(saved.status,200);assert.deepEqual(shortIds(saved.data.offers),['page-000']);assert.equal(saved.data.totalOffers,1);
 const empty=await search({savedParts:[]});assert.equal(empty.data.totalOffers,0);assert.equal(empty.data.minPrice,null);
 for(const savedParts of [null,{},[{brand:run}],Array.from({length:501},()=>({brand:run,partNumber:'x'}))])assert.equal((await search({savedParts})).status,422);
});
test('unknown fitment stays separate from eligible prices even when a cheaper offer declares complete metadata',async()=>{
 const headers={host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json',cookie};
 const response=await api(new Request('http://localhost:3000/api/vehicles',{method:'POST',headers,body:JSON.stringify({vin:'ZZZ00000000000001',nickname:'Price QA'})}),['vehicles']);
 const vehicle=(await response.json()).vehicle;assert.equal(response.status,200);
 await insert([{id:'unknown-fitment',price:'0.50',partNumber:'04152-YZZA6'}],'fitment');
 const found=await search({vehicleId:vehicle.id,vehicleVersion:vehicle.version,query:'04152-YZZA6'},true);
 assert.equal(found.status,200);assert.deepEqual(found.data.offers.map((r:{id:string})=>r.id),['fixture-2','fixture-1','fixture-3']);assert.equal(found.data.minPrice,'38.50');
 assert.ok(found.data.unknownOffers.some((r:{id:string})=>r.id===run+'-unknown-fitment'));
});
test('empty results and price on request never expose a zero minimum',()=>{
 assert.equal(pricePage([],{},{}).minPrice,null);
 assert.equal(pricePage([{id:'request',purchaseTerms:purchasingTerms(null,1)!}],{},{}).minPrice,null);
});
