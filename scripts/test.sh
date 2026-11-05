#!/usr/bin/env bash
# Быстрые тесты (~10 с): сервер (Vitest, без базы) и фронт (Vitest через ng test).
#   bash scripts/test.sh          — оба
#   bash scripts/test.sh server   — только сервер
#   bash scripts/test.sh web      — только фронт
#   bash scripts/test.sh scripts  — только скрипты (бренд, обновление из шаблона)
set -euo pipefail
cd "$(dirname "$0")/.."
what=${1:-all}
if [ "$what" = all ] || [ "$what" = server ]; then (cd server && npx tsc -p tsconfig.json --noEmit && npx vitest run); fi
if [ "$what" = all ] || [ "$what" = scripts ]; then node --test scripts/brand.test.mjs scripts/template-sync.test.mjs adapters/node/crm-link.test.mjs && (cd adapters/python && python3 -m unittest -q test_crm_link.py); fi
if [ "$what" = all ] || [ "$what" = web ]; then (cd web && npx ng test --watch=false); fi
