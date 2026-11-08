#!/usr/bin/env bash
# chạy lại từng test đỏ trên mock riêng (cổng 39990, schema t45bx), tuần tự
cd "$(dirname "$0")/../../.."
export PGDATABASE=ninja_test PGOPTIONS="-c search_path=t45bx,public" MOCK_PORT=39990 T7B_MOCK_PORT=40010 T7B_ADMIN_PORT=40011
(set -a; . $HOME/.config/ninja-game/db.env; set +a; PGDATABASE=ninja_test psql -qc "drop schema if exists t45bx cascade; create schema t45bx") >/dev/null 2>&1
node server/db/migrate.js >/dev/null 2>&1
(cd server && MOCK_TEST=1 MOCK_RESET=1 node index.js > ../tools/reports/T45b/mockx.log 2>&1 &)
sleep 5
for t in "$@"; do
  timeout 280 node tools/tests/$t.js > tools/reports/T45b/rr_$t.log 2>&1; rc=$?
  echo "$t rc=$rc fails=$(grep -c '^FAIL' tools/reports/T45b/rr_$t.log)" >> tools/reports/T45b/rerun.txt
done
curl -s localhost:39990/__shutdown >/dev/null
echo ALLDONE >> tools/reports/T45b/rerun.txt
