import assert from 'node:assert/strict';
import test from 'node:test';
import {articleSearchKey,matchesPartSearch,normalizeSearch} from '../src/lib/search';
const part={partNumber:'04152-YZZA6',brand:'Toyota',name:{en:'Oil filter',ru:'Масляный фильтр',ar:'فلتر زيت'}};
test('three digit forms share search keys without dropping initial zeroes or mutating records',()=>{
 const original=JSON.stringify(part);for(const query of ['04152','٠٤١٥٢','۰۴۱۵۲']){assert.equal(normalizeSearch(query),'04152');assert.equal(matchesPartSearch(part,query),true);}assert.equal(JSON.stringify(part),original);
});
test('article separators are optional only in article matching, names remain phrase matches',()=>{
 for(const query of ['04152YZZA6','٠٤١٥٢-yzza6','04152 YZZA6'])assert.equal(matchesPartSearch(part,query),true);
 assert.equal(articleSearchKey(part.partNumber),'04152yzza6');assert.equal(matchesPartSearch(part,'oilfilter'),false);assert.equal(matchesPartSearch(part,'Oil filter'),true);assert.equal(matchesPartSearch(part,'04152-YZZA7'),false);
});
