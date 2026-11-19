import {productRecordSql} from './product-record';
import type {PoolClient} from 'pg';
import {availableStockSql,availableStockStatusSql} from './reservation-stock';
import {publicBranchSql} from './public-branch';
/** Caller must authorize the conversation/order before reading the bound offer. */
export async function readConversationProduct(db:PoolClient,offerId:string,organizationId:string,branchId:string|null){
 const offer=(await db.query(`SELECT f.id AS "offerId",f.name,f.part_number AS "partNumber",f.brand,f.price::text,f.currency,f.vat_included AS "vatIncluded",
    ${availableStockStatusSql} AS "stockStatus",${availableStockSql} AS "availableQuantity",f.sale_pack_quantity AS "salePackQuantity",f.checked_at AS "checkedAt",f.photos,${productRecordSql},o.name AS "storeName",${publicBranchSql} AS branch
    FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=o.id
    WHERE f.id=$1 AND f.organization_id=$2 AND f.branch_id=$3 AND f.published AND o.public_listing AND NOT o.restricted AND o.review_status='active' AND b.status='active'`,[offerId,organizationId,branchId])).rows[0];
 return offer?{...offer,checkedAt:new Date(offer.checkedAt).toISOString()}:null;
}
