-- The same explicit add action can safely be retried after a lost response.
CREATE TABLE cart_add_requests (
  buyer_id text NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  payload_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (buyer_id,idempotency_key)
);
CREATE INDEX trade_orders_buyer_history_idx ON trade_orders(buyer_id,created_at DESC,id DESC);
CREATE INDEX trade_orders_seller_history_idx ON trade_orders(organization_id,created_at DESC,id DESC);
CREATE INDEX fitment_requests_buyer_history_idx ON fitment_requests(buyer_id,created_at DESC,id DESC);
CREATE INDEX fitment_requests_seller_history_idx ON fitment_requests(organization_id,created_at DESC,id DESC);
