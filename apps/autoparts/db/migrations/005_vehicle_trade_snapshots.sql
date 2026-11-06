-- Keep previous carts removable; no vehicle is invented for pre-VIN records.
ALTER TABLE cart_items ADD COLUMN line_id text;
UPDATE cart_items SET line_id=gen_random_uuid()::text;
ALTER TABLE cart_items ALTER COLUMN line_id SET NOT NULL;
ALTER TABLE cart_items DROP CONSTRAINT cart_items_pkey;
ALTER TABLE cart_items ADD PRIMARY KEY(buyer_id,line_id);
CREATE UNIQUE INDEX cart_items_vehicle_offer_idx ON cart_items
 (buyer_id,offer_id,(snapshot->'vehicle'->>'id'),(snapshot->'vehicle'->>'version'))
 WHERE snapshot->'vehicle'->>'id' IS NOT NULL;
ALTER TABLE trade_orders ADD COLUMN vehicle_snapshot jsonb;
