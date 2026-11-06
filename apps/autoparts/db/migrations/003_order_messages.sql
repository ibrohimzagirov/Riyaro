-- A conversation exists only after its first successfully stored message.
CREATE TABLE order_threads (
  id text PRIMARY KEY,
  order_id text NOT NULL UNIQUE REFERENCES trade_orders(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,order_id)
);
CREATE TABLE order_messages (
  id bigserial PRIMARY KEY,
  thread_id text NOT NULL,
  order_id text NOT NULL,
  sender_id text NOT NULL REFERENCES demo_users(id),
  sender_name text NOT NULL,
  sender_role text NOT NULL CHECK(sender_role IN ('buyer','owner','staff')),
  sender_context text NOT NULL CHECK(sender_context IN ('buyer','seller')),
  text text NOT NULL CHECK(char_length(text) BETWEEN 1 AND 4000),
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(thread_id,order_id) REFERENCES order_threads(id,order_id) ON DELETE CASCADE,
  UNIQUE(sender_id,order_id,sender_context,idempotency_key),
  UNIQUE(thread_id,id)
);
CREATE INDEX order_messages_thread_idx ON order_messages(thread_id,id DESC);
CREATE TABLE message_receipts (
  thread_id text NOT NULL REFERENCES order_threads(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES demo_users(id),
  context text NOT NULL CHECK(context IN ('buyer','seller')),
  delivered_up_to bigint,
  read_up_to bigint,
  PRIMARY KEY(thread_id,user_id,context),
  FOREIGN KEY(thread_id,delivered_up_to) REFERENCES order_messages(thread_id,id),
  FOREIGN KEY(thread_id,read_up_to) REFERENCES order_messages(thread_id,id),
  CHECK(read_up_to IS NULL OR (delivered_up_to IS NOT NULL AND read_up_to <= delivered_up_to))
);
