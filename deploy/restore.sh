#!/usr/bin/env bash
# Восстановить базу из снимка deploy/up.sh (backups/premigrate-*.sql.gz). Запуск на сервере в /opt/autoparts:
#   bash deploy/restore.sh backups/premigrate-20261104-120000-AuditEvents.sql.gz
# Останавливает app, пересоздаёт базу из снимка, поднимает app. Перед этим снимает текущую базу в backups/before-restore-*.
# Код откатите отдельно (выкладчик: прежняя версия), иначе миграции на старте app снова применятся к восстановленной базе.
set -euo pipefail
cd "$(dirname "$0")/.."
file=${1:?укажите файл снимка: bash deploy/restore.sh backups/<файл>.sql.gz}
gzip -t "$file"
read -rp "База autoparts будет заменена снимком $file. Напишите «да» для продолжения: " ok
[ "$ok" = "да" ] || { echo "отменено"; exit 1; }
docker exec autoparts-db pg_dump -U app --no-owner app | gzip > "backups/before-restore-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose stop app
docker exec autoparts-db psql -U app -d postgres -c 'DROP DATABASE IF EXISTS app WITH (FORCE)' -c 'CREATE DATABASE app'
gunzip -c "$file" | docker exec -i autoparts-db psql -U app -d app -v ON_ERROR_STOP=1 -q
docker compose up -d --no-deps app
echo "✓ база восстановлена из $file; текущая сохранена в backups/before-restore-*"
