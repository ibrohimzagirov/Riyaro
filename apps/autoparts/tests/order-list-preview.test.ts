import test from 'node:test';
import assert from 'node:assert/strict';
import {orderListPreview,orderListVehicle} from '../src/lib/order-list-preview';
import type {VehicleSnapshot} from '../src/lib/vehicle-types';
test('order list uses ordered name and quantity with a count of other positions',()=>{
 const name={ru:'Фильтр',en:'Filter',ar:'فلتر'};
 assert.deepEqual(orderListPreview([{name,quantity:2,category:'filters'},{quantity:4},{quantity:1}],{category:'engine'}),{name,quantity:2,category:'filters',additionalItems:2});
});
test('legacy snapshots use catalog thumbnail category without fabricating a quantity',()=>{
 assert.deepEqual(orderListPreview([{}],{category:'brakes'}),{name:null,quantity:null,category:'brakes',additionalItems:0});
 assert.equal(orderListPreview([]).category,'all');assert.equal(orderListPreview([]).additionalItems,0);
});
test('vehicle caption uses model details without leaking the full VIN or part nickname',()=>{
 const car={nickname:'Demo sedan · filter · 0001',vin:'ZZZ00000000000001',details:{make:'NurTech Demo',model:'Sedan A',year:2024}} as VehicleSnapshot;
 assert.equal(orderListVehicle(car),'Sedan A 2024');assert.equal(orderListVehicle(null),null);
 assert.equal(orderListVehicle({...car,details:{make:'Toyota',model:'Camry',year:2022}}),'Toyota Camry 2022');
});

test('preview keeps the first ordered part identity for its illustration',()=>{
 const preview=orderListPreview([{partNumber:'DEMO-OIL-001',brand:'NurTech Demo'}],{partNumber:'DEMO-CABIN-001',brand:'Other'});
 assert.equal(preview.partNumber,'DEMO-OIL-001');assert.equal(preview.brand,'NurTech Demo');
 const legacy=orderListPreview([{}],{partNumber:'DEMO-CABIN-001',brand:'NurTech Demo'});
 assert.equal(legacy.partNumber,'DEMO-CABIN-001');
});
