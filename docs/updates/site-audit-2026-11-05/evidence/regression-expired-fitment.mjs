import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const repo = '/Users/ibrohimzagirov/NurTech/autoparts';
const require = createRequire(`${repo}/package.json`);
const { Client } = require('pg');
delete process.env.DATABASE_URL;
const database = `nurtech_autoparts_audit_${Date.now()}`;
Object.assign(process.env, { PGDATABASE: database, PGHOST: '/tmp', NODE_ENV: 'test', NURTECH_LOCAL_DEMO: 'true' });
const { setupDatabase, pool, connectionOptions } = await import(`${repo}/src/lib/db.ts`);
const { handleRequest } = await import(`${repo}/src/lib/server.ts`);
async function call(cookie,method,path,body) {
  const headers=new Headers({host:'localhost:3000',origin:'http://localhost:3000'});
  if(cookie)headers.set('cookie',cookie);
  if(body!==undefined)headers.set('content-type','application/json');
  const response=await handleRequest(new Request(`http://localhost:3000/api/${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),path.split('?')[0].split('/'));
  return {status:response.status,data:await response.json(),headers:response.headers};
}
const ok = r => { assert.equal(r.status,200,JSON.stringify(r.data));return r.data; };
try {
  await setupDatabase();
  assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,database);
  const buyer=(await call('','POST','session',{persona:'buyer'})).headers.get('set-cookie').split(';')[0];
  const owner=(await call('','POST','session',{persona:'owner'})).headers.get('set-cookie').split(';')[0];
  const car=ok(await call(buyer,'POST','vehicles',{vin:'ZZZ00000000000001',nickname:'Isolated regression'})).vehicle;
  async function proposal() {
    const request=ok(await call(buyer,'POST','fitment/requests',{vehicleId:car.id,vehicleVersion:car.version,organizationId:'demo-riyadh',city:'Riyadh',offerId:'fixture-1',idempotencyKey:randomUUID()})).request;
    return ok(await call(owner,'POST',`fitment/requests/${request.id}/reply`,{expectedVersion:1,decision:'confirmed',offerId:'fixture-1',message:'Explicit exact current confirmation'})).request;
  }
  const old=await proposal();
  const first=await call(buyer,'POST',`fitment/requests/${old.id}/accept`,{expectedVersion:old.version,idempotencyKey:randomUUID(),quantity:1});
  ok(first);
  await pool.query("UPDATE fitment_request_events SET valid_until=now()-interval '1 minute' WHERE request_id=$1 AND version=$2",[old.id,old.version]);
  const fresh=await proposal();
  const second=await call(buyer,'POST',`fitment/requests/${fresh.id}/accept`,{expectedVersion:fresh.version,idempotencyKey:randomUUID(),quantity:1});
  console.log(JSON.stringify({database,firstAcceptance:first.status,oldConverted:Boolean(first.data.order.id),freshProposalStatus:fresh.status,freshValidUntil:fresh.history.at(-1).validUntil,secondAcceptance:second.status,error:second.data.error},null,2));
  assert.equal(second.status,409,'Expected reproduction to expose the reported defect');
  assert.equal(second.data.error.code,'FITMENT_CONFIRMATION_REQUIRED');
  console.log('REPRODUCED: expired converted old proposal blocks acceptance of freshly confirmed proposal.');
} finally {
  await pool.end();
  const admin=new Client({...connectionOptions,database:'postgres'});
  await admin.connect();
  try { assert.match(database,/^nurtech_autoparts_audit_\d+$/);await admin.query(`DROP DATABASE "${database}"`);console.log('Deleted only the uniquely created disposable audit database.'); }
  finally { await admin.end(); }
}
