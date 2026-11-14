#!/usr/bin/env bash
# Cài đặt server game trên VPS Ubuntu (mục tiêu: Ubuntu 24.04, 1–2 vCPU, 2 GB RAM, đặt ở VN).
# Chạy trên VPS bằng root; CHẠY LẠI NHIỀU LẦN ĐƯỢC (mọi bước đều kiểm trước khi làm).
#
#   sudo bash /opt/ninja/work/deploy/install.sh
#   sudo bash work/deploy/install.sh --dry-run          # chỉ in ra những gì sẽ làm (không đổi máy)
#   sudo bash work/deploy/install.sh --admin-user hokage_gm   # tạo luôn tài khoản GM owner
#
# Việc nó làm: Node LTS + Postgres 16 (tham số nhẹ cho 2 GB) → user hệ thống `ninja` + /opt/ninja →
# db.env (mật khẩu ngẫu nhiên, chmod 600, KHÔNG in ra) → extension citext + migrate → systemd
# (ninja-game mở cổng game, ninja-admin chỉ 127.0.0.1) → ufw (chỉ SSH + cổng game) → swap 2 GB nếu chưa
# có → sao lưu hằng ngày. Code được đẩy lên bằng work/deploy/update.sh từ máy dev; nếu code chưa có thì
# install.sh cài xong phần hệ thống và báo bước tiếp theo.
#
# KHÔNG chứa bí mật: mật khẩu Postgres sinh ngay trên VPS, chỉ nằm trong /opt/ninja/.config/ninja-game/db.env.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

ADMIN_USER=${ADMIN_USER:-}
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --admin-user) ADMIN_USER=${2:-}; shift ;;
    --admin-password) ADMIN_PASS=${2:-}; shift ;;   # chỉ dùng cho test/CI, tốt hơn là để trống
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) die "tham số lạ: $1 (xem --help)" ;;
  esac
  shift
done
# Tên GM phải ≥ 4 ký tự (luật của admin/lib/auth) — trước đây gm1 bị từ chối âm thầm ở cuối bước cài.
if [ -n "${ADMIN_USER:-}" ] && [ "${#ADMIN_USER}" -lt 4 ]; then echo "LỖI: --admin-user phải có ít nhất 4 ký tự (đang là '$ADMIN_USER')" >&2; exit 2; fi
# --dry-run phải chạy được trên máy dev (không root) để test bộ script mà không cần VPS.
[ "$DRY" = 1 ] || need_root
CHANGED=0

# ---------------------------------------------------------------- 1. kiểm tra máy
step "1/12 Kiểm tra máy đích"
# VPS thuê có thể là Ubuntu 24.04 (LTS hiện tại) hoặc 26.04 (LTS kế tiếp) — mọi bước dưới đây không phụ
# thuộc số phiên bản, chỉ đọc /etc/os-release để báo đúng và áp dụng khác biệt (kho Postgres/Node).
OS_ID=""; OS_VER=""; OS_NAME="không rõ"
# OS_RELEASE_FILE để chạy thử đường đi của bản Ubuntu khác (vd 26.04) mà không cần máy thật.
OS_RELEASE_FILE=${OS_RELEASE_FILE:-/etc/os-release}
if [ -r "$OS_RELEASE_FILE" ]; then
  # shellcheck disable=SC1091
  . "$OS_RELEASE_FILE"
  OS_ID=${ID:-}; OS_VER=${VERSION_ID:-}; OS_NAME=${PRETTY_NAME:-không rõ}
  log "hệ điều hành: $OS_NAME (ID=$OS_ID, VERSION_ID=${OS_VER:-?})"
  if [ "$OS_ID" != "ubuntu" ]; then
    warn "bộ script này viết cho Ubuntu (máy này: $OS_NAME) — vẫn thử tiếp, kiểm lại log từng bước"
  else
    case "$OS_VER" in
      24.04|26.04) log "  phiên bản được hỗ trợ: $OS_VER (24.04 và 26.04 đều chạy được)" ;;
      22.04)       warn "22.04: Postgres 16 phải lấy từ kho PGDG (bước 4), Node từ NodeSource — vẫn chạy được" ;;
      *)           warn "chưa kiểm trên Ubuntu $OS_VER — vẫn thử tiếp (bước 4 tự thêm kho PGDG nếu thiếu Postgres 16)" ;;
    esac
  fi
else
  warn "không đọc được /etc/os-release — vẫn thử tiếp"
fi
RAM_MB=$(awk '/MemTotal/{printf "%d", $2/1024}' /proc/meminfo)
DISK_MB=$(df -Pm / | awk 'NR==2{print $4}')
log "RAM ${RAM_MB} MB, trống ổ đĩa ${DISK_MB} MB, $(nproc 2>/dev/null || echo '?') vCPU (gói thuê: 1 vCPU / 2 GB / 20 GB)"
[ "$RAM_MB" -ge 1700 ] || warn "RAM dưới 2 GB: swap (bước 9) + MemoryMax của systemd sẽ giữ máy không OOM, nhưng theo dõi \"free -m\""
[ "$DISK_MB" -ge 4000 ] || warn "ổ còn dưới 4 GB trống: 14 bản sao lưu + journald 400 MB có thể làm đầy ổ 20 GB"

load_deploy_env
MOCK_PORT=${MOCK_PORT:-$GAME_PORT}
GAME_PORT=$MOCK_PORT
ADMIN_PORT=${ADMIN_PORT:-8890}
log "cổng game ${GAME_PORT}/tcp (auth HTTP + WebSocket), cổng admin ${ADMIN_PORT} (chỉ 127.0.0.1)"

# ---------------------------------------------------------------- 2. gói cơ bản
step "2/12 Gói hệ thống cơ bản"
export DEBIAN_FRONTEND=noninteractive
run apt-get -o DPkg::Lock::Timeout=900 update -qq
run apt-get -o DPkg::Lock::Timeout=900 install -y -qq ca-certificates curl gnupg jq rsync ufw logrotate

# ---------------------------------------------------------------- 3. Node LTS
step "3/12 Node LTS (${NODE_MAJOR}.x)"
NODE_OK=0
if command -v node >/dev/null 2>&1; then
  CUR_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
  [ "$CUR_MAJOR" -ge "$NODE_MAJOR" ] && NODE_OK=1
  log "node hiện có: $(node -v) tại $(command -v node)"
else
  log "chưa có node"
fi
if [ "$NODE_OK" = 1 ]; then
  log "  giữ nguyên node $(node -v)"
else
  # NodeSource: repo chính thức cho Node LTS trên Ubuntu (khoá + danh sách gói). Kho này có thể CHƯA hỗ
  # trợ bản Ubuntu mới (vd 26.04) → quay về nodejs của Ubuntu, miễn là Node >= 18 cho code của game.
  if run_sh "curl -fsSL https://deb.nodesource.com/setup_${NODE_MAJOR}.x | bash -"; then
    run apt-get -o DPkg::Lock::Timeout=900 install -y -qq nodejs
    log "  đã cài node từ NodeSource ${NODE_MAJOR}.x"
  else
    warn "kho NodeSource lỗi/chưa hỗ trợ Ubuntu ${OS_VER} → dùng nodejs của Ubuntu (cần >= 18)"
    run apt-get -o DPkg::Lock::Timeout=900 install -y -qq nodejs npm
  fi
  command -v node >/dev/null 2>&1 || [ "$DRY" = 1 ] || die "cài node thất bại"
  if [ "$DRY" = 0 ]; then
    NODE_NOW=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
    [ "${NODE_NOW:-0}" -ge 18 ] || die "node $(node -v 2>/dev/null) quá cũ (cần >= 18) — cài Node LTS rồi chạy lại"
    log "  node $(node -v) (major ${NODE_NOW} >= 18)"
  fi
fi
[ "$DRY" = 1 ] || command -v npm >/dev/null 2>&1 || die "không có npm (gói nodejs phải kèm npm)"

# ---------------------------------------------------------------- 4. Postgres 16
step "4/12 PostgreSQL (ưu tiên ${PG_MAJOR})"
# Bản Postgres THẬT SỰ dùng = cluster đang có trong /etc/postgresql (Ubuntu 26.04 có thể đã là 17/18).
installed_pg_major() {
  ls -1d /etc/postgresql/*/main 2>/dev/null | sed -n 's#.*/\([0-9][0-9]*\)/main#\1#p' | sort -n | tail -1
}
CUR_PG=$(installed_pg_major || true)
if [ -n "${CUR_PG:-}" ] && [ "$CUR_PG" -ge "$PG_MAJOR" ]; then
  PG_MAJOR=$CUR_PG
  log "  đã có Postgres ${PG_MAJOR} ($(psql --version 2>/dev/null || echo psql))"
else
  # Ubuntu 24.04 có sẵn postgresql-16; 22.04 chỉ có 14 → thêm kho PGDG (apt.postgresql.org).
  CAND=$(apt-cache policy "postgresql-${PG_MAJOR}" 2>/dev/null | awk '/Candidate:/ && !c {print $2; c=1}')
  if [ -z "${CAND:-}" ] || [ "$CAND" = "(none)" ]; then
    log "  kho Ubuntu không có postgresql-${PG_MAJOR} → thử thêm kho PGDG"
    run apt-get -o DPkg::Lock::Timeout=900 install -y -qq postgresql-common
    # (không gọi hàm `warn` trong run_sh: nó chạy ở shell con, không có hàm của common.sh)
    if ! run_sh "yes '' | /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y"; then
      warn "kho PGDG chưa hỗ trợ Ubuntu ${OS_VER} — sẽ dùng bản Postgres của Ubuntu đóng gói"
    fi
    run apt-get -o DPkg::Lock::Timeout=900 update -qq
  fi
  # Cài 16 nếu được; bản Ubuntu mới mà PGDG chưa có 16 thì dùng đúng bản Ubuntu đóng gói (migration
  # của game chạy được từ PG 14 trở lên: citext, jsonb, generated, partial index).
  if run apt-get -o DPkg::Lock::Timeout=900 install -y -qq "postgresql-${PG_MAJOR}" "postgresql-client-${PG_MAJOR}"; then
    :
  else
    warn "không cài được postgresql-${PG_MAJOR} → dùng bản Postgres mà Ubuntu ${OS_VER} đóng gói"
    run apt-get -o DPkg::Lock::Timeout=900 install -y -qq postgresql postgresql-client
    CUR_PG=$(installed_pg_major || true)
    [ -n "${CUR_PG:-}" ] && PG_MAJOR=$CUR_PG
    log "  dùng Postgres ${PG_MAJOR} (bản của Ubuntu)"
  fi
fi
[ "$DRY" = 1 ] || [ -d "/etc/postgresql/${PG_MAJOR}/main" ] || die "không thấy /etc/postgresql/${PG_MAJOR}/main — kiểm tra cài đặt Postgres"
[ "$PG_MAJOR" -ge 14 ] || warn "Postgres ${PG_MAJOR} quá cũ (cần ≥ 14)"
run systemctl enable postgresql
run systemctl start postgresql

# ---------------------------------------------------------------- 5. user + thư mục
step "5/12 User hệ thống ${APP_USER} + ${APP_DIR}"
if id -u "$APP_USER" >/dev/null 2>&1; then
  log "  user ${APP_USER} đã có (home $(getent passwd "$APP_USER" | cut -d: -f6))"
  # ~ của user này là nơi db/config.js tìm db.env: sửa nếu lần cài trước trỏ sai.
  CUR_HOME=$(getent passwd "$APP_USER" | cut -d: -f6)
  [ "$CUR_HOME" = "$APP_DIR" ] || { warn "home của ${APP_USER} là $CUR_HOME (cần $APP_DIR) — sửa"; run usermod -d "$APP_DIR" "$APP_USER"; }
else
  run useradd --system --create-home --home-dir "$APP_DIR" --shell /usr/sbin/nologin --comment "Shinobi Saga game server" "$APP_USER"
fi
run install -d -m 755 -o "$APP_USER" -g "$APP_USER" "$APP_DIR"
run install -d -m 755 -o "$APP_USER" -g "$APP_USER" "$APP_DIR/work"
run install -d -m 700 -o "$APP_USER" -g "$APP_USER" "$CONF_DIR"
run install -d -m 755 -o root -g root "$ETC_DIR"
run install -d -m 700 -o root -g root "$BACKUP_DIR"
# T14 (J49): thư mục phát cập nhật nóng — server (user ninja) chỉ đọc, người phát hành ghi qua ssh.
run install -d -m 755 -o "$APP_USER" -g "$APP_USER" "$HOTFIX_DIR"

# ---------------------------------------------------------------- 6. database + db.env
step "6/12 Database ${APP_USER} + db.env (mật khẩu ngẫu nhiên, không in ra)"
KPASS=""   # mật khẩu KHÔNG bao giờ vào log; chỉ đi qua biến cục bộ vào psql (heredoc, không qua ps).
if [ -f "$DB_ENV" ]; then
  KPASS=$(sed -n 's/^PGPASSWORD=//p' "$DB_ENV" | head -1)
  log "  giữ mật khẩu đang dùng trong $DB_ENV"
fi
if [ -z "$KPASS" ]; then
  KPASS=$(rand_password)
  log "  sinh mật khẩu mới (32 ký tự, chỉ ghi vào $DB_ENV)"
fi
DBNAME=ninja
if [ "$DRY" = 1 ]; then
  log "  (dry-run) tạo role ${APP_USER}, database ${DBNAME} + ninja_test, extension citext, ghi $DB_ENV"
else
  psql_super <<SQL
DO \$\$BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${APP_USER}') THEN
    CREATE ROLE ${APP_USER} LOGIN PASSWORD '${KPASS}';
  ELSE
    ALTER ROLE ${APP_USER} WITH LOGIN PASSWORD '${KPASS}';
  END IF;
END\$\$;
SQL
  for db in "$DBNAME" ninja_test; do
    if ! psql_super -Atqc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1; then
      psql_super -qc "CREATE DATABASE \"$db\" OWNER ${APP_USER}"
      log "  đã tạo database $db"
    else
      log "  database $db đã có"
    fi
    # citext: cột username (accounts) so sánh không phân biệt hoa/thường (migration 001 cũng tự tạo).
    psql_super -q -d "$db" -c "CREATE EXTENSION IF NOT EXISTS citext"
  done
  # db.env đúng 1 lần: umask 077 + install -m 600 -o ninja (mật khẩu không lộ qua `ps`/log).
  ( umask 077
    printf 'PGHOST=127.0.0.1\nPGPORT=5432\nPGDATABASE=%s\nPGUSER=%s\nPGPASSWORD=%s\n' \
      "$DBNAME" "$APP_USER" "$KPASS" > "$DB_ENV.tmp" )
  install -m 600 -o "$APP_USER" -g "$APP_USER" "$DB_ENV.tmp" "$DB_ENV"
  rm -f "$DB_ENV.tmp"
  chown "$APP_USER:$APP_USER" "$CONF_DIR"
  log "  $DB_ENV: mode 600, chủ $APP_USER (mật khẩu KHÔNG in ra — xem: sudo -u $APP_USER cat $DB_ENV)"
fi
unset KPASS

# ---------------------------------------------------------------- 7. tham số Postgres cho 2 GB
step "7/12 Tham số Postgres cho 1 vCPU / 2 GB (Postgres ${PG_MAJOR})"
PGCONF="/etc/postgresql/${PG_MAJOR}/main"
# shared_buffers 256 MB ~ 12% RAM; effective_cache_size 768 MB (phần còn lại cho OS cache);
# work_mem 4 MB × vài chục kết nối là an toàn; đĩa SSD nên random_page_cost 1.1.
CHANGED=0
run install -d -m 755 -o root -g postgres "$PGCONF/conf.d"
write_file "$PGCONF/conf.d/99-ninja-game.conf" 644 postgres:postgres <<'EOF'
# Shinobi Saga (T9) — tham số cho VPS **1 vCPU / 2 GB RAM / 20 GB SSD** (Onidel Singapore, AMD EPYC),
# mục tiêu 3 server × 100 người. Sinh bởi work/deploy/install.sh (chạy lại giữ nguyên nếu không đổi).
# Nguyên tắc: Postgres chỉ là "kho" cho một tiến trình game; CPU/RAM để dành cho Node + OS page cache.
listen_addresses = 'localhost'          # chỉ game + admin trên cùng máy (không mở Postgres ra ngoài)
max_connections = 40                    # pool game 20 + admin 20 là chỗ THẬT SỰ dùng; chừa ít cho
                                        # pg_dump/psql (chạy 03:30 hoặc lúc bảo trì). Không cần hơn.
shared_buffers = 256MB                  # ~12% RAM; phần còn lại cho page cache của OS
effective_cache_size = 640MB            # ước lượng cache OS — chỉ ảnh hưởng kế hoạch truy vấn
maintenance_work_mem = 48MB             # 1 vCPU → autovacuum tuần tự, không cần nhiều
work_mem = 2MB                          # truy vấn của game rất nhỏ; 40 kết nối × 2MB là an toàn
wal_buffers = 8MB
min_wal_size = 256MB
max_wal_size = 1GB
checkpoint_timeout = 15min
checkpoint_completion_target = 0.9
random_page_cost = 1.1                  # SSD NVMe
effective_io_concurrency = 64
default_statistics_target = 100
jit = off                               # 1 vCPU: JIT tốn CPU hơn là lợi
max_worker_processes = 2
max_parallel_workers = 0                # 1 vCPU: không chạy truy vấn song song
max_parallel_workers_per_gather = 0
max_parallel_maintenance_workers = 0
autovacuum = on
autovacuum_max_workers = 2
autovacuum_naptime = 60s
log_min_duration_statement = 500        # câu chậm > 0,5 s vào log Postgres
log_line_prefix = '%m [%p] %q%u@%d '
log_checkpoints = off
EOF
if [ "$DRY" = 0 ] && ! grep -qE "^[[:space:]]*include_dir[[:space:]]*=[[:space:]]*'conf.d'" "$PGCONF/postgresql.conf"; then
  printf "\n# T9: nạp các file trong conf.d (99-ninja-game.conf)\ninclude_dir = 'conf.d'\n" >> "$PGCONF/postgresql.conf"
  log "  thêm include_dir = 'conf.d' vào postgresql.conf"
  CHANGED=1
fi
if [ "$CHANGED" = 1 ] && [ "$DRY" = 0 ]; then
  run systemctl restart postgresql
  log "  đã restart postgresql để áp tham số mới"
elif [ "$CHANGED" = 1 ]; then
  log "  (dry-run) sẽ restart postgresql để áp tham số mới"
else
  log "  tham số không đổi, không restart Postgres"
fi

# ---------------------------------------------------------------- 8. systemd units
step "8/12 systemd: ninja-game (cổng ${GAME_PORT}) + ninja-admin (127.0.0.1:${ADMIN_PORT}) + hẹn giờ sao lưu + tự xoá tài khoản quá hạn"
write_file "$DEPLOY_ENV" 644 root:root <<EOF
# Cổng đã chốt khi cài (đọc bởi systemd của ninja-game / ninja-admin và bởi update.sh, backup.sh).
# Không chứa mật khẩu: mật khẩu Postgres ở $DB_ENV (chmod 600, chủ $APP_USER).
MOCK_PORT=${GAME_PORT}
ADMIN_PORT=${ADMIN_PORT}
EOF
UNIT_SRC="$HERE/systemd"
[ -d "$UNIT_SRC" ] || die "không thấy $UNIT_SRC — bộ file deploy chưa được đẩy lên đủ"
for u in ninja-game.service ninja-admin.service ninja-backup.service ninja-backup.timer \
         ninja-purge.service ninja-purge.timer; do
  if [ -f "$APP_DIR/work/deploy/systemd/$u" ]; then
    run install -m 644 -o root -g root "$APP_DIR/work/deploy/systemd/$u" "/etc/systemd/system/$u"
  else
    run install -m 644 -o root -g root "$UNIT_SRC/$u" "/etc/systemd/system/$u"
  fi
done
run systemctl daemon-reload
run systemctl enable ninja-game.service ninja-admin.service
run systemctl enable --now ninja-backup.timer ninja-purge.timer   # enable không --now ⇒ timer chỉ chạy sau reboot (14/11)

# ---------------------------------------------------------------- 9. swap
step "9/12 Swap (nếu chưa có)"
SWAP_LINES=0
if command -v swapon >/dev/null 2>&1; then SWAP_LINES=$(swapon --show --noheadings 2>/dev/null | wc -l || true); fi
if [ "$SWAP_LINES" -gt 0 ]; then
  log "  đã có swap: $(swapon --show --noheadings | tr '\n' ' ')"
else
  # VPS 2 GB: game + admin + Postgres dùng ~600 MB, nhưng pg_dump/migrate có thể dồn thêm; swap là lưới an toàn.
  run_sh "fallocate -l ${SWAP_MB}M /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=${SWAP_MB}"
  run chmod 600 /swapfile
  run mkswap /swapfile
  run swapon /swapfile
  if ! grep -q '^/swapfile' /etc/fstab 2>/dev/null; then
    run_sh "printf '/swapfile none swap sw 0 0\n' >> /etc/fstab"
  fi
  write_file /etc/sysctl.d/99-ninja-swap.conf 644 root:root <<'EOF'
# VPS 2 GB (T9): swap chỉ để chống OOM, không để máy "ngủ đông" — ưu tiên giữ RAM cho game.
vm.swappiness = 10
vm.vfs_cache_pressure = 50
EOF
  run sysctl -q --system
  log "  đã bật swap ${SWAP_MB} MB (/swapfile)"
fi

# ---------------------------------------------------------------- 10. tường lửa
step "10/12 ufw (chỉ SSH + cổng game) và đăng nhập SSH chỉ bằng khoá"
SSH_PORT=22
if command -v sshd >/dev/null 2>&1; then
  P=$(sshd -T 2>/dev/null | awk '/^port / && !c {print $2; c=1}') || P=""
  [ -n "${P:-}" ] && SSH_PORT=$P
fi
log "  cổng SSH phát hiện: ${SSH_PORT}"
# Thứ tự quan trọng: cho SSH vào TRƯỚC khi bật ufw, nếu không tự khoá mình ra ngoài.
run ufw --force default deny incoming
run ufw --force default allow outgoing
run ufw allow "${SSH_PORT}/tcp" comment "SSH (deploy/tunnel admin)"
run ufw allow "${GAME_PORT}/tcp" comment "game: auth HTTP + WebSocket"
run ufw --force enable
# KHÔNG mở ${ADMIN_PORT}: GM console bind 127.0.0.1, chỉ vào qua `ssh -L`.
log "  admin ${ADMIN_PORT} KHÔNG mở trên ufw (chỉ loopback, đi qua ssh -L)"

# VPS thuê ngoài: tắt đăng nhập SSH bằng MẬT KHẨU, chỉ cho KHOÁ. root vẫn vào bằng khoá (update.sh cần),
# nhưng không dò được mật khẩu. Chỉ bật khi root ĐÃ có khoá, và kiểm `sshd -t` trước khi reload — sai thì
# bỏ file vừa ghi để không tự khoá mình ra ngoài.
if [ "$DRY" = 1 ] || [ -s /root/.ssh/authorized_keys ]; then
  CHANGED=0
  write_file /etc/ssh/sshd_config.d/99-ninja-keyonly.conf 644 root:root <<'EOF'
# T9 (work/deploy/install.sh): chỉ đăng nhập SSH bằng KHOÁ.
# root vẫn vào được bằng khoá để work/deploy/update.sh cập nhật code, nhưng KHÔNG bằng mật khẩu.
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
EOF
  if [ "$DRY" = 1 ]; then
    log "  (dry-run) sẽ bật cấu hình sshd chỉ-khoá rồi reload ssh"
  elif [ "$CHANGED" = 1 ]; then
    if sshd -t 2>/dev/null; then
      run systemctl reload ssh 2>/dev/null || run systemctl reload sshd || warn "không reload được sshd (cấu hình đã ghi, có hiệu lực sau lần restart)"
      log "  đã tắt đăng nhập SSH bằng mật khẩu, giữ đăng nhập bằng khoá"
    else
      warn "cấu hình sshd KHÔNG hợp lệ → xoá file vừa ghi để không tự khoá mình ra ngoài"
      rm -f /etc/ssh/sshd_config.d/99-ninja-keyonly.conf
    fi
  else
    log "  cấu hình sshd chỉ-khoá đã đúng, không đổi"
  fi
else
  warn "root chưa có /root/.ssh/authorized_keys → KHÔNG tắt đăng nhập bằng mật khẩu (tránh tự khoá ra ngoài)"
fi

# ---------------------------------------------------------------- 11. nhật ký
step "11/12 Giới hạn nhật ký (ổ 20–40 GB)"
CHANGED=0
run install -d -m 755 /etc/systemd/journald.conf.d
write_file /etc/systemd/journald.conf.d/99-ninja.conf 644 root:root <<'EOF'
# T9: VPS nhỏ — giữ 2 tuần log, tối đa 400 MB, để sao lưu DB không bị log ăn hết ổ.
[Journal]
SystemMaxUse=400M
MaxRetentionSec=14day
EOF
if [ "$CHANGED" = 1 ] && [ "$DRY" = 0 ]; then run systemctl restart systemd-journald || true; fi

# ---------------------------------------------------------------- 12. code + dịch vụ
step "12/12 Code, migrate và khởi động dịch vụ"
if [ -f "$APP_DIR/work/server/index.js" ]; then
  run chown -R "$APP_USER:$APP_USER" "$APP_DIR/work"
  # activate.sh: npm ci --omit=dev, migrate, restart có chờ ghi xong, health check (dùng cho cả update.sh).
  if [ "$DRY" = 1 ]; then
    log "  (dry-run) bash $APP_DIR/work/deploy/activate.sh"
  else
    bash "$APP_DIR/work/deploy/activate.sh"
  fi
else
  warn "chưa có code ở $APP_DIR/work/server — bỏ qua npm ci/migrate/khởi động (activate.sh sẽ làm khi update.sh đẩy code lên)"
  log "  bước tiếp theo trên MÁY DEV: bash work/deploy/update.sh --host root@<IP-VPS> (tự đẩy code rồi cài nốt)"
fi

# Tài khoản GM đầu tiên (owner): mật khẩu ngẫu nhiên ghi vào file 600, không in ra màn hình.
if [ -n "$ADMIN_USER" ] && [ "$DRY" = 0 ] && [ -f "$APP_DIR/work/admin/create_admin.js" ]; then
  step "Tạo tài khoản GM ${ADMIN_USER} (owner)"
  if [ -z "${ADMIN_PASS:-}" ]; then ADMIN_PASS=$(rand_password); fi
  ( umask 077; printf '%s\n' "$ADMIN_PASS" > "$CONF_DIR/admin_owner.txt.tmp" )
  if as_app env HOME="$APP_DIR" ADMIN_PASSWORD="$ADMIN_PASS" ADMIN_ROLE=owner \
      node "$APP_DIR/work/admin/create_admin.js" "$ADMIN_USER" >/dev/null 2>&1; then
    install -m 600 -o "$APP_USER" -g "$APP_USER" "$CONF_DIR/admin_owner.txt.tmp" "$CONF_DIR/admin_owner.txt"
    log "  đã tạo owner ${ADMIN_USER}; mật khẩu ở $CONF_DIR/admin_owner.txt (600, KHÔNG in ra)"
  else
    warn "tạo owner ${ADMIN_USER} thất bại (có thể đã tồn tại) — xem: journalctl -u postgres / node log"
  fi
  rm -f "$CONF_DIR/admin_owner.txt.tmp"; unset ADMIN_PASS
fi

# ---------------------------------------------------------------- kiểm chứng
step "Kiểm chứng sau cài đặt"
if [ "$DRY" = 0 ]; then
  FAILS=0
  if [ -f "$DB_ENV" ] && [ "$(stat -c '%a' "$DB_ENV")" = 600 ]; then log "OK   db.env 600"; else warn "db.env chưa đúng (600)"; FAILS=$((FAILS+1)); fi
  if [ "$(swapon --show --noheadings 2>/dev/null | wc -l || true)" -gt 0 ]; then log "OK   swap đang bật"; else warn "chưa có swap"; FAILS=$((FAILS+1)); fi
  if ufw status 2>/dev/null | head -1 | grep -qi active; then log "OK   ufw đang bật"; else warn "ufw chưa bật"; FAILS=$((FAILS+1)); fi
  if command -v sshd >/dev/null 2>&1 && sshd -T 2>/dev/null | grep -q '^passwordauthentication no'; then
    log "OK   SSH chỉ cho khoá (PasswordAuthentication no)"
  else
    warn "SSH vẫn cho đăng nhập bằng mật khẩu (kiểm: sshd -T | grep -i password)"; FAILS=$((FAILS+1))
  fi
  if command -v psql >/dev/null && as_app env HOME="$APP_DIR" psql -Atqc 'select 1' >/dev/null 2>&1; then
    log "OK   user ${APP_USER} nối được Postgres bằng db.env"
  else warn "user ${APP_USER} chưa nối được Postgres"; FAILS=$((FAILS+1)); fi
  for s in ninja-game ninja-admin; do
    if systemctl is-enabled --quiet "$s" 2>/dev/null; then log "OK   $s đã enable"; else warn "$s chưa enable"; FAILS=$((FAILS+1)); fi
  done
  if systemctl is-active --quiet ninja-game; then
    if wait_http "http://127.0.0.1:${GAME_PORT}/static/clientConfigData.json" 15; then log "OK   game trả lời trên 127.0.0.1:${GAME_PORT}"; else warn "game chưa trả lời (xem: journalctl -u ninja-game -n 50)"; FAILS=$((FAILS+1)); fi
  else
    log "     ninja-game chưa chạy (chưa có code?)"
  fi
  [ "$FAILS" = 0 ] || warn "$FAILS mục kiểm chứng chưa đạt — xem log phía trên"
  date -u +"cài đặt xong lúc %Y-%m-%dT%H:%M:%SZ bằng install.sh" > "$INSTALL_MARK"
else
  log "(dry-run) bỏ qua kiểm chứng thật"
fi

cat <<EOF

$(printf '%s' "$C_OK")XONG (install.sh)$(printf '%s' "$C_OFF")
  code        : ${APP_DIR}/work  (game: work/server, admin: work/admin)
  db.env      : ${DB_ENV}  (600, chủ ${APP_USER}, mật khẩu KHÔNG in ra)
  game        : cổng ${GAME_PORT} — ufw mở (auth HTTP + WebSocket)
  admin       : 127.0.0.1:${ADMIN_PORT} — KHÔNG mở ra ngoài. Xem từ máy bạn:
                ssh -L ${ADMIN_PORT}:127.0.0.1:${ADMIN_PORT} root@<IP-VPS>   rồi mở http://127.0.0.1:${ADMIN_PORT}
  dịch vụ     : systemctl status ninja-game ninja-admin; journalctl -u ninja-game -f
  sao lưu     : ${BACKUP_DIR} hằng ngày 03:30 (giữ ${KEEP_BACKUPS} bản) — systemctl list-timers ninja-backup.timer
  tự xoá TK   : tài khoản xoá mềm quá 30 ngày bị xoá vĩnh viễn hằng ngày 04:00 (SAU sao lưu)
                — systemctl list-timers ninja-purge.timer; nhật ký: journalctl -u ninja-purge
  cập nhật    : từ MÁY DEV: bash work/deploy/update.sh --host root@<IP-VPS>

Nếu bước nào ở trên báo CẢNH BÁO: sửa rồi chạy lại chính lệnh này (chạy lại an toàn).
EOF
