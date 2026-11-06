-- Optional media is local to this app. Existing catalog/account rows retain their values.
ALTER TABLE offers ADD COLUMN description jsonb NOT NULL DEFAULT '{}';
ALTER TABLE offers ADD COLUMN photos jsonb NOT NULL DEFAULT '[]';
ALTER TABLE organizations ADD COLUMN photos jsonb NOT NULL DEFAULT '[]';
CREATE TABLE workshop_jobs (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES organizations(id),
 branch_id text NOT NULL,
 customer_name text NOT NULL CHECK(length(customer_name) BETWEEN 1 AND 100),
 vehicle_label text NOT NULL CHECK(length(vehicle_label) BETWEEN 1 AND 160),
 service text NOT NULL CHECK(length(service) BETWEEN 1 AND 500),
 parts_query text NOT NULL DEFAULT '',
 status text NOT NULL CHECK(status IN ('scheduled','diagnosis','waiting_parts','repair','ready','completed','cancelled')),
 scheduled_at timestamptz NOT NULL,
 notes text NOT NULL DEFAULT '',
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_by text NOT NULL REFERENCES demo_users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(branch_id,organization_id) REFERENCES organization_branches(id,organization_id)
);
CREATE INDEX workshop_jobs_branch_date ON workshop_jobs(organization_id,branch_id,scheduled_at);
CREATE TABLE workshop_job_events (
 id bigserial PRIMARY KEY,
 job_id text NOT NULL REFERENCES workshop_jobs(id) ON DELETE CASCADE,
 actor_id text NOT NULL REFERENCES demo_users(id),
 status text NOT NULL,
 version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(job_id,version)
);
