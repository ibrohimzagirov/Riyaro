import assert from 'node:assert/strict';
import test from 'node:test';
import {searchStoreStock,storeSection,storeDeskCopy} from '../src/lib/store-desk';
import {parseRoute,routeUrl} from '../src/lib/navigation-state';
import {DEMO_SEARCH_VIN,demoVinOffers} from '../src/lib/demo-vin-fixtures';
const rows=[{id:'own-1',brand:'Demo',partNumber:'ABC-123',name:{ru:'Колодки',ar:'فحمات',en:'Brake pads'},quantity:3,stockStatus:'in_stock',stale:false,published:true},{id:'own-2',brand:'Demo',partNumber:'ABC-124',name:{ru:'Колодки',ar:'فحمات',en:'Brake pads'},quantity:0,stockStatus:'out_of_stock',stale:true,published:false}];
test('store stock search handles articles, translations and zero results without other store data',()=>{
 assert.deepEqual(searchStoreStock(rows,'abc123').matches.map(x=>x.id),['own-1']);
 for(const query of ['КОЛОДКИ','فحمات','Brake pads'])assert.equal(searchStoreStock(rows,query).matches.length,2);
 assert.equal(searchStoreStock(rows,'missing').matches.length,0);
 assert.deepEqual(searchStoreStock(rows,'','available').matches.map(x=>x.id),['own-1']);
 assert.deepEqual(searchStoreStock(rows,'','problems').matches.map(x=>x.id),['own-2']);
});
test('VIN without a provider never becomes a claim that stock is absent',()=>{
 assert.equal(searchStoreStock(rows,'WVWZZZ1JZXW000001').status,'vin-unavailable');
 const fixtures=demoVinOffers.map(x=>({...x,stockStatus:'in_stock',stale:false,published:true}));
 const demo=searchStoreStock([...rows,...fixtures],DEMO_SEARCH_VIN);assert.equal(demo.status,'demo-vin');assert.equal(demo.matches.length,fixtures.length);
 for(const locale of ['ru','en','ar'] as const)assert.ok(storeDeskCopy(locale).vinUnavailable);
});
test('each existing store function has one main navigation group',()=>{
 assert.equal(storeSection('store','inventory'),'inventory');
 for(const tab of ['today','work','issues'])assert.equal(storeSection('store',tab),'orders');
 for(const tab of ['store','connections','metrics'])assert.equal(storeSection('store',tab),'settings');
 for(const view of ['branches','organization'])assert.equal(storeSection(view,''),'settings');
 for(const view of ['seller','fitment'])assert.equal(storeSection(view,''),'orders');
 assert.equal(storeSection('messages',''),'messages');
 assert.equal(storeSection('partners',''),'partners');assert.equal(storeSection('catalog',''),'catalog');assert.equal(storeSection('account',''),null);
});
test('stock is the default; legacy links and partner links survive reload',()=>{
 assert.equal(parseRoute('?view=store',null)?.sellerTab,'inventory');
 for(const tab of ['today','work','inventory','connections','issues','metrics','store']){
  const state=parseRoute('?view=store&tab='+tab,null)!;assert.equal(state.sellerTab,tab);assert.equal(parseRoute(routeUrl(state,null).slice(1),null)?.sellerTab,tab);
 }
 const partners=parseRoute('?view=partners',null)!;assert.equal(parseRoute(routeUrl(partners,null).slice(1),null)?.view,'partners');
});
