#!/usr/bin/env bash
# J492: chạy SONG SONG một danh sách test tools/tests/*.js, mỗi test MOCK_PORT + schema riêng (tránh đỏ oan do
# chung cổng/schema — LESSONS.md). Dùng: PGDATABASE=ninja_test bash tools/test_par.sh [-j 4] t279_coboss t294_coboss_keys …
HERE=${TOOLS:-$(cd "$(dirname "$0")" && pwd)}; J=4   # TOOLS=<cây khác>/tools: chạy test của cây khác (so baseline)
[ "$1" = "-j" ] && { J=$2; shift 2; }
case "${PGDATABASE:-}" in *_test) ;; *) echo "cần PGDATABASE=ninja_test" >&2; exit 2 ;; esac
TESTDB=$PGDATABASE; BASE=${BASE:-12961}; LOGD="$HERE/reports/test_par"; mkdir -p "$LOGD"
i=0; for t in "$@"; do
  ( set -a; . "$HOME/.config/ninja-game/db.env"; set +a; PGDATABASE="$TESTDB" psql -qc "create schema if not exists jp${BASE}_$i" ) || exit 1
  echo "$i $t"; i=$((i+1))
done | xargs -P "$J" -L1 sh -c '
  i=$0; t=${1%.js}; port=$(( '"$BASE"' + 300 * i ))
  MOCK_PORT=$port PGOPTIONS="-c search_path=jp'"$BASE"'_$i,public" timeout 600 nice -n 10 node "'"$HERE"'/tests/$t.js" > "'"$LOGD"'/$t.log" 2>&1
  r=$(grep -E "TỔNG|[0-9]+ (PASS|pass).*[0-9]+ (FAIL|fail)|LỖI TEST" "'"$LOGD"'/$t.log" | tail -1)
  f=$(grep -E "^ *FAIL|FAIL " "'"$LOGD"'/$t.log" | grep -v " 0 FAIL" | head -3 | cut -c1-110 | tr "\n" ";")
  echo "$t: $r | $f"'
