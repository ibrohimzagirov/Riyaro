import {demoVinOffers,isDemoVinSearch} from './demo-vin-fixtures';
/** Search keys only. Never rewrite displayed articles, identities, VINs or order snapshots. */
export function normalizeSearch(value:string):string {
 return value.replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)-0x6f0)).toLowerCase().trim();
}
/** Hyphen-free matching applies to article numbers only, not to arbitrary names. */
export function articleSearchKey(value:string):string {return normalizeSearch(value).replace(/[\s\-\u2010-\u2015]/g,'');}
export function matchesPartSearch(offer:{id?:string;category?:string;partNumber:string;brand:string;name:Record<string,string>},query:string):boolean {
 if(isDemoVinSearch(query))return demoVinOffers.some(f=>f.id===offer.id&&f.partNumber===offer.partNumber&&f.brand===offer.brand&&f.category===offer.category);
 const key=normalizeSearch(query);if(!key)return true;
 if(normalizeSearch([offer.partNumber,offer.brand,...Object.values(offer.name)].join(' ')).includes(key))return true;
 const article=articleSearchKey(key);
 return Boolean(article&&/^[a-z0-9]+$/.test(article)&&articleSearchKey(offer.partNumber).includes(article));
}
