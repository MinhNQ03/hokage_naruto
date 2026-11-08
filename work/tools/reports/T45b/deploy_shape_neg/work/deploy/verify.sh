#!/usr/bin/env bash
# Kiểm server SAU khi triển khai (T9) — chạy TỪ MÁY DEV, trỏ vào VPS thật:
#
#   NINJA_VPS=<ip> bash work/deploy/verify.sh            # đủ bộ: journey + multi + tải 100 bot × 3 server × 3 phút
#   NINJA_VPS=<ip> bash work/deploy/verify.sh --quick    # 20 s tải, để thử nhanh sau mỗi lần cập nhật
#   ... --max-p95 300 --max-rss 900                      # đổi ngưỡng (mặc định p95 < 200 ms, RSS < 900 MB)
#   bash work/deploy/verify.sh --dry-run                 # in ra sẽ chạy gì (không đụng mạng)
#   bash work/deploy/verify.sh --self-test --game-port N # chạy CẢ pipeline trên mock ở máy này (test)
#
# Cách làm: mở SSH tunnel tới cổng game (và cổng Postgres) của VPS rồi dùng lại đúng các công cụ của
# regress — journey.js (hành trình người mới), multi.js (N người chơi song song + đối chiếu ledger),
# load_test.js (tải thật 100 bot/server × 3 server). Nhờ vậy KHÔNG phải sửa các công cụ đó và không mở
# thêm cổng nào trên VPS (Postgres vẫn chỉ nghe localhost).
#
# Ngưỡng (yêu cầu T9): p95 < 200 ms, 0 lỗi bất thường; RSS đỉnh của tiến trình game < 900 MB
# (MemoryMax=1G). RSS/CPU/load của VPS lấy qua ssh trong lúc chạy tải, in ở bảng cuối.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

HOST=${NINJA_VPS:-}
IDENTITY=""
SSH_BIN=${SSH_BIN:-ssh}
PORT=22
BOTS=100
SERVERS=3
DURATION_MS=180000
RAMP_MS=20000
MAX_P95=200                            # ngưỡng p95 (ms) — yêu cầu T9
MAX_RSS=900                            # ngưỡng RSS đỉnh của tiến trình game (MB) — dưới MemoryMax=1G
LPORT=${DEPLOY_VERIFY_LPORT:-18899}    # cổng local của tunnel game (không đụng 8899/8890/8080)
LPORT_DB=${DEPLOY_VERIFY_LPORT_DB:-15432}
QUICK=0
DRY=0
SELFTEST=0
GAME_PORT_OVERRIDE=""
SKIP_JOURNEY=0
SKIP_LOAD=0
OUT=$REPO/work/tools/reports/T9/verify

usage() { sed -n '2,22p' "$0"; exit "${1:-0}"; }
while [ $# -gt 0 ]; do
  case "$1" in
    --host) HOST=${2:-}; shift ;;
    --identity|-i) IDENTITY=${2:-}; shift ;;
    --port) PORT=${2:-}; shift ;;
    --bots) BOTS=${2:-}; shift ;;
    --servers) SERVERS=${2:-}; shift ;;
    --duration) DURATION_MS=$((${2:-180} * 1000)); shift ;;
    --quick) QUICK=1 ;;
    --max-p95) MAX_P95=${2:-200}; shift ;;
    --max-rss) MAX_RSS=${2:-900}; shift ;;
    --local-port) LPORT=${2:-}; shift ;;
    --db-port) LPORT_DB=${2:-}; shift ;;
    --game-port) GAME_PORT_OVERRIDE=${2:-}; shift ;;
    --skip-journey) SKIP_JOURNEY=1 ;;
    --skip-load) SKIP_LOAD=1 ;;
    --self-test) SELFTEST=1; HOST=127.0.0.1; SKIP_LOAD=${SKIP_LOAD:-0} ;;
    --dry-run) DRY=1 ;;
    -h|--help) usage 0 ;;
    *) die "tham số lạ: $1 (xem --help)" ;;
  esac
  shift
done
[ "$QUICK" = 1 ] && DURATION_MS=20000
if [ "$SELFTEST" != 1 ] && [ "$DRY" != 1 ]; then
  [ -n "$HOST" ] || die "chưa có địa chỉ VPS — đặt NINJA_VPS=<ip> (hoặc --host root@<ip>; --self-test để chạy thử ở máy này)"
fi
if [ "$SELFTEST" != 1 ] && [ -n "$HOST" ]; then
  DEFAULT_IDENTITY="$HOME/.ssh/ninja_vps_ed25519"
  if [ -z "$IDENTITY" ] && [ -f "$DEFAULT_IDENTITY" ]; then IDENTITY=$DEFAULT_IDENTITY; fi
  case "$HOST" in *@*) : ;; *) HOST="root@$HOST" ;; esac
fi
mkdir -p "$OUT"

# ---------------------------------------------------------------- tiện ích
FAILS=0; CHECKS=0
ok()   { printf 'PASS  %s\n' "$*"; CHECKS=$((CHECKS + 1)); }
bad()  { printf 'FAIL  %s\n' "$*"; CHECKS=$((CHECKS + 1)); FAILS=$((FAILS + 1)); }
warn_() { printf 'CẢNH BÁO: %s\n' "$*" >&2; }

SSH_OPTS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -p "$PORT")
[ -n "$IDENTITY" ] && SSH_OPTS+=(-i "$IDENTITY" -o IdentitiesOnly=yes)
remote() { "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "$@"; }

# Chạy lệnh trên VPS (hoặc ngay trên máy này khi --self-test / --dry-run) và lấy stdout.
rsh() {
  if [ "$SELFTEST" = 1 ]; then bash -c "$*"; else remote "$*"; fi
}

# Mẫu "RSS(MB) load1 RAM_trống(MB) CPU%" của tiến trình game (đo trong lúc chạy tải).
sample_vps() {
  if [ "$SELFTEST" = 1 ]; then
    # self-test: mock chạy ngay trên máy này — tìm đúng tiến trình node đang nghe cổng game (đọc
    # /proc/<pid>/environ, chỉ đọc tiến trình của chính mình). DEPLOY_VERIFY_MOCK_PID để chỉ định tay.
    RPID=${DEPLOY_VERIFY_MOCK_PID:-}
    if [ -z "$RPID" ]; then
      for d in /proc/[0-9]*/environ; do
        [ -r "$d" ] || continue
        if tr '\0' '\n' < "$d" 2>/dev/null | grep -qx "MOCK_PORT=$GAME_PORT"; then RPID=${d#/proc/}; RPID=${RPID%/environ}; break; fi
      done
    fi
    rss=$(ps -o rss= -p "${RPID:-0}" 2>/dev/null | awk '{printf "%d", $1/1024}')
    load=$(awk '{print $1}' /proc/loadavg)
    freem=$(awk '/MemAvailable/{printf "%d", $2/1024}' /proc/meminfo)
    cpu=$(vmstat 1 2 2>/dev/null | tail -1 | awk '{printf "%d", 100 - $15}')
    printf '%s %s %s %s\n' "${rss:-0}" "${load:-0}" "${freem:-0}" "${cpu:-0}"
    return 0
  fi
  # VPS: một lần ssh đo tiến trình node lớn nhất, load, RAM trống và CPU% toàn máy trong 1 giây
  # (vmstat: cột áp cuối là %idle → CPU dùng = 100 - idle).
  remote "rss=\$(ps -C node -o rss= | sort -rn | head -1 | tr -d ' '); \
          [ -n \"\$rss\" ] || rss=0; \
          echo \$((rss / 1024)) \$(awk '{print \$1}' /proc/loadavg) \$(awk '/MemAvailable/{printf \"%d\", \$2/1024}' /proc/meminfo) \$(vmstat 1 2 2>/dev/null | tail -1 | awk '{printf \"%d\", 100 - \$15}')"
}

# ---------------------------------------------------------------- 0. thông tin VPS
step "0/5 Thông tin VPS"
if [ "$DRY" = 1 ]; then
  log "(dry-run) sẽ: ssh ${HOST:-root@<ip-NINJA_VPS>} đọc /etc/os-release, nproc, RAM, /etc/ninja-game/deploy.env, systemctl is-active"
  log "(dry-run) mở tunnel $LPORT→cổng game và $LPORT_DB→5432, chạy journey.js + multi.js + load_test.js"
  log "(dry-run) ngưỡng: p95 < ${MAX_P95} ms, 0 lỗi bất thường, RSS game < ${MAX_RSS} MB; ${BOTS} bot × ${SERVERS} server × $((DURATION_MS / 1000)) s"
  exit 0
fi

if [ "$SELFTEST" = 1 ]; then
  GAME_PORT=${GAME_PORT_OVERRIDE:-$GAME_PORT}
  log "SELF-TEST: chạy trên mock ở máy này (cổng $GAME_PORT), không ssh, không tunnel"
else
  remote true || die "không SSH được tới $HOST — kiểm khoá $IDENTITY"
  OS_NAME=$(rsh 'grep -E "^(PRETTY_NAME|VERSION_ID)=" /etc/os-release | cut -d= -f2- | tr -d "\"" | paste -sd" " -')
  NPROC=$(rsh 'nproc'); RAMV=$(rsh "awk '/MemTotal/{printf \"%d\", \$2/1024}' /proc/meminfo")
  DFREE=$(rsh "df -Pm / | awk 'NR==2{print \$4}'")
  SVC=$(rsh 'systemctl is-active ninja-game 2>/dev/null || true')
  GAME_PORT=$(rsh "sed -n 's/^MOCK_PORT=//p' /etc/ninja-game/deploy.env 2>/dev/null | head -1")
  : "${GAME_PORT:=8899}"
  log "VPS: $OS_NAME | ${NPROC:-?} vCPU | ${RAMV:-?} MB RAM | còn ${DFREE:-?} MB đĩa | ninja-game: ${SVC:-?}"
  log "cổng game trên VPS: $GAME_PORT"
  [ "${SVC:-}" = "active" ] && ok "ninja-game đang chạy trên VPS" || bad "ninja-game KHÔNG chạy (systemctl status ninja-game)"
  [ "${RAMV:-0}" -ge 1700 ] && ok "RAM VPS ≥ 1,7 GB ($RAMV MB)" || warn_ "RAM VPS chỉ $RAMV MB"
  [ "${DFREE:-0}" -ge 2000 ] && ok "ổ đĩa VPS còn ≥ 2 GB ($DFREE MB)" || warn_ "ổ VPS còn ít ($DFREE MB)"
fi
: "${GAME_PORT:=8899}"

# ---------------------------------------------------------------- 1. tunnel + health
step "1/5 SSH tunnel + health check"
TUNNEL_PIDS=()
cleanup() {
  for p in ${TUNNEL_PIDS[@]+"${TUNNEL_PIDS[@]}"}; do kill "$p" 2>/dev/null || true; done
}
trap cleanup EXIT
if [ "$SELFTEST" = 1 ]; then
  TARGET_PORT=$GAME_PORT
  log "SELF-TEST: dùng thẳng 127.0.0.1:$TARGET_PORT (không cần tunnel)"
else
  TARGET_PORT=$LPORT
  "$SSH_BIN" "${SSH_OPTS[@]}" -N -o ExitOnForwardFailure=yes \
    -L "127.0.0.1:${LPORT}:127.0.0.1:${GAME_PORT}" "$HOST" &
  TUNNEL_PIDS+=($!)
  "$SSH_BIN" "${SSH_OPTS[@]}" -N -o ExitOnForwardFailure=yes \
    -L "127.0.0.1:${LPORT_DB}:127.0.0.1:5432" "$HOST" &
  TUNNEL_PIDS+=($!)
  log "tunnel: 127.0.0.1:${LPORT} → VPS:${GAME_PORT}, 127.0.0.1:${LPORT_DB} → VPS:5432"
fi
if wait_http "http://127.0.0.1:${TARGET_PORT}/static/clientConfigData.json" 30; then
  ok "game trả lời qua tunnel (cổng $TARGET_PORT) — người chơi vào được"
else
  bad "game KHÔNG trả lời trên cổng $TARGET_PORT (kiểm ufw/firewall của nhà cung cấp + journalctl -u ninja-game)"
fi
# App native (APK/IPA) tải manifest cập nhật nóng lúc mở; thiếu (404) là app tự thoát ở màn đầu.
HOTV=$(curl -s -m 10 "http://127.0.0.1:${TARGET_PORT}/static/hotfix/vn/version.manifest" | jq -r '.version // empty' 2>/dev/null || true)
if [ -n "$HOTV" ]; then
  ok "manifest cập nhật nóng cho app native (version $HOTV — phải bằng version trong gói pack.sh)"
else
  bad "không có /static/hotfix/vn/version.manifest — app APK/IPA sẽ tự thoát ngay màn đầu"
fi
# Danh sách server phải cho điện thoại địa chỉ WebSocket ĐI ĐƯỢC TỪ NGOÀI (gọi thẳng IP công khai, không
# qua tunnel): 127.0.0.1 ở đây = app báo "Không thể kết nối" sau khi đăng nhập.
if [ "${SELFTEST:-0}" != 1 ]; then
  PUB_IP=${HOST#*@}
  SIP=$(curl -s -m 10 -X POST "http://${PUB_IP}:${GAME_PORT}/auth?api=get_server_list" -d '[]' \
        | jq -r '.servers[0].serverip // empty' 2>/dev/null || true)
  case "$SIP" in
    ""|127.*|localhost*) bad "danh sách server trả địa chỉ WebSocket '$SIP' — điện thoại không nối được" ;;
    *) ok "danh sách server trả địa chỉ WebSocket công khai ($SIP)" ;;
  esac
fi

# Biến môi trường cho các công cụ: trỏ vào tunnel (hoặc mock local khi self-test).
export MOCK_PORT=$TARGET_PORT
if [ "$SELFTEST" = 1 ]; then
  : # DB của mock local: dùng đúng db.env hiện tại (NINJA_DB_ENV/PG* của máy này)
else
  # Thông tin DB lấy từ db.env trên VPS (root đọc được). KHÔNG in mật khẩu ra log.
  DBEF=$(remote 'cat /opt/ninja/.config/ninja-game/db.env')
  export PGDATABASE=$(printf '%s\n' "$DBEF" | sed -n 's/^PGDATABASE=//p' | head -1)
  export PGUSER=$(printf '%s\n' "$DBEF" | sed -n 's/^PGUSER=//p' | head -1)
  export PGPASSWORD=$(printf '%s\n' "$DBEF" | sed -n 's/^PGPASSWORD=//p' | head -1)
  unset DBEF
  export PGHOST=127.0.0.1 PGPORT=$LPORT_DB
  unset PGOPTIONS PGAPPNAME   # biến của job trên máy dev không được lọt sang DB thật của VPS
fi

# ---------------------------------------------------------------- 2. journey.js
step "2/5 journey.js — hành trình người chơi mới trên VPS"
if [ "$SKIP_JOURNEY" = 1 ]; then
  log "bỏ qua theo --skip-journey"
elif [ ! -f "$REPO/work/tools/journey/journey.js" ]; then
  warn_ "không có work/tools/journey/journey.js → bỏ qua"
else
  if ( cd "$REPO/work/tools/journey" && node journey.js > "$OUT/journey.txt" 2>&1 ); then
    JLINE=$(grep -E "PASS|FAIL" "$OUT/journey.txt" | tail -1)
    ok "journey.js xong: ${JLINE:-xem $OUT/journey.txt}"
  else
    bad "journey.js FAIL (xem $OUT/journey.txt)"; grep -E "^FAIL" "$OUT/journey.txt" | head -5
  fi
fi

# ---------------------------------------------------------------- 3. multi.js
step "3/5 multi.js — 5 người chơi song song + đối chiếu ledger"
if [ ! -f "$REPO/work/tools/journey/multi.js" ]; then
  warn_ "không có multi.js → bỏ qua"
else
  if ( cd "$REPO/work/tools/journey" && node multi.js --n=5 > "$OUT/multi.txt" 2>&1 ); then
    ok "multi.js xong: $(grep -cE '^PASS' "$OUT/multi.txt") PASS"
  else
    bad "multi.js FAIL (xem $OUT/multi.txt)"; grep -E "^FAIL" "$OUT/multi.txt" | head -5
  fi
fi

# ---------------------------------------------------------------- 4. load_test (đo RSS/CPU VPS trong lúc chạy)
step "4/5 load_test.js — ${BOTS} bot × ${SERVERS} server × $((DURATION_MS / 1000)) s, ngưỡng p95 < ${MAX_P95} ms"
LOAD_OUT="$OUT/load"
rm -rf "$LOAD_OUT"; mkdir -p "$LOAD_OUT"
if [ "$SKIP_LOAD" = 1 ]; then
  log "bỏ qua theo --skip-load"
else
  : > "$OUT/vps_samples.txt"
  (
    while [ "$(cat "$OUT/load.done" 2>/dev/null || echo 0)" = 0 ]; do
      sample_vps >> "$OUT/vps_samples.txt" 2>/dev/null || true
      sleep 5
    done
  ) &
  SAMPLER=$!
  rm -f "$OUT/load.done"
  LOAD_BOTS=$BOTS LOAD_SERVERS=$SERVERS LOAD_DURATION_MS=$DURATION_MS LOAD_RAMP_MS=$RAMP_MS \
  LOAD_KILL_PCT=0 LOAD_RESTART=0 LOAD_ENFORCE=1 LOAD_MAX_P95=$MAX_P95 LOAD_MAX_ABNORMAL=0 \
  LOAD_OUT="$LOAD_OUT" LOAD_TAG=verify \
    node "$REPO/work/tools/load_test.js" > "$OUT/load.txt" 2>&1 && LOAD_RC=0 || LOAD_RC=$?
  echo 1 > "$OUT/load.done"
  wait "$SAMPLER" 2>/dev/null || true
  SUM=$(grep '^LOAD_SUMMARY' "$OUT/load.txt" | tail -1)
  P95=$(printf '%s' "${SUM:-}" | sed -n 's/.* p95=\([0-9.]*\).*/\1/p')
  ABN=$(printf '%s' "${SUM:-}" | sed -n 's/.* abnormal=\([0-9]*\).*/\1/p')
  if [ "${LOAD_RC:-1}" = 0 ]; then
    ok "tải ${BOTS}×${SERVERS} hợp lệ: p95 ${P95:-?} ms, lỗi bất thường ${ABN:-?} (${SUM:-xem $OUT/load.txt})"
  else
    bad "tải KHÔNG đạt ngưỡng (p95 ${P95:-?} ms, lỗi ${ABN:-?}) — xem $OUT/load.txt"
  fi
  if [ -n "${P95:-}" ] && awk -v p="$P95" -v m="$MAX_P95" 'BEGIN{exit !(p < m)}'; then
    ok "p95 ${P95} ms < ${MAX_P95} ms"
  else
    bad "p95 ${P95:-?} ms ≥ ${MAX_P95} ms"
  fi
  [ "${ABN:-1}" = 0 ] && ok "0 lỗi bất thường trong $((DURATION_MS / 1000)) s tải" || bad "${ABN:-?} lỗi bất thường"
fi

# ---------------------------------------------------------------- 5. tổng kết RSS/CPU
step "5/5 Tài nguyên VPS trong lúc chạy tải"
if [ -s "$OUT/vps_samples.txt" ]; then
  read -r RSS_MAX LOAD_MAX FREE_MIN CPU_MAX <<<"$(awk '
    { if ($1+0 > r) r=$1+0; if ($2+0 > l) l=$2+0; if (f==0 || $3+0 < f) f=$3+0; if ($4+0 > c) c=$4+0 }
    END { printf "%d %.2f %d %d", r, l, f, c }' "$OUT/vps_samples.txt")"
  log "mẫu (RSS_MB load1 RAM_trống_MB CPU%) — $(wc -l < "$OUT/vps_samples.txt") điểm, mỗi 5 s:"
  awk 'NR==1 || NR%3==0' "$OUT/vps_samples.txt" | sed 's/^/    /' | head -12
  if [ "${RSS_MAX:-0}" -lt "$MAX_RSS" ]; then
    ok "RSS tiến trình game đỉnh ${RSS_MAX} MB < ${MAX_RSS} MB (MemoryMax=1G)"
  else
    bad "RSS tiến trình game đỉnh ${RSS_MAX} MB ≥ ${MAX_RSS} MB — nguy cơ bị MemoryMax giết"
  fi
  log "load average 1 phút cao nhất: ${LOAD_MAX:-?} · RAM trống thấp nhất: ${FREE_MIN:-?} MB · CPU toàn máy đỉnh: ${CPU_MAX:-?} %"
  if [ "${CPU_MAX:-0}" -ge 95 ]; then
    warn_ "CPU chạm ${CPU_MAX} % (1 vCPU = bão hoà) — người chơi sẽ thấy lag dù p95 còn dưới ngưỡng; cân nhắc giảm server/người hoặc nâng gói"
  fi
  if [ "${FREE_MIN:-0}" -lt 100 ]; then warn_ "RAM trống xuống ${FREE_MIN} MB — máy sắp chạm swap, nên giảm số server/người"; fi
else
  warn_ "không lấy được mẫu tài nguyên VPS"
fi

# ---------------------------------------------------------------- kết luận
echo
printf 'TỔNG: %d kiểm tra, %d FAIL — ' "$CHECKS" "$FAILS"
if [ "$FAILS" = 0 ]; then
  printf "PASS (p95 %s ms, %s bot × %s server)\n" "${P95:-?}" "$BOTS" "$SERVERS"
  printf 'Log: %s\n' "$OUT"
  exit 0
fi
printf 'FAIL\nLog: %s\n' "$OUT"
exit 1
