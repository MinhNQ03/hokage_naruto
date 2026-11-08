#!/usr/bin/env bash
# Hằng số + hàm dùng chung cho bộ triển khai (T9). KHÔNG chứa bí mật: mật khẩu Postgres chỉ nằm
# trong $CONF_DIR/db.env trên VPS (chmod 600, sinh bằng script này, không bao giờ in ra).
#
# File này được các script khác `source`. Mọi thao tác thay đổi hệ thống đi qua `run` / `write_file`
# để `install.sh --dry-run` in ra đúng những gì sẽ làm mà không đổi gì trên máy.
set -euo pipefail

APP=ninja                                   # tên hệ thống (user, thư mục, service)
APP_USER=ninja
APP_DIR=/opt/ninja                          # ~ của user ninja; code + db.env nằm ở đây
CONF_DIR="$APP_DIR/.config/ninja-game"      # db/config.js đọc ~/.config/ninja-game/db.env
DB_ENV="$CONF_DIR/db.env"
ETC_DIR=/etc/ninja-game
DEPLOY_ENV="$ETC_DIR/deploy.env"            # cổng + phiên bản Node/Postgres (không có mật khẩu)
INSTALL_MARK="$ETC_DIR/installed"
BACKUP_DIR=/var/backups/ninja-game
HOTFIX_DIR=/var/lib/ninja/hotfix            # T14: dữ liệu cập nhật nóng (symlink current), ngoài code
KEEP_BACKUPS=14
GAME_PORT=8899                              # cổng auth HTTP + WebSocket của game (ufw mở cổng này)
ADMIN_PORT=8890                             # GM console: CHỈ 127.0.0.1, vào bằng ssh -L
NODE_MAJOR=22                               # Node LTS
PG_MAJOR=16
SWAP_MB=2048

if [ -t 1 ]; then C_OK=$'\033[32m'; C_WARN=$'\033[33m'; C_ERR=$'\033[31m'; C_OFF=$'\033[0m'; else C_OK=; C_WARN=; C_ERR=; C_OFF=; fi
log()  { printf '%s[%s]%s %s\n' "$C_OK" "$(basename "$0")" "$C_OFF" "$*"; }
warn() { printf '%s[%s] CẢNH BÁO:%s %s\n' "$C_WARN" "$(basename "$0")" "$C_OFF" "$*" >&2; }
die()  { printf '%s[%s] LỖI:%s %s\n' "$C_ERR" "$(basename "$0")" "$C_OFF" "$*" >&2; exit 1; }
step() { printf '\n== %s ==\n' "$*"; }

DRY=${DRY:-0}
run() {
  if [ "$DRY" = 1 ]; then log "  (dry-run) $*"; return 0; fi
  "$@"
}
# run_sh: chuỗi shell (cần cho pipe/redirect); dry-run chỉ in ra.
run_sh() {
  if [ "$DRY" = 1 ]; then log "  (dry-run) $*"; return 0; fi
  bash -c "$*"
}

need_root() { [ "$(id -u)" = 0 ] || die "phải chạy bằng root: sudo bash $0 ${*:-}"; }

# Ghi file cấu hình: chỉ ghi khi nội dung ĐỔI (chạy lại install.sh không restart dịch vụ vô ích).
#   write_file <đường-dẫn> <mode> [owner] <<'EOF' ... EOF
write_file() {
  local path=$1 mode=${2:-644} owner=${3:-root:root} tmp
  tmp="$(mktemp)"
  cat > "$tmp"
  if [ -f "$path" ] && cmp -s "$tmp" "$path"; then
    rm -f "$tmp"; log "  giữ nguyên $path (không đổi)"; return 0
  fi
  if [ "$DRY" = 1 ]; then log "  (dry-run) ghi $path (mode $mode, $owner, $(wc -c < "$tmp") byte)"; rm -f "$tmp"; CHANGED=1; return 0; fi
  install -m "$mode" -o "${owner%%:*}" -g "${owner##*:}" "$tmp" "$path"
  rm -f "$tmp"; CHANGED=1; log "  đã ghi $path"
}

# Nạp cổng/phiên bản đã chốt (nếu đã cài trước đó) để chạy lại không đổi cổng.
load_deploy_env() {
  if [ -f "$DEPLOY_ENV" ]; then
    # shellcheck disable=SC1090
    . "$DEPLOY_ENV"
  fi
}

# Nạp thông tin Postgres (PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD). KHÔNG in nội dung file này.
# NINJA_DB_ENV trỏ file khác (giống work/server/db/config.js) — dùng khi chạy thử trên máy dev.
load_db_env() {
  DB_ENV=${NINJA_DB_ENV:-$DB_ENV}
  [ -f "$DB_ENV" ] || die "chưa có $DB_ENV — chạy install.sh trên VPS trước"
  local mode k kv keep=()
  mode=$(stat -c '%a' "$DB_ENV")
  [ "$mode" = 600 ] || warn "$DB_ENV có mode $mode (phải là 600, chỉ user ninja đọc được)"
  # Biến môi trường ĐÃ CÓ đè file — giống work/server/db/config.js (dùng để chạy thử trên máy dev).
  for k in PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD; do
    if [ -n "${!k:-}" ]; then keep+=("$k=${!k}"); fi
  done
  set -a
  # shellcheck disable=SC1090
  . "$DB_ENV"
  set +a
  for kv in ${keep[@]+"${keep[@]}"}; do export "$kv"; done
  : "${PGDATABASE:=ninja}"
  : "${PGHOST:=127.0.0.1}"
  : "${PGPORT:=5432}"
  : "${PGUSER:=ninja}"
  # pg_dump/psql/restore cần PGPASSWORD trong môi trường, không truyền qua dòng lệnh (không lộ `ps`).
  export PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD
}

# Mật khẩu ngẫu nhiên 32 ký tự [A-Za-z0-9] — an toàn trong URL và trong file .env.
# (không dùng `tr < /dev/urandom | head -c` : head đóng ống → SIGPIPE → `set -o pipefail` làm script chết)
rand_password() {
  local p
  p=$(openssl rand -hex 24 2>/dev/null || head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
  printf '%s' "${p:0:32}"
}

# psql bằng superuser của Postgres (cài đặt lần đầu: tạo role/database/extension).
psql_super() {
  if command -v runuser >/dev/null 2>&1; then
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -X "$@"
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -X "$@"
  fi
}

# Chạy lệnh với quyền của user game (runuser luôn có trên Ubuntu; sudo chỉ là dự phòng).
as_app() {
  if command -v runuser >/dev/null 2>&1; then
    runuser -u "$APP_USER" -- "$@"
  else
    sudo -u "$APP_USER" -- "$@"
  fi
}

# Chờ cổng HTTP trả lời (health check sau khi restart).
wait_http() {
  local url=$1 timeout=${2:-60} i=0
  while [ "$i" -lt "$timeout" ]; do
    if curl -fsS -m 2 -o /dev/null "$url" 2>/dev/null; then return 0; fi
    i=$((i + 1)); sleep 1
  done
  return 1
}
