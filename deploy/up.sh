#!/usr/bin/env bash
# Called only by the shared shipper under its build lock.
set -euo pipefail
cd "$(dirname "$0")/.."
test -f .env
export REVISION=$(cat .revision)
docker compose build app
docker compose up -d --wait db
mkdir -p backups
applied=$(docker exec autoparts-db psql -U app -d app -tAc 'select version from schema_migrations' 2>/dev/null || true)
pending=false
for f in apps/autoparts/db/migrations/*.sql; do
  grep -qx "$(basename "$f" .sql)" <<<"$applied" || pending=true
done
if [ -n "$applied" ] && [ "$pending" = true ]; then
  dump="backups/premigrate-$(date +%Y%m%d-%H%M%S).sql.gz"
  docker exec autoparts-db pg_dump -U app --no-owner app | gzip > "$dump"
  gzip -t "$dump"
fi
docker compose up -d --no-deps app
