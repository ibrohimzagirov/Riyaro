import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {test} from 'node:test';
import manifest from '../src/app/manifest';
import {installPlatform} from '../src/lib/install-platform';

test('install instructions identify iPhone, desktop-mode iPad, Mac and Android',()=>{
 assert.equal(installPlatform('iPhone','iPhone',5),'ios');
 assert.equal(installPlatform('Macintosh','MacIntel',5),'ios');
 assert.equal(installPlatform('Macintosh','MacIntel',0),'mac');
 assert.equal(installPlatform('Android','Linux armv8',5),'other');
 assert.equal(installPlatform('Windows','Win32',0),'other');
});
test('standalone manifest has stable same-origin identity and real PNG icons, including maskable',async()=>{
 const m=manifest();assert.equal(m.id,'/');assert.equal(m.start_url,'/');assert.equal(m.scope,'/');assert.equal(m.display,'standalone');
 assert.ok(m.icons?.some(i=>i.purpose==='maskable'));
 for(const icon of m.icons??[]){assert.ok(icon.src.startsWith('/app-icons/'));const bytes=await readFile('public'+icon.src);assert.equal(bytes.subarray(1,4).toString(),'PNG');const [w,h]=icon.sizes!.split('x').map(Number);assert.equal(bytes.readUInt32BE(16),w);assert.equal(bytes.readUInt32BE(20),h);}
});
async function worker(fetcher:(request:any)=>Promise<Response>){const handlers:Record<string,(e:any)=>void>={};vm.runInNewContext(await readFile('public/sw.js','utf8'),{URL,Response,fetch:fetcher,self:{location:{origin:'https://autoparts.example'},addEventListener:(name:string,fn:(e:any)=>void)=>handlers[name]=fn,skipWaiting:()=>Promise.resolve(),clients:{claim:()=>Promise.resolve()}}});return handlers.fetch;}
test('worker never intercepts business API, writes, assets or another origin',async()=>{
 const handle=await worker(async()=>{throw new Error('Unexpected network access');});
 for(const request of [{method:'POST',mode:'navigate',url:'https://autoparts.example/'},{method:'GET',mode:'cors',url:'https://autoparts.example/api/product-conversations'},{method:'GET',mode:'navigate',url:'https://autoparts.example/api/private'},{method:'GET',mode:'navigate',url:'https://elsewhere.example/'},{method:'GET',mode:'no-cors',url:'https://autoparts.example/app-icons/icon-192.png'}])handle({request,respondWith:()=>assert.fail('Must not intercept')});
});
test('worker preserves online responses including auth denial and offers only a neutral offline screen on network failure',async()=>{
 const request={method:'GET',mode:'navigate',url:'https://autoparts.example/?private-context=example'};let response:Promise<Response>|undefined;
 const denied=new Response('Access denied',{status:401});const online=await worker(async()=>denied);online({request,respondWith:(r:Promise<Response>)=>response=r});assert.equal(await response,denied);
 const offline=await worker(async()=>{throw new Error('offline');});offline({request,respondWith:(r:Promise<Response>)=>response=r});const page=await response!;assert.equal(page.status,503);assert.equal(page.headers.get('cache-control'),'no-store');const html=await page.text();assert.match(html,/Нет подключения/);assert.match(html,/You are offline/);assert.ok(!html.includes('private-context'));
});
