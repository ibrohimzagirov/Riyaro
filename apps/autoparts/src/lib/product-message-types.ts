import type {ProductRecordFacts} from './product-record';
import type {PublicBranch} from './public-branch';
import type {VehicleDetails} from './vehicle-types';
export type ProductSnapshot={offerId:string;name:Record<'ru'|'ar'|'en',string>;partNumber:string;brand:string;price:string|null;currency:string;vatIncluded:boolean;stockStatus:string;checkedAt:string;quantity:number;photos:string[];storeName:Record<'ru'|'ar'|'en',string>;branch:PublicBranch;vehicle:{nickname:string;details:VehicleDetails;vinLast4:string}|null;fitment:string};
export type ProductMessage={id:string;text:string;senderName:string;context:'buyer'|'seller';createdAt:string};
export type ProductConversation={id:string;buyerName:string;snapshot:ProductSnapshot;createdAt:string;latest?:ProductMessage;unreadCount?:number};
export type ProductThread={conversation:ProductConversation;messages:ProductMessage[];nextBefore:string|null};

/** Current public offer, scoped to the original conversation's store and branch. */
export type ConversationProduct=Omit<ProductSnapshot,'vehicle'|'fitment'|'quantity'> & ProductRecordFacts & {availableQuantity:number|null;salePackQuantity:number};
