-- Private VINs remain in owner records and explicit recipient snapshots only.
CREATE TABLE vehicles (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES demo_users(id),
  vin_original text NOT NULL,
  vin_normalized text NOT NULL CHECK(vin_normalized ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  nickname text NOT NULL CHECK(char_length(nickname) BETWEEN 1 AND 80),
  details jsonb NOT NULL,
  resolution jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,owner_id)
);
CREATE UNIQUE INDEX vehicles_owner_vin_active_idx ON vehicles(owner_id,vin_normalized) WHERE deleted_at IS NULL;
CREATE TABLE vehicle_contexts (
  owner_id text PRIMARY KEY REFERENCES demo_users(id),
  vehicle_id text,
  city text CHECK(city IN ('Riyadh','Jeddah','Dammam')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(vehicle_id,owner_id) REFERENCES vehicles(id,owner_id)
);
CREATE TABLE fitment_requests (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES demo_users(id),
  buyer_name text NOT NULL,
  organization_id text NOT NULL REFERENCES organizations(id),
  recipient_snapshot jsonb NOT NULL,
  vehicle_id text NOT NULL REFERENCES vehicles(id),
  vehicle_version integer NOT NULL CHECK(vehicle_version > 0),
  vehicle_snapshot jsonb NOT NULL,
  city text NOT NULL CHECK(city IN ('Riyadh','Jeddah','Dammam')),
  offer_id text REFERENCES offers(id),
  query text,
  category text,
  message text,
  status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','confirmed','need_info','unavailable')),
  version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  idempotency_key text NOT NULL,
  payload_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(buyer_id,idempotency_key)
);
CREATE INDEX fitment_requests_buyer_idx ON fitment_requests(buyer_id,created_at DESC);
CREATE INDEX fitment_requests_org_idx ON fitment_requests(organization_id,created_at DESC);
CREATE INDEX fitment_requests_vehicle_idx ON fitment_requests(buyer_id,vehicle_id,vehicle_version);
CREATE TABLE fitment_request_events (
  id bigserial PRIMARY KEY,
  request_id text NOT NULL REFERENCES fitment_requests(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK(version > 0),
  decision text NOT NULL CHECK(decision IN ('submitted','confirmed','need_info','unavailable')),
  actor_id text NOT NULL REFERENCES demo_users(id),
  actor_name text NOT NULL,
  actor_role text NOT NULL CHECK(actor_role IN ('buyer','owner','staff')),
  message text,
  offer_binding jsonb,
  evidence jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(request_id,version)
);
