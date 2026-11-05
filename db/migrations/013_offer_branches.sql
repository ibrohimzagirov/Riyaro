-- Prior local databases may have seeded organizations after migration 011 completed.
INSERT INTO organization_branches(id,organization_id,name,city,work_phone,is_primary,pickup_available)
 SELECT 'branch-'||id,id,COALESCE(name->>'en',name->>'ar',name->>'ru'),city,work_phone,true,false FROM organizations o
 WHERE NOT EXISTS(SELECT 1 FROM organization_branches b WHERE b.organization_id=o.id AND b.is_primary);
INSERT INTO organization_warehouses(id,organization_id,name) SELECT 'warehouse-'||id,id,'Main warehouse' FROM organizations ON CONFLICT DO NOTHING;
INSERT INTO branch_warehouse_links(organization_id,branch_id,warehouse_id) SELECT o.id,b.id,'warehouse-'||o.id FROM organizations o JOIN organization_branches b ON b.organization_id=o.id AND b.is_primary ON CONFLICT DO NOTHING;
-- Location identity is separate from source warehouse identity. Historical snapshots stay untouched.
ALTER TABLE offers ADD COLUMN branch_id text;
ALTER TABLE trade_orders ADD COLUMN branch_id text;
ALTER TABLE fitment_requests ADD COLUMN branch_id text;
UPDATE offers SET branch_id='branch-'||organization_id;
UPDATE trade_orders SET branch_id='branch-'||organization_id;
UPDATE fitment_requests SET branch_id='branch-'||organization_id;
ALTER TABLE offers ADD FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id);
ALTER TABLE trade_orders ADD FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id);
ALTER TABLE fitment_requests ADD FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id);
CREATE INDEX trade_orders_branch_history ON trade_orders(organization_id,branch_id,created_at DESC,id DESC);
CREATE INDEX fitment_requests_branch_history ON fitment_requests(organization_id,branch_id,created_at DESC,id DESC);
CREATE OR REPLACE FUNCTION nurtech_default_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.branch_id IS NULL THEN SELECT id INTO NEW.branch_id FROM organization_branches WHERE organization_id=NEW.organization_id AND is_primary; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER offers_default_branch BEFORE INSERT ON offers FOR EACH ROW EXECUTE FUNCTION nurtech_default_branch();
CREATE TRIGGER orders_default_branch BEFORE INSERT ON trade_orders FOR EACH ROW EXECUTE FUNCTION nurtech_default_branch();
CREATE TRIGGER fitment_default_branch BEFORE INSERT ON fitment_requests FOR EACH ROW EXECUTE FUNCTION nurtech_default_branch();
