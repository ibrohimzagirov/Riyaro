-- Ordinary chat does not change a selection's offer, version or decision.
CREATE TABLE selection_messages (
 id bigserial PRIMARY KEY,
 request_id text NOT NULL REFERENCES fitment_requests(id) ON DELETE CASCADE,
 sender_id text NOT NULL REFERENCES demo_users(id),
 sender_name text NOT NULL,
 sender_context text NOT NULL CHECK(sender_context IN ('buyer','seller')),
 text text NOT NULL CHECK(char_length(text) BETWEEN 1 AND 2000),
 idempotency_key text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(request_id,sender_id,idempotency_key)
);
CREATE INDEX selection_messages_thread ON selection_messages(request_id,id DESC);
