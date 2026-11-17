-- Reading a conversation never changes the request decision or reservation.
CREATE TABLE selection_message_reads (
 request_id text NOT NULL REFERENCES fitment_requests(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE,
 context text NOT NULL CHECK(context IN ('buyer','seller')),
 read_up_to bigint NOT NULL DEFAULT 0 CHECK(read_up_to >= 0),
 read_version integer NOT NULL DEFAULT 0 CHECK(read_version >= 0),
 PRIMARY KEY(request_id,user_id,context)
);
