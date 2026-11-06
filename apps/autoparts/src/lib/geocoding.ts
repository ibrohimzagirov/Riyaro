import {normalizeSearch} from './search';
export type MapAddressResult={id:string;label:string;latitude:number;longitude:number};
export type MapAddressResults={results:MapAddressResult[]};
export class GeocodingError extends Error{constructor(public code:string,public status=503){super(code);}}
type Dependencies={fetch?:(url:URL,options:RequestInit)=>Promise<Response>;now?:()=>number;timeoutMs?:number};
const ttl=15*60*1000,maxEntries=128,maxBytes=64*1024;
function queryText(input:unknown){if(typeof input!=='string'||input.length>200||/[\u0000-\u001f\u007f]/.test(input))throw new GeocodingError('INVALID_GEOCODING_QUERY',422);const query=normalizeSearch(input).replace(/\s+/g,' ');if(query.length<3)throw new GeocodingError('INVALID_GEOCODING_QUERY',422);return query;}
function record(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
function labelPart(value:unknown){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,160):'';}
function projection(value:unknown):MapAddressResults{
 if(!record(value)||!Array.isArray(value.features))throw new GeocodingError('GEOCODING_UNAVAILABLE');
 const results:MapAddressResult[]=[],seen=new Set<string>();
 for(const item of value.features.slice(0,100)){
  if(!record(item)||item.type!=='Feature'||!record(item.geometry)||item.geometry.type!=='Point'||!Array.isArray(item.geometry.coordinates)||!record(item.properties))continue;
  const [longitude,latitude]=item.geometry.coordinates,properties=item.properties;
  if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<16||latitude>33||longitude<34||longitude>56)continue;
  if(typeof properties.countrycode==='string'&&properties.countrycode.toUpperCase()!=='SA')continue;
  const street=[labelPart(properties.housenumber),labelPart(properties.street)].filter(Boolean).join(' ');
  const label=[...new Set([labelPart(properties.name),street,labelPart(properties.district),labelPart(properties.city),labelPart(properties.state),labelPart(properties.country)].filter(Boolean))].join(', ').slice(0,400);
  if(!label)continue;const key=latitude+':'+longitude+':'+label;if(seen.has(key))continue;seen.add(key);
  results.push({id:'point-'+latitude+'-'+longitude+'-'+results.length,label,latitude,longitude});if(results.length===5)break;
 }
 return{results};
}
async function boundedJson(response:Response){
 if(!response.ok||!response.body||Number(response.headers.get('content-length')??0)>maxBytes)throw new GeocodingError('GEOCODING_UNAVAILABLE');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>maxBytes){await reader.cancel();throw new GeocodingError('GEOCODING_UNAVAILABLE');}chunks.push(chunk.value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}
/** Explicit submit only. Cache is ephemeral and bounded; no address queries, customer location or sessions are logged. */
export function createMapAddressSearch(dependencies:Dependencies={}){
 const fetcher=dependencies.fetch??fetch,now=dependencies.now??Date.now;
 const cache=new Map<string,{expires:number;value:MapAddressResults}>(),pending=new Map<string,Promise<MapAddressResults>>();let nextAllowedAt=0;
 return async function search(input:unknown):Promise<MapAddressResults>{
  const query=queryText(input),time=now();
  for(const [key,entry]of cache)if(entry.expires<=time)cache.delete(key);
  const hit=cache.get(query);if(hit){cache.delete(query);cache.set(query,hit);return structuredClone(hit.value);}
  const prior=pending.get(query);if(prior)return structuredClone(await prior);
  if(time<nextAllowedAt)throw new GeocodingError('GEOCODING_RATE_LIMITED',429);nextAllowedAt=time+1000;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  const request=(async()=>{
   try{
    const url=new URL('https://photon.komoot.io/api/');url.searchParams.set('q',query);url.searchParams.set('limit','5');url.searchParams.set('bbox','34,16,56,33');url.searchParams.set('countrycode','SA');
    const operation=async()=>projection(await boundedJson(await fetcher(url,{signal:controller.signal,redirect:'error',cache:'no-store',headers:{accept:'application/json'}})));
    const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new GeocodingError('GEOCODING_UNAVAILABLE'));},dependencies.timeoutMs??6000);});
    const value=await Promise.race([operation(),timeout]);
    if(cache.size>=maxEntries)cache.delete(cache.keys().next().value!);cache.set(query,{expires:now()+ttl,value});return value;
   }catch(error){if(error instanceof GeocodingError)throw error;throw new GeocodingError('GEOCODING_UNAVAILABLE');}
   finally{if(timer)clearTimeout(timer);pending.delete(query);}
  })();pending.set(query,request);return structuredClone(await request);
 };
}
export const searchMapAddresses=createMapAddressSearch();
