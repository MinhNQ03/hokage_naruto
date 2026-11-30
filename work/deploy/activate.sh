#!/usr/bin/env bash
# Phần chạy TRÊN VPS mỗi lần cập nhật code (update.sh trên máy dev gọi qua ssh sau khi đã đẩy file):
#   npm ci --omit=dev → migrate → dừng game CHỜ GHI XONG → khởi động lại → health check.
# Chạy tay cũng được: sudo bash /opt/ninja/work/deploy/activate.sh
#
# Vì sao phải "dừng chờ ghi xong": mỗi lệnh người chơi xong được trả lời NGAY rồi mới ghi Postgres ở
# nền (work/server/db/persist.js). systemd gửi SIGTERM, index.js bắt và chờ persist.flush() rồi mới
# thoát (T9); systemd chỉ SIGKILL khi quá TimeoutStopSec=30. Nhờ vậy deploy giữa giờ chơi không mất
# lệnh nào người chơi đã thấy thành công.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --no-code-snapshot) NO_SNAPSHOT=1 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) die "tham số lạ: $1" ;;
  esac
  shift
done
[ "$DRY" = 1 ] || need_root
load_deploy_env
MOCK_PORT=${MOCK_PORT:-$GAME_PORT}
GAME_PORT=$MOCK_PORT
ADMIN_PORT=${ADMIN_PORT:-8890}

SERVER_DIR="$APP_DIR/work/server"
ADMIN_DIR="$APP_DIR/work/admin"
[ -f "$SERVER_DIR/index.js" ] || die "chưa có code ở $SERVER_DIR — chạy work/deploy/update.sh từ máy dev"
[ -f "$ADMIN_DIR/server.js" ] || die "chưa có GM console ở $ADMIN_DIR"

# ---------------------------------------------------------------- 0. quyền file
step "0/7 Quyền file + kiểm cú pháp code mới (trước khi restart)"
run chown -R "$APP_USER:$APP_USER" "$APP_DIR/work"
if [ "$DRY" = 0 ]; then
  for f in "$SERVER_DIR/index.js" "$ADMIN_DIR/server.js"; do
    node --check "$f" || die "cú pháp sai trong $f — KHÔNG restart (bản cũ vẫn đang chạy)"
  done
fi

# ---------------------------------------------------------------- 1. bản code để lùi
step "1/7 Bản code cũ (lùi được nếu bản mới hỏng)"
if [ "${NO_SNAPSHOT:-0}" = 1 ] || [ "$DRY" = 1 ]; then
  log "  bỏ qua chụp bản code cũ"
else
  SNAP="$BACKUP_DIR/code-$(date +%Y%m%d-%H%M%S).tar.gz"
  tar czf "$SNAP" -C "$APP_DIR" \
      --exclude='work/server/node_modules' --exclude='*.log' \
      work/server work/admin work/deploy
  log "  $SNAP ($(du -h "$SNAP" | cut -f1))"
  # Giữ 3 bản gần nhất (mỗi bản ~1 MB): đủ để lùi một lần deploy hỏng.
  # shellcheck disable=SC2012
  ls -1t "$BACKUP_DIR"/code-*.tar.gz 2>/dev/null | tail -n +4 | while read -r old; do rm -f "$old"; log "  xoá bản cũ $old"; done
  log "  lùi code: tar xzf $SNAP -C $APP_DIR && systemctl restart ninja-game ninja-admin"
fi

# ---------------------------------------------------------------- 2. thư viện
step "2/7 Thư viện Node (npm ci --omit=dev)"
if [ -f "$SERVER_DIR/package-lock.json" ]; then
  run_sh "cd '$SERVER_DIR' && runuser -u $APP_USER -- env HOME=$APP_DIR npm ci --omit=dev --no-audit --no-fund"
else
  warn "không có package-lock.json — dùng npm install --omit=dev"
  run_sh "cd '$SERVER_DIR' && runuser -u $APP_USER -- env HOME=$APP_DIR npm install --omit=dev --no-audit --no-fund"
fi

# Nạp thử toàn bộ bảng handler như lúc chạy thật (không mở cổng): bắt file handler hỏng/mất.
# Chạy SAU npm ci: lần cài đầu chưa có node_modules nên require('pg') hỏng nếu kiểm trước.
if [ "$DRY" = 0 ]; then
  HCOUNT=$(as_app env HOME="$APP_DIR" NINJA_DB_ENV="$DB_ENV" NODE_ENV=production \
    node -e "const h=require('$SERVER_DIR/rpc_handlers').loadHandlers(); console.log('HCOUNT=' + Object.keys(h).length); process.exit(0)" \
    | sed -n 's/^HCOUNT=\([0-9][0-9]*\)$/\1/p' | tail -1)
  # T165: trước đây lấy DÒNG CUỐI rồi lọc chữ số ⇒ log nền của module (vd "power_top5 does not exist")
  # in sau dòng đếm thành "5 handler" và chặn deploy. Nay đọc đúng dòng có nhãn HCOUNT= và exit ngay.
  log "  nạp được ${HCOUNT} handler"
  [ "${HCOUNT:-0}" -ge 100 ] || die "chỉ nạp được ${HCOUNT} handler — bản deploy thiếu file, KHÔNG restart"
fi

# ---------------------------------------------------------------- 3. migrate
step "3/7 Migration Postgres (thêm bảng/cột mới, KHÔNG xoá dữ liệu)"
run_sh "cd '$SERVER_DIR' && runuser -u $APP_USER -- env HOME=$APP_DIR NINJA_DB_ENV=$DB_ENV node db/migrate.js"

# ---------------------------------------------------------------- 4. systemd units mới
# T12n: VPS đã cài từ trước KHÔNG chạy lại install.sh khi cập nhật (update.sh → activate.sh), nên unit
# timer tự xoá tài khoản quá hạn phải được cài Ở ĐÂY nữa; thiếu bước này thì bản cập nhật không bao giờ
# tự xoá tài khoản.
step "4/7 Cài lại unit systemd (game, admin, timer tự xoá tài khoản quá 30 ngày)"
# T14: phải cài lại cả ninja-game.service: unit đổi (vd HOTFIX_DIR) mà không cài thì server đang chạy không biết.
for u in ninja-game.service ninja-admin.service ninja-purge.service ninja-purge.timer ninja-bots.service ninja-bots-check.service ninja-bots-check.timer; do
  if [ -f "$APP_DIR/work/deploy/systemd/$u" ]; then
    run install -m 644 -o root -g root "$APP_DIR/work/deploy/systemd/$u" "/etc/systemd/system/$u"
  else
    warn "không thấy $APP_DIR/work/deploy/systemd/$u — bản đẩy thiếu unit $u (chạy install.sh nếu cần)"
  fi
done
run systemctl daemon-reload
run systemctl enable --now ninja-purge.timer ninja-backup.timer   # 14/11: thiếu backup.timer ⇒ không sao lưu từ 02/11
# J448: dịch vụ bot luôn chạy, tự NGHỈ khi tunable bots.enabled = 0 (mặc định). Khởi động lại sau khi game lên (bước dưới).
run systemctl enable ninja-bots.service
run systemctl enable --now ninja-bots-check.timer   # J448g: kiểm tra bot hằng ngày 04:50 VN

# ---------------------------------------------------------------- 5. restart chờ ghi xong
step "5/7 Dừng game (chờ ghi xong) rồi khởi động lại"
GAME_WAS_ACTIVE=0
if systemctl is-active --quiet ninja-game; then GAME_WAS_ACTIVE=1; fi
# systemctl stop chờ tiến trình tự thoát (SIGTERM → persist.flush → exit). Quá TimeoutStopSec mới SIGKILL.
run systemctl stop ninja-game.service
if [ "$DRY" = 0 ]; then
  if systemctl is-active --quiet ninja-game; then
    die "ninja-game vẫn chạy sau khi stop — kiểm: journalctl -u ninja-game -n 50"
  fi
  if journalctl -u ninja-game --since "-5 min" --no-pager 2>/dev/null | grep -q "đã ghi xong"; then
    log "  log xác nhận: tầng lưu đã ghi xong trước khi tiến trình thoát (không mất lệnh cuối)"
  else
    warn "không thấy dòng \"đã ghi xong\" trong journal 5 phút — kiểm tay: journalctl -u ninja-game -n 50"
  fi
fi
run systemctl start ninja-game.service
run systemctl restart ninja-admin.service
run systemctl restart ninja-bots.service || warn "ninja-bots không khởi động được — xem journalctl -u ninja-bots"

# ---------------------------------------------------------------- 6. health check
step "6/7 Kiểm tra dịch vụ sống và trả lời"
if [ "$DRY" = 0 ]; then
  wait_http "http://127.0.0.1:${GAME_PORT}/static/clientConfigData.json" 45 \
    || { journalctl -u ninja-game -n 40 --no-pager || true; die "game không trả lời trên cổng ${GAME_PORT} sau 45 s"; }
  log "  OK   game: http://127.0.0.1:${GAME_PORT}/static/clientConfigData.json"
  wait_http "http://127.0.0.1:${ADMIN_PORT}/" 20 \
    || { journalctl -u ninja-admin -n 40 --no-pager || true; die "GM console không trả lời trên 127.0.0.1:${ADMIN_PORT}"; }
  log "  OK   admin: http://127.0.0.1:${ADMIN_PORT}/ (chỉ loopback — vào bằng ssh -L)"
  if [ "$GAME_WAS_ACTIVE" = 1 ]; then log "  game đã chạy lại sau restart (trước đó đang chạy)"; fi
fi

# ---------------------------------------------------------------- 7. tổng kết
step "7/7 Xong"
log "code: $(cd "$SERVER_DIR" && git rev-parse --short HEAD 2>/dev/null || echo 'không phải git') — cổng game ${GAME_PORT}, admin 127.0.0.1:${ADMIN_PORT}"
log "theo dõi: journalctl -u ninja-game -f    |    systemctl status ninja-game ninja-admin"
log "hẹn giờ: ninja-backup.timer (03:30) → ninja-purge.timer (04:00, tự xoá tài khoản quá 30 ngày)"
