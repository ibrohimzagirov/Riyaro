-- Local synthetic requests only: no payment, stock reservation or fulfillment claim.
CREATE TABLE carts (
  buyer_id text PRIMARY KEY REFERENCES demo_users(id),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_items (
  buyer_id text NOT NULL REFERENCES carts(buyer_id) ON DELETE CASCADE,
  offer_id text NOT NULL REFERENCES offers(id),
  snapshot jsonb NOT NULL,
  PRIMARY KEY(buyer_id,offer_id)
);
CREATE TABLE trade_orders (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES demo_users(id),
  organization_id text NOT NULL REFERENCES organizations(id),
  buyer_name text NOT NULL,
  recipient_snapshot jsonb NOT NULL,
  status text NOT NULL CHECK(status IN ('submitted','awaiting_customer','confirmed','rejected','cancelled')),
  current_version integer NOT NULL DEFAULT 1 CHECK(current_version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trade_orders_buyer_idx ON trade_orders(buyer_id,created_at DESC);
CREATE INDEX trade_orders_seller_idx ON trade_orders(organization_id,created_at DESC);
CREATE TABLE order_quotes (
  order_id text NOT NULL REFERENCES trade_orders(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK(version > 0),
  items jsonb NOT NULL,
  total_halalas bigint NOT NULL CHECK(total_halalas >= 0),
  created_by text NOT NULL REFERENCES demo_users(id),
  created_by_role text NOT NULL CHECK(created_by_role IN ('buyer','owner','staff')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(order_id,version)
);
CREATE TABLE order_events (
  id bigserial PRIMARY KEY,
  order_id text NOT NULL REFERENCES trade_orders(id) ON DELETE CASCADE,
  action text NOT NULL CHECK(action IN ('submitted','quoted','confirmed','accepted','rejected','cancelled')),
  actor_id text NOT NULL REFERENCES demo_users(id),
  actor_role text NOT NULL CHECK(actor_role IN ('buyer','owner','staff')),
  version integer NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(order_id,version) REFERENCES order_quotes(order_id,version)
);
CREATE TABLE checkout_requests (
  buyer_id text NOT NULL REFERENCES demo_users(id),
  idempotency_key text NOT NULL,
  cart_version integer NOT NULL,
  order_ids jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(buyer_id,idempotency_key)
);
