import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLocationDraft, locationWithPoint } from '../src/lib/location-draft';

test('an address search selection replaces address and coordinates together and clears old confirmation',()=>{
  const previous={...emptyLocationDraft,address:'Old branch',latitude:'24',longitude:'46',district:'District',entranceNote:'Entrance',locationConfirmed:true};
  const point={latitude:21.485812345,longitude:39.192512345};
  const selected=locationWithPoint(previous,point,'New branch entrance');
  assert.deepEqual(selected,{...previous,address:'New branch entrance',latitude:'21.485812345',longitude:'39.192512345',locationConfirmed:false});
  assert.equal(previous.address,'Old branch');assert.equal(previous.locationConfirmed,true);
});
test('manual and geolocation marker updates keep the draft address but require another confirmation',()=>{
  const previous={...emptyLocationDraft,address:'Existing address',locationConfirmed:true};
  assert.deepEqual(locationWithPoint(previous,{latitude:24.7,longitude:46.6}),{...previous,latitude:'24.7',longitude:'46.6',locationConfirmed:false});
  assert.throws(()=>locationWithPoint(previous,{latitude:0,longitude:0}),/INVALID_COORDINATES/);
});
