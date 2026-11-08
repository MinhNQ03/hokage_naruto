#!/usr/bin/env bash
# One-time Postgres setup for the game backend. Run from the project root:
#   sudo bash work/server/db/bootstrap.sh
# Creates role "ninja", databases "ninja" (main) and "ninja_test" (regress), and writes
# ~/.config/ninja-game/db.env (outside the repo, shared by every worktree) with a random password. Safe to re-run: keeps an existing .env.
set -euo pipefail
owner=${SUDO_USER:-$(id -un)}
home=$(getent passwd "$owner" | cut -d: -f6)
mkdir -p "$home/.config/ninja-game"; chown "$owner" "$home/.config/ninja-game"
envf="$home/.config/ninja-game/db.env"
if [ -f "$envf" ]; then pass=$(sed -n 's/^PGPASSWORD=//p' "$envf"); else pass=$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24); fi
sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='ninja') THEN CREATE ROLE ninja LOGIN PASSWORD '$pass';
  ELSE ALTER ROLE ninja LOGIN PASSWORD '$pass'; END IF;
END\$\$;
SQL
for db in ninja ninja_test; do
  sudo -u postgres psql -Atqc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1 || sudo -u postgres createdb -O ninja "$db"
  sudo -u postgres psql -q -d "$db" -c "CREATE EXTENSION IF NOT EXISTS citext"
done
printf 'PGHOST=127.0.0.1\nPGPORT=5432\nPGDATABASE=ninja\nPGUSER=ninja\nPGPASSWORD=%s\n' "$pass" > "$envf"
chown "$owner" "$envf"; chmod 600 "$envf"
PGPASSWORD="$pass" psql -h 127.0.0.1 -U ninja -d ninja -Atc "select 'ok: connected as '||current_user||' to '||current_database()"
