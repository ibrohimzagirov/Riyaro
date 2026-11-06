import type {PublicBranch} from './public-branch';
import type {ComparisonIdentity} from './catalog-comparison';
import type {OfferPurchaseMetadata} from './offer-purchase';
import type {PurchaseTerms} from './price-order';
type Localized={ar:string;en:string;ru:string};
export type PublicStoreBranch=PublicBranch&{district:string;entranceNote:string;latitude:number|null;longitude:number|null;locationConfirmed:boolean;locationAvailable:boolean;locationStatus:'ready'|'unconfirmed'|'no_pickup'};
export type PublicStoreBranchSummary=Pick<PublicStoreBranch,'id'|'name'|'city'|'pickupAvailable'|'locationAvailable'>;
export type PublicStoreOffer=OfferPurchaseMetadata&{id:string;photos?:string[];description?:Localized;branchId:string;partNumber:string;brand:string;name:Localized;category:string;price:string|null;currency:string;quantity:number|null;stockStatus:string;vatIncluded:boolean;comparisonIdentity:ComparisonIdentity|null;purchaseTerms:PurchaseTerms};
export type PublicStoreResponse={requestedQuantity:number;store:{id:string;name:Localized;description:string;photos?:string[];specialization:{brands:string[];categories:string[]}};branch:PublicStoreBranch;branches:PublicStoreBranchSummary[];offerId:string|null;offers:PublicStoreOffer[]};
