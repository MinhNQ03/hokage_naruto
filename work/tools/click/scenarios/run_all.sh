#!/usr/bin/env bash
# Chạy CẢ 4 kịch bản mẫu của bộ click kit, tuần tự, mỗi cái in PASS/FAIL + thời gian.
# Log + ảnh để trong clone (work/tools/reports/<T>/), KHÔNG để /tmp.
#
#   bash work/tools/click/scenarios/run_all.sh [slot] [thư-mục-ra]
#   bash work/tools/click/scenarios/run_all.sh 1 work/tools/reports/T12v
#   CLICK_SLOT=62 bash work/tools/click/scenarios/run_all.sh   # job song song: chỉ slot 62
#
# Mỗi kịch bản tự dựng tài khoản mới bằng fixture.js (--fresh) nên chạy lại được nhiều lần liên tiếp.
set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(cd "$DIR/../../.." && pwd)"          # work/
REPO="$(cd "$WORK/.." && pwd)"              # gốc clone
SLOT="${1:-${CLICK_SLOT:-1}}"
# KHOÁ SLOT (J93): có CLICK_SLOT thì chỉ chạy đúng slot đó, slot khác = từ chối (mã thoát 2).
if [ -n "${CLICK_SLOT:-}" ] && [ "$SLOT" != "$CLICK_SLOT" ]; then
  echo "TỪ CHỐI: CLICK_SLOT=$CLICK_SLOT — bộ click kit CHỈ dùng slot $CLICK_SLOT (thấy $SLOT)." >&2
  exit 2
fi
OUT="$(cd "$REPO" && mkdir -p "${2:-work/tools/reports/T12v}" && cd "${2:-work/tools/reports/T12v}" && pwd)"
mkdir -p "$OUT/shots"
export PGDATABASE="${PGDATABASE:-ninja_test}"

case "$PGDATABASE" in *_test) ;; *) echo "chỉ dùng DB *_test (PGDATABASE=$PGDATABASE)" >&2; exit 2 ;; esac

total0=$(date +%s%N)
sum_pass=0
sum_fail=0
bad=0
for name in bp_no_undefined arena_flow shop_refresh_locked mine_harvest hire_camp; do   # hire_camp = T33/#180
  t0=$(date +%s%N)
  ( cd "$REPO" && node "$DIR/$name.js" --slot "$SLOT" --fresh --shots "$OUT/shots" ) > "$OUT/$name.log" 2>&1
  rc=$?
  t1=$(date +%s%N)
  secs=$(( (t1 - t0) / 1000000 ))
  last="$(grep -E '^(PASS|FAIL)  kịch bản' "$OUT/$name.log" | tail -1)"
  [ -n "$last" ] || last="(không có dòng tổng kết — xem $OUT/$name.log)"
  p=$(printf '%s' "$last" | sed -nE 's/.*: ([0-9]+) kiểm tra đạt, ([0-9]+) lỗi.*/\1/p')
  f=$(printf '%s' "$last" | sed -nE 's/.*: ([0-9]+) kiểm tra đạt, ([0-9]+) lỗi.*/\2/p')
  sum_pass=$(( sum_pass + ${p:-0} ))
  sum_fail=$(( sum_fail + ${f:-0} ))
  if [ "$rc" != "0" ]; then bad=$((bad + 1)); fi
  printf '[run_all] %-22s %6s ms  rc=%s  %s\n' "$name" "$((secs))" "$rc" "$last"
done
total1=$(date +%s%N)
printf '[run_all] TỔNG: %s kiểm tra đạt, %s lỗi, %s kịch bản lỗi, %s ms\n' \
  "$sum_pass" "$sum_fail" "$bad" "$(( (total1 - total0) / 1000000 ))"
printf '[run_all] log + ảnh: %s\n' "$OUT"
[ "$sum_fail" = "0" ] && exit 0 || exit 1
