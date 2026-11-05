CREATE TABLE IF NOT EXISTS organizations (
  id text PRIMARY KEY,
  name jsonb NOT NULL,
  city text NOT NULL,
  restricted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS demo_users (
  id text PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('buyer','owner','staff','operator')),
  organization_id text REFERENCES organizations(id),
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES demo_users(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS store_drafts (
  id text PRIMARY KEY,
  organization_id text NOT NULL UNIQUE REFERENCES organizations(id),
  name text NOT NULL,
  city text NOT NULL,
  public_phone text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS connectors (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations(id),
  type text NOT NULL DEFAULT 'synthetic' CHECK (type = 'synthetic'),
  publication_enabled boolean NOT NULL DEFAULT false CHECK (publication_enabled = false),
  last_import_at timestamptz,
  UNIQUE (id, organization_id)
);
CREATE TABLE IF NOT EXISTS offers (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations(id),
  connector_id text REFERENCES connectors(id),
  warehouse_id text NOT NULL,
  external_offer_id text NOT NULL,
  part_number text NOT NULL,
  brand text NOT NULL,
  name jsonb NOT NULL,
  category text NOT NULL,
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  currency text NOT NULL DEFAULT 'SAR' CHECK (currency = 'SAR'),
  vat_included boolean NOT NULL,
  quantity integer CHECK (quantity >= 0),
  stock_status text NOT NULL CHECK (stock_status IN ('in_stock','out_of_stock','unknown','preorder')),
  source_revision integer NOT NULL DEFAULT 1,
  source_updated_at timestamptz NOT NULL,
  checked_at timestamptz NOT NULL,
  is_fixture boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT false,
  UNIQUE (connector_id, warehouse_id, external_offer_id),
  FOREIGN KEY (connector_id, organization_id) REFERENCES connectors(id, organization_id),
  CHECK ((stock_status = 'in_stock' AND quantity IS NOT NULL AND quantity > 0) OR (stock_status = 'out_of_stock' AND quantity IS NOT NULL AND quantity = 0) OR (stock_status = 'unknown' AND quantity IS NULL) OR (stock_status = 'preorder' AND (quantity IS NULL OR quantity = 0)))
);
CREATE TABLE IF NOT EXISTS connector_previews (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations(id),
  connector_id text NOT NULL,
  created_by text NOT NULL REFERENCES demo_users(id),
  records jsonb NOT NULL,
  errors jsonb NOT NULL,
  valid boolean NOT NULL,
  total integer NOT NULL,
  accepted integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 hour',
  applied_at timestamptz,
  FOREIGN KEY (connector_id, organization_id) REFERENCES connectors(id, organization_id)
);
CREATE TABLE IF NOT EXISTS import_runs (
  id text PRIMARY KEY,
  preview_id text NOT NULL UNIQUE REFERENCES connector_previews(id),
  organization_id text NOT NULL REFERENCES organizations(id),
  connector_id text NOT NULL REFERENCES connectors(id),
  received integer NOT NULL,
  changed integer NOT NULL,
  skipped integer NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (connector_id, organization_id) REFERENCES connectors(id, organization_id)
);
CREATE TABLE IF NOT EXISTS connector_events (
  connector_id text NOT NULL REFERENCES connectors(id),
  event_id text NOT NULL,
  payload_hash text NOT NULL,
  record jsonb NOT NULL,
  disposition text NOT NULL CHECK (disposition IN ('applied','stale')),
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (connector_id, event_id)
);
CREATE TABLE IF NOT EXISTS audit_events (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES demo_users(id),
  organization_id text REFERENCES organizations(id),
  action text NOT NULL,
  entity_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
