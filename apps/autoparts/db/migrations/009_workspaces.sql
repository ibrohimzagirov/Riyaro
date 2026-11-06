-- Keep historical users and orders; a session now selects an authorized workspace.
ALTER TABLE demo_users ADD COLUMN initial_path text CHECK (initial_path IN ('vehicle_owner','store','workshop'));
ALTER TABLE demo_users ADD COLUMN login_contact text;
ALTER TABLE demo_users ADD COLUMN contact_verified boolean NOT NULL DEFAULT false CHECK (contact_verified=false);
CREATE UNIQUE INDEX account_login_contact_unique ON demo_users(login_contact) WHERE login_contact IS NOT NULL;
ALTER TABLE organizations ADD COLUMN public_listing boolean NOT NULL DEFAULT false;
ALTER TABLE organizations ADD COLUMN activities text[] NOT NULL DEFAULT ARRAY['store']::text[] CHECK (activities <@ ARRAY['store','workshop']::text[] AND cardinality(activities)>0);
ALTER TABLE organizations ADD COLUMN review_status text NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft','in_review','active','changes_requested','suspended'));
ALTER TABLE organizations ADD COLUMN work_phone text NOT NULL DEFAULT '';
ALTER TABLE organizations ADD COLUMN description text NOT NULL DEFAULT '';
ALTER TABLE organizations ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version>0);
ALTER TABLE organizations ADD COLUMN created_by text REFERENCES demo_users(id);
ALTER TABLE organizations ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE organization_memberships (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES demo_users(id) ON DELETE CASCADE,
  organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  activity text NOT NULL CHECK (activity IN ('store','workshop')),
  role text NOT NULL CHECK (role IN ('owner','staff')),
  permissions text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version>0),
  legacy_bound boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,organization_id,activity)
);
ALTER TABLE sessions ADD COLUMN workspace_key text NOT NULL DEFAULT 'personal';
-- Sessions already open before migration follow the old store or operator entry path.
UPDATE sessions s SET workspace_key=CASE u.role WHEN 'operator' THEN 'operator' WHEN 'owner' THEN 'membership-demo-owner' WHEN 'staff' THEN 'membership-demo-staff' ELSE 'personal' END FROM demo_users u WHERE u.id=s.user_id AND u.id IN ('demo-owner','demo-staff','demo-operator');
CREATE TABLE organization_events (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations(id),
  actor_id text NOT NULL REFERENCES demo_users(id),
  actor_name text NOT NULL,
  action text NOT NULL,
  from_status text,
  to_status text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE onboarding_requests (
  scope text NOT NULL,
  key_hash text NOT NULL,
  payload_hash text NOT NULL,
  user_id text NOT NULL REFERENCES demo_users(id),
  workspace_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(scope,key_hash)
);
CREATE TABLE local_registration_limits (
  bucket timestamptz PRIMARY KEY,
  count integer NOT NULL CHECK(count>0)
);

-- Existing synthetic stores alone remain discoverable. New drafts never inherit this flag.
UPDATE organizations SET public_listing=true,review_status='active' WHERE id IN ('demo-riyadh','demo-jeddah','demo-dammam');
