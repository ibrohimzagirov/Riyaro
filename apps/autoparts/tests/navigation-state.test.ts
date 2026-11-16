import assert from 'node:assert/strict';import test from 'node:test';
import {routeUrl,parseRoute,type NavigationState} from '../src/lib/navigation-state';
const state:NavigationState={view:'orders',orderId:'11111111-2222-4333-8444-555555555555',requestId:null,sellerTab:'today',query:'ZZZ00000000000001 +966500000001 user@example.test',brand:'Private name',category:'filters',stockOnly:true,sort:'priceLow',city:'Riyadh',vehicleId:null};
test('addressable order/search filters never put raw VIN contact or query in URL',()=>{const url=routeUrl(state,'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');for(const value of['ZZZ','9665','Private','example','query='])assert.ok(!url.includes(value));const read=parseRoute(url.split('?')[1],{query:state.query,brand:state.brand});assert.equal(read?.orderId,state.orderId);assert.equal(read?.query,state.query);assert.equal(read?.stockOnly,true);});
test('malformed private IDs and untrusted route options cannot become addresses',()=>{const url=routeUrl({...state,orderId:'ZZZ00000000000001',vehicleId:'ZZZ00000000000001'},null);assert.ok(!url.includes('ZZZ'));const read=parseRoute('?view=orders&order=foreign&city=secret&vehicle=ZZZ00000000000001&tab=evil',null)!;assert.equal(read.orderId,null);assert.equal(read.vehicleId,null);assert.equal(read.city,'');assert.equal(parseRoute('?view=evil',null),null);});

test('both real and seeded vehicle IDs survive routes with city without exposing a VIN',()=>{
 for(const vehicleId of ['11111111-2222-4333-8444-555555555555','market-demo-vehicle-demo-buyer-0','market-demo-vehicle-demo-owner-6']){
  const url=routeUrl({...state,view:'catalog',vehicleId,city:'Jeddah'},null);
  const restored=parseRoute(url.split('?')[1],null)!;
  assert.equal(restored.vehicleId,vehicleId);assert.equal(restored.city,'Jeddah');
 }
 assert.equal(parseRoute('?view=catalog&vehicle=none',null)?.vehicleId,null);
 assert.equal(parseRoute('?view=catalog&vehicle=market-demo-vehicle-<script>-1',null)?.vehicleId,null);
});
