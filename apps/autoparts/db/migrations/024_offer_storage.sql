-- Internal placement is separate from the external source warehouse identifier.
-- No placement or physical stock is inferred for existing offers.
ALTER TABLE offers ADD CONSTRAINT offer_storage_identity UNIQUE(id,organization_id,branch_id);
ALTER TABLE warehouse_locations ADD CONSTRAINT location_storage_identity UNIQUE(id,warehouse_id);
CREATE TABLE offer_storage (
 offer_id text PRIMARY KEY,
 organization_id text NOT NULL,
 branch_id text NOT NULL,
 warehouse_id text,
 location_id text,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(location_id IS NULL OR warehouse_id IS NOT NULL),
 FOREIGN KEY(offer_id,organization_id,branch_id) REFERENCES offers(id,organization_id,branch_id) ON DELETE CASCADE,
 FOREIGN KEY(warehouse_id,organization_id) REFERENCES organization_warehouses(id,organization_id),
 FOREIGN KEY(branch_id,warehouse_id) REFERENCES branch_warehouse_links(branch_id,warehouse_id) ON DELETE CASCADE,
 FOREIGN KEY(location_id,warehouse_id) REFERENCES warehouse_locations(id,warehouse_id)
);
CREATE TABLE offer_storage_events (
 id bigserial PRIMARY KEY,
 offer_id text NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
 actor_id text NOT NULL REFERENCES demo_users(id),
 version integer NOT NULL,
 previous jsonb NOT NULL,
 current jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(offer_id,version)
);
