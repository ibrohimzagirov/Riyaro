import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createMapAddressSearch} from '../src/lib/geocoding';
const feature=(coordinates:unknown=[46.7,24.7],properties:unknown={name:'Synthetic shop',street:'Synthetic street',housenumber:'12',city:'Riyadh',countrycode:'SA'})=>({type:'Feature',geometry:{type:'Point',coordinates},properties});
const response=(features:unknown[]=[feature()])=>Response.json({type:'FeatureCollection',features});
async function code(action:Promise<unknown>,expected:string){await assert.rejects(action,(error:any)=>error.code===expected);}

test('address search normalizes digits and sends only the query to the fixed Photon host, never caller coordinates or headers',async()=>{
 let calls=0;const search=createMapAddressSearch({fetch:async(url,options)=>{calls++;assert.equal(url.origin,'https://photon.komoot.io');assert.equal(url.pathname,'/api/');assert.equal(url.searchParams.get('q'),'شارع 123');assert.equal(url.searchParams.get('bbox'),'34,16,56,33');assert.equal(url.searchParams.get('countrycode'),'SA');assert.equal(url.searchParams.get('limit'),'5');assert.equal(url.searchParams.size,4);assert.equal(options.redirect,'error');assert.deepEqual(options.headers,{accept:'application/json'});return response();}});
 const first=await search('  شارع  ١٢۳  ');assert.deepEqual(first.results.map(({label,latitude,longitude})=>({label,latitude,longitude})),[{label:'Synthetic shop, 12 Synthetic street, Riyadh',latitude:24.7,longitude:46.7}]);first.results[0].label='Changed client object';assert.equal((await search('شارع 123')).results[0].label,'Synthetic shop, 12 Synthetic street, Riyadh');assert.equal(calls,1);
 for(const query of [null,{},'ab','x'.repeat(201),'hello\nworld'])await code(search(query),'INVALID_GEOCODING_QUERY');assert.equal(calls,1);
});

test('results validate GeoJSON points and Saudi bounds, omit provider extras, deduplicate and limit to five',async()=>{
 const invalid=[feature([0,0]),feature([46,91]),feature([181,24]),feature(['46',24]),feature([46.7,24.7],{countrycode:'AE',name:'Elsewhere'}),feature([46.7,24.7],{}),{type:'Feature',geometry:{type:'Polygon',coordinates:[46,24]},properties:{name:'Invalid'}}];
 const valid=Array.from({length:8},(_,i)=>feature([46+i/100,24],{name:'Synthetic '+i,city:'Riyadh',countrycode:'sa',secret:'PRIVATE PROVIDER EXTRA'}));const search=createMapAddressSearch({fetch:async()=>response([...invalid,valid[0],valid[0],...valid.slice(1)])});
 const result=await search('Synthetic');assert.equal(result.results.length,5);assert.ok(result.results.every(row=>row.latitude===24&&row.longitude>=46));assert.ok(!JSON.stringify(result).includes('PRIVATE'));assert.equal(new Set(result.results.map(row=>row.id)).size,5);
});

test('cache expires after 15 minutes, capacity is bounded and external starts are limited to one a second',async()=>{
 let now=10000,calls=0;const search=createMapAddressSearch({now:()=>now,fetch:async()=>{calls++;return response();}});await search('First query');await code(search('Different query'),'GEOCODING_RATE_LIMITED');await search('First query');assert.equal(calls,1);now+=1000;await search('Different query');assert.equal(calls,2);now+=15*60*1000;await search('First query');assert.equal(calls,3);
 for(let i=0;i<128;i++){now+=1000;await search('Capacity '+i);}const previous=calls;now+=1000;await search('First query');assert.equal(calls,previous+1);
});

test('concurrent identical searches share one request while a different request respects the rate limit',async()=>{
 let release!:(value:Response)=>void,calls=0;const search=createMapAddressSearch({fetch:()=>{calls++;return new Promise(resolve=>{release=resolve;});}});const first=search('Shared query'),second=search('Shared query');await code(search('Other query'),'GEOCODING_RATE_LIMITED');release(response());assert.deepEqual(await first,await second);assert.equal(calls,1);
});

test('provider failures, malformed or oversized payloads and timeouts return a graceful unavailable error without caching failure',async()=>{
 const responses=[()=>new Response('Unavailable',{status:503}),()=>new Response('{invalid'),()=>Response.json({wrong:[]}),()=>new Response('x'.repeat(64*1024+1)),()=>new Response('{}',{headers:{'content-length':String(64*1024+1)}})];
 for(const mock of responses)await code(createMapAddressSearch({fetch:async()=>mock()})('Synthetic street'),'GEOCODING_UNAVAILABLE');
 await code(createMapAddressSearch({fetch:async()=>{throw new Error('network internals secret');}})('Synthetic street'),'GEOCODING_UNAVAILABLE');
 let signal:AbortSignal|undefined;const search=createMapAddressSearch({timeoutMs:10,fetch:async(_,options)=>{signal=options.signal??undefined;return new Promise(()=>{});}});await code(search('Synthetic street'),'GEOCODING_UNAVAILABLE');assert.equal(signal?.aborted,true);
 let calls=0,now=10000;const retry=createMapAddressSearch({now:()=>now,fetch:async()=>++calls===1?new Response('Failure',{status:503}):response([])});await code(retry('Retry street'),'GEOCODING_UNAVAILABLE');now+=1000;assert.deepEqual(await retry('Retry street'),{results:[]});assert.equal(calls,2);
});
