import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureComparison, groupOffers } from '../src/lib/catalog-comparison';
const base = {id:'fixture-1',brand:'Toyota',partNumber:'04152-YZZA6',category:'filters'};
const identity = {condition:'new' as const,saleUnit:'piece' as const,packQuantity:1,variant:'standard'};
test('comparison requires a complete identity; lookalike numbers and distinct trade units stay separate',()=>{
  const one={...base,comparisonIdentity:identity};
  const same={...one,id:'second'};
  const variants=[
    {...one,id:'different-brand',brand:'Other'},
    {...one,id:'leading-zero',partNumber:'4152-YZZA6'},
    {...one,id:'condition',comparisonIdentity:{...identity,condition:'used' as const}},
    {...one,id:'unit',comparisonIdentity:{...identity,saleUnit:'set' as const}},
    {...one,id:'pack',comparisonIdentity:{...identity,packQuantity:2}},
    {...one,id:'variant',comparisonIdentity:{...identity,variant:'other'}},
    {...one,id:'unknown',comparisonIdentity:null},
    {...one,id:'unknown2',comparisonIdentity:null},
  ];
  const groups=groupOffers([one,same,...variants]);
  assert.equal(groups.length,9);
  assert.deepEqual(groups[0].offers.map(o=>o.id),['fixture-1','second']);
});
test('only recognized synthetic fixture definitions receive comparison metadata',()=>{
  assert.deepEqual(fixtureComparison(base),{condition:'new',saleUnit:'piece',packQuantity:1,variant:'synthetic-standard'});
  assert.equal(fixtureComparison({...base,id:'imported'}),null);
  assert.equal(fixtureComparison({...base,brand:'Other'}),null);
  assert.equal(fixtureComparison({...base,partNumber:'4152-YZZA6'}),null);
});
