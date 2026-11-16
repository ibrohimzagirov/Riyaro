import test from 'node:test';
import assert from 'node:assert/strict';
import {workshopFormErrors} from '../src/lib/workshop-form';
import {orderReference} from '../src/lib/order-reference';
import {groupTeamMembers,type TeamMember} from '../src/lib/branch-types';
import {publicCategoryName} from '../src/lib/public-store-copy';
import {groupOffers} from '../src/lib/catalog-comparison';
test('repair feedback identifies missing work without discarding draft values',()=>{
 const draft={vehicleId:'car-a',date:'2026-11-16',work:'  ',materials:'Keep this note',mileage:'١٢٣'};
 assert.deepEqual(workshopFormErrors('service',draft),{work:'required'});assert.equal(draft.materials,'Keep this note');
 assert.deepEqual(workshopFormErrors('service',{...draft,work:'Oil change'}),{});
 assert.deepEqual(workshopFormErrors('service',{...draft,work:'Oil change',mileage:'-1',date:'2026-02-30'},true),{correction:'required',date:'invalid',mileage:'invalid'});
 assert.deepEqual(workshopFormErrors('vehicle',{customerId:'customer-a',description:'Car',vin:'invalid',year:'1899'}),{year:'invalid',vin:'invalid'});
});
test('team groups people by user ID while retaining each independently editable membership',()=>{
 const base:TeamMember={id:'membership-store',userId:'person-1',name:'Same name',activity:'store',role:'staff',permissions:['seller.orders'],enabled:true,version:1,branchIds:['branch-a']};
 const rows=[base,{...base,id:'membership-workshop',activity:'workshop' as const,permissions:['workshop.crm'],branchIds:['branch-b']},{...base,id:'different-person',userId:'person-2'}];
 const people=groupTeamMembers(rows);assert.equal(people.length,2);assert.deepEqual(people[0].memberships.map(x=>x.id),['membership-store','membership-workshop']);assert.deepEqual(people[0].memberships[1].branchIds,['branch-b']);assert.equal(people[1].memberships.length,1);
});
test('order references preserve uniqueness across demo stores, kinds and UUID bits',()=>{
 const ids=['market-demo-001-order-1','market-demo-001-order-2','market-demo-002-order-1','market-demo-001-selection-1','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'];
 assert.equal(new Set(ids.map(orderReference)).size,ids.length);assert.equal(orderReference(ids[0]),'DEMO-001-O1');assert.equal(orderReference('legacy-order-1'),'legacy-order-1');
});
test('public categories are translated with a safe localized unknown fallback',()=>{
 for(const locale of ['ru','en','ar'] as const){assert.notEqual(publicCategoryName('oils',locale),'oils');assert.notEqual(publicCategoryName('new_unknown_key',locale),'new_unknown_key');}
 assert.equal(publicCategoryName('oils','ru'),'Масла и смазки');
});
test('catalog grouping never combines original and alternative offers with identical numbers',()=>{
 const offer={id:'a',brand:'Demo',partNumber:'001',category:'brakes',partKind:'original',comparisonIdentity:{condition:'new' as const,saleUnit:'piece' as const,packQuantity:1,variant:'v'}};
 const groups=groupOffers([offer,{...offer,id:'b'},{...offer,id:'c',partKind:'analog'}]);assert.deepEqual(groups.map(x=>x.offers.map(o=>o.id)),[['a','b'],['c']]);
});

import {unexpectedErrorResponse} from '../src/lib/unexpected-error';
test('unexpected failures share one generated request ID without recording sensitive context',async()=>{
 const logs:string[]=[];const response=unexpectedErrorResponse('private-token',line=>logs.push(line));const result=await response.json();assert.equal(response.status,500);assert.equal(result.error.requestId,response.headers.get('X-Request-Id'));assert.deepEqual(JSON.parse(logs[0]),{event:'api.unexpected',requestId:result.error.requestId,method:'OTHER'});assert.doesNotMatch(logs[0],/private-token/);
});
