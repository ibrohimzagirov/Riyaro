import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseRoute,routeUrl,type NavigationState} from '../src/lib/navigation-state';
const base:NavigationState={view:'public-store',orderId:null,requestId:null,sellerTab:'today',query:'private-search-and-vin',brand:'Toyota',category:'filters',stockOnly:true,sort:'priceLow',city:'Jeddah',vehicleId:null,publicBranchId:'branch-demo-jeddah',publicOfferId:'fixture-2',detailOfferId:'fixture-2',returnView:'saved',requestedQuantity:2,condition:'new',partKind:'analog'};
test('public branch link preserves chosen offer, quantity and return context without serializing private search',()=>{
 const url=routeUrl(base,null);assert.ok(!url.includes('private-search'));assert.ok(!url.includes('Toyota'));
 const restored=parseRoute(new URL(url,'http://localhost').search,{query:base.query,brand:base.brand})!;
 for(const key of ['view','publicBranchId','publicOfferId','detailOfferId','returnView','requestedQuantity','condition','partKind','city','stockOnly','category','query','brand'] as const)assert.equal(restored[key],base[key]);
});
test('switching a branch cannot retain the originating offer or its detail binding',()=>{
 const switched={...base,publicBranchId:'branch-demo-riyadh',publicOfferId:null,detailOfferId:null};const url=routeUrl(switched,null);
 assert.ok(!url.includes('fixture-2'));const route=parseRoute(new URL(url,'http://localhost').search,null)!;assert.equal(route.publicOfferId,null);assert.equal(route.detailOfferId,undefined);assert.equal(route.publicBranchId,'branch-demo-riyadh');
});
test('external branch route rejects malformed IDs and out-of-range purchasing filters',()=>{
 const route=parseRoute('?view=public-store&branch=https://evil.example/&offer=bad%20id&detail=../private&quantity=1000&condition=fake&kind=fake&return=https://evil.example',null)!;
 assert.equal(route.publicBranchId,null);assert.equal(route.publicOfferId,null);assert.equal(route.detailOfferId,undefined);assert.equal(route.requestedQuantity,undefined);assert.equal(route.condition,undefined);assert.equal(route.returnView,undefined);
});
