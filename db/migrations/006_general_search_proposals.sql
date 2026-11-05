-- Explicit general-mode records never borrow a vehicle from the buyer garage.
ALTER TABLE trade_orders ADD COLUMN context_mode text NOT NULL DEFAULT 'legacy' CHECK(context_mode IN ('general','vehicle','legacy'));
UPDATE trade_orders SET context_mode='vehicle' WHERE vehicle_snapshot IS NOT NULL;
CREATE UNIQUE INDEX cart_items_general_offer_idx ON cart_items(buyer_id,offer_id) WHERE snapshot->>'contextMode'='general';
ALTER TABLE fitment_requests ALTER COLUMN vehicle_id DROP NOT NULL;
ALTER TABLE fitment_requests ALTER COLUMN vehicle_version DROP NOT NULL;
ALTER TABLE fitment_requests ALTER COLUMN vehicle_snapshot DROP NOT NULL;
ALTER TABLE fitment_requests ADD CONSTRAINT fitment_vehicle_context_check CHECK((vehicle_id IS NULL AND vehicle_version IS NULL AND vehicle_snapshot IS NULL) OR (vehicle_id IS NOT NULL AND vehicle_version IS NOT NULL AND vehicle_snapshot IS NOT NULL));
ALTER TABLE fitment_requests ADD COLUMN linked_order_id text UNIQUE REFERENCES trade_orders(id) ON DELETE SET NULL;
ALTER TABLE trade_orders ADD COLUMN source_request_id text REFERENCES fitment_requests(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX trade_orders_source_request_idx ON trade_orders(source_request_id) WHERE source_request_id IS NOT NULL;
ALTER TABLE fitment_request_events ADD COLUMN valid_until timestamptz;
CREATE TABLE fitment_acceptances (
 request_id text PRIMARY KEY REFERENCES fitment_requests(id) ON DELETE CASCADE,
 buyer_id text NOT NULL REFERENCES demo_users(id),
 idempotency_key text NOT NULL,
 payload_hash text NOT NULL,
 order_id text NOT NULL REFERENCES trade_orders(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(buyer_id,idempotency_key)
);
