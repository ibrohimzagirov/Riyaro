#!/usr/bin/env bash
# Первый запуск на сервере: создаёт /opt/autoparts/.env со случайными секретами.
# Спросит только Telegram ID владельца. Существующий .env не трогает.
set -euo pipefail
cd "$(dirname "$0")/.."
[ ! -f .env ] || { echo ".env уже есть — не трогаю"; exit 0; }
read -rp "Telegram ID владельца (через запятую, если несколько): " owners
umask 077
cat > .env <<ENV
DOMAIN=autoparts.nurtech.dev
DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
OWNER_TG_IDS=${owners}
AUTH_BOT_TOKEN=
AUTH_BOT_USERNAME=
ENV
echo "Сохранено: $(pwd)/.env"
