CREATE TABLE selection_reservations (
 request_id text PRIMARY KEY REFERENCES fitment_requests(id) ON DELETE CASCADE,
 request_version integer NOT NULL,
 offer_id text NOT NULL REFERENCES offers(id),
 sale_packs integer NOT NULL CHECK(sale_packs BETWEEN 1 AND 999),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 999),
 actor_id text NOT NULL REFERENCES demo_users(id),
 idempotency_key text NOT NULL,
 expires_at timestamptz NOT NULL,
 cancelled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX selection_reservations_offer_active ON selection_reservations(offer_id,expires_at) WHERE cancelled_at IS NULL;
