-- Private workshop records. Historical commercial documents are never deleted or reassigned.
CREATE TABLE workshop_records (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id),
 branch_id text NOT NULL REFERENCES organization_branches(id),
 kind text NOT NULL CHECK(kind IN ('customer','vehicle','visit','service','need','file')),
 data jsonb NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 archived boolean NOT NULL DEFAULT false, created_by text NOT NULL REFERENCES demo_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workshop_records_scope ON workshop_records(organization_id,kind,branch_id,created_at,id);
CREATE TABLE workshop_events (
 id bigserial PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id),
 record_id text NOT NULL REFERENCES workshop_records(id), actor_id text NOT NULL REFERENCES demo_users(id),
 actor_name text NOT NULL, action text NOT NULL, reason text, previous jsonb, current jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE workshop_commands (
 organization_id text NOT NULL REFERENCES organizations(id), key text NOT NULL,
 payload_hash text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,key)
);
ALTER TABLE trade_orders ADD COLUMN buyer_organization_id text REFERENCES organizations(id);
ALTER TABLE trade_orders ADD COLUMN buyer_branch_id text REFERENCES organization_branches(id);
ALTER TABLE trade_orders ADD COLUMN workshop_context jsonb;
CREATE INDEX trade_orders_workshop ON trade_orders(buyer_organization_id,buyer_branch_id,created_at,id);
CREATE TABLE workshop_order_events (
 id bigserial PRIMARY KEY, order_id text NOT NULL REFERENCES trade_orders(id),
 actor_id text NOT NULL REFERENCES demo_users(id), actor_name text NOT NULL,
 action text NOT NULL, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE workshop_partnerships (
 id text PRIMARY KEY, store_id text NOT NULL REFERENCES organizations(id), workshop_id text NOT NULL REFERENCES organizations(id),
 version integer NOT NULL DEFAULT 1, status text NOT NULL CHECK(status IN ('proposed','accepted','suspended','ended','declined')),
 terms jsonb NOT NULL, created_by text NOT NULL REFERENCES demo_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(store_id,workshop_id)
);
CREATE TABLE workshop_partnership_events (
 id bigserial PRIMARY KEY, partnership_id text NOT NULL REFERENCES workshop_partnerships(id),
 actor_id text NOT NULL REFERENCES demo_users(id), actor_name text NOT NULL, action text NOT NULL,
 version integer NOT NULL, terms jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
UPDATE organization_memberships SET permissions=ARRAY(SELECT DISTINCT unnest(permissions ||
 CASE WHEN activity='workshop' THEN ARRAY['workshop.crm','workshop.work','workshop.purchase','workshop.partnership','workshop.finance']
 ELSE ARRAY['partnership.manage','partnership.finance'] END)) WHERE role='owner';
ALTER TABLE trade_orders ADD COLUMN reward_snapshot jsonb;
CREATE TABLE workshop_finance_events (
 id bigserial PRIMARY KEY, partnership_id text NOT NULL REFERENCES workshop_partnerships(id),
 actor_id text NOT NULL REFERENCES demo_users(id), actor_name text NOT NULL,
 action text NOT NULL, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
