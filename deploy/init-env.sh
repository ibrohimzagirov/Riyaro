#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[ ! -f .env ] || { echo '.env exists; preserved'; exit 0; }
umask 077
cat > .env <<ENV
DOMAIN=autoparts.nurtech.dev
DB_PASSWORD=$(openssl rand -hex 24)
PREVIEW_USER=reviewer
PREVIEW_PASSWORD=$(openssl rand -hex 24)
ENV
echo 'Private demo secrets created; not printed.'
