import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {test} from 'node:test';
delete process.env.DATABASE_URL;
delete process.env.NURTECH_DEMO_DATASET;
delete process.env.NURTECH_PREVIEW_MODE;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_workshop_entry_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
test('one-click workshop works without the optional marketplace dataset and stays unavailable in production',async()=>{
 const db=await import('../src/lib/db');
 try{
  await db.setupDatabase();
  assert.equal((await db.pool.query("SELECT count(*)::int n FROM audit_events WHERE id='market-demo-v1'")).rows[0].n,0);
  const {handleRequest}=await import('../src/lib/server');
  const request=()=>new Request('http://localhost:3000/api/session',{method:'POST',headers:{host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json'},body:JSON.stringify({persona:'workshop'})});
  const response=await handleRequest(request(),['session']);assert.equal(response.status,200);
  const data=await response.json();assert.equal(data.user.id,'demo-workshop-owner');assert.equal(data.active.kind,'workshop');assert.ok(data.active.permissions.includes('workshop.purchase'));
  Object.assign(process.env,{NODE_ENV:'production'});
  assert.equal((await handleRequest(request(),['session'])).status,403);
 }finally{Object.assign(process.env,{NODE_ENV:'test'});await db.pool.end();}
});
