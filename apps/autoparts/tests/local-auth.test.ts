import {testDatabase, testHost} from './test-database';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {before,beforeEach,after,test} from 'node:test';

delete process.env.DATABASE_URL;
Object.assign(process.env,{PGDATABASE:testDatabase('nurtech_autoparts_local_auth_test'),PGHOST:testHost,NODE_ENV:'test',NURTECH_LOCAL_DEMO:'true'});
let pool:import('pg').Pool;
let auth:typeof import('../src/lib/local-auth');
let databaseReady=false;
const users:string[]=[],organizations:string[]=[];
const password='Synthetic login phrase '+randomUUID();
async function account(options:{password?:string;contact?:string;initialPath?:string}={}){
  const id=randomUUID(),contact=options.contact??randomUUID()+'@example.invalid';users.push(id);
  await pool.query("INSERT INTO demo_users(id,name,role,initial_path,login_contact) VALUES($1,'Synthetic auth account','buyer',$2,$3)",[id,options.initialPath??'vehicle_owner',contact]);
  if(options.password!==undefined)await auth.createCredential(pool,id,options.password);
  return {id,contact};
}
const isError=(code:string,status:number)=>(error:unknown)=>error instanceof auth.LocalAuthError&&error.code===code&&error.status===status;
before(async()=>{
  const db=await import('../src/lib/db');pool=db.pool;auth=await import('../src/lib/local-auth');await db.setupDatabase();
  assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,testDatabase('nurtech_autoparts_local_auth_test'));databaseReady=true;
});
beforeEach(async()=>{await pool.query('DELETE FROM local_auth_attempts');});
after(async()=>{
  if(!pool)return;if(!databaseReady){await pool.end();return;}
  try{await pool.query('DELETE FROM onboarding_requests WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM sessions WHERE user_id=ANY($1::text[])',[users]);await pool.query('DELETE FROM local_registration_limits');await pool.query('DELETE FROM organizations WHERE id=ANY($1::text[])',[organizations]);await pool.query('DELETE FROM demo_users WHERE id=ANY($1::text[])',[users]);await pool.query('DELETE FROM local_auth_attempts');}finally{await pool.end();}
});

test('password limits preserve passphrases and reject malformed or unbounded input',()=>{
  for(const invalid of [undefined,null,123,'short','1234567',' '.repeat(20),'x'.repeat(129),'valid length\u0000','broken-\ud800-string'])assert.throws(()=>auth.validateLocalPassword(invalid),isError('INVALID_PASSWORD',422));
  assert.equal(auth.validateLocalPassword('Test1234'),'Test1234');
  assert.ok(auth.validateLocalPassword(' a valid phrase ')===' a valid phrase ');
  assert.ok(auth.validateLocalPassword('x'.repeat(128)).length===128);
  assert.equal(auth.normalizeLocalLoginContact(' NAME@EXAMPLE.INVALID '),'name@example.invalid');
  assert.equal(auth.normalizeLocalLoginContact('050 000 0000'),'+966500000000');
  assert.equal(auth.normalizeLocalLoginContact('not a contact'),null);
});

test('new credentials use different salts, cannot be overwritten and respect transaction rollback',async()=>{
  const a=await account({password}),b=await account({password});
  const rows=(await pool.query('SELECT password_hash FROM local_account_credentials WHERE user_id=ANY($1::text[])',[[a.id,b.id]])).rows;
  assert.ok(rows.every(row=>/^scrypt\$32768\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(row.password_hash)));
  assert.ok(rows.every(row=>!row.password_hash.includes(password)));
  assert.ok(rows[0].password_hash!==rows[1].password_hash);
  await assert.rejects(()=>auth.createCredential(pool,a.id,'Different synthetic phrase'),(error:unknown)=>(error as {code?:string}).code==='23505');
  assert.ok(await auth.verifyCredential(pool,a.id,password));
  const c=await account();const transaction=await pool.connect();
  try{await transaction.query('BEGIN');await auth.createCredential(transaction,c.id,password);await transaction.query('ROLLBACK');}finally{transaction.release();}
  assert.equal((await pool.query('SELECT 1 FROM local_account_credentials WHERE user_id=$1',[c.id])).rowCount,0);
});

test('idempotent registration requires the same credential presence and password without a fast fingerprint',async()=>{
  const protectedAccount=await account({password}),legacy=await account();
  assert.ok(await auth.credentialMatches(pool,protectedAccount.id,password));
  assert.equal(await auth.credentialMatches(pool,protectedAccount.id,'Different synthetic phrase'),false);
  assert.equal(await auth.credentialMatches(pool,protectedAccount.id,undefined),false);
  assert.ok(await auth.credentialMatches(pool,legacy.id,undefined));
  assert.equal(await auth.credentialMatches(pool,legacy.id,password),false);
});

test('repeat login normalizes contact, never claims a credentialless account, and hides existence or disabled state',async()=>{
  const a=await account({password}),legacy=await account();
  assert.deepEqual(await auth.authenticateLocalAccount({loginContact:' '+a.contact.toUpperCase()+' ',password}),{userId:a.id,workspaceKey:'personal'});
  for(const contact of [a.contact,legacy.contact,'missing-'+randomUUID()+'@example.invalid']){
    await assert.rejects(()=>auth.authenticateLocalAccount({loginContact:contact,password:'Incorrect synthetic phrase'}),isError('INVALID_CREDENTIALS',401));
  }
  await pool.query('UPDATE demo_users SET enabled=false WHERE id=$1',[a.id]);
  await assert.rejects(()=>auth.authenticateLocalAccount({loginContact:a.contact,password}),isError('INVALID_CREDENTIALS',401));
  const phone=await account({password,contact:'+966500000001'});
  assert.equal((await auth.authenticateLocalAccount({loginContact:'050 000 0001',password})).userId,phone.id);
});

test('business login restores only an authorized initial workspace and falls back after revocation',async()=>{
  const a=await account({password,initialPath:'workshop'}),foreign=await account({password,initialPath:'workshop'});
  const organization=randomUUID(),membership=randomUUID();organizations.push(organization);
  await pool.query("INSERT INTO organizations(id,name,city,activities) VALUES($1,$2,'Riyadh',ARRAY['workshop'])",[organization,{en:'Synthetic workshop'}]);
  await pool.query("INSERT INTO organization_memberships(id,user_id,organization_id,activity,role,permissions) VALUES($1,$2,$3,'workshop','owner',ARRAY['workshop.crm'])",[membership,a.id,organization]);
  assert.equal((await auth.authenticateLocalAccount({loginContact:a.contact,password})).workspaceKey,membership);
  assert.equal((await auth.authenticateLocalAccount({loginContact:foreign.contact,password})).workspaceKey,'personal');
  await pool.query('UPDATE organization_memberships SET enabled=false WHERE id=$1',[membership]);
  assert.equal((await auth.authenticateLocalAccount({loginContact:a.contact,password})).workspaceKey,'personal');
});

test('parallel failed logins charge normalized contact atomically before password verification',async()=>{
  const a=await account({password});
  const results=await Promise.allSettled(Array.from({length:12},(_,index)=>auth.authenticateLocalAccount({loginContact:index%2?a.contact.toUpperCase():' '+a.contact+' ',password:'Incorrect synthetic phrase'})));
  assert.equal(results.filter(result=>result.status==='rejected'&&isError('INVALID_CREDENTIALS',401)(result.reason)).length,auth.LOCAL_AUTH_CONTACT_LIMIT);
  assert.equal(results.filter(result=>result.status==='rejected'&&isError('LOGIN_RATE_LIMIT',429)(result.reason)).length,12-auth.LOCAL_AUTH_CONTACT_LIMIT);
  const buckets=(await pool.query('SELECT bucket_key,attempts FROM local_auth_attempts')).rows;
  assert.equal(buckets.length,2);
  assert.ok(buckets.every(row=>row.bucket_key==='global'||/^[a-f0-9]{64}$/.test(row.bucket_key)));
  assert.ok(!JSON.stringify(buckets).includes(a.contact));
});

test('global cap prevents arbitrary contact growth and old rate windows expire',async()=>{
  await pool.query("INSERT INTO local_auth_attempts(bucket_key,window_start,attempts) VALUES('global',date_bin('15 minutes',now(),'2020-01-01'::timestamptz),$1)",[auth.LOCAL_AUTH_GLOBAL_LIMIT]);
  await pool.query("INSERT INTO local_auth_attempts(bucket_key,window_start,attempts) VALUES($1,now()-interval '1 hour',1)",['a'.repeat(64)]);
  for(let index=0;index<3;index++)await assert.rejects(()=>auth.authenticateLocalAccount({loginContact:randomUUID()+'@example.invalid',password}),isError('LOGIN_RATE_LIMIT',429));
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM local_auth_attempts')).rows[0].count,1);
  assert.equal((await pool.query("SELECT attempts FROM local_auth_attempts WHERE bucket_key='global'")).rows[0].attempts,auth.LOCAL_AUTH_GLOBAL_LIMIT+1);
  await pool.query('DELETE FROM local_auth_attempts');
  const a=await account({password});
  assert.equal((await auth.authenticateLocalAccount({loginContact:a.contact,password})).userId,a.id);
});


test('HTTP registration password permits repeat login, rotates the supplied session, and binds idempotent retries',async()=>{
  const handle=(await import('../src/lib/server')).handleRequest;
  async function request(method:string,path:string,input?:unknown,cookie=''){
    const headers=new Headers({host:'localhost:3000',origin:'http://localhost:3000'});if(cookie)headers.set('cookie',cookie);if(input!==undefined)headers.set('content-type','application/json');
    const response=await handle(new Request('http://localhost:3000/api/'+path,{method,headers,body:input===undefined?undefined:JSON.stringify(input)}),path.split('/'));
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]??''};
  }
  const input={participant:'vehicle_owner',name:'Synthetic credential registration',loginContact:randomUUID()+'@example.invalid',password,idempotencyKey:randomUUID()};
  const registered=await request('POST','registration',input);assert.equal(registered.status,200);users.push(registered.data.account.id);
  assert.ok(Boolean(registered.cookie));assert.equal(registered.data.account.contactVerified,false);assert.ok(!JSON.stringify(registered.data).includes(password));
  const login=await request('POST','auth/login',{loginContact:input.loginContact,password},registered.cookie);assert.equal(login.status,200);assert.ok(login.cookie!==registered.cookie);
  assert.equal(login.data.account.id,registered.data.account.id);assert.equal((await request('GET','bootstrap',undefined,registered.cookie)).data.user,null);
  assert.equal((await request('GET','bootstrap',undefined,login.cookie)).data.user.id,registered.data.account.id);
  const replay=await request('POST','registration',input);assert.equal(replay.status,200);assert.equal(replay.data.account.id,registered.data.account.id);
  const changed=await request('POST','registration',{...input,password:'A different synthetic phrase'});assert.equal(changed.status,409);assert.equal(changed.data.error.code,'IDEMPOTENCY_CONFLICT');
  const {password:ignored,...withoutPassword}=input;void ignored;
  assert.equal((await request('POST','registration',withoutPassword)).status,409);
  assert.equal((await request('POST','registration',{...input,idempotencyKey:randomUUID()})).status,409);
  const wrong=await request('POST','auth/login',{loginContact:input.loginContact,password:'Wrong synthetic phrase'});
  const missing=await request('POST','auth/login',{loginContact:randomUUID()+'@example.invalid',password:'Wrong synthetic phrase'});
  assert.equal(wrong.status,401);assert.deepEqual(wrong.data,missing.data);
  const priorEnvironment=process.env.NODE_ENV;Object.assign(process.env,{NODE_ENV:'production'});
  try{assert.equal((await request('POST','auth/login',{loginContact:input.loginContact,password})).status,403);}finally{Object.assign(process.env,{NODE_ENV:priorEnvironment});}
});

test('phone accounts accept the agreed eight-character password without changing older email accounts',async()=>{
 const phone=await account({contact:'+966500000088',password:'Test1234'});
 assert.equal((await auth.authenticateLocalAccount({loginContact:'050 000 0088',password:'Test1234'})).userId,phone.id);
 await assert.rejects(()=>auth.hashLocalPassword('Test123'),isError('INVALID_PASSWORD',422));
});
