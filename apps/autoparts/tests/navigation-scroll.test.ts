import assert from 'node:assert/strict';
import test from 'node:test';
import {canPersistNavigationScroll} from '../src/components/useNavigationHistory';

const catalog={entry:'catalog-entry',signature:'account-a:catalog'};
const stable={...catalog,committedSignature:catalog.signature,ready:true,restoring:false,hasScrollTarget:false};
test('scroll captured on the current settled page can be saved',()=>{
 assert.equal(canPersistNavigationScroll(catalog,stable),true);
});
test('a clamped scroll during a route commit cannot overwrite the old page position',()=>{
 // React already rendered the short destination, but its history push has not run yet.
 assert.equal(canPersistNavigationScroll(catalog,{...stable,signature:'account-a:store'}),false);
 assert.equal(canPersistNavigationScroll({...catalog,signature:'account-a:store'},{...stable,signature:'account-a:store'}),false);
});
test('queued scroll cannot cross history entries, workspace loading or restoration',()=>{
 assert.equal(canPersistNavigationScroll(catalog,{...stable,entry:'store-entry'}),false);
 assert.equal(canPersistNavigationScroll(catalog,{...stable,ready:false}),false);
 assert.equal(canPersistNavigationScroll(catalog,{...stable,restoring:true}),false);
 assert.equal(canPersistNavigationScroll(catalog,{...stable,hasScrollTarget:true}),false);
 assert.equal(canPersistNavigationScroll(catalog,{...stable,signature:'account-b:catalog',committedSignature:'account-b:catalog'}),false);
});
