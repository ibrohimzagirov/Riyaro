import type {SellerTexts} from './seller-types';
import type {VehicleSnapshot} from './vehicle-types';
export type OrderListPreview={name:SellerTexts|null;quantity:number|null;category:string;partNumber?:string;brand?:string;additionalItems:number};
type Item={name?:SellerTexts;quantity?:number;category?:string;partNumber?:string;brand?:string};
/** Return only presentation fields, never customer or vehicle snapshots. */
export function orderListPreview(items:Item[],fallback?:Item):OrderListPreview{
 const first=items[0];
 return{name:first?.name??fallback?.name??null,quantity:typeof first?.quantity==='number'?first.quantity:null,category:first?.category??fallback?.category??'all',...(first?.partNumber||fallback?.partNumber?{partNumber:first?.partNumber??fallback?.partNumber,brand:first?.brand??fallback?.brand}:{}),additionalItems:Math.max(0,items.length-1)};
}
export function orderListVehicle(vehicle:VehicleSnapshot|null|undefined):string|null{
 if(!vehicle)return null;
 const d=vehicle.details;
 // Display the actual model rather than a free-form nickname containing a part or VIN.
 return [d?.make==='NurTech Demo'?null:d?.make,d?.model,d?.year].filter(Boolean).join(' ')||vehicle.nickname;
}
