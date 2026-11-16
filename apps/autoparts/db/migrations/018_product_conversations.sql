-- Product questions are conversations, never orders, reservations or payments.
CREATE TABLE product_conversations (
 id text PRIMARY KEY,
 buyer_id text NOT NULL REFERENCES demo_users(id),
 buyer_name text NOT NULL,
 organization_id text NOT NULL REFERENCES organizations(id),
 branch_id text NOT NULL REFERENCES organization_branches(id),
 offer_id text NOT NULL REFERENCES offers(id),
 context_hash text NOT NULL,
 snapshot jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(buyer_id,context_hash)
);
CREATE TABLE product_messages (
 id bigserial PRIMARY KEY,
 conversation_id text NOT NULL REFERENCES product_conversations(id),
 sender_id text NOT NULL REFERENCES demo_users(id),
 sender_name text NOT NULL,
 sender_context text NOT NULL CHECK(sender_context IN ('buyer','seller')),
 text text NOT NULL CHECK(char_length(text) BETWEEN 1 AND 4000),
 idempotency_key text NOT NULL,
 payload_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(sender_id,idempotency_key),
 UNIQUE(conversation_id,id)
);
CREATE INDEX product_messages_thread ON product_messages(conversation_id,id DESC);
CREATE INDEX product_conversations_seller ON product_conversations(organization_id,branch_id);
CREATE TABLE product_message_reads (
 conversation_id text NOT NULL REFERENCES product_conversations(id),
 user_id text NOT NULL REFERENCES demo_users(id),
 context text NOT NULL CHECK(context IN ('buyer','seller')),
 read_up_to bigint NOT NULL,
 PRIMARY KEY(conversation_id,user_id,context),
 FOREIGN KEY(conversation_id,read_up_to) REFERENCES product_messages(conversation_id,id)
);
