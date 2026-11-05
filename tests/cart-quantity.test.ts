import assert from 'node:assert/strict';
import test from 'node:test';
import {CartQuantityError,normalizeQuotePrice,parseCartQuantity,saveCartQuantities} from '../src/lib/cart-quantity';

test('quantities accept localized integers and reject empty, zero, decimal and unsafe input',()=>{
  for(const value of ['2','٢','۲',' 002 '])assert.equal(parseCartQuantity(value),2);
  for(const value of ['',' ','0','٠','1.5','١٫٥','-1','1000','1e2','2x'])assert.equal(parseCartQuantity(value),null,value);
});
test('ordinary price entry becomes an exact decimal string',()=>{
  for(const [input,expected] of [['43','43.00'],['43,5','43.50'],['٤٣٫٥٠','43.50'],['۴۳.۵','43.50'],['00043.0','43.00'],['99999999.99','99999999.99']])assert.equal(normalizeQuotePrice(input),expected);
  for(const value of ['','1,234','1.234','1e2','-1','1 000','100000000','1,2.3'])assert.equal(normalizeQuotePrice(value),null,value);
});
test('all edits validate before any quantity is saved',async()=>{
  let saves=0;const cart={version:4,items:[{lineId:'a',quantity:1},{lineId:'b',quantity:2}]};
  await assert.rejects(saveCartQuantities(cart,{a:'3',b:'0'},async()=>{saves++;return cart;}),error=>error instanceof CartQuantityError&&error.lineId==='b');assert.equal(saves,0);
});
test('review receives every changed quantity with consecutive server versions',async()=>{
  const cart={version:4,items:[{lineId:'a',quantity:1},{lineId:'b',quantity:2}]};const calls:{id:string;version:number}[]=[];let active=0;
  const result=await saveCartQuantities(cart,{a:'٣',b:'4'},async(id,quantity,current)=>{assert.equal(active++,0);await new Promise(resolve=>setTimeout(resolve,5));calls.push({id,version:current.version});active--;return{version:current.version+1,items:current.items.map(item=>item.lineId===id?{...item,quantity}:item)};});
  assert.deepEqual(calls,[{id:'a',version:4},{id:'b',version:5}]);assert.deepEqual(result,{version:6,items:[{lineId:'a',quantity:3},{lineId:'b',quantity:4}]});
});
test('a failed quantity save stops review and later edits',async()=>{
  const cart={version:4,items:[{lineId:'a',quantity:1},{lineId:'b',quantity:2}]};const calls:string[]=[];const failure=new Error('network');
  await assert.rejects(saveCartQuantities(cart,{a:'3',b:'4'},async(id)=>{calls.push(id);throw failure;}),failure);assert.deepEqual(calls,['a']);
});
