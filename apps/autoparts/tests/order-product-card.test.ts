import test from 'node:test';
import assert from 'node:assert/strict';
import {orderProductCards} from '../src/lib/order-product-card';
import type {Order,CartItem} from '../src/components/TradingWorkspace';
const name={ru:'Фильтр',en:'Filter',ar:'فلتر'};
const item={offerId:'original',name,partNumber:'PART-1',brand:'Demo',price:'42.00',quantity:2,availableQuantity:12,stockStatus:'in_stock',checkedAt:'2026-11-17T10:00:00Z',vatIncluded:true,storeName:name,photos:['/test.png']} as CartItem;
const order={currency:'SAR',storeName:name,city:'Riyadh',branch:{id:'branch',name:'Branch',city:'Riyadh'},vehicle:null,quote:{version:2,items:[{...item,price:'99.00'}]},quotes:[{version:1,items:[item,{...item,offerId:'second',quantity:3}] }]} as Order;
test('order attachments preserve each original product, price, quantity and photo instead of revised terms',()=>{
 const cards=orderProductCards(order);
 assert.equal(cards.length,2);assert.equal(cards[0].price,'42.00');assert.equal(cards[0].quantity,2);
 assert.deepEqual(cards[0].photos,['/test.png']);assert.equal(cards[0].branch.id,'branch');assert.equal(cards[1].quantity,3);
 assert.equal(cards[0].vehicle,null);
});
test('legacy orders without initial quote, photos or branch do not invent stock or photos',()=>{
 const cards=orderProductCards({...order,quotes:[],branch:null,quote:{...order.quote,items:[{...item,photos:undefined}]}});
 assert.deepEqual(cards[0].photos,[]);assert.equal(cards[0].branch.name,'');assert.equal(cards[0].price,'42.00');
});
