#!/usr/bin/env bash
# J462 — MỘT LỆNH kiểm toàn bộ Đấu Hạng trước mỗi lần sửa / mở rộng / phát / sau bảo trì.
#   bash tools/tests/t462_all.sh            # nhanh (~6–8 phút): unit + luồng thật + fuzz 3 hạt + tải + tốc độ 1000 người
#   bash tools/tests/t462_all.sh --full     # kỹ (~15 phút): fuzz 5 hạt × 60 vòng, tốc độ 3000 người
#   bash tools/tests/t462_all.sh --only fuzz,unit
# Chạy TUẦN TỰ (các test dùng chung DB ninja_test — không chạy song song). Log từng bộ: tools/reports/t462/<giờ>/<bộ>.txt
# Thoát 0 = tất cả xanh. Đỏ ⇒ đọc dòng FAIL trong file log của bộ đó (in sẵn bên dưới).
# Kiểm GIAO DIỆN (web, bấm thật): node tools/click/scenarios/j462_ranked_web.js --slot 7 (cần env.sh up 7).
set -uo pipefail
cd "$(dirname "$0")/../.."
FULL=0; ONLY=""
while [ $# -gt 0 ]; do case "$1" in --full) FULL=1 ;; --only) ONLY="$2"; shift ;; *) echo "tham số lạ: $1"; exit 2 ;; esac; shift; done
OUT="tools/reports/t462/$(date +%m%d_%H%M%S)"; mkdir -p "$OUT"
want() { [ -z "$ONLY" ] || [[ ",$ONLY," == *",$1,"* || ",$ONLY," == *",${1%%[0-9]*},"* ]]; }
FAILN=0; SUM=()
run() {   # run <tên> <lệnh...>
  local name="$1"; shift; want "$name" || return 0
  local t0=$SECONDS; "$@" > "$OUT/$name.txt" 2>&1; local rc=$?
  local tot; tot=$(grep -E "TỔNG|PASS .*FAIL" "$OUT/$name.txt" | tail -1)
  if [ $rc -ne 0 ] || grep -qE "^FAIL|[1-9][0-9]* FAIL" "$OUT/$name.txt"; then
    FAILN=$((FAILN + 1)); SUM+=("✗ $name ($((SECONDS - t0))s) $tot"); grep -E "^FAIL|Error|ngoại lệ" "$OUT/$name.txt" | head -8 | sed 's/^/    /'
  else SUM+=("✓ $name ($((SECONDS - t0))s) $tot"); fi
  echo "${SUM[-1]}"
}
run unit node tools/tests/t462_ranked_unit.js
run flow node tools/tests/t462_ranked.js
if [ $FULL = 1 ]; then SEEDS="11 23 37 41 53"; R=60; PN=3000; else SEEDS="11 23 37"; R=30; PN=1000; fi
for sd in $SEEDS; do run "fuzz$sd" env FUZZ_SEED=$sd FUZZ_ROUNDS=$R node tools/tests/t462_fuzz.js; done
run load node tools/tests/t462_ranked_load.js
run perf node tools/tests/t462_perf.js --n $PN
echo "──────── $OUT"; printf '%s\n' "${SUM[@]}"
[ $FAILN = 0 ] && echo "TẤT CẢ XANH" || echo "$FAILN BỘ ĐỎ"
exit $FAILN
