ALTER TABLE connector_previews ADD COLUMN branch_id text;
ALTER TABLE import_runs ADD COLUMN branch_id text;
UPDATE connector_previews p SET branch_id=b.id FROM organization_branches b WHERE b.organization_id=p.organization_id AND b.is_primary;
UPDATE import_runs p SET branch_id=b.id FROM organization_branches b WHERE b.organization_id=p.organization_id AND b.is_primary;
ALTER TABLE connector_previews ADD FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id);
ALTER TABLE import_runs ADD FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id);
CREATE TRIGGER previews_default_branch BEFORE INSERT ON connector_previews FOR EACH ROW EXECUTE FUNCTION nurtech_default_branch();
CREATE TRIGGER imports_default_branch BEFORE INSERT ON import_runs FOR EACH ROW EXECUTE FUNCTION nurtech_default_branch();
