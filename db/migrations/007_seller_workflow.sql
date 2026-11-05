-- Operational progress is separate from agreed commercial terms and never records payment.
CREATE TABLE seller_fulfillments (
 order_id text PRIMARY KEY REFERENCES trade_orders(id) ON DELETE CASCADE,
 status text NOT NULL CHECK(status IN ('preparing','ready','completed')),
 version integer NOT NULL CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE seller_fulfillment_events (
 id bigserial PRIMARY KEY,
 order_id text NOT NULL REFERENCES trade_orders(id) ON DELETE CASCADE,
 version integer NOT NULL CHECK(version>0),
 status text NOT NULL CHECK(status IN ('preparing','ready','completed')),
 actor_id text NOT NULL REFERENCES demo_users(id),
 actor_name text NOT NULL,
 message text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,version)
);
CREATE TABLE order_issues (
 id text PRIMARY KEY,
 order_id text NOT NULL REFERENCES trade_orders(id) ON DELETE CASCADE,
 buyer_id text NOT NULL REFERENCES demo_users(id),
 organization_id text NOT NULL REFERENCES organizations(id),
 reason text NOT NULL CHECK(reason IN ('wrong_part','damage','cancellation','return_request','other')),
 items jsonb NOT NULL,
 quote_version integer NOT NULL CHECK(quote_version>0),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','waiting_customer','resolved','rejected')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 idempotency_key text NOT NULL,
 payload_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(buyer_id,order_id,idempotency_key)
);
CREATE TABLE order_issue_events (
 id bigserial PRIMARY KEY,
 issue_id text NOT NULL REFERENCES order_issues(id) ON DELETE CASCADE,
 version integer NOT NULL CHECK(version>0),
 status text NOT NULL CHECK(status IN ('open','waiting_customer','resolved','rejected')),
 actor_id text NOT NULL REFERENCES demo_users(id),
 actor_name text NOT NULL,
 context text NOT NULL CHECK(context IN ('buyer','seller')),
 message text NOT NULL CHECK(char_length(message) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(issue_id,version)
);
CREATE INDEX order_issues_org_idx ON order_issues(organization_id,updated_at DESC);
CREATE INDEX order_issues_buyer_idx ON order_issues(buyer_id,updated_at DESC);
