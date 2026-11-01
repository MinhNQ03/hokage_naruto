#!/usr/bin/env bash
# Sao lưu Postgres hằng ngày (systemd timer ninja-backup.timer, 03:30 giờ VPS): pg_dump dạng custom
# (-Fc, nén) vào /var/backups/ninja-game, GIỮ 14 bản mới nhất, mỗi bản kiểm đọc lại ngay bằng
# `pg_restore --list`. Chạy tay: sudo bash /opt/ninja/work/deploy/backup.sh [--dry-run] [--keep 14]
#
# Bản sao lưu chỉ root đọc được (chứa dữ liệu người chơi). Kiểm khôi phục: work/deploy/restore.sh --check
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --keep) KEEP_BACKUPS=${2:-14}; shift ;;
    --dir) BACKUP_DIR=${2:-}; shift ;;
    --check) CHECK_ONLY=1 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) die "tham số lạ: $1" ;;
  esac
  shift
done
# Root là cần trên VPS (db.env của user ninja là 600, /var/backups là 700). Khi chạy thử trên máy dev
# với --dir + NINJA_DB_ENV thì không cần root.
load_db_env
if [ "$(id -u)" != 0 ] && [ "$DRY" != 1 ]; then
  [ -r "$DB_ENV" ] && [ -w "$BACKUP_DIR" ] || need_root
fi

list_backups() { ls -1t "$BACKUP_DIR"/ninja-*.dump 2>/dev/null || true; }

# --check: chỉ kiểm các bản đã có (đọc lại bằng pg_restore), không tạo bản mới.
if [ "${CHECK_ONLY:-0}" = 1 ]; then
  n=0; bad=0
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    n=$((n + 1))
    if pg_restore --list "$f" > /dev/null 2>&1; then
      log "OK   $(basename "$f") ($(du -h "$f" | cut -f1))"
    else
      warn "HỎNG $(basename "$f") — pg_restore không đọc được"
      bad=$((bad + 1))
    fi
  done < <(list_backups)
  log "$n bản sao lưu, $bad bản hỏng"
  if [ "$bad" = 0 ]; then exit 0; else exit 1; fi
fi

if [ ! -d "$BACKUP_DIR" ]; then
  run mkdir -p "$BACKUP_DIR"
  run chmod 700 "$BACKUP_DIR"
fi
TS=$(date +%Y%m%d-%H%M%S)
OUT="$BACKUP_DIR/ninja-$TS.dump"
PART="$OUT.part"

if [ "$DRY" = 1 ]; then
  log "(dry-run) pg_dump -Fc $PGDATABASE → $OUT, rồi giữ $KEEP_BACKUPS bản mới nhất"
  exit 0
fi

# Ghi ra .part rồi mới đổi tên: một lần dump hỏng không để lại file "trông như bản tốt".
log "pg_dump $PGDATABASE@$PGHOST:$PGPORT → $OUT"
if ! pg_dump --format=custom --compress=9 --no-owner --no-acl --file="$PART" "$PGDATABASE"; then
  rm -f "$PART"
  die "pg_dump thất bại — KHÔNG có bản sao lưu mới (kiểm: systemctl status postgresql, df -h $BACKUP_DIR)"
fi
chmod 600 "$PART"
mv "$PART" "$OUT"

# Kiểm ngay: danh sách đối tượng trong bản dump phải đọc được (hỏng/đứt ghi là biết liền).
if ! pg_restore --list "$OUT" > /dev/null 2>&1; then
  die "bản dump $OUT không đọc lại được bằng pg_restore — giữ lại để điều tra, KHÔNG xoá bản cũ"
fi
TABLES=$(pg_restore --list "$OUT" | grep -c 'TABLE DATA' || true)
SIZE=$(du -h "$OUT" | cut -f1)
log "xong: $(basename "$OUT") ($SIZE, $TABLES bảng có dữ liệu)"
# Marker NGÀY sao lưu THÀNH CÔNG: work/deploy/purge.sh (T12n, timer 04:00) TỪ CHỐI tự xoá vĩnh viễn
# tài khoản khi hôm nay chưa có bản sao lưu đọc lại được. Không có marker = không xoá gì.
printf '%s\n' "$(date +%F)" > "$BACKUP_DIR/.last-ok"
chmod 600 "$BACKUP_DIR/.last-ok"

# Giữ $KEEP_BACKUPS bản mới nhất, xoá phần còn lại (chỉ file ninja-*.dump của thư mục này).
KEPT=0
while IFS= read -r f; do
  [ -n "$f" ] || continue
  KEPT=$((KEPT + 1))
  if [ "$KEPT" -gt "$KEEP_BACKUPS" ]; then rm -f "$f"; log "xoá bản cũ $(basename "$f")"; fi
done < <(list_backups)
log "đang giữ $((KEPT > KEEP_BACKUPS ? KEEP_BACKUPS : KEPT))/$KEEP_BACKUPS bản trong $BACKUP_DIR"
df -h "$BACKUP_DIR" | awk 'NR==2{print "  ổ đĩa còn trống: "$4" ("$5" đã dùng)"}'
# VPS chỉ 20 GB: 14 bản dump + journald 400 MB. Còn dưới 1 GB là phải xử lý ngay, không để ổ đầy.
FREE_MB=$(df -Pm "$BACKUP_DIR" | awk 'NR==2{print $4}')
if [ "${FREE_MB:-0}" -lt 1000 ]; then
  warn "ổ đĩa chỉ còn ${FREE_MB} MB (VPS 20 GB) — xoá bớt bản sao lưu cũ hoặc giảm KEEP_BACKUPS, kiểm: journalctl --disk-usage"
fi
