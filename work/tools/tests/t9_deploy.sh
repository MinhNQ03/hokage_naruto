#!/usr/bin/env bash
# T9 — kiểm bộ triển khai `work/deploy` mà KHÔNG cần VPS:
#   1. `bash -n` mọi script (+ shellcheck nếu máy có), mỗi script có `set -euo pipefail`;
#   2. `update.sh --dry-run`: in danh sách file sẽ đẩy, tổng < 50 MB, KHÔNG có work/ipa, work/client,
#      node_modules, *.ipa/*.apk, *.log; KHÔNG gọi mạng (SSH_BIN=/bin/false);
#   3. `backup.sh` chạy thật trên DB test → `restore.sh --check` khôi phục + so số dòng (PASS), và một
#      bản dump bị cắt cụt phải FAIL (chứng minh phép kiểm không phải lúc nào cũng xanh);
#   4. kiểm tĩnh nội dung: systemd (Restart/MemoryMax/MOCK_HOST/ADMIN_HOST loopback/TimeoutStopSec),
#      tham số Postgres 2 GB, ufw chỉ SSH + cổng game, swap, giữ 14 bản sao lưu, timer hằng ngày,
#      không có mật khẩu nào viết trong repo, README có lệnh `ssh -L`.
#
# Chạy: bash work/tools/tests/t9_deploy.sh          (exit 0 = PASS, 1 = có FAIL)
# DB dùng để chạy thử backup/restore: PGDATABASE (mặc định ninja_test; BẮT BUỘC tên kết thúc _test).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TOOLS=$(cd "$HERE/.." && pwd)
REPO=$(cd "$TOOLS/../.." && pwd)
DEPLOY="$REPO/work/deploy"
OUT="$TOOLS/reports/T9"
PROBE="$OUT/backup-probe"
PGDB=${PGDATABASE:-ninja_test}

fails=0; passes=0; skips=0
ok()   { printf 'PASS  %s\n' "$*"; passes=$((passes + 1)); }
bad()  { printf 'FAIL  %s\n' "$*"; fails=$((fails + 1)); }
skip() { printf 'SKIP  %s\n' "$*"; skips=$((skips + 1)); }
check() { if [ "$1" = 1 ]; then ok "$2"; else bad "$2"; fi; }

mkdir -p "$OUT"
printf '# T9 deploy — %s\n' "$(date '+%F %T')"
echo "thư mục deploy: $DEPLOY"

# ---------------------------------------------------------------- 1. file + cú pháp
echo
echo "== 1. Script và unit file =="
SCRIPTS="install.sh update.sh activate.sh backup.sh restore.sh tls.sh common.sh purge.sh"
UNITS="ninja-game.service ninja-admin.service ninja-backup.service ninja-backup.timer ninja-purge.service ninja-purge.timer"
for f in $SCRIPTS; do
  check "$([ -f "$DEPLOY/$f" ] && echo 1 || echo 0)" "có work/deploy/$f"
done
for u in $UNITS; do
  check "$([ -f "$DEPLOY/systemd/$u" ] && echo 1 || echo 0)" "có work/deploy/systemd/$u"
done
check "$([ -f "$DEPLOY/README.md" ] && echo 1 || echo 0)" "có work/deploy/README.md"

SYNTAX_BAD=0
for f in $SCRIPTS; do
  if ! bash -n "$DEPLOY/$f" 2>"$OUT/bash_n_$f.err"; then
    bad "bash -n work/deploy/$f"; SYNTAX_BAD=1; sed -n '1,5p' "$OUT/bash_n_$f.err"
  fi
done
[ "$SYNTAX_BAD" = 0 ] && ok "bash -n sạch cho $SCRIPTS"

if command -v shellcheck >/dev/null 2>&1; then
  SC_BAD=0
  for f in $SCRIPTS; do
    # shellcheck disable=SC2086
    if ! shellcheck -S warning -x "$DEPLOY/$f" > "$OUT/shellcheck_$f.txt" 2>&1; then
      bad "shellcheck work/deploy/$f ($(grep -c '^In ' "$OUT/shellcheck_$f.txt") mục)"; SC_BAD=1
    fi
  done
  [ "$SC_BAD" = 0 ] && ok "shellcheck (mức warning) sạch cho $SCRIPTS"
else
  skip "shellcheck chưa cài trên máy này (dùng bash -n + kiểm tĩnh bên dưới)"
fi

SET_E_BAD=0
for f in $SCRIPTS; do
  grep -q '^set -euo pipefail' "$DEPLOY/$f" || { bad "work/deploy/$f thiếu 'set -euo pipefail'"; SET_E_BAD=1; }
done
[ "$SET_E_BAD" = 0 ] && ok "mọi script có set -euo pipefail"

# ---------------------------------------------------------------- 2. update.sh --dry-run
echo
echo "== 2. update.sh --dry-run (danh sách file sẽ đẩy) =="
DRY_OUT="$OUT/update_dry_run.txt"
# Trên nhánh task (chưa merge vào master) thì kiểm bằng HEAD — vẫn là "đúng nội dung một commit".
# Khi chạy trên master thì DEPLOY_TEST_REF=master sẽ kiểm nhánh master.
TEST_REF=${DEPLOY_TEST_REF:-HEAD}
if SSH_BIN=/bin/false bash "$DEPLOY/update.sh" --ref "$TEST_REF" --dry-run > "$DRY_OUT" 2>&1; then
  ok "update.sh --dry-run chạy xong với --ref $TEST_REF (không cần mạng: SSH_BIN=/bin/false)"
else
  bad "update.sh --dry-run lỗi (xem $DRY_OUT)"
fi
LIST="$(grep -E '^ +[0-9.]+ KB  work/' "$DRY_OUT")"
NFILES=$(printf '%s\n' "$LIST" | grep -c 'KB  work/' || true)
TOTAL_LINE=$(grep -o 'tổng [0-9]* byte' "$DRY_OUT" | head -1)
TOTAL_BYTES=$(printf '%s' "$TOTAL_LINE" | grep -o '[0-9]*')
[ "${NFILES:-0}" -gt 50 ] && ok "danh sách in ra $NFILES file" || bad "danh sách quá ngắn ($NFILES file) — xem $DRY_OUT"
if [ -n "${TOTAL_BYTES:-}" ] && [ "$TOTAL_BYTES" -lt 52428800 ]; then
  ok "tổng dung lượng $TOTAL_BYTES byte < 50 MB ($TOTAL_LINE)"
else
  bad "tổng dung lượng không đạt (< 50 MB): ${TOTAL_LINE:-không đọc được}"
fi
grep -q '^\[update.sh\] PASS' "$DRY_OUT" && ok "bản in tự kết luận PASS" || bad "bản in không có dòng PASS" 

for need in work/server/index.js work/admin/server.js work/server/db/migrate.js work/server/db/migrations/001_init.sql \
            work/decoded/res_vn/res/ConfigData.json work/deploy/install.sh work/deploy/activate.sh \
            work/deploy/purge.sh work/deploy/systemd/ninja-purge.timer work/admin/purge.js; do
  if printf '%s\n' "$LIST" | grep -q " $need$"; then ok "có $need trong bản đẩy"; else bad "THIẾU $need trong bản đẩy"; fi
done
# Địa chỉ VPS KHÔNG được nằm trong repo: update.sh nhận IP qua NINJA_VPS (hoặc --host), không hard-code.
grep -q 'HOST=${NINJA_VPS:-}' "$DEPLOY/update.sh" && ok "update.sh nhận địa chỉ VPS qua biến NINJA_VPS" \
  || bad "update.sh không đọc NINJA_VPS"
grep -q '.ssh/ninja_vps_ed25519' "$DEPLOY/update.sh" && ok "update.sh mặc định dùng khoá triển khai ~/.ssh/ninja_vps_ed25519" \
  || bad "update.sh không dùng khoá triển khai của dự án"
grep -q 'IdentitiesOnly=yes' "$DEPLOY/update.sh" && ok "SSH chỉ đưa đúng 1 khoá (IdentitiesOnly=yes)" \
  || bad "SSH không đặt IdentitiesOnly"
if NINJA_VPS=203.0.113.9 SSH_BIN=/bin/false bash "$DEPLOY/update.sh" --yes > "$OUT/no_vps_sshd.txt" 2>&1; then
  bad "SSH_BIN giả hỏng mà update.sh vẫn báo thành công"
else
  grep -q 'SSH tới root@203.0.113.9' "$OUT/no_vps_sshd.txt" \
    && ok "có NINJA_VPS: update.sh đi tới bước SSH tới root@<ip> rồi dừng đúng" \
    || bad "có NINJA_VPS nhưng update.sh không tới bước SSH (xem $OUT/no_vps_sshd.txt)"
  grep -q 'không SSH được' "$OUT/no_vps_sshd.txt" && ok "SSH hỏng → báo lỗi rõ ràng" || bad "SSH hỏng không báo lỗi rõ"
fi
if bash "$DEPLOY/update.sh" > "$OUT/no_vps_missing.txt" 2>&1; then
  bad "thiếu địa chỉ VPS mà update.sh vẫn chạy"
else
  grep -q 'chưa có địa chỉ VPS' "$OUT/no_vps_missing.txt" && ok "thiếu NINJA_VPS → báo lỗi rõ, không đẩy nhầm" \
    || bad "thiếu địa chỉ VPS nhưng thông báo không rõ"
fi
# Không có IP công khai nào viết trong bộ deploy (chỉ 127.0.0.1/0.0.0.0/localhost là hợp lệ).
HARD_IP=$(grep -rnoE '\b([0-9]{1,3}\.){3}[0-9]{1,3}\b' "$DEPLOY" 2>/dev/null \
  | grep -vE '(127\.0\.0\.1|0\.0\.0\.0)' | head -3)
[ -z "$HARD_IP" ] && ok "không có IP công khai viết cứng trong work/deploy" || bad "có IP viết cứng: $HARD_IP"

for forbid in "work/ipa" "work/client/" "node_modules" ".apk" ".ipa" ".log"; do
  if printf '%s\n' "$LIST" | grep -qF -- "$forbid"; then bad "bản đẩy có thứ bị cấm: $forbid"; else ok "không đẩy $forbid"; fi
done

# ---------------------------------------------------------------- 2b. cơ chế đẩy: archive → giải nén
echo
echo "== 2b. Giải nén thử bản đẩy vào thư mục tạm (đúng lệnh update.sh chạy trên VPS) =="
STAGE="$OUT/stage"
rm -rf "$STAGE"; mkdir -p "$STAGE"
ST_OK=0
if git -C "$REPO" archive --format=tar.gz "$TEST_REF" -- \
     work/server work/admin work/deploy work/decoded/res_vn/res/ConfigData.json \
   | tar -xzf - -C "$STAGE" --exclude='work/server/node_modules' --exclude='work/admin/test'; then
  ST_OK=1; ok "archive + tar giải nén được (cơ chế đẩy của update.sh)"
else
  bad "giải nén bản đẩy thất bại"
fi
if [ "$ST_OK" = 1 ]; then
  for f in work/server/index.js work/server/db/migrate.js work/server/db/migrations/001_init.sql \
           work/admin/server.js work/deploy/install.sh work/deploy/backup.sh work/deploy/README.md; do
    [ -f "$STAGE/$f" ] && ok "giải nén có $f" || bad "giải nén THIẾU $f"
  done
  [ -f "$STAGE/work/decoded/res_vn/res/ConfigData.json" ] && ok "giải nén có dữ liệu config của server" \
    || bad "giải nén thiếu dữ liệu config của server"
  [ ! -e "$STAGE/work/server/node_modules" ] && ok "KHÔNG giải nén node_modules (VPS chạy npm ci)" \
    || bad "giải nén có node_modules"
  [ ! -e "$STAGE/work/admin/test" ] && ok "KHÔNG giải nén test của admin" || bad "giải nén có work/admin/test"
  [ ! -e "$STAGE/work/ipa" ] && ok "KHÔNG giải nén work/ipa" || bad "giải nén có work/ipa"
  node --check "$STAGE/work/server/index.js" && ok "index.js sau giải nén đúng cú pháp" || bad "index.js sau giải nén sai cú pháp"
  node --check "$STAGE/work/admin/server.js" && ok "admin/server.js sau giải nén đúng cú pháp" || bad "admin/server.js sau giải nén sai cú pháp"
fi
rm -rf "$STAGE"

# ---------------------------------------------------------------- 2c. chạy THẬT update.sh với "ssh giả"
# Test này chạy đúng nhánh đẩy code của update.sh (mkdir → tar qua ống ssh → chmod → gọi
# install.sh/activate.sh) nhưng thay ssh bằng một stub chạy lệnh ngay trên máy này, và đẩy vào thư
# mục tạm (DEPLOY_REMOTE_DIR) thay vì /opt/ninja. Bước cuối (install.sh) DỪNG vì không phải root —
# đúng ý: KHÔNG bao giờ chạy install.sh thật trên máy dev.
echo
echo "== 2c. Chạy thật nhánh đẩy code của update.sh (ssh giả + thư mục tạm) =="
if [ "$(id -u)" = 0 ]; then
  skip "đang chạy bằng root — KHÔNG chạy install.sh trên máy này"
else
  STAGE2="$OUT/stage2"
  rm -rf "$STAGE2"; mkdir -p "$STAGE2"
  FAKESSH="$OUT/fakessh.sh"
  printf '%s\n' '#!/usr/bin/env bash' \
    '# ssh giả: ghi lại tham số rồi chạy lệnh "remote" ngay trên máy này (chỉ dùng cho test T9).' \
    'echo "FAKESSH: $*" >> "$FAKESSH_LOG"' \
    'while [ $# -gt 0 ]; do case "$1" in -o|-p|-i) shift 2 ;; -*) shift ;; *) break ;; esac; done' \
    'host=$1; shift' \
    'echo "HOST: $host" >> "$FAKESSH_LOG"' \
    'exec bash -c "$*"' > "$FAKESSH"
  chmod +x "$FAKESSH"
  export FAKESSH_LOG="$OUT/fakessh.log"
  : > "$FAKESSH_LOG"
  if NINJA_VPS=127.0.0.1 SSH_BIN="$FAKESSH" DEPLOY_REMOTE_DIR="$STAGE2" \
       bash "$DEPLOY/update.sh" --ref "$TEST_REF" --yes > "$OUT/fake_bootstrap.txt" 2>&1; then
    bad "update.sh báo thành công dù install.sh không chạy được bằng user thường"
  else
    ok "update.sh đi hết nhánh đẩy code rồi dừng ở bước cần root (đúng)"
  fi
  grep -q 'đã đẩy' "$OUT/fake_bootstrap.txt" && ok "update.sh báo đã đẩy xong code" || bad "update.sh không báo đẩy xong"
  grep -qE 'must be run as root|chạy bằng root|phải chạy bằng root' "$OUT/fake_bootstrap.txt" \
    && ok "bước cuối dừng vì không phải root (không chạy install.sh thật trên máy dev)" \
    || bad "không thấy chốt root ở bước cuối"
  grep -q "HOST: root@127.0.0.1" "$FAKESSH_LOG" && ok "ssh nhận đúng user root + NINJA_VPS" || bad "ssh không nhận đúng host"
  grep -q -- "-i $HOME/.ssh/ninja_vps_ed25519" "$FAKESSH_LOG" && ok "ssh thật sự dùng khoá triển khai của dự án" \
    || bad "ssh không dùng khoá triển khai"
  grep -q "tar -xzf" "$FAKESSH_LOG" && grep -q "node_modules" "$FAKESSH_LOG" \
    && ok "lệnh giải nén trên VPS có loại node_modules" || bad "lệnh giải nén thiếu bộ lọc node_modules"
  for f in work/server/index.js work/admin/server.js work/deploy/install.sh work/deploy/activate.sh \
           work/server/db/migrations/001_init.sql; do
    [ -f "$STAGE2/$f" ] && ok "đẩy thật có $f" || bad "đẩy thật THIẾU $f"
  done
  [ -f "$STAGE2/work/decoded/res_vn/res/ConfigData.json" ] && ok "đẩy thật có dữ liệu config của server" \
    || bad "đẩy thật thiếu dữ liệu config của server"
  [ ! -e "$STAGE2/work/server/node_modules" ] && ok "đẩy thật KHÔNG kèm node_modules" || bad "đẩy thật có node_modules"
  [ -x "$STAGE2/work/deploy/backup.sh" ] && ok "script trên "VPS" được chmod +x (backup.sh chạy được từ systemd)" \
    || bad "script trên "VPS" thiếu bit +x"
  rm -rf "$STAGE2"
fi

# ---------------------------------------------------------------- 2d. kiểm cấu hình bằng công cụ hệ thống
# Sai một TÊN tham số hay một directive systemd thì trên VPS Postgres/dịch vụ mới chết lúc khởi động —
# kiểm ngay trên máy dev bằng chính công cụ của hệ điều hành (không cần quyền root, không đổi gì).
echo
echo "== 2d. Kiểm cấu hình bằng công cụ hệ thống (systemd-analyze, sysctl, pg_settings) =="
extract_pg_conf() { awk '/write_file.*99-ninja-game\.conf/ {f=1;next} f && /^EOF$/ {f=0} f' "$DEPLOY/install.sh"; }
PG_CONF="$OUT/pg_99-ninja-game.conf"
extract_pg_conf > "$PG_CONF"
NPARAM=$(grep -cvE '^\s*(#|$)' "$PG_CONF")
[ "$NPARAM" -ge 10 ] && ok "lấy được $NPARAM tham số Postgres từ install.sh" || bad "không lấy được cấu hình Postgres ($NPARAM dòng)"

if command -v systemd-analyze >/dev/null 2>&1; then
  SU_BAD=0
  for u in "$DEPLOY"/systemd/*; do
    if systemd-analyze verify "$u" > "$OUT/systemd_verify_$(basename "$u").txt" 2>&1; then :; else
      bad "systemd-analyze verify $(basename "$u")"; SU_BAD=1
    fi
  done
  [ "$SU_BAD" = 0 ] && ok "systemd-analyze verify: $(ls -1 "$DEPLOY"/systemd/* | wc -l) unit/timer không lỗi cú pháp"
  CAL=$(awk -F= '/^OnCalendar=/{print $2; exit}' "$DEPLOY/systemd/ninja-backup.timer")
  if systemd-analyze calendar "$CAL" >/dev/null 2>&1; then
    ok "OnCalendar \"$CAL\" hợp lệ ($(systemd-analyze calendar "$CAL" | awk '/Next elapse/{print $3, $4, $5}'))"
  else
    bad "OnCalendar \"$CAL\" không hợp lệ"
  fi
  # T12n: timer tự xoá tài khoản quá hạn phải hợp lệ VÀ chạy SAU timer sao lưu 03:30.
  PCAL=$(awk -F= '/^OnCalendar=/{print $2; exit}' "$DEPLOY/systemd/ninja-purge.timer")
  if systemd-analyze calendar "$PCAL" >/dev/null 2>&1; then
    ok "OnCalendar purge \"$PCAL\" hợp lệ ($(systemd-analyze calendar "$PCAL" | awk '/Next elapse/{print $3, $4, $5}'))"
  else
    bad "OnCalendar purge \"$PCAL\" không hợp lệ"
  fi
  BCAL_H=$(printf '%s' "$CAL" | grep -oE '[0-9]{2}:[0-9]{2}' | head -1)
  PCAL_H=$(printf '%s' "$PCAL" | grep -oE '[0-9]{2}:[0-9]{2}' | head -1)
  [ -n "$BCAL_H" ] && [ -n "$PCAL_H" ] && [ "$PCAL_H" \> "$BCAL_H" ] \
    && ok "timer purge ($PCAL_H) chạy SAU timer sao lưu ($BCAL_H) trong ngày" \
    || bad "timer purge ($PCAL_H) không chạy sau timer sao lưu ($BCAL_H)"
else
  skip "chưa có systemd-analyze trên máy này"
fi

SYS_BAD=0
for kv in vm.swappiness vm.vfs_cache_pressure; do
  if sysctl -n "$kv" >/dev/null 2>&1; then ok "sysctl $kv là tham số hợp lệ"; else bad "sysctl $kv không tồn tại"; SYS_BAD=1; fi
done
[ "$SYS_BAD" = 0 ] && ok "2 tham số sysctl trong install.sh đều tồn tại"

# Tên tham số Postgres phải có trong pg_settings của Postgres 16 (máy này cũng 16 → cùng bộ tham số).
DB_ENVF="${NINJA_DB_ENV:-$HOME/.config/ninja-game/db.env}"
if [ -f "$DB_ENVF" ] && command -v psql >/dev/null 2>&1 \
   && PGPASSWORD=$(sed -n 's/^PGPASSWORD=//p' "$DB_ENVF" | head -1) \
      psql -X -At -h 127.0.0.1 -U ninja -d "${PGDATABASE:-ninja_test}" -c 'select 1' >/dev/null 2>&1; then
  PGPW=$(sed -n 's/^PGPASSWORD=//p' "$DB_ENVF" | head -1)
  PG_VER=$(PGPASSWORD=$PGPW psql -X -At -h 127.0.0.1 -U ninja -d "${PGDATABASE:-ninja_test}" -c 'show server_version' | cut -d. -f1)
  [ "$PG_VER" = "16" ] && ok "Postgres kiểm tham số là bản 16 (cùng bản với VPS)" || skip "Postgres máy này là $PG_VER (VPS 16)"
  UNKNOWN=""
  while read -r k; do
    n=$(PGPASSWORD=$PGPW psql -X -At -h 127.0.0.1 -U ninja -d "${PGDATABASE:-ninja_test}" \
        -c "select count(*) from pg_settings where name='$k'")
    [ "$n" = 1 ] || UNKNOWN="$UNKNOWN $k"
  done < <(grep -vE '^\s*(#|$)' "$PG_CONF" | sed -E 's/[[:space:]]*=.*//')
  [ -z "$UNKNOWN" ] && ok "mọi tham số Postgres đều là tên hợp lệ trong pg_settings" \
    || bad "tham số Postgres SAI tên:$UNKNOWN"
else
  skip "không nối được Postgres → bỏ qua kiểm tên tham số"
fi

# npm ci trên VPS cần package-lock.json đầy đủ integrity (file này đi theo bản đẩy).
LOCK_JSON="$REPO/work/server/package-lock.json"
if [ -f "$LOCK_JSON" ]; then
  LOCK_INFO=$(node -e '
    const l = require(process.argv[1]);
    const need = ["node_modules/pg", "node_modules/ws"];
    const missing = need.filter((k) => !l.packages || !l.packages[k] || !l.packages[k].integrity);
    console.log((missing.length ? "THIEU:" + missing.join(",") : "OK") + " lockfileVersion=" + l.lockfileVersion);
  ' "$LOCK_JSON" 2>&1)
  case "$LOCK_INFO" in
    OK*) ok "package-lock.json đủ integrity cho npm ci ($LOCK_INFO)" ;;
    *)   bad "package-lock.json thiếu (npm ci sẽ hỏng trên VPS): $LOCK_INFO" ;;
  esac
else
  bad "không có work/server/package-lock.json → VPS sẽ phải npm install (không tái lập được)"
fi

# ---------------------------------------------------------------- 2e. verify.sh (kiểm SAU triển khai)
echo
echo "== 2e. verify.sh — kiểm sau triển khai (journey + multi + tải) =="
V="$DEPLOY/verify.sh"
[ -f "$V" ] && ok "có work/deploy/verify.sh" || bad "thiếu work/deploy/verify.sh"
grep -q 'set -euo pipefail' "$V" && ok "verify.sh có set -euo pipefail" || bad "verify.sh thiếu set -euo pipefail"
bash -n "$V" 2>"$OUT/bash_n_verify.sh.err" && ok "bash -n verify.sh sạch" || bad "bash -n verify.sh lỗi"
grep -q 'HOST=${NINJA_VPS:-}' "$V" && ok "verify.sh nhận VPS qua NINJA_VPS (không IP cứng)" || bad "verify.sh không đọc NINJA_VPS"
grep -q '.ssh/ninja_vps_ed25519' "$V" && ok "verify.sh mặc định dùng khoá triển khai" || bad "verify.sh không dùng khoá triển khai"
grep -q '^MAX_P95=200' "$V" && grep -q 'LOAD_MAX_P95=$MAX_P95' "$V" \
  && ok "ngưỡng mặc định p95 < 200 ms, áp qua LOAD_ENFORCE" || bad "thiếu ngưỡng p95 200 ms"
grep -q 'BOTS=100' "$V" && grep -q 'SERVERS=3' "$V" && ok "mặc định tải 100 bot × 3 server" || bad "mặc định tải không phải 100×3"
grep -q 'LOAD_RESTART=0' "$V" && grep -q 'LOAD_KILL_PCT=0' "$V" && ok "KHÔNG restart server/không ngắt socket khi chạy tải trên VPS" \
  || bad "verify.sh có thể restart/ngắt server thật"
grep -q 'ps -C node' "$V" && grep -q 'MemAvailable' "$V" && grep -q 'loadavg' "$V" \
  && ok "lấy RSS/CPU/load của VPS qua ssh trong lúc chạy tải" || bad "không đo tài nguyên VPS"
grep -q -- '-L "127.0.0.1:${LPORT}:127.0.0.1:${GAME_PORT}"' "$V" && ok "dùng SSH tunnel tới cổng game (không mở thêm cổng trên VPS)" \
  || bad "không thấy SSH tunnel"
grep -q -- '-L "127.0.0.1:${LPORT_DB}:127.0.0.1:5432"' "$V" && ok "tunnel cả Postgres để multi/load kiểm ledger thật" \
  || bad "không tunnel Postgres"

if bash "$V" --dry-run > "$OUT/verify_dry_run.txt" 2>&1; then
  ok "verify.sh --dry-run chạy được (không cần VPS, không gọi mạng)"
else
  bad "verify.sh --dry-run lỗi (xem $OUT/verify_dry_run.txt)"
fi
grep -q 'p95 < 200 ms' "$OUT/verify_dry_run.txt" && ok "dry-run in rõ ngưỡng p95 < 200 ms" || bad "dry-run không in ngưỡng"

# Chạy CẢ pipeline của verify.sh trên một mock LOCAL (--self-test): journey + multi + tải nhỏ.
if [ ! -f "$HOME/.config/ninja-game/db.env" ] && [ -z "${NINJA_DB_ENV:-}" ]; then
  skip "không có db.env → bỏ qua self-test của verify.sh"
else
  # Cổng tự do thật: máy dev có thể còn mock cũ của lần chạy trước (hoặc job khác) giữ cổng suy ra
  # từ MOCK_PORT → dò cổng trống thay vì tin vào công thức.
  port_busy() { ( exec 3<>"/dev/tcp/127.0.0.1/$1" ) 2>/dev/null; }
  VPORT=$(node -p 'require("'"$TOOLS"'/ports").mockPort(70)')
  VPORT_BASE=$VPORT
  while port_busy "$VPORT"; do VPORT=$((VPORT + 1)); [ "$VPORT" -gt $((VPORT_BASE + 50)) ] && break; done
  [ "$VPORT" != "$VPORT_BASE" ] && log_skip_note="cổng $VPORT_BASE đang bận → dùng $VPORT"
  VSCHEMA=$(node -p 'require("'"$TOOLS"'/ports").schema("verify")')
  DBF="${NINJA_DB_ENV:-$HOME/.config/ninja-game/db.env}"
  DBPW=$(sed -n 's/^PGPASSWORD=//p' "$DBF" | head -1)
  ( set -a; . "$DBF"; set +a
    PGDATABASE=ninja_test psql -XAt -c "create schema if not exists $VSCHEMA" >/dev/null 2>&1 || true )
  VMIG=$( cd "$REPO/work/server" && PGDATABASE=ninja_test PGOPTIONS="-c search_path=$VSCHEMA,public" \
          node db/migrate.js 2>&1 | tail -1 )
  case "$VMIG" in
    *"migrations up to date"*) ok "migrate schema riêng cho self-test ($VSCHEMA)" ;;
    *) bad "migrate schema self-test lỗi: $VMIG" ;;
  esac
  # Bắt ĐÚNG pid của node (đặt `&` sau lệnh node, không phải sau cả list `cd ... && node`), nếu không
  # thì pid ghi lại là của subshell và mock sống sót qua test → lần chạy sau đụng cổng đã bận.
  ( cd "$REPO/work/server" || exit 1
    MOCK_PORT=$VPORT MOCK_TEST=1 MOCK_RESET=1 \
    PGDATABASE=ninja_test PGOPTIONS="-c search_path=$VSCHEMA,public" \
    node index.js > "$OUT/verify_mock.log" 2>&1 &
    echo $! > "$OUT/verify_mock.pid" )
  VREADY=0
  for _ in $(seq 1 100); do
    if curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$VPORT/static/clientConfigData.json" 2>/dev/null; then VREADY=1; break; fi
    sleep 0.2
  done
  [ "$VREADY" = 1 ] && ok "mock self-test chạy ở cổng $VPORT${log_skip_note:+ ($log_skip_note)}" \
    || bad "mock self-test không lên ở cổng $VPORT (xem $OUT/verify_mock.log)"
  if [ "$VREADY" = 1 ]; then
    # Máy dev dùng chung với job khác (Postgres local bị nhiều mock cùng ghi) nên ngưỡng p95 200 ms của
    # VPS không áp được ở đây — self-test dùng ngưỡng rộng để kiểm ĐƯỜNG ĐI + cách đọc/so số; việc ngưỡng
    # 200 ms chặn thật được kiểm bằng ca âm ngay dưới (--max-p95 1 phải FAIL).
    if PGDATABASE=ninja_test PGOPTIONS="-c search_path=$VSCHEMA,public" \
         bash "$V" --self-test --game-port "$VPORT" --bots 6 --servers 3 --duration 8 --max-p95 100000 \
         > "$OUT/verify_selftest.txt" 2>&1; then
      ok "verify.sh --self-test PASS ($(grep -c '^PASS' "$OUT/verify_selftest.txt") mục): journey + multi + tải"
    else
      bad "verify.sh --self-test FAIL (xem $OUT/verify_selftest.txt)"; grep -E '^FAIL' "$OUT/verify_selftest.txt" | head -3
    fi
    grep -q 'journey.js xong' "$OUT/verify_selftest.txt" && ok "self-test có chạy journey.js" || bad "self-test không chạy journey.js"
    grep -q 'multi.js xong' "$OUT/verify_selftest.txt" && ok "self-test có chạy multi.js" || bad "self-test không chạy multi.js"
    grep -qE 'p95 [0-9.]+ ms < 100000 ms' "$OUT/verify_selftest.txt" && ok "self-test đọc + so ngưỡng p95" || bad "self-test không so được p95"
    grep -qE 'RSS tiến trình game đỉnh [0-9]+ MB' "$OUT/verify_selftest.txt" && ok "self-test đo được RSS tiến trình game" \
      || bad "self-test không đo được RSS"
    # Ca ÂM: ngưỡng p95 không thể đạt (1 ms) → verify.sh phải FAIL (exit ≠ 0) và nói rõ lý do.
    if PGDATABASE=ninja_test PGOPTIONS="-c search_path=$VSCHEMA,public" \
         bash "$V" --self-test --game-port "$VPORT" --bots 3 --servers 1 --duration 5 --max-p95 1 --skip-journey \
         > "$OUT/verify_negative.txt" 2>&1; then
      bad "verify.sh KHÔNG FAIL khi p95 vượt ngưỡng (ngưỡng không có tác dụng)"
    else
      grep -qE 'p95 [0-9.]+ ms ≥ 1 ms' "$OUT/verify_negative.txt" && ok "ngưỡng p95 có tác dụng: vượt ngưỡng → FAIL (exit 1)" \
        || bad "verify.sh FAIL nhưng không nói rõ vượt p95"
    fi
  fi
  if [ -f "$OUT/verify_mock.pid" ]; then
    VPID=$(cat "$OUT/verify_mock.pid")
    kill "$VPID" 2>/dev/null || true
    for _ in $(seq 1 25); do kill -0 "$VPID" 2>/dev/null || break; sleep 0.2; done
    kill -0 "$VPID" 2>/dev/null && warn_ "mock self-test (pid $VPID) chưa thoát — cổng $VPORT có thể bị giữ"
    rm -f "$OUT/verify_mock.pid"
  fi
  rm -rf "$OUT/verify_load"
fi

# ---------------------------------------------------------------- 3. backup + restore thật
echo
echo "== 3. backup.sh + restore.sh (trên DB test, không có VPS) =="
if [ ! -f "$HOME/.config/ninja-game/db.env" ] && [ -z "${NINJA_DB_ENV:-}" ]; then
  skip "không có db.env → bỏ qua phần DB"
elif ! [[ "$PGDB" =~ _test$ ]]; then
  skip "PGDATABASE=$PGDB không phải DB *_test → không sao lưu/khôi phục trên máy này"
elif ! PGPASSWORD=$(sed -n 's/^PGPASSWORD=//p' "${NINJA_DB_ENV:-$HOME/.config/ninja-game/db.env}" | head -1) \
     psql -X -At -h 127.0.0.1 -U ninja -d "$PGDB" -c 'select 1' >/dev/null 2>&1; then
  skip "không nối được Postgres ($PGDB) → bỏ qua phần DB"
else
  rm -rf "$PROBE"; mkdir -p "$PROBE"
  export NINJA_DB_ENV="${NINJA_DB_ENV:-$HOME/.config/ninja-game/db.env}" PGDATABASE="$PGDB"
  BK_OUT="$OUT/backup_run.txt"
  if bash "$DEPLOY/backup.sh" --dir "$PROBE" > "$BK_OUT" 2>&1; then
    ok "backup.sh tạo bản sao lưu ($(grep -o 'xong: [^(]*' "$BK_OUT" | head -1 | sed 's/xong: //'))"
  else
    bad "backup.sh lỗi (xem $BK_OUT)"
  fi
  DUMP=$(ls -1t "$PROBE"/ninja-*.dump 2>/dev/null | head -1)
  [ -n "${DUMP:-}" ] && ok "có file dump $(basename "$DUMP")" || bad "không thấy file dump"
  # T12n: marker ngày sao lưu THÀNH CÔNG — purge.sh chỉ tự xoá vĩnh viễn khi marker là HÔM NAY.
  if [ -f "$PROBE/.last-ok" ] && [ "$(cat "$PROBE/.last-ok")" = "$(date +%F)" ]; then
    ok "backup.sh ghi marker .last-ok = hôm nay (purge.sh có căn cứ để chạy)"
  else
    bad "backup.sh không ghi marker .last-ok hôm nay → purge.sh sẽ từ chối (không tự xoá)"
  fi
  # Ca ÂM: marker cũ (hôm qua) ⇒ purge.sh phải TỪ CHỐI chạy thật (không xoá gì).
  printf '2000-01-01\n' > "$PROBE/.last-ok"
  if NINJA_DB_ENV="$NINJA_DB_ENV" PGDATABASE="$PGDB" bash "$DEPLOY/purge.sh" > "$OUT/purge_stale_marker.txt" 2>&1; then
    bad "purge.sh chạy được dù marker sao lưu là của hôm qua (nguy hiểm: xoá khi chưa sao lưu)"
  else
    grep -q 'chưa có bản sao lưu THÀNH CÔNG hôm nay' "$OUT/purge_stale_marker.txt" \
      && ok "marker cũ ⇒ purge.sh TỪ CHỐI xoá vĩnh viễn (exit ≠ 0, đúng)" \
      || bad "purge.sh từ chối nhưng không nói rõ lý do marker"
  fi
  # Trả marker về hôm nay để các bước sau (nếu có) không bị ảnh hưởng.
  printf '%s\n' "$(date +%F)" > "$PROBE/.last-ok"
  bash "$DEPLOY/backup.sh" --dir "$PROBE" --check > "$OUT/backup_check.txt" 2>&1 \
    && ok "backup.sh --check đọc lại được mọi bản dump" || bad "backup.sh --check báo bản hỏng"
  if [ -n "${DUMP:-}" ]; then
    RS_OUT="$OUT/restore_check.txt"
    if bash "$DEPLOY/restore.sh" --dir "$PROBE" --check "$DUMP" > "$RS_OUT" 2>&1; then
      ok "restore.sh --check: khôi phục + số dòng khớp DB (PASS)"
    else
      bad "restore.sh --check FAIL (xem $RS_OUT)"; grep -E 'FAIL|CẢNH BÁO' "$RS_OUT" | head -3
    fi
    # Phép kiểm phải phát hiện được bản dump hỏng: cắt nửa file rồi kiểm lại → phải FAIL (exit 1).
    cp "$DUMP" "$PROBE/corrupt.dump"
    SIZE=$(stat -c '%s' "$PROBE/corrupt.dump"); head -c $((SIZE / 2)) "$DUMP" > "$PROBE/corrupt.dump"
    if bash "$DEPLOY/restore.sh" --dir "$PROBE" --check "$PROBE/corrupt.dump" > "$OUT/restore_corrupt.txt" 2>&1; then
      bad "restore.sh --check KHÔNG phát hiện bản dump bị cắt cụt"
    else
      ok "restore.sh --check phát hiện bản dump hỏng (exit 1, đúng)"
    fi
    # Không để lại schema/database tạm sau khi kiểm.
    LEFT=$(PGPASSWORD=$(sed -n 's/^PGPASSWORD=//p' "$NINJA_DB_ENV" | head -1) \
      psql -X -At -h 127.0.0.1 -U ninja -d "$PGDB" -c \
      "select count(*) from information_schema.schemata where schema_name like 'ninja_verify_%'" 2>/dev/null)
    check "$([ "${LEFT:-1}" = 0 ] && echo 1 || echo 0)" "dọn sạch schema tạm sau khi kiểm (còn ${LEFT:-?})"
  fi
  unset PGDATABASE
fi

# ---------------------------------------------------------------- 4. kiểm tĩnh nội dung
echo
echo "== 4. Kiểm tĩnh (systemd, Postgres 2 GB, ufw, swap, sao lưu, README) =="
G=$DEPLOY/systemd/ninja-game.service; A=$DEPLOY/systemd/ninja-admin.service
grep -q 'Restart=always' "$G" && ok "ninja-game: Restart=always" || bad "ninja-game thiếu Restart=always"
grep -q 'MemoryMax=' "$G" && ok "ninja-game: có MemoryMax ($(grep -o 'MemoryMax=.*' "$G"))" || bad "ninja-game thiếu MemoryMax"
grep -q 'Environment=MOCK_HOST=0.0.0.0' "$G" && ok "ninja-game: nghe 0.0.0.0 (mở cổng game)" || bad "ninja-game không mở cổng game"
grep -q 'KillSignal=SIGTERM' "$G" && grep -q 'TimeoutStopSec=' "$G" \
  && ok "ninja-game: SIGTERM + TimeoutStopSec (chờ ghi xong rồi mới bị kill)" || bad "ninja-game thiếu SIGTERM/TimeoutStopSec"
grep -q 'ExecStart=/usr/bin/node index.js' "$G" && ok "ninja-game: chạy work/server/index.js bằng node" || bad "ninja-game ExecStart sai"
grep -q 'WorkingDirectory=/opt/ninja/work/server' "$G" && ok "ninja-game: WorkingDirectory /opt/ninja/work/server" || bad "ninja-game WorkingDirectory sai"
grep -q 'ADMIN_HOST=127.0.0.1' "$A" && ok "ninja-admin: bind 127.0.0.1 (chỉ vào qua ssh -L)" || bad "ninja-admin không bind loopback"
grep -q 'Restart=always' "$A" && ok "ninja-admin: Restart=always" || bad "ninja-admin thiếu Restart=always"
grep -q '03:30' "$DEPLOY/systemd/ninja-backup.timer" && grep -q 'Persistent=true' "$DEPLOY/systemd/ninja-backup.timer" \
  && ok "timer sao lưu: hằng ngày 03:30, Persistent=true" || bad "timer sao lưu sai nhịp"

I=$DEPLOY/install.sh
grep -q 'shared_buffers = 256MB' "$I" && ok "Postgres: shared_buffers 256MB (nhẹ cho 2 GB)" || bad "thiếu shared_buffers 256MB"
grep -q 'effective_cache_size = 640MB' "$I" && ok "Postgres: effective_cache_size 640MB (1 vCPU/2 GB)" || bad "thiếu effective_cache_size"
grep -q '^max_connections = 40' "$I" && ok "Postgres: max_connections 40 (pool 20+20, thấp cho 1 vCPU)" || bad "max_connections chưa hạ"
grep -q '^work_mem = 2MB' "$I" && ok "Postgres: work_mem 2MB (nhỏ cho 2 GB)" || bad "work_mem chưa hạ"
grep -q '^max_parallel_workers = 0' "$I" && ok "Postgres: tắt truy vấn song song (1 vCPU)" || bad "chưa tắt parallel workers"
grep -q '24.04|26.04' "$I" && ok "install.sh nhận cả Ubuntu 24.04 và 26.04 (đọc /etc/os-release)" || bad "install.sh chưa hỗ trợ 26.04"
grep -q 'VERSION_ID' "$I" && ok "install.sh kiểm phiên bản qua /etc/os-release" || bad "install.sh không đọc /etc/os-release"
grep -q 'NodeSource lỗi' "$I" && ok "install.sh có đường lùi khi kho NodeSource chưa hỗ trợ Ubuntu mới" \
  || bad "install.sh không có đường lùi cho Node"
grep -q 'dùng bản Postgres mà Ubuntu' "$I" && ok "install.sh có đường lùi khi PGDG chưa có Postgres 16 cho bản Ubuntu mới" \
  || bad "install.sh không có đường lùi cho Postgres"
grep -q 'installed_pg_major' "$I" && ok "install.sh dùng đúng bản Postgres đang cài (không cứng 16)" \
  || bad "install.sh cứng Postgres 16"

# Chạy thử đường đi của Ubuntu 26.04 (không cần máy thật): OS_RELEASE_FILE giả + --dry-run.
OSF="$OUT/os_release_2604"
printf 'ID=ubuntu\nVERSION_ID="26.04"\nPRETTY_NAME="Ubuntu 26.04 LTS"\n' > "$OSF"
if OS_RELEASE_FILE="$OSF" bash "$DEPLOY/install.sh" --dry-run > "$OUT/install_dry_run_2604.txt" 2>&1; then
  ok "install.sh --dry-run chạy được với Ubuntu 26.04 (giả lập /etc/os-release)"
else
  bad "install.sh --dry-run lỗi với Ubuntu 26.04"; tail -3 "$OUT/install_dry_run_2604.txt"
fi
grep -q 'phiên bản được hỗ trợ: 26.04' "$OUT/install_dry_run_2604.txt" \
  && ok "Ubuntu 26.04 được nhận là bản được hỗ trợ" || bad "Ubuntu 26.04 không được nhận"
grep -q 'hỗ trợ: 26.04' "$OUT/install_dry_run_2604.txt" && grep -q 'VERSION_ID=26.04' "$OUT/install_dry_run_2604.txt" \
  && ok "log ghi đúng VERSION_ID đọc từ /etc/os-release" || bad "log không ghi VERSION_ID"
OSF22="$OUT/os_release_2204"
printf 'ID=ubuntu\nVERSION_ID="22.04"\nPRETTY_NAME="Ubuntu 22.04 LTS"\n' > "$OSF22"
OS_RELEASE_FILE="$OSF22" bash "$DEPLOY/install.sh" --dry-run > "$OUT/install_dry_run_2204.txt" 2>&1 || true
grep -q '22.04: Postgres 16 phải lấy từ kho PGDG' "$OUT/install_dry_run_2204.txt" \
  && ok "Ubuntu 22.04 được cảnh báo đúng (PGDG + NodeSource)" || bad "Ubuntu 22.04 không được xử lý riêng"
grep -q "include_dir = 'conf.d'" "$I" && ok "install.sh gắn include_dir = 'conf.d'" || bad "thiếu include_dir conf.d"
grep -q 'CREATE EXTENSION IF NOT EXISTS citext' "$I" && ok "install.sh bật extension citext" || bad "thiếu citext"
# T12n: cài timer tự xoá tài khoản quá hạn ở CẢ lần cài đầu (install.sh) và mỗi lần cập nhật
# (activate.sh — update.sh KHÔNG chạy lại install.sh trên VPS đã cài).
grep -q 'ninja-purge.service ninja-purge.timer' "$I" && grep -q 'enable.*ninja-purge.timer' "$I" \
  && ok "install.sh cài + bật ninja-purge.service/.timer" || bad "install.sh chưa cài timer purge"
grep -q 'ninja-purge.timer' "$DEPLOY/activate.sh" && grep -q 'systemctl enable --now ninja-purge.timer' "$DEPLOY/activate.sh" \
  && ok "activate.sh cài + bật timer purge khi cập nhật (không cần chạy lại install.sh)" \
  || bad "activate.sh không cài timer purge → VPS cũ không bao giờ tự xoá tài khoản"
grep -q 'After=postgresql.service ninja-backup.service' "$DEPLOY/systemd/ninja-purge.service" \
  && ok "ninja-purge.service: After=ninja-backup.service (không chạy trước sao lưu)" \
  || bad "ninja-purge.service không đặt After=ninja-backup.service"
grep -q '\.last-ok' "$DEPLOY/backup.sh" && grep -q '\.last-ok' "$DEPLOY/purge.sh" \
  && ok "purge.sh chỉ tự xoá khi hôm nay đã có sao lưu thành công (marker .last-ok)" \
  || bad "thiếu marker sao lưu → purge có thể xoá khi chưa sao lưu"
grep -q -- '--dry-run' "$DEPLOY/purge.sh" && grep -q -- '--dry-run' "$DEPLOY/../admin/purge.js" \
  && ok "purge có --dry-run in danh sách sẽ xoá (sh + node)" || bad "purge thiếu --dry-run"
grep -q 'db/migrate.js' "$DEPLOY/activate.sh" && ok "activate.sh chạy migrate" || bad "activate.sh không migrate"
grep -q 'npm ci --omit=dev' "$DEPLOY/activate.sh" && ok "activate.sh cài npm ci --omit=dev" || bad "activate.sh không npm ci --omit=dev"
grep -q 'systemctl stop ninja-game.service' "$DEPLOY/activate.sh" && ok "activate.sh dừng game (chờ ghi xong) trước khi start" || bad "activate.sh không dừng game trước khi start"
grep -q 'ufw allow "${SSH_PORT}/tcp"' "$I" && ok "ufw: mở cổng SSH" || bad "ufw không mở SSH (tự khoá ra ngoài)"
grep -q 'ufw allow "${GAME_PORT}/tcp"' "$I" && ok "ufw: mở cổng game" || bad "ufw không mở cổng game"
grep -q 'ufw --force enable' "$I" && ok "ufw: bật tường lửa" || bad "ufw không bật"
grep -q 'PermitRootLogin prohibit-password' "$I" && ok "SSH: root chỉ vào bằng khoá (prohibit-password)" \
  || bad "SSH không tắt đăng nhập root bằng mật khẩu"
grep -q 'PasswordAuthentication no' "$I" && ok "SSH: tắt đăng nhập bằng mật khẩu" || bad "SSH vẫn cho mật khẩu"
grep -q 'sshd -t' "$I" && ok "SSH: kiểm cấu hình sshd trước khi reload (chống tự khoá ra ngoài)" \
  || bad "SSH không kiểm sshd -t trước khi reload"
grep -q '/root/.ssh/authorized_keys' "$I" && ok "SSH: chỉ tắt mật khẩu khi root đã có khoá" \
  || bad "SSH tắt mật khẩu không có chốt authorized_keys"
grep -q 'mkswap' "$I" && grep -q '/etc/fstab' "$I" && ok "swap: tạo /swapfile + ghi fstab (bật lại sau reboot)" || bad "thiếu swap"
grep -q 'KEEP_BACKUPS=14' "$DEPLOY/common.sh" && ok "sao lưu: giữ 14 bản" || bad "số bản sao lưu không phải 14"
grep -q 'pg_dump' "$DEPLOY/backup.sh" && grep -q 'pg_restore --list' "$DEPLOY/backup.sh" \
  && ok "backup.sh: pg_dump + kiểm đọc lại bằng pg_restore --list" || bad "backup.sh thiếu pg_dump/kiểm đọc lại"
grep -q 'ổ đĩa chỉ còn' "$DEPLOY/backup.sh" && ok "backup.sh cảnh báo khi ổ 20 GB gần đầy (< 1 GB trống)" \
  || bad "backup.sh không cảnh báo ổ đầy"
grep -q 'vmstat 1 2' "$DEPLOY/verify.sh" && ok "verify.sh đo CPU% toàn máy của VPS (không chỉ RSS)" || bad "verify.sh không đo CPU"
grep -q 'CPU toàn máy đỉnh' "$DEPLOY/verify.sh" && ok "verify.sh in CPU đỉnh trong bảng cuối" || bad "verify.sh không in CPU"
grep -q 'reverse_proxy 127.0.0.1' "$DEPLOY/tls.sh" && ok "tls.sh: Caddy reverse proxy về loopback (https + wss)" || bad "tls.sh thiếu reverse proxy"
grep -q 'ufw allow 443/tcp' "$DEPLOY/tls.sh" && ok "tls.sh: mở 443 (https/wss)" || bad "tls.sh không mở 443"

R=$DEPLOY/README.md
grep -q -- '-L 8890:127.0.0.1:8890' "$R" && ok "README: lệnh mở admin qua ssh -L 8890:127.0.0.1:8890" || bad "README thiếu lệnh ssh -L"
grep -qE 'ssh-copy-id|authorized_keys' "$R" && ok "README: bước thêm khoá SSH" || bad "README thiếu bước thêm khoá SSH"
grep -q 'NINJA_VPS' "$R" && ok "README: dùng biến NINJA_VPS cho địa chỉ VPS (không ghi IP vào repo)" \
  || bad "README không dùng NINJA_VPS"
grep -q '.ssh/ninja_vps_ed25519' "$R" && ok "README: nêu khoá triển khai ~/.ssh/ninja_vps_ed25519" \
  || bad "README không nêu khoá triển khai"
grep -qE 'Onidel|TP\. Hồ Chí Minh|2 GB' "$R" && ok "README: ghi rõ VPS Onidel 2 GB Ubuntu 24.04" || bad "README thiếu thông tin VPS"
if grep -q 'update.sh --host' "$R"; then bad "README vẫn hướng dẫn --host (nên dùng NINJA_VPS)"; else ok "README chỉ dùng NINJA_VPS, không hướng dẫn --host"; fi
grep -q 'restore.sh --check' "$R" && ok "README: cách kiểm khôi phục" || bad "README thiếu kiểm khôi phục"

# Không có bí mật nào viết trong repo (mật khẩu phải sinh trên VPS).
if grep -rnE '^[[:space:]]*(export[[:space:]]+)?PGPASSWORD=["'"'"']?[A-Za-z0-9]' "$DEPLOY"/*.sh 2>/dev/null | grep -q .; then
  bad "có mật khẩu viết cứng trong script deploy"
else
  ok "không có mật khẩu viết cứng trong script deploy"
fi
if grep -rnE '\b(log|echo)[[:space:]]+[^>]*\$(KPASS|ADMIN_PASS|PGPASSWORD)\b' "$DEPLOY"/*.sh 2>/dev/null | grep -q .; then
  bad "có chỗ IN mật khẩu ra log/màn hình"
else
  ok "không in mật khẩu ra log/màn hình"
fi
grep -q "tr -dc 'A-Za-z0-9' < /dev/urandom" "$DEPLOY/common.sh" \
  && bad "rand_password dùng 'tr < /dev/urandom | head -c' (SIGPIPE giết script dưới set -o pipefail)" \
  || ok "rand_password không mắc bẫy SIGPIPE của pipefail"

# install.sh --dry-run: chạy được trên máy dev, không đổi gì.
echo
echo "== 5. install.sh --dry-run (không cần VPS, không sudo) =="
INS_OUT="$OUT/install_dry_run.txt"
if bash "$DEPLOY/install.sh" --dry-run > "$INS_OUT" 2>&1; then
  ok "install.sh --dry-run chạy hết các bước (không đổi máy)"
else
  bad "install.sh --dry-run lỗi (xem $INS_OUT)"; tail -5 "$INS_OUT"
fi
grep -q 'db.env' "$INS_OUT" && ok "install.sh --dry-run có bước sinh db.env" || bad "thiếu bước db.env"
grep -q 'ufw' "$INS_OUT" && ok "install.sh --dry-run có bước ufw" || bad "thiếu bước ufw"
TLS_OUT="$OUT/tls_dry_run.txt"
if bash "$DEPLOY/tls.sh" game.example.com --dry-run > "$TLS_OUT" 2>&1; then
  ok "tls.sh --dry-run chạy hết các bước (không cần VPS + tên miền)"
else
  bad "tls.sh --dry-run lỗi (xem $TLS_OUT)"; tail -3 "$TLS_OUT"
fi
for step in 'ghi /etc/caddy/Caddyfile' 'ufw allow 80/tcp' 'ufw allow 443/tcp' 'ninja-game.service.d/tls.conf' 'systemctl restart ninja-game' 'caddy validate'; do
  grep -qF -- "$step" "$TLS_OUT" && ok "tls.sh --dry-run có bước: $step" || bad "tls.sh --dry-run thiếu bước: $step"
done
grep -q 'activate.sh' "$INS_OUT" && ok "install.sh --dry-run giao bước npm ci/migrate/khởi động cho activate.sh" \
  || bad "install.sh --dry-run không chạy activate.sh"
[ ! -e /opt/ninja ] && ok "dry-run KHÔNG tạo /opt/ninja trên máy này" || skip "/opt/ninja đã tồn tại sẵn trên máy"

echo
printf 'TỔNG: %d PASS, %d FAIL, %d SKIP\n' "$passes" "$fails" "$skips"
[ "$fails" = 0 ] || exit 1
