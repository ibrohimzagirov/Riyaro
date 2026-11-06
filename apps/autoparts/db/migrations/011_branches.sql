ALTER TABLE organizations ADD COLUMN accounting_mode text CHECK(accounting_mode IN ('nurtech','external'));
ALTER TABLE organization_memberships ADD COLUMN branch_scope_configured boolean NOT NULL DEFAULT false;
ALTER TABLE organization_memberships ADD CONSTRAINT memberships_id_org_unique UNIQUE(id,organization_id);
CREATE TABLE organization_branches (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120), city text NOT NULL CHECK(char_length(city) BETWEEN 1 AND 80),
 address text NOT NULL DEFAULT '', latitude numeric(10,7), longitude numeric(10,7), work_phone text NOT NULL DEFAULT '', hours text NOT NULL DEFAULT '',
 pickup_available boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','closing','archived')),
 is_primary boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,organization_id), CHECK(latitude BETWEEN -90 AND 90), CHECK(longitude BETWEEN -180 AND 180), CHECK((latitude IS NULL)=(longitude IS NULL))
);
CREATE UNIQUE INDEX organization_primary_branch ON organization_branches(organization_id) WHERE is_primary;
CREATE TABLE organization_warehouses (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,organization_id)
);
CREATE TABLE branch_warehouse_links (
 organization_id text NOT NULL, branch_id text NOT NULL, warehouse_id text NOT NULL,
 PRIMARY KEY(branch_id,warehouse_id), FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id) ON DELETE CASCADE,
 FOREIGN KEY(warehouse_id,organization_id) REFERENCES organization_warehouses(id,organization_id) ON DELETE CASCADE
);
CREATE TABLE warehouse_locations (
 id text PRIMARY KEY, organization_id text NOT NULL, warehouse_id text NOT NULL, name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120),
 FOREIGN KEY(warehouse_id,organization_id) REFERENCES organization_warehouses(id,organization_id) ON DELETE CASCADE, UNIQUE(warehouse_id,name)
);
CREATE TABLE membership_branch_grants (
 membership_id text NOT NULL, organization_id text NOT NULL, branch_id text NOT NULL, permissions text[] NOT NULL DEFAULT '{}',
 PRIMARY KEY(membership_id,branch_id), FOREIGN KEY(membership_id,organization_id) REFERENCES organization_memberships(id,organization_id) ON DELETE CASCADE,
 FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id) ON DELETE CASCADE
);
CREATE TABLE session_branch_contexts (
 session_hash text NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE, workspace_key text NOT NULL REFERENCES organization_memberships(id) ON DELETE CASCADE,
 organization_id text NOT NULL, branch_id text, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(session_hash,workspace_key),
 FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id) ON DELETE CASCADE
);
CREATE TABLE branch_events (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, branch_id text,
 actor_id text REFERENCES demo_users(id) ON DELETE SET NULL, action text NOT NULL, snapshot jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id) ON DELETE CASCADE
);
CREATE TABLE organization_invitations (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, recipient_user_id text NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE,
 activity text NOT NULL CHECK(activity IN ('store','workshop')), permissions text[] NOT NULL, branch_ids text[] NOT NULL, token_hash text NOT NULL UNIQUE,
 invited_by text REFERENCES demo_users(id) ON DELETE SET NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days', accepted_membership_id text REFERENCES organization_memberships(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invitation_recipient_pending ON organization_invitations(recipient_user_id,status);
-- Existing organizations keep their identity and historical records. No stock is copied.
INSERT INTO organization_branches(id,organization_id,name,city,work_phone,is_primary,pickup_available)
 SELECT 'branch-'||id,id,COALESCE(name->>'en',name->>'ar',name->>'ru'),city,work_phone,true,false FROM organizations;
INSERT INTO organization_warehouses(id,organization_id,name) SELECT 'warehouse-'||id,id,'Main warehouse' FROM organizations;
INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) SELECT id,'branch-'||id,'warehouse-'||id FROM organizations;
UPDATE organization_memberships SET permissions=ARRAY(SELECT DISTINCT unnest(permissions||ARRAY['branches.read','branches.manage','stock.read','cost.read','price.edit','transfer.confirm','transfer.ship','transfer.receive','payment.record','stock.adjust'])) WHERE role='owner';
UPDATE organization_memberships SET permissions=ARRAY(SELECT DISTINCT unnest(permissions||ARRAY['branches.read','stock.read'])) WHERE role='staff';
CREATE TABLE branch_mutation_requests (
 user_id text NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE, organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 route text NOT NULL, key_hash text NOT NULL, payload_hash text NOT NULL, response jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,organization_id,route,key_hash)
);
