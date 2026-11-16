import assert from 'node:assert/strict';
import test from 'node:test';
import {createNavigationScrollStore} from '../src/lib/navigation-scroll-store';

function fixture() {
 const data=new Map<string,string>();let writes=0;
 const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{writes++;data.set(key,value);}};
 return {data,storage,store:createNavigationScrollStore(()=>storage),writes:()=>writes};
}

test('thousands of scroll events preserve the latest position without browser-history writes or per-event storage writes',()=>{
 const f=fixture();
 for(let y=0;y<10000;y++)f.store.record('buyer','catalog-entry',y);
 assert.equal(f.writes(),0);
 assert.equal(f.store.read('buyer','catalog-entry'),9999);
 f.store.flush();assert.equal(f.writes(),1);
 f.store.record('buyer','catalog-entry',9999);f.store.flush();assert.equal(f.writes(),1);
});

test('back and forward restore separate entry positions even before the storage timer flushes',()=>{
 const f=fixture();
 f.store.record('buyer','catalog',2180);
 f.store.record('buyer','cart',0);
 assert.equal(f.store.read('buyer','catalog'),2180);
 assert.equal(f.store.read('buyer','cart'),0);
 f.store.record('buyer','catalog',1100);
 f.store.flush();
 const reloaded=createNavigationScrollStore(()=>f.storage);
 assert.equal(reloaded.read('buyer','catalog',0),1100);
 assert.equal(reloaded.read('buyer','cart',400),0);
 assert.equal(reloaded.read('another-buyer','catalog'),0);
});

test('legacy history positions are supported and a current zero overrides an older saved position',()=>{
 const f=fixture();assert.equal(f.store.read('buyer','old-entry',1700),1700);
 f.store.record('buyer','old-entry',0);assert.equal(f.store.read('buyer','old-entry',1700),0);
 f.store.flush();assert.equal(createNavigationScrollStore(()=>f.storage).read('buyer','old-entry',1700),0);
});

test('blocked storage or exhausted quota does not prevent current-tab restoration',()=>{
 for(const storage of [()=>{throw new Error('SecurityError');},()=>({getItem:()=>{throw new Error('SecurityError');},setItem:()=>{throw new Error('QuotaExceededError');}})]){
  const store=createNavigationScrollStore(storage);
  assert.equal(store.read('buyer','entry'),0);
  store.record('buyer','entry',340);assert.doesNotThrow(()=>store.flush());
  assert.equal(store.read('buyer','entry'),340);
 }
});

test('corrupt and non-finite positions cannot scroll a restored page to an invalid target',()=>{
 for(const raw of ['bad json','null','-1','1e999','"123"','{}']){
  const store=createNavigationScrollStore(()=>({getItem:()=>raw,setItem:()=>{}}));
  assert.equal(store.read('buyer','entry',25),25);
  assert.equal(store.read('buyer','entry',NaN),0);
  for(const invalid of [NaN,Infinity,-1])store.record('buyer','entry',invalid);
  assert.equal(store.read('buyer','entry'),0);
 }
});
