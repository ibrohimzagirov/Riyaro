import {PASSWORD_MIN_LENGTH,PASSWORD_MAX_LENGTH} from './account-input';
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import type {PoolClient} from 'pg';
import {pool} from './db';

type Queryable=Pick<PoolClient,'query'>;
export class LocalAuthError extends Error {
  constructor(public code:string,public status=400,public fields?:{field:string;code:string}[]){super(code);}
}
const COST=32768,BLOCK_SIZE=8,PARALLELISM=1,KEY_BYTES=32;
const DUMMY_CREDENTIAL=`scrypt$${COST}$${BLOCK_SIZE}$${PARALLELISM}$${'00'.repeat(16)}$${'00'.repeat(KEY_BYTES)}`;
export const LOCAL_AUTH_CONTACT_LIMIT=8;
export const LOCAL_AUTH_GLOBAL_LIMIT=120;

export function validateLocalPassword(value:unknown):string {
  if(typeof value!=='string'||value.length<PASSWORD_MIN_LENGTH||value.length>PASSWORD_MAX_LENGTH||!value.trim()||!value.isWellFormed()||value.includes('\u0000')){
    throw new LocalAuthError('INVALID_PASSWORD',422,[{field:'password',code:'INVALID_PASSWORD'}]);
  }
  return value;
}
/** Same canonical contact as registration; an unverified contact is not proof of ownership. */
export function normalizeLocalLoginContact(value:unknown):string|null {
  if(typeof value!=='string'||value.length>254||!value.isWellFormed()||/[\u0000-\u001f\u007f]/.test(value))return null;
  const raw=value.trim();
  if(raw.includes('@'))return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)?raw.toLowerCase():null;
  if(!raw||raw.length>40)return null;
  const phone=parsePhoneNumberFromString(raw,'SA');
  return phone?.isValid()&&phone.country==='SA'?phone.number:null;
}
function derive(password:string,salt:Buffer):Promise<Buffer>{
  return new Promise((resolve,reject)=>scrypt(password,salt,KEY_BYTES,{N:COST,r:BLOCK_SIZE,p:PARALLELISM,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(key)));
}
export async function hashLocalPassword(password:string):Promise<string>{
  validateLocalPassword(password);
  const salt=randomBytes(16),hash=await derive(password,salt);
  return `scrypt$${COST}$${BLOCK_SIZE}$${PARALLELISM}$${salt.toString('hex')}$${hash.toString('hex')}`;
}
async function verifyHash(password:string,encoded:string):Promise<boolean>{
  const match=/^scrypt\$32768\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encoded);
  // A missing or corrupt credential does the same bounded expensive work as an existing one.
  const credential=match??/^scrypt\$32768\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(DUMMY_CREDENTIAL)!;
  const actual=await derive(password,Buffer.from(credential[1],'hex'));
  const matches=timingSafeEqual(actual,Buffer.from(credential[2],'hex'));
  return Boolean(match)&&matches;
}
/** Only call after inserting a new account in the same transaction. Existing credentials cannot be replaced. */
export async function createCredential(db:Queryable,userId:string,password:string):Promise<void>{
  const encoded=await hashLocalPassword(password);
  await db.query('INSERT INTO local_account_credentials(user_id,password_hash) VALUES($1,$2)',[userId,encoded]);
}
/** Registration retries must retain password presence and value without storing a fast password fingerprint. */
export async function credentialMatches(db:Queryable,userId:string,password:string|undefined):Promise<boolean>{
  const row=(await db.query('SELECT password_hash FROM local_account_credentials WHERE user_id=$1',[userId])).rows[0];
  if(password===undefined)return !row;
  validateLocalPassword(password);
  return verifyHash(password,row?.password_hash??DUMMY_CREDENTIAL).then(valid=>Boolean(row)&&valid);
}
export async function verifyCredential(db:Queryable,userId:string,password:string):Promise<boolean>{
  return credentialMatches(db,userId,password);
}
export async function consumeLocalAuthAttempt(contact:string):Promise<void>{
  const key=createHash('sha256').update(contact).digest('hex');
  // Both buckets are atomically charged before looking up an account. A failed password cannot roll them back.
  // The global cap also bounds contact-bucket growth and expensive scrypt work for random contacts.
  const result=await pool.query(`WITH global_attempt AS (
    INSERT INTO local_auth_attempts(bucket_key,window_start,attempts)
    VALUES('global',date_bin('15 minutes',now(),'2020-01-01'::timestamptz),1)
    ON CONFLICT(bucket_key,window_start) DO UPDATE SET attempts=LEAST(local_auth_attempts.attempts+1,$2::integer+1)
    RETURNING attempts,window_start
  ), contact_attempt AS (
    INSERT INTO local_auth_attempts(bucket_key,window_start,attempts)
    SELECT $1,window_start,1 FROM global_attempt WHERE attempts<=$2
    ON CONFLICT(bucket_key,window_start) DO UPDATE SET attempts=LEAST(local_auth_attempts.attempts+1,$3::integer+1)
    RETURNING attempts
  ) SELECT global_attempt.attempts AS global_attempts,(SELECT attempts FROM contact_attempt) AS contact_attempts FROM global_attempt`,[key,LOCAL_AUTH_GLOBAL_LIMIT,LOCAL_AUTH_CONTACT_LIMIT]);
  await pool.query("DELETE FROM local_auth_attempts WHERE window_start<now()-interval '30 minutes'");
  const row=result.rows[0];
  if(row.global_attempts>LOCAL_AUTH_GLOBAL_LIMIT||row.contact_attempts===null||row.contact_attempts>LOCAL_AUTH_CONTACT_LIMIT)throw new LocalAuthError('LOGIN_RATE_LIMIT',429);
}
/** Local prototype only: HTTP callers must apply the shared loopback/nonproduction gate. No delivery verification is implied. */
export async function authenticateLocalAccount(input:Record<string,unknown>):Promise<{userId:string;workspaceKey:string}>{
  if(Object.keys(input).some(key=>!['loginContact','password'].includes(key)))throw new LocalAuthError('INVALID_INPUT',422);
  const contact=normalizeLocalLoginContact(input.loginContact);
  // Invalid contacts share a bucket, instead of enabling unbounded opaque keys from malformed input.
  await consumeLocalAuthAttempt(contact??'invalid-contact');
  let password:string;
  try{password=validateLocalPassword(input.password);}catch{throw new LocalAuthError('INVALID_CREDENTIALS',401);}
  const row=(await pool.query(`SELECT u.id,u.role,u.organization_id,u.initial_path,u.enabled,c.password_hash
    FROM demo_users u LEFT JOIN local_account_credentials c ON c.user_id=u.id WHERE u.login_contact=$1`,[contact])).rows[0];
  const valid=await verifyHash(password,row?.password_hash??DUMMY_CREDENTIAL);
  if(!contact||!row?.enabled||!row.password_hash||!valid)throw new LocalAuthError('INVALID_CREDENTIALS',401);
  let workspaceKey=row.role==='operator'?'operator':'personal';
  if(['store','workshop'].includes(row.initial_path)){
    const membership=(await pool.query(`SELECT m.id FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id
      WHERE m.user_id=$1 AND m.activity=$2 AND m.enabled=true AND m.activity=ANY(o.activities)
      AND (m.legacy_bound=false OR (m.organization_id=$3 AND $4=ANY(ARRAY['owner','staff'])))
      ORDER BY m.created_at,m.id LIMIT 1`,[row.id,row.initial_path,row.organization_id,row.role])).rows[0];
    if(membership)workspaceKey=membership.id;
  }
  return {userId:row.id,workspaceKey};
}
