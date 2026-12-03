import test from 'node:test';
import assert from 'node:assert/strict';
import {cartReselection} from '../src/lib/cart-reselection';
test('reselection preserves edited packs and identity, but never old price or vehicle',()=>{
 const old={offerId:'one',partNumber:'OIL-12',quantity:2,comparisonIdentity:{packQuantity:4},price:'10',vehicle:{vin:'old'}};
 assert.deepEqual(cartReselection(old,'٣'),{offerId:'one',partNumber:'OIL-12',quantity:3,salePackQuantity:4});
 assert.equal(cartReselection(old,'0'),null);assert.equal(cartReselection(old,'1.5'),null);
 assert.equal(old.quantity,2);assert.equal(cartReselection({...old,salePackQuantity:6})?.salePackQuantity,6);
});
