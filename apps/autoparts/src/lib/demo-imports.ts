import type {PoolClient} from 'pg';
/** Example successful/private and rejected imports; never contacts a real supplier. */
export async function seedDemoImportExamples(db:PoolClient){
 const marker='market-demo-imports-v1';if((await db.query('SELECT 1 FROM audit_events WHERE id=$1',[marker])).rowCount)return;
 for(let i=1;i<=100;i++){
  const org=`market-demo-${String(i).padStart(3,'0')}`,id=`${org}-offer-19`,preview=`${org}-import-preview`,owner=`${org}-owner`,connector=`${org}-connector`,branch=`${org}-branch-1`;
  const r=(await db.query('SELECT * FROM offers WHERE id=$1',[id])).rows[0];
  if(!r)throw new Error('Marketplace import fixture missing');
  const record={externalOfferId:id,warehouseId:r.warehouse_id,partNumber:r.part_number,brand:r.brand,name:r.name,category:r.category,price:r.price,currency:r.currency,vatIncluded:r.vat_included,quantity:r.quantity,stockStatus:r.stock_status,revision:1,sourceUpdatedAt:new Date(r.source_updated_at).toISOString()};
  await db.query('UPDATE offers SET is_fixture=false WHERE id=$1 AND published=false',[id]);
  await db.query(`INSERT INTO connector_previews(id,organization_id,connector_id,created_by,records,errors,valid,total,accepted,applied_at,branch_id) VALUES($1,$2,$3,$4,$5,'[]',true,1,1,now(),$6)`,[preview,org,connector,owner,JSON.stringify([record]),branch]);
  await db.query('INSERT INTO import_runs(id,preview_id,organization_id,connector_id,received,changed,skipped,branch_id) VALUES($1,$2,$3,$4,1,1,0,$5)',[`${org}-import-run`,preview,org,connector,branch]);
  await db.query(`INSERT INTO connector_previews(id,organization_id,connector_id,created_by,records,errors,valid,total,accepted,branch_id) VALUES($1,$2,$3,$4,'[]',$5,false,1,0,$6)`,[`${org}-bad-import`,org,connector,owner,JSON.stringify([{row:1,field:'price',code:'INVALID_PRICE'}]),branch]);
 }
 await db.query("INSERT INTO audit_events(id,user_id,action,entity_id) VALUES($1,'demo-operator','synthetic.import.examples',$1)",[marker]);
}
