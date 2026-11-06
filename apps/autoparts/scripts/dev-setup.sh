#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/bin:/opt/homebrew/opt/postgresql@18/bin:$PATH"
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" != "24" ]; then
  printf '%s\n' 'Для локального запуска нужен Node.js 24.' >&2
  exit 1
fi
if ! command -v pg_isready >/dev/null 2>&1; then
  printf '%s\n' 'PostgreSQL не найден. Установите PostgreSQL 18 через Homebrew.' >&2
  exit 1
fi
if ! pg_isready -q -h /tmp; then
  brew services start postgresql@18
  for attempt in 1 2 3 4 5; do
    if pg_isready -q -h /tmp; then break; fi
    sleep 1
  done
  pg_isready -q -h /tmp
fi
if [ ! -f .env.local ]; then cp .env.example .env.local; chmod 600 .env.local; fi
if [ ! -d node_modules ]; then npm ci; fi
NURTECH_DEMO_DATASET=marketplace-v1 npm run db:setup
printf '%s\n' 'Локальная среда готова. Запуск из apps/autoparts: npm run dev:review' 'Адрес: http://127.0.0.1:3001'
