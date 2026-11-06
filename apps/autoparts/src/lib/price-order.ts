import {createHash} from 'node:crypto';
import {normalizeSearch} from './search';

export type PurchaseTerms={requestedQuantity:number;packQuantity:number;minimumSalePacks:number;salePacks:number;purchaseQuantity:number;totalPrice:string|null;priceState:'known'|'on_request'};
export class PriceOrderError extends Error {constructor(public code:string,public status=422){super(code);}}
/** Strings only: an imprecise binary float is never made authoritative as a money input. */
export function exactSarHalalas(value:unknown):bigint|null {
 if(typeof value!=='string')return null;
 const normalized=normalizeSearch(value).replace(/[٫,]/g,'.');
 if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(normalized))return null;
 const [whole,fraction='']=normalized.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
}
export function sarFromHalalas(value:bigint):string {return `${value/100n}.${String(value%100n).padStart(2,'0')}`;}
export function searchQuantity(value:unknown):number {
 if(value===undefined)return 1;
 const normalized=typeof value==='string'?normalizeSearch(value):typeof value==='number'&&Number.isSafeInteger(value)?String(value):'';
 if(!/^[0-9]{1,3}$/.test(normalized)||Number(normalized)<1||Number(normalized)>999)throw new PriceOrderError('INVALID_QUANTITY');
 return Number(normalized);
}
export function purchasingTerms(price:unknown,requestedQuantity:number,packQuantity=1,minimumSalePacks=1):PurchaseTerms|null {
 if(![requestedQuantity,packQuantity,minimumSalePacks].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=999))return null;
 const cents=price===null?null:exactSarHalalas(price);if(price!==null&&(cents===null||cents<=0n))return null;
 const salePacks=Math.max(minimumSalePacks,Math.ceil(requestedQuantity/packQuantity));
 return{requestedQuantity,packQuantity,minimumSalePacks,salePacks,purchaseQuantity:salePacks*packQuantity,totalPrice:cents===null?null:sarFromHalalas(cents*BigInt(salePacks)),priceState:cents===null?'on_request':'known'};
}
export function comparePurchasePrices(a:{id:string;purchaseTerms:PurchaseTerms},b:{id:string;purchaseTerms:PurchaseTerms}):number {
 const ap=a.purchaseTerms.totalPrice,bp=b.purchaseTerms.totalPrice;
 if(ap===null&&bp!==null)return 1;if(ap!==null&&bp===null)return -1;
 if(ap!==null&&bp!==null){const ac=exactTotalHalalas(ap),bc=exactTotalHalalas(bp);if(ac!==bc)return ac<bc?-1:1;}
 return a.id<b.id?-1:a.id>b.id?1:0;
}
// A total may exceed one unit's numeric(10,2) range; it is still exact and bounded by quantity.
function exactTotalHalalas(value:string){const [whole,fraction]=value.split('.');return BigInt(whole)*100n+BigInt(fraction);}
/** Sort the whole filtered result before slicing. A changed result requires a fresh first page. */
export function pricePage<T extends {id:string;purchaseTerms:PurchaseTerms;stockStatus?:string}>(rows:T[],scope:unknown,input:{limit?:unknown;cursor?:unknown}){
 let limit=100;try{if(input.limit!==undefined)limit=searchQuantity(input.limit);}catch{throw new PriceOrderError('INVALID_PAGINATION');}if(limit>100)throw new PriceOrderError('INVALID_PAGINATION');
 const ordered=[...rows].sort(comparePurchasePrices);
 const fingerprint=createHash('sha256').update(JSON.stringify({scope,rows:ordered})).digest('hex');
 let offset=0;
 if(input.cursor!==undefined&&input.cursor!==null){
  if(typeof input.cursor!=='string'||input.cursor.length>500||!input.cursor||!/^[A-Za-z0-9_-]+$/.test(input.cursor))throw new PriceOrderError('INVALID_PAGINATION');
  let cursor:unknown;try{cursor=JSON.parse(Buffer.from(input.cursor,'base64url').toString('utf8'));}catch{throw new PriceOrderError('INVALID_PAGINATION');}
  if(!cursor||typeof cursor!=='object'||Array.isArray(cursor))throw new PriceOrderError('INVALID_PAGINATION');
  const c=cursor as Record<string,unknown>;
  if(c.v!==1||typeof c.fingerprint!=='string'||!Number.isSafeInteger(c.offset)||Number(c.offset)<1||c.limit!==limit)throw new PriceOrderError('INVALID_PAGINATION');
  if(c.fingerprint!==fingerprint)throw new PriceOrderError('SEARCH_RESULTS_CHANGED',409);
  offset=Number(c.offset);if(offset>=ordered.length)throw new PriceOrderError('INVALID_PAGINATION');
 }
 const page=ordered.slice(offset,offset+limit),nextOffset=offset+page.length;
 const nextCursor=nextOffset<ordered.length?Buffer.from(JSON.stringify({v:1,fingerprint,offset:nextOffset,limit})).toString('base64url'):null;
 return {offers:page,nextCursor,totalOffers:ordered.length,minPrice:ordered.find(row=>row.purchaseTerms.totalPrice!==null&&row.stockStatus!=='out_of_stock')?.purchaseTerms.totalPrice??null};
}
