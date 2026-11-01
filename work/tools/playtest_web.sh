#!/usr/bin/env bash
# Mở bản web CHƠI THỬ cho người dùng từ một thư mục code (mặc định worktree master), KHÔNG đụng bản
# đang chơi của người dùng (8080/8899, DB ninja):
#   mock riêng  MOCK_PORT (mặc định 8995)  + DB ninja_test, schema riêng `playtest` (giữ dữ liệu giữa các lần)
#   client riêng CLIENT_PORT (8095)        -> http://127.0.0.1:8095/index.html
#   tunnel (tuỳ chọn TUNNEL=1): tunnel_gateway trên GATE_PORT (8096) + cloudflared quick tunnel -> link https
#
#   bash work/tools/playtest_web.sh start|stop|status
# Log + pid: work/server/.playtest/ (gitignore).
set -u
cmd=${1:-status}
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=$(cd "$HERE/.." && pwd)
MOCK_PORT=${MOCK_PORT:-8995}; CLIENT_PORT=${CLIENT_PORT:-8095}; GATE_PORT=${GATE_PORT:-8096}
SCHEMA=${PLAYTEST_SCHEMA:-playtest}
LOGD="$WORK/server/.playtest"; mkdir -p "$LOGD"
PIDS="$LOGD/pids"
CF=${CLOUDFLARED:-$HOME/.local/bin/cloudflared}

up() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

case "$cmd" in
start)
  for p in "$MOCK_PORT" "$CLIENT_PORT"; do up "$p" && { echo "cổng $p đang bận — đã chạy? (status)"; exit 1; }; done
  [ "$MOCK_PORT" = 8899 ] && { echo "không dùng 8899"; exit 2; }
  ( set -a; . "$HOME/.config/ninja-game/db.env"; set +a
    PGDATABASE=ninja_test psql -qc "create schema if not exists $SCHEMA" ) || exit 1
  export PGDATABASE=ninja_test PGOPTIONS="-c search_path=$SCHEMA,public"
  ( cd "$WORK/server" && node db/migrate.js > "$LOGD/migrate.log" 2>&1 ) || { echo "migrate lỗi: work/server/playtest_migrate.log"; exit 1; }
  : > "$PIDS"
  ( cd "$WORK/server" && MOCK_PORT=$MOCK_PORT MOCK_RESET=0 nohup node index.js > "$LOGD/mock.log" 2>&1 & echo "mock $!" >> "$PIDS" )
  ( nohup node "$HERE/static_client.js" "$CLIENT_PORT" "$MOCK_PORT" > "$LOGD/client.log" 2>&1 & echo "client $!" >> "$PIDS" )
  for i in $(seq 1 50); do up "$MOCK_PORT" && up "$CLIENT_PORT" && break; sleep 0.2; done
  echo "web chơi thử: http://127.0.0.1:$CLIENT_PORT/index.html  (mock $MOCK_PORT, schema $SCHEMA)"
  if [ "${TUNNEL:-0}" = 1 ]; then
    ( nohup node "$HERE/tunnel_gateway.js" "$GATE_PORT" "$MOCK_PORT" > "$LOGD/gateway.log" 2>&1 & echo "gateway $!" >> "$PIDS" )
    ( nohup "$CF" tunnel --no-autoupdate --url "http://127.0.0.1:$GATE_PORT" > "$LOGD/cloudflared.log" 2>&1 & echo "cloudflared $!" >> "$PIDS" )
    for i in $(seq 1 60); do grep -qoE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOGD/cloudflared.log" 2>/dev/null && break; sleep 1; done
    echo "link mạng khác: $(grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOGD/cloudflared.log" | head -1)/index.html"
  fi
  ;;
stop)
  [ -f "$PIDS" ] || { echo "không có gì đang chạy"; exit 0; }
  while read -r name pid; do kill "$pid" 2>/dev/null && echo "dừng $name ($pid)"; done < "$PIDS"
  rm -f "$PIDS"
  ;;
status)
  for p in "$MOCK_PORT:mock" "$CLIENT_PORT:client" "$GATE_PORT:gateway"; do up "${p%%:*}" && echo "${p##*:} :${p%%:*} chạy" || echo "${p##*:} :${p%%:*} tắt"; done
  grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOGD/cloudflared.log" 2>/dev/null | head -1
  ;;
*) echo "usage: $0 start|stop|status"; exit 2 ;;
esac
