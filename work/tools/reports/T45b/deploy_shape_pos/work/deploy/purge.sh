#!/usr/bin/env bash
# T12n — TỰ XOÁ VĨNH VIỄN tài khoản đã xoá mềm quá 30 ngày (systemd timer ninja-purge.timer, 04:00).
#
# Chạy SAU bản sao lưu trong ngày: timer purge đặt 04:00 (backup 03:30) và script này TỪ CHỐI chạy khi
# chưa có marker `.last-ok` của HÔM NAY (backup.sh ghi sau khi pg_restore --list đọc lại được bản mới).
# Nhờ vậy bản sao lưu hỏng/không chạy ⇒ KHÔNG xoá vĩnh viễn dữ liệu người chơi.
#
# Luật xoá nằm ở work/admin/purge.js → hardDeleteAccount() của work/admin/api/accounts.js (đúng lõi mà
# nút "Xoá vĩnh viễn" của web admin dùng). Chạy tay:
#   sudo bash /opt/ninja/work/deploy/purge.sh --dry-run
#   sudo bash /opt/ninja/work/deploy/purge.sh               # xoá thật (mỗi tài khoản một transaction)
#   sudo bash /opt/ninja/work/deploy/purge.sh --ignore-backup-check --dry-run   # chỉ để kiểm tay
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

DRY=0
IGNORE_BACKUP=0
ARGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1; ARGS+=("$1") ;;
    --ignore-backup-check) IGNORE_BACKUP=1 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) ARGS+=("$1") ;;
  esac
  shift
done

load_db_env

# Chỉ tự xoá vĩnh viễn khi HÔM NAY đã có bản sao lưu thành công (xem work/deploy/backup.sh).
if [ "$DRY" = 0 ] && [ "$IGNORE_BACKUP" = 0 ]; then
  TODAY=$(date +%F)
  OKDAY=$(cat "$BACKUP_DIR/.last-ok" 2>/dev/null || true)
  if [ "$OKDAY" != "$TODAY" ]; then
    die "chưa có bản sao lưu THÀNH CÔNG hôm nay ($TODAY; marker $BACKUP_DIR/.last-ok = '${OKDAY:-chưa có}') — KHÔNG tự xoá vĩnh viễn. Kiểm: systemctl status ninja-backup.service"
  fi
fi
[ "$DRY" = 1 ] || [ "$(id -u)" = 0 ] || need_root

PURGE_JS="$APP_DIR/work/admin/purge.js"
if [ "$DRY" = 1 ] && [ ! -f "$PURGE_JS" ]; then
  # Chạy thử trên máy dev trong clone của dự án (không phải /opt/ninja).
  PURGE_JS=$(cd "$HERE/../admin" && pwd)/purge.js
fi
[ -f "$PURGE_JS" ] || die "không thấy $PURGE_JS — code chưa được đẩy lên VPS?"
NODE_BIN=${NODE_BIN:-$(command -v node || true)}
[ -n "$NODE_BIN" ] || die "không thấy node (cài bằng install.sh hoặc đặt NODE_BIN=...)"

# Trên VPS chạy bằng root (đọc được marker + db.env); hạ xuống user game để tiến trình Node không chạy root.
if [ "$(id -u)" = 0 ] && command -v runuser >/dev/null 2>&1; then
  runuser -u "$APP_USER" -- env HOME="$APP_DIR" NINJA_DB_ENV="$DB_ENV" \
    "$NODE_BIN" "$PURGE_JS" ${ARGS[@]+"${ARGS[@]}"}
else
  NINJA_DB_ENV="$DB_ENV" "$NODE_BIN" "$PURGE_JS" ${ARGS[@]+"${ARGS[@]}"}
fi
