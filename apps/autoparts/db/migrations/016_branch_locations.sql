-- No legacy coordinates or confirmations are guessed.
ALTER TABLE organization_branches ADD COLUMN district text NOT NULL DEFAULT '';
ALTER TABLE organization_branches ADD COLUMN entrance_note text NOT NULL DEFAULT '';
ALTER TABLE organization_branches ADD COLUMN location_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE organization_branches ADD COLUMN location_confirmed_at timestamptz;
ALTER TABLE organization_branches ADD COLUMN location_updated_at timestamptz;
ALTER TABLE organization_branches ADD COLUMN location_updated_by text REFERENCES demo_users(id) ON DELETE SET NULL;
ALTER TABLE organization_branches ADD CONSTRAINT confirmed_branch_location_complete CHECK (
 NOT location_confirmed OR (length(trim(address))>0 AND latitude IS NOT NULL AND longitude IS NOT NULL AND NOT(latitude=0 AND longitude=0))
);
