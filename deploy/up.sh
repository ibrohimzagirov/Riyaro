#!/usr/bin/env bash
# Пересборка и запуск на сервере — APP_UP адаптера выкладчика (folder-app.sh), запуск в /opt/autoparts.
# Код уже разложен из нужного коммита. Любой шаг упал — прежний контейнер app не тронут (кроме последнего шага).
set -euo pipefail
cd "$(dirname "$0")/.."
test -f .env || { echo "нет $(pwd)/.env — сначала bash deploy/init-env.sh"; exit 1; }
export REVISION=$(cat .revision 2>/dev/null || echo unknown)

docker compose build app                       # сборка под общим замком — его берёт выкладчик
docker compose up -d --wait db

# Снимок базы — только если в новом коде есть миграции, которых база ещё не видела (они прогоняются на старте app).
# Выкладчик возит main каждые 2 минуты: снимок на каждую выкладку вытеснил бы копию «до миграции» за 10 минут.
# Снимок проверяется (gzip цел, pg_dump дописал до конца), иначе выкладка останавливается. Храним 10 последних.
# Восстановить: bash deploy/restore.sh backups/<файл>.
mkdir -p backups
applied=$(docker exec autoparts-db psql -U app -d app -tAc 'select "timestamp" from migrations' 2>/dev/null || true)
pending=""
for f in server/src/migrations/*.ts; do
  ts=$(basename "$f" | cut -d- -f1)
  grep -qx "$ts" <<<"$applied" || pending="$pending $(basename "$f" .ts | cut -d- -f2-)"
done
if [ -n "$applied" ] && [ -n "$pending" ]; then
  dump="backups/premigrate-$(date +%Y%m%d-%H%M%S)-$(echo $pending | tr ' ' '+' | cut -c1-80).sql.gz"
  echo "• новые миграции:$pending — снимок базы $dump"
  docker exec autoparts-db pg_dump -U app --no-owner app | gzip > "$dump"
  gzip -t "$dump" && gunzip -c "$dump" | tail -n 5 | grep -q 'PostgreSQL database dump complete' \
    || { echo "❌ снимок $dump неполный — выкладку останавливаю, база не тронута"; rm -f "$dump"; exit 1; }
  ls -1t backups/premigrate-*.sql.gz | tail -n +11 | xargs -r rm -f
fi

docker compose up -d --no-deps app
