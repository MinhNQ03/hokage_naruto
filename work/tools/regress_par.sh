#!/usr/bin/env bash
# Chạy nền ưu tiên thấp (người dùng 21/11: regress làm lag YouTube/Brave). NINJA_NICE=0 để tắt.
[ "${NINJA_NICE:-1}" = "0" ] || { renice -n 19 -p $$ >/dev/null 2>&1; ionice -c3 -p $$ 2>/dev/null; }
# Regress SONG SONG: phần "head" (quét/audit/hành trình/tải) + N mảnh tests/*.js chạy cùng lúc, mỗi phần
# một MOCK_PORT + schema riêng, rồi gộp kết quả. Cùng bộ kiểm với regress.sh, chỉ nhanh hơn.
#   PGDATABASE=ninja_test bash work/tools/regress_par.sh [số mảnh test = 3]
# Cổng gốc: BASE (mặc định 8961) + 300·i — mỗi test tự mở cổng gốc+20/21 (T7B), +100+k (mock), +200+k
# (console), k tới 60 ⇒ một phần chiếm gốc+20..+260. Bước 40 cũ làm mock test chat shard 3 (9081+122)
# trùng console shard 1 (9001+202) ⇒ "không nhận được reply" chỉ khi chạy song song.
# Schema của mỗi phần: j<BASE>_<i> — mang CẢ cổng gốc, vì schema chỉ theo BASE%100 làm hai lượt
# regress_par chạy cùng lúc trên ninja_test (vd: gốc mặc định 8961 và gốc riêng của job 10261, cả hai
# đều %100 = 61) dùng CHUNG schema j61..j64 ⇒ TRUNCATE/DROP của lượt này xoá dữ liệu của lượt kia.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
N=${1:-3}
# Cổng gốc: REGRESS_BASE_PORT (tên cũ) hoặc BASE (lệnh trong đề bài dùng `BASE=38961`). Trước đây chỉ
# đọc REGRESS_BASE_PORT ⇒ `BASE=...` bị bỏ qua, hai job song song cùng rơi về 8961: chung cổng (job này
# /__shutdown tắt mock của job kia) VÀ chung schema j8961_* (MOCK_RESET xoá dữ liệu giữa test của job
# kia) — đúng loại lỗi "chỉ đỏ khi chạy song song" (LESSONS.md).
BASE=${REGRESS_BASE_PORT:-${BASE:-8961}}
schema_of() { echo "j$1_$2"; }
case "${PGDATABASE:-}" in *_test) ;; *) echo "cần PGDATABASE=ninja_test (db.env là DB THẬT của người dùng)" >&2; exit 2 ;; esac
LOGD="$HERE/reports/regress_par"; mkdir -p "$LOGD"
TESTDB=$PGDATABASE   # db.env đặt PGDATABASE = DB THẬT — phải dùng lại tên DB test sau khi nạp nó
( set -a; . "$HOME/.config/ninja-game/db.env"; set +a
  for i in $(seq 0 "$N"); do PGDATABASE="$TESTDB" psql -qc "create schema if not exists $(schema_of "$BASE" "$i")"; done ) || exit 1
pids=()
run() { # $1 = nhãn, $2 = chỉ số cổng, còn lại = env thêm
  local label=$1 i=$2; shift 2
  local port=$(( BASE + 300 * i )) schema; schema="$(schema_of "$BASE" "$i")"
  env "$@" MOCK_PORT="$port" PGOPTIONS="-c search_path=$schema,public" bash "$HERE/regress.sh" > "$LOGD/$label.log" 2>&1 &
  pids+=("$!"); echo "chạy $label (MOCK_PORT $port, schema $schema)"
}
start=$(date +%s)
run head 0 REGRESS_PART=head
for k in $(seq 1 "$N"); do run "tests_${k}of$N" "$k" REGRESS_PART=tests TEST_SHARD="$k/$N"; done
for p in "${pids[@]}"; do wait "$p"; done
echo "===== GỘP ($(( ($(date +%s) - start) / 60 )) phút) ====="
tp=0; tf=0
for f in "$LOGD"/head.log "$LOGD"/tests_*of$N.log; do
  p=$(grep -oE "^PASS: [0-9]+" "$f" | grep -oE "[0-9]+" | tail -1); fl=$(grep -oE "FAIL: [0-9]+" "$f" | grep -oE "[0-9]+" | tail -1)
  echo "$(basename "$f" .log): PASS ${p:-?} FAIL ${fl:-?}"
  tp=$(( tp + ${p:-0} )); tf=$(( tf + ${fl:-1} ))
  grep -E "^FAIL   " "$f" | sort -u | sed 's/^/   /'
done
echo "TỔNG: PASS $tp  FAIL $tf"
[ "$tf" = 0 ] && echo "KẾT QUẢ: PASS" || { echo "KẾT QUẢ: FAIL"; exit 1; }
