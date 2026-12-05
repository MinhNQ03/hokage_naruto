#!/usr/bin/env bash
# CLICK KIT — dựng/dọn MỘT môi trường chơi thử theo SLOT, để nhiều job chạy song song mà không đụng
# 8899/8080/8890 của người dùng hay cổng của job khác.
#
#   bash work/tools/click/env.sh up  <slot>     schema + mock + static client + Chrome (player.js) + admin console
#   bash work/tools/click/env.sh down [<slot>]   dọn SẠCH tiến trình của slot (hoặc mọi slot) — 0 tiến trình còn lại
#   bash work/tools/click/env.sh status [<slot>]
#   bash work/tools/click/env.sh env [<slot>]   in biến môi trường để dùng tay: eval "$(… env 1)"
#
# KHOÁ SLOT (J93): đặt CLICK_SLOT=<slot> thì slot mặc định = CLICK_SLOT và mọi slot khác bị TỪ CHỐI
# (mã thoát 2); `down` không tham số chỉ dọn đúng slot đó. Không đặt biến thì như cũ.
#
# Cổng theo slot (mỗi slot một khối 100 cổng, KHÔNG bao giờ chạm 8899/8080/8095/8995/8890/8891):
#   mock = 30000 + 100·slot, client = +1, chrome/player = +2, admin console = +3
#   slot 1 → 30100/30101/30102/30103   slot 2 → 30200…   slot 3 → 30300…
# Schema Postgres của slot = `c<slot>` trong DB `ninja_test` (KHÔNG bao giờ dùng DB `ninja`).
#
# Dọn dẹp ("dọn theo cwd"): mỗi tiến trình được ghi PID vào $LOGDIR/*.pid; `down` còn quét thêm mọi
# tiến trình có cwd nằm trong ĐÚNG clone này + Chrome có `--user-data-dir=/tmp/player-chrome-<cổng>`,
# nên không bao giờ giết mock/Chrome của job khác. Chạy `down` cả khi `up` thất bại.
set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(cd "$DIR/../.." && pwd)"          # work/
REPO="$(cd "$WORK/.." && pwd)"            # gốc clone
NODE="${NODE:-node}"
DB_NAME="${PGDATABASE:-ninja_test}"
OWNER_USER="click_owner"
OWNER_PASS="click-owner-pass"

die() { echo "LỖI: $*" >&2; exit 1; }
say() { echo "[click] $*"; }

# DB test là luật cứng (sự cố T12a: tool tự nối DB `ninja`): từ chối mọi DB không kết thúc bằng _test.
case "$DB_NAME" in
  *_test) ;;
  *) die "chỉ dùng DB *_test (PGDATABASE=$DB_NAME) — đặt PGDATABASE=ninja_test" ;;
esac

# KHOÁ SLOT (J93): job chạy song song được cấp slot qua biến CLICK_SLOT. Khi biến đó có mặt thì slot
# mặc định = CLICK_SLOT và MỌI slot khác bị TỪ CHỐI (mã thoát 2), để không bao giờ dựng/dọn nhầm môi
# trường của job khác. Không có CLICK_SLOT thì hành vi như cũ.
refuse() { echo "TỪ CHỐI: $*" >&2; exit 2; }

lock_slot() { # lock_slot <slot>
  if [ -n "${CLICK_SLOT:-}" ] && [ "$1" != "$CLICK_SLOT" ]; then
    refuse "CLICK_SLOT=$CLICK_SLOT — bộ click kit CHỈ dùng slot $CLICK_SLOT (thấy slot $1). Bỏ --slot khác hoặc unset CLICK_SLOT."
  fi
}

# Kiểm tra slot + điền vào biến SLOT_ARG (mặc định = CLICK_SLOT khi không truyền).
resolve_slot() {
  if [ $# -ge 1 ] && [ -n "${1:-}" ]; then SLOT_ARG="$1"
  elif [ -n "${CLICK_SLOT:-}" ]; then SLOT_ARG="$CLICK_SLOT"
  else die "thiếu <slot> (1..99), vd: bash work/tools/click/env.sh up 1"; fi
  case "$SLOT_ARG" in
    ''|*[!0-9]*) die "slot phải là số: '$SLOT_ARG'" ;;
  esac
  [ "$SLOT_ARG" -ge 1 ] && [ "$SLOT_ARG" -le 99 ] || die "slot ngoài 1..99: $SLOT_ARG"
  lock_slot "$SLOT_ARG"
}

set_slot() {
  SLOT="$1"
  MOCK=$((30000 + 100 * SLOT))
  CLIENT=$((MOCK + 1))
  PLAYER=$((MOCK + 2))
  ADMIN=$((MOCK + 3))
  SCHEMA="c$SLOT"
  STATE="$DIR/.env.$SLOT"
  # Log nằm TRONG clone (LESSONS: không ghi log/ảnh bằng chứng vào /tmp — máy tắt là mất);
  # chỉ hồ sơ Chrome tạm mới để ở /tmp.
  LOGDIR="${CLICK_LOGDIR:-$DIR/logs/$SLOT}"
}

state_get() { # state_get <key>
  [ -f "$STATE" ] || return 0
  $NODE -e 'const f=process.argv[1],k=process.argv[2];try{const o=JSON.parse(require("fs").readFileSync(f,"utf8"));const v=o[k];process.stdout.write(v===undefined?"":String(v))}catch(e){}' "$STATE" "$1"
}

port_busy() { # 0 = có người nghe, 1 = trống
  $NODE -e '
    const net=require("net");const p=Number(process.argv[1]);
    const s=net.createServer();
    s.once("error",()=>process.exit(0));
    s.once("listening",()=>s.close(()=>process.exit(1)));
    s.listen(p,"127.0.0.1");' "$1"
}

wait_http() { # wait_http <url> <giây> [GET|POST] — /auth của mock chỉ trả lời POST
  local url="$1" secs="${2:-30}" method="${3:-GET}" i
  for i in $(seq 1 $((secs * 4))); do
    if curl -sf -o /dev/null --max-time 2 -X "$method" "$url"; then return 0; fi
    sleep 0.25
  done
  return 1
}

# Bắt đầu một dịch vụ nền: ghi PID vào $LOGDIR/<tên>.pid (chính là PID của node sau `exec`).
#   start_bg <tên> <thư mục> <log> <lệnh…>
start_bg() {
  local name="$1" wd="$2" log="$3"; shift 3
  ( cd "$wd" && exec setsid nohup "$@" >"$log" 2>&1 < /dev/null ) &
  echo $! > "$LOGDIR/$name.pid"
}

pid_of() { # pid_of <tên> — PID còn sống (rỗng nếu không)
  local f="$LOGDIR/$1.pid" p
  [ -f "$f" ] || return 0
  p="$(cat "$f" 2>/dev/null)"
  case "$p" in ''|*[!0-9]*) return 0 ;; esac
  kill -0 "$p" 2>/dev/null && echo "$p"
}

kill_pid() { # kill_pid <pid> <tên ngắn>
  local pid="${1:-}" what="${2:-proc}"
  [ -n "$pid" ] || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  kill -TERM "$pid" 2>/dev/null || true
  local i
  for i in 1 2 3 4 5 6 7 8 9 10; do
    kill -0 "$pid" 2>/dev/null || return 0
    sleep 0.2
  done
  kill -KILL "$pid" 2>/dev/null || true
  say "  kill -9 $what (pid $pid)"
}

# Tiến trình có cwd nằm trong ĐÚNG clone này (bỏ qua process của job khác nếu sandbox chặn /proc).
own_pids() {
  local pid cwd
  for d in /proc/[0-9]*; do
    pid="${d#/proc/}"
    [ "$pid" = "$$" ] && continue
    cwd="$(readlink "$d/cwd" 2>/dev/null)" || continue
    case "$cwd" in
      "$REPO"|"$REPO"/*)
        # 22/11: KHÔNG quét mock Waydroid (slot 39, MOCK_PORT=33900, wd_check.sh) chạy chung clone — env.sh down 41 từng tắt nó giữa trận test.
        tr '\0' '\n' < "$d/environ" 2>/dev/null | grep -qx 'MOCK_PORT=33900' && continue
        echo "$pid" ;;
    esac
  done
}

cmdline_of() { cat "/proc/$1/cmdline" 2>/dev/null | tr '\0' ' '; }

# Chrome của player.js: tiến trình RIÊNG, nhận diện bằng --user-data-dir=/tmp/player-chrome-<cổng>.
kill_player_chrome() { # kill_player_chrome <cổng player>
  local port="$1" pid cmd
  for pid in $(pgrep -f "player-chrome-$port" 2>/dev/null); do
    cmd="$(cmdline_of "$pid")"
    case "$cmd" in *"player-chrome-$port"*) kill_pid "$pid" "chrome(cổng $port)" ;; esac
  done
}

# Tiến trình trong clone này có cmdline khớp mẫu (dự phòng khi mất pid file).
kill_own_matching() { # kill_own_matching <mẫu cmdline>
  local pat="$1" pid cmd
  for pid in $(own_pids); do
    cmd="$(cmdline_of "$pid")"
    case "$cmd" in *"$pat"*) kill_pid "$pid" "$pat" ;; esac
  done
}

cleanup_slot() {
  local s="$1" keep_schema="${2:-0}"
  set_slot "$s"
  say "dọn slot $s (cổng $MOCK–$ADMIN, schema $SCHEMA)"
  # 1. Chrome/player trước (đóng ống CDP cho Chrome tự thoát), rồi client, admin, cuối cùng mock.
  kill_pid "$(pid_of player)" "player.js (chrome $PLAYER)"
  kill_player_chrome "$PLAYER"
  kill_own_matching "work/tools/player.js $PLAYER"
  kill_pid "$(pid_of client)" "static_client ($CLIENT)"
  kill_own_matching "work/tools/static_client.js $CLIENT"
  kill_pid "$(pid_of admin)" "admin console ($ADMIN)"
  # 2. Mock: /__shutdown (GET, chỉ có ở MOCK_TEST=1) để nó ghi xong persist rồi thoát êm.
  if port_busy "$MOCK"; then
    curl -sf --max-time 5 "http://127.0.0.1:$MOCK/__shutdown" >/dev/null 2>&1 || true
    local i
    for i in $(seq 1 40); do port_busy "$MOCK" || break; sleep 0.25; done
  fi
  kill_pid "$(pid_of mock)" "mock ($MOCK)"
  # 3. Tiến trình còn lại của kit trong clone này (mock có cwd = work/server).
  local pid cwd
  for pid in $(own_pids); do
    cwd="$(readlink "/proc/$pid/cwd" 2>/dev/null)"
    case "$cwd" in
      "$REPO/work/server"|"$REPO/work/server/") kill_pid "$pid" "mock($cwd)" ;;
    esac
  done
  kill_own_matching "work/tools/player.js $PLAYER"
  kill_own_matching "work/tools/static_client.js $CLIENT"
  kill_player_chrome "$PLAYER"
  rm -rf "/tmp/player-chrome-$PLAYER" 2>/dev/null || true
  rm -f "$LOGDIR/player.pid" "$LOGDIR/client.pid" "$LOGDIR/admin.pid" "$LOGDIR/mock.pid"
  # 4. Schema riêng của slot (KHÔNG đụng schema của job khác).
  if [ "$keep_schema" != "1" ]; then
    PGDATABASE="$DB_NAME" $NODE "$DIR/db.js" --slot "$s" --sql "DROP SCHEMA IF EXISTS $SCHEMA CASCADE" >/dev/null 2>&1 || \
      say "  (không drop được schema $SCHEMA — bỏ qua)"
  fi
  rm -f "$STATE"
  # 5. Xác nhận sạch: không cổng nào nghe, không tiến trình nào của kit còn sống.
  local left=0 n=0 p
  for p in "$MOCK" "$CLIENT" "$PLAYER" "$ADMIN"; do port_busy "$p" && { say "  CÒN nghe cổng $p"; left=$((left + 1)); }; done
  for pid in $(pgrep -f "player-chrome-$PLAYER" 2>/dev/null); do n=$((n + 1)); done
  local name
  for name in mock client player admin; do [ -n "$(pid_of "$name")" ] && n=$((n + 1)); done
  for pid in $(own_pids); do
    cwd="$(readlink "/proc/$pid/cwd" 2>/dev/null)"
    case "$cwd" in "$REPO/work/server"|"$REPO/work/server/") n=$((n + 1)) ;; esac
  done
  say "slot $s: cổng còn bận = $left, tiến trình của kit còn lại = $n"
  [ "$left" = "0" ] && [ "$n" = "0" ] || return 1
  return 0
}

cmd_up() {
  # J457 (người dùng 30/11): web prod chạy WEBGL (build_web.sh ép renderMode 0). Test bằng Canvas từng bỏ sót lỗi chỉ có ở
  # WebGL (J456c vá nhầm Canvas, làng prod vẫn vỡ hình). CHẶN CỨNG: trang test phải là WebGL như prod.
  local page="$REPO/work/client/${CLICK_PAGE:-index.html}"
  if ! grep -q "renderMode: 0" "$page" 2>/dev/null; then
    echo "[click] TỪ CHỐI: $page không phải renderMode 0 (WebGL như web prod). Sửa trang, đừng test bằng Canvas." >&2
    exit 2
  fi
  resolve_slot "$@"; set_slot "$SLOT_ARG"
  # Đã lên rồi thì TÁI DÙNG (LESSONS: tái dùng môi trường đang chạy thay vì dựng lại).
  if [ -f "$STATE" ] && [ "$(state_get schema)" = "$SCHEMA" ] \
     && curl -sf -o /dev/null --max-time 2 -X POST "http://127.0.0.1:$MOCK/auth?api=get_server_list" \
     && curl -sf -o /dev/null --max-time 2 "http://127.0.0.1:$CLIENT/index.html" \
     && curl -sf -o /dev/null --max-time 2 "http://127.0.0.1:$PLAYER/log"; then
    say "slot $SLOT đã chạy — DÙNG LẠI (mock $MOCK, client $CLIENT, chrome $PLAYER, admin $ADMIN, schema $SCHEMA)"
    return 0
  fi
  if [ -f "$STATE" ]; then say "dọn tàn dư của slot $SLOT trước khi dựng"; cleanup_slot "$SLOT" 0 >/dev/null 2>&1 || true; fi
  local p
  for p in "$MOCK" "$CLIENT" "$PLAYER" "$ADMIN"; do
    port_busy "$p" || continue
    die "cổng $p đang bị chiếm — chọn slot khác (1..99)"
  done
  mkdir -p "$LOGDIR"

  # 1. Schema sạch + migration + một tài khoản owner cho console GM của slot này.
  say "schema $SCHEMA (DB $DB_NAME)…"
  PGDATABASE="$DB_NAME" $NODE "$DIR/db.js" --slot "$1" --create >/dev/null || die "không dựng được schema $SCHEMA"
  PGDATABASE="$DB_NAME" PGOPTIONS="-c search_path=$SCHEMA,public" \
    $NODE "$WORK/server/db/migrate.js" >"$LOGDIR/migrate.log" 2>&1 || die "migrate lỗi: xem $LOGDIR/migrate.log"
  PGDATABASE="$DB_NAME" PGOPTIONS="-c search_path=$SCHEMA,public" ADMIN_PASSWORD="$OWNER_PASS" \
    $NODE "$WORK/admin/create_admin.js" "$OWNER_USER" owner >>"$LOGDIR/migrate.log" 2>&1 \
    || die "tạo owner console lỗi: xem $LOGDIR/migrate.log"

  # 2. Mock backend (MOCK_TEST=1 để có /__shutdown + /__metrics).
  # J475: KICK_DUP=0 mặc định — kịch bản bấm vừa mở Chrome vừa gọi WS cùng tài khoản; luật đá phiên trùng (J471) đá Chrome ra.
  say "mock cổng $MOCK…"
  start_bg mock "$WORK/server" "$LOGDIR/mock.log" \
    env KICK_DUP="${KICK_DUP:-0}" MOCK_PORT="$MOCK" MOCK_TEST=1 MOCK_RESET=0 PGDATABASE="$DB_NAME" \
        PGOPTIONS="-c search_path=$SCHEMA,public" $NODE index.js
  wait_http "http://127.0.0.1:$MOCK/auth?api=get_server_list" 40 POST \
    || die "mock không lên: $(tail -5 "$LOGDIR/mock.log" 2>/dev/null)"

  # 3. Static client trỏ về mock của slot (main.js hard-code 127.0.0.1:8899 nên phải rewrite).
  say "client cổng $CLIENT…"
  start_bg client "$REPO" "$LOGDIR/client.log" $NODE work/tools/static_client.js "$CLIENT" "$MOCK"
  wait_http "http://127.0.0.1:$CLIENT/index.html" 30 \
    || die "client không lên: xem $LOGDIR/client.log"

  # 4. Chrome lái bằng player.js (mỗi slot một cổng điều khiển riêng).
  say "chrome (player.js) cổng $PLAYER…"
  start_bg player "$REPO" "$LOGDIR/player.log" \
    $NODE work/tools/player.js "$PLAYER" "http://127.0.0.1:$CLIENT/${CLICK_PAGE:-index.html}"
  wait_http "http://127.0.0.1:$PLAYER/log" 60 \
    || die "player.js không lên: xem $LOGDIR/player.log"

  # 5. Console GM của slot (cho open.js admin:<trang>).
  say "admin console cổng $ADMIN…"
  start_bg admin "$REPO" "$LOGDIR/admin.log" \
    env ADMIN_PORT="$ADMIN" PGDATABASE="$DB_NAME" PGOPTIONS="-c search_path=$SCHEMA,public" \
        $NODE work/admin/server.js
  wait_http "http://127.0.0.1:$ADMIN/api/me" 30 \
    || say "  (console chưa lên — open.js admin:* sẽ báo lỗi; xem $LOGDIR/admin.log)"

  $NODE -e '
    const fs=require("fs");
    const [f,slot,mock,client,player,admin,schema,db,logs,owner,pass] = process.argv.slice(1);
    const pid=(n)=>{try{return Number(fs.readFileSync(logs+"/"+n+".pid","utf8").trim())||null}catch(e){return null}};
    fs.writeFileSync(f, JSON.stringify({
      slot:Number(slot), mock:Number(mock), client:Number(client), player:Number(player), admin:Number(admin),
      schema, db, logs, owner:{user:owner,pass},
      pids:{mock:pid("mock"),client:pid("client"),player:pid("player"),admin:pid("admin")},
      started_at:new Date().toISOString()}, null, 2)+"\n");' \
    "$STATE" "$SLOT" "$MOCK" "$CLIENT" "$PLAYER" "$ADMIN" "$SCHEMA" "$DB_NAME" "$LOGDIR" "$OWNER_USER" "$OWNER_PASS"

  say "SẴN SÀNG slot $SLOT: mock=$MOCK client=$CLIENT chrome=$PLAYER admin=$ADMIN schema=$SCHEMA db=$DB_NAME"
  say "  log: $LOGDIR   dọn: bash work/tools/click/env.sh down $SLOT"
}

cmd_down() {
  # Có CLICK_SLOT ⇒ chỉ dọn ĐÚNG slot của mình, không bao giờ quét slot của job khác.
  if [ $# -ge 1 ] && [ -n "${1:-}" ]; then
    resolve_slot "$1"; cleanup_slot "$SLOT_ARG" 0 || die "slot $SLOT_ARG chưa sạch hẳn (xem thông báo ở trên)"
    say "slot $SLOT_ARG đã dọn: 0 tiến trình, 0 cổng"
    return 0
  fi
  if [ -n "${CLICK_SLOT:-}" ]; then
    resolve_slot; cleanup_slot "$SLOT_ARG" 0 || die "slot $SLOT_ARG chưa sạch hẳn"
    say "slot $SLOT_ARG đã dọn: 0 tiến trình, 0 cổng (CLICK_SLOT ⇒ không dọn slot khác)"
    return 0
  fi
  local f s any=0
  for f in "$DIR"/.env.*; do
    [ -f "$f" ] || continue
    s="${f##*.}"
    case "$s" in *[!0-9]*) continue ;; esac
    any=1
    cleanup_slot "$s" 0 || die "slot $s chưa sạch hẳn"
  done
  [ "$any" = "1" ] || say "không có state file nào — không có gì để dọn"
}

cmd_status() {
  resolve_slot "$@"; set_slot "$SLOT_ARG"
  if [ -f "$STATE" ]; then cat "$STATE"; else say "slot $SLOT chưa dựng (không có $STATE)"; fi
}

cmd_env() {
  resolve_slot "$@"; set_slot "$SLOT_ARG"
  echo "export CLICK_SLOT=$SLOT"
  echo "export MOCK_PORT=$MOCK"
  echo "export CLICK_CLIENT_PORT=$CLIENT"
  echo "export CLICK_PLAYER_PORT=$PLAYER"
  echo "export CLICK_ADMIN_PORT=$ADMIN"
  echo "export GAME_TEST_SCHEMA=$SCHEMA"
  echo "export PGOPTIONS='-c search_path=$SCHEMA,public'"
  echo "export PGDATABASE='$DB_NAME'"
}

case "${1:-}" in
  up) shift; cmd_up "$@" ;;
  down) shift; cmd_down "$@" ;;
  status) shift; cmd_status "${1:-1}" ;;
  env) shift; cmd_env "$@" ;;
  *)
    echo "dùng: bash work/tools/click/env.sh up|down|status|env <slot 1..99>" >&2
    exit 2 ;;
esac
