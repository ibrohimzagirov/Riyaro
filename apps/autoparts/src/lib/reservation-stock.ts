/** Stock source stays intact. Expired/cancelled local holds stop counting without a worker. */
export const availableStockSql=`CASE WHEN f.quantity IS NULL THEN NULL ELSE greatest(0,f.quantity-coalesce((SELECT sum(hold.sale_packs) FROM selection_reservations hold WHERE hold.offer_id=f.id AND hold.cancelled_at IS NULL AND hold.expires_at>statement_timestamp()),0))::integer END`;
export const availableStockStatusSql=`CASE WHEN f.stock_status='in_stock' AND (${availableStockSql})=0 THEN 'out_of_stock' ELSE f.stock_status END`;
/** Saudi Arabia local midnight ending the current day (UTC+03, no DST). */
export function reservationDayEnd(now:Date):Date {const local=new Date(now.getTime()+3*3600000);return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+1)-3*3600000);}
