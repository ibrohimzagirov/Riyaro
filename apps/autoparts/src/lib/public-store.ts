import {pool} from './db';
import {publicBranchSql,publicLocationSql} from './public-branch';
import {priceColumnsSql,offerComparison} from './offer-purchase';
import {purchasingTerms,comparePurchasePrices,searchQuantity,PriceOrderError} from './price-order';
import type {PublicStoreBranch,PublicStoreOffer,PublicStoreResponse} from './public-store-types';
export type {PublicStoreBranch,PublicStoreOffer,PublicStoreResponse} from './public-store-types';
export class PublicStoreError extends Error{constructor(public code:string,public status=404){super(code);}}
// Match the currently released synthetic public catalog. A private draft never becomes public merely because it has coordinates.
const publicOrganization=`o.public_listing AND NOT o.restricted AND o.review_status='active' AND 'store'=ANY(o.activities)`;
const visibleOffer=`f.published AND f.is_fixture`;
function validId(value:unknown):value is string{return typeof value==='string'&&value.length>0&&value.length<=120&&!/[\u0000-\u0020\u007f]/.test(value);}
/** Anonymous public projection with a consistent branch/offer snapshot; no user or warehouse joins. */
export async function getPublicStoreBranch(branchId:string,offerId?:string|null,requestedQuantityInput:unknown=undefined):Promise<PublicStoreResponse>{
 if(!validId(branchId)||offerId!==undefined&&offerId!==null&&!validId(offerId))throw new PublicStoreError('BRANCH_UNAVAILABLE');
 let requestedQuantity:number;try{requestedQuantity=searchQuantity(requestedQuantityInput);}catch(error){if(error instanceof PriceOrderError)throw new PublicStoreError(error.code,error.status);throw error;}
 const db=await pool.connect();
 try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const row=(await db.query(`SELECT o.id,o.name,o.description,o.photos,${publicBranchSql} AS branch FROM organization_branches b JOIN organizations o ON o.id=b.organization_id WHERE b.id=$1 AND b.status='active' AND ${publicOrganization} AND EXISTS(SELECT 1 FROM offers f WHERE f.branch_id=b.id AND f.organization_id=o.id AND ${visibleOffer})`,[branchId])).rows[0];
  if(!row)throw new PublicStoreError('BRANCH_UNAVAILABLE');
  const records=(await db.query(`SELECT f.id,f.photos,f.description,f.branch_id AS "branchId",f.part_number AS "partNumber",f.brand,f.name,f.category,f.price::text,f.currency,f.vat_included AS "vatIncluded",f.quantity,f.stock_status AS "stockStatus",${priceColumnsSql} FROM offers f WHERE f.branch_id=$1 AND f.organization_id=$2 AND ${visibleOffer} ORDER BY f.id`,[branchId,row.id])).rows;
  const offers:PublicStoreOffer[]=[];
  for(const offer of records){const purchaseTerms=purchasingTerms(offer.price,requestedQuantity,offer.salePackQuantity,offer.minimumSalePacks);if(purchaseTerms)offers.push({...offer,comparisonIdentity:offerComparison(offer),purchaseTerms});}
  if(offerId&&!offers.some(offer=>offer.id===offerId))throw new PublicStoreError('OFFER_BRANCH_MISMATCH',409);
  const summaries=(await db.query(`SELECT b.id,b.name,b.city,b.pickup_available AS "pickupAvailable",${publicLocationSql} AS "locationAvailable" FROM organization_branches b WHERE b.organization_id=$1 AND b.status='active' AND (${publicLocationSql} OR b.id=$2) AND EXISTS(SELECT 1 FROM offers f WHERE f.branch_id=b.id AND f.organization_id=b.organization_id AND ${visibleOffer}) ORDER BY b.is_primary DESC,b.name,b.id`,[row.id,branchId])).rows;
  const specialization=(await db.query(`SELECT DISTINCT f.brand,f.category FROM offers f JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=f.organization_id WHERE f.organization_id=$1 AND b.status='active' AND ${visibleOffer} ORDER BY f.brand,f.category`,[row.id])).rows;
  const branch:PublicStoreBranch={...row.branch,locationStatus:row.branch.locationAvailable?'ready':row.branch.pickupAvailable?'unconfirmed':'no_pickup'};
  // VAT-unspecified prices are kept distinct from confirmed totals; the response always preserves vatIncluded.
  offers.sort((a,b)=>Number(a.purchaseTerms.priceState==='known'&&!a.vatIncluded)-Number(b.purchaseTerms.priceState==='known'&&!b.vatIncluded)||comparePurchasePrices(a,b));
  const response:PublicStoreResponse={requestedQuantity,store:{id:row.id,name:row.name,description:row.description??'',photos:row.photos,specialization:{brands:[...new Set<string>(specialization.map(item=>item.brand))],categories:[...new Set<string>(specialization.map(item=>item.category))]}},branch,branches:summaries,offerId:offerId??null,offers};
  await db.query('COMMIT');return response;
 }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
}
