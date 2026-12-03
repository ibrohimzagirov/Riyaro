import test from 'node:test';
import assert from 'node:assert/strict';
import {searchSellerQueue} from '../src/lib/seller-queue-search';
import type {SellerQueueItem} from '../src/lib/seller-types';
const row=(overrides:Partial<SellerQueueItem>):SellerQueueItem=>({id:'market-demo-001-order-02',kind:'order',status:'submitted',createdAt:'2026-12-03',updatedAt:'2026-12-03',buyerName:'Ахмад',vehicle:null,query:null,total:'42',needsResponse:true,hasIssue:false,unreadMessages:0,fulfillment:null,linkedOrderId:null,...overrides});
test('order search finds customer, translated part, article and visible reference within supplied authorized rows',()=>{
 const items=[row({preview:{name:{ru:'Масляный фильтр',en:'Oil filter',ar:'فلتر زيت'},partNumber:'OIL-001',brand:'Brand',category:'filters',quantity:2,additionalItems:0}}),row({id:'other',buyerName:'Омар'})];
 for(const query of ['ахмад','oil-001','فلتر','DEMO-001-O02','масляный ахмад'])assert.equal(searchSellerQueue(items,query,'all','ru')[0]?.id,items[0].id);
 assert.equal(searchSellerQueue(items,'absent','all','ru').length,0);assert.equal(items.length,2);
});
test('reply focus differs from pending-decision badge; history stays available',()=>{
 const items=[row({id:'new'}),row({id:'waiting',status:'awaiting_customer',needsResponse:false}),row({id:'done',status:'confirmed',needsResponse:false}),row({id:'cancelled',status:'cancelled',needsResponse:false}),row({id:'info',kind:'selection',status:'need_info',needsResponse:false}),row({id:'linked',kind:'selection',status:'need_info',linkedOrderId:'done',needsResponse:false})];
 assert.deepEqual(searchSellerQueue(items,'','answer','ru').map(x=>x.id),['new']);
 assert.deepEqual(searchSellerQueue(items,'','pending','ar').map(x=>x.id),['new','waiting','info']);
 assert.equal(searchSellerQueue(items,'','all','en').length,6);
});
