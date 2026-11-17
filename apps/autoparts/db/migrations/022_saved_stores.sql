CREATE TABLE saved_stores (
 user_id text NOT NULL REFERENCES demo_users(id),
 workspace_key text NOT NULL,
 branch_id text NOT NULL REFERENCES organization_branches(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,workspace_key,branch_id)
);
