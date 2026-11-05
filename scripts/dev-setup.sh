#!/usr/bin/env bash
# Подготовка проекта к работе на своём компьютере — для нейронки человека, который не программирует.
#   bash scripts/dev-setup.sh          — проверить, чего не хватает, и настроить проект
# Ничего не удаляет и ничего не отправляет наружу. Повторный запуск безопасен.
# Чего-то нет — пишет, как поставить (macOS — через Homebrew), и останавливается с кодом 1.
set -uo pipefail
cd "$(dirname "$0")/.."
miss=()
need() { command -v "$1" >/dev/null 2>&1 || miss+=("$1|$2"); }
need git  "brew install git (на macOS git есть в Xcode Command Line Tools: xcode-select --install)"
need node "brew install node@24 && brew link --overwrite node@24"
need npm  "ставится вместе с node"
need psql "brew install postgresql@17 && brew services start postgresql@17 (или приложение Postgres.app)"
need gh   "brew install gh, затем gh auth login --web"
if command -v node >/dev/null 2>&1; then
  v=$(node -p 'process.versions.node.split(".").map(Number)' | tr -d '[] ' | cut -d, -f1)
  [ "${v:-0}" -ge 24 ] || miss+=("node 24|сейчас $(node -v): brew install node@24 && brew link --overwrite node@24")
fi
if [ ${#miss[@]} -gt 0 ]; then
  echo "Не хватает программ. Поставьте их и запустите скрипт снова:"
  [ "$(uname)" = Darwin ] && ! command -v brew >/dev/null 2>&1 && \
    echo "  • Homebrew: /bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\" (спросит пароль от Mac)"
  for m in "${miss[@]}"; do echo "  • ${m%%|*}: ${m#*|}"; done
  exit 1
fi
echo "✓ git, node $(node -v), psql, gh на месте"
gh auth status >/dev/null 2>&1 && echo "✓ вход в GitHub есть" || echo "• в GitHub не вошли: gh auth login --web (нужно для отправки работы)"

db=$(grep -E '^DATABASE_URL=' server/.env.example | sed -E 's#.*/##')
[ -f server/.env ] || { cp server/.env.example server/.env; echo "✓ server/.env создан из примера (локальные настройки, вход разработчика включён)"; }
if psql -lqt 2>/dev/null | cut -d'|' -f1 | grep -qw "$db"; then echo "✓ база $db есть"
elif createdb "$db" 2>/dev/null; then echo "✓ база $db создана"
else echo "✗ не получилось создать базу $db: запущен ли PostgreSQL? (brew services start postgresql@17)"; exit 1; fi

(cd server && npm ci --no-audit --no-fund >/dev/null && npm run build >/dev/null) && echo "✓ сервер собран" || { echo "✗ сервер не собрался — смотрите (cd server && npm ci && npm run build)"; exit 1; }
(cd web && npm ci --no-audit --no-fund >/dev/null) && echo "✓ зависимости сайта поставлены" || { echo "✗ зависимости сайта не поставились — (cd web && npm ci)"; exit 1; }
port=$(grep -E '^PORT=' server/.env.example | cut -d= -f2)
cat <<NEXT

Готово. Запуск (два процесса, оставить работать):
  (cd server && npm start)      # API на http://localhost:${port}, миграции базы — сами
  (cd web && npm start)         # сайт на http://localhost:4200
Вход на сайте — кнопка «Войти как разработчик». Тесты: bash scripts/test.sh
NEXT
