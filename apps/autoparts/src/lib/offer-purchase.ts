import {fixtureComparison,type ComparisonIdentity} from './catalog-comparison';

export type OfferPurchaseMetadata={salePackQuantity:number;minimumSalePacks:number;partKind:'original'|'analog'|'unspecified';itemCondition:'new'|'used'|'remanufactured'|null;saleUnit:'piece'|'set'|null;offerVariant:string|null};
/** Use with the offers alias f. Keep public/search/cart reads on the same declared terms. */
export const priceColumnsSql=`f.sale_pack_quantity AS "salePackQuantity",f.minimum_sale_packs AS "minimumSalePacks",f.part_kind AS "partKind",f.item_condition AS "itemCondition",f.sale_unit AS "saleUnit",f.offer_variant AS "offerVariant"`;
type OfferIdentityInput={id:string;brand:string;partNumber:string;category:string}&Partial<OfferPurchaseMetadata>;
/** Explicit metadata overrides only the declared synthetic fallback, never an imported part's identity. */
export function offerComparison(offer:OfferIdentityInput):ComparisonIdentity|null {
 const fallback=fixtureComparison(offer);
 const condition=offer.itemCondition??fallback?.condition;
 const saleUnit=offer.saleUnit??fallback?.saleUnit;
 const variant=offer.offerVariant??fallback?.variant;
 const packQuantity=offer.salePackQuantity??fallback?.packQuantity;
 if(!condition||!saleUnit||!variant?.trim()||!Number.isSafeInteger(packQuantity)||Number(packQuantity)<1)return null;
 return{condition,saleUnit,packQuantity:packQuantity!,variant:variant.trim()};
}
/** Additional sale metadata must not make an edited fixture inherit old fitment evidence. */
export function hasUnchangedFixtureIdentity(offer:OfferIdentityInput):boolean {
 const expected=fixtureComparison(offer),actual=offerComparison(offer);
 return !!expected&&!!actual&&expected.condition===actual.condition&&expected.saleUnit===actual.saleUnit&&expected.variant===actual.variant&&expected.packQuantity===actual.packQuantity;
}
