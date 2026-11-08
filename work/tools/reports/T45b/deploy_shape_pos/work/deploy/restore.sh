#!/usr/bin/env bash
# Kiểm (và làm) khôi phục bản sao lưu Postgres — phần "kiểm khôi phục được" của T9.
#
#   sudo bash /opt/ninja/work/deploy/restore.sh --list                # danh sách bản sao lưu
#   sudo bash /opt/ninja/work/deploy/restore.sh --check               # KIỂM bản mới nhất (không đụng DB thật)
#   sudo bash /opt/ninja/work/deploy/restore.sh --check /var/backups/ninja-game/ninja-<ts>.dump
#   sudo bash /opt/ninja/work/deploy/restore.sh --to ninja --file <dump> --force   # khôi phục THẬT
#
# --check khôi phục bản dump vào một chỗ TẠM rồi so số dòng với DB đang chạy, cuối cùng xoá chỗ tạm:
#   • có quyền tạo database (root → `runuser -u postgres`): tạo DB tạm ninja_verify_<ts> rồi dropdb;
#   • không có quyền đó: khôi phục vào schema tạm trong $PGDATABASE rồi DROP SCHEMA (đường dự phòng,
#     dùng được khi chỉ có tài khoản game — đúng cảnh chạy thử trên máy dev).
# Dòng cuối cùng là PASS/FAIL; exit 1 khi bản sao lưu không khôi phục được.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

MODE=""
FILE=""
TO_DB=""
FROM_SCHEMA=public
FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --list) MODE=list ;;
    --check) MODE=check; [ -n "${2:-}" ] && [ "${2#--}" = "$2" ] && { FILE=$2; shift; } ;;
    --to) MODE=to; TO_DB=${2:-}; shift ;;
    --file) FILE=${2:-}; shift ;;
    --dir) BACKUP_DIR=${2:-}; shift ;;
    --from-schema) FROM_SCHEMA=${2:-public}; shift ;;
    --force) FORCE=1 ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) die "tham số lạ: $1" ;;
  esac
  shift
done
[ -n "$MODE" ] || { sed -n '2,18p' "$0"; exit 2; }
# --check chỉ ĐỌC DB thật và dùng chỗ tạm, không cần root (đường dự phòng dùng schema tạm).
# --to ghi đè DB thật + dừng dịch vụ → bắt buộc root.
[ "$MODE" = to ] && need_root
load_db_env

newest() { ls -1t "$BACKUP_DIR"/ninja-*.dump 2>/dev/null | head -1; }
CORE_TABLES="schema_migrations accounts characters character_items character_equips character_heroes ledger"

if [ "$MODE" = list ]; then
  echo "Bản sao lưu trong $BACKUP_DIR (mới nhất trước):"
  ls -1t "$BACKUP_DIR"/ninja-*.dump 2>/dev/null | while IFS= read -r f; do
    printf '  %s  %6s  %s\n' "$(date -r "$f" '+%Y-%m-%d %H:%M')" "$(du -h "$f" | cut -f1)" "$f"
  done
  exit 0
fi

[ -z "$FILE" ] && FILE=$(newest)
[ -n "$FILE" ] && [ -f "$FILE" ] || die "không có bản sao lưu nào trong $BACKUP_DIR (xem: systemctl list-timers ninja-backup.timer)"

# Đếm số dòng của các bảng cốt lõi trong một schema/DB (schema đứng trước, rỗng = DB hiện tại).
count_tables() {
  local schema=${1:-public} q=""
  for t in $CORE_TABLES; do
    q="$q SELECT '$t' t, count(*) n FROM $schema.$t;"
  done
  PGPASSWORD=$PGPASSWORD psql -X -q -At -F'=' -d "$PGDATABASE" -c "$q" 2>/dev/null | paste -sd' ' -
}

# ---------------------------------------------------------------- --check
verify_check() {
  local dump=$1 ts suffix
  ts=$(date +%Y%m%d%H%M%S)
  local live; live=$(count_tables "$FROM_SCHEMA")
  log "bản sao lưu: $dump ($(du -h "$dump" | cut -f1))"
  log "DB đang chạy: $live"

  local can_createdb=0
  # Thử tạo DB tạm bằng superuser Postgres (đường chuẩn trên VPS).
  if command -v runuser >/dev/null 2>&1 && runuser -u postgres -- psql -XAtqc 'select 1' >/dev/null 2>&1; then
    can_createdb=1
  fi

  if [ "$can_createdb" = 1 ]; then
    suffix="ninja_verify_$ts"
    log "khôi phục vào database tạm $suffix (xoá khi xong)"
    runuser -u postgres -- dropdb --if-exists "$suffix"
    runuser -u postgres -- createdb -O "$PGUSER" "$suffix"
    trap 'runuser -u postgres -- dropdb --if-exists "'"$suffix"'" >/dev/null 2>&1 || true' EXIT
    # citext phải có sẵn trong DB tạm (bản dump có "CREATE EXTENSION IF NOT EXISTS citext"): tạo bằng
    # superuser để pg_restore không phải làm việc cần quyền cao hơn quyền của user game.
    PGPASSWORD=$PGPASSWORD psql -X -q -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$suffix" \
      -c "CREATE EXTENSION IF NOT EXISTS citext" > /dev/null 2>&1 || true
    PGPASSWORD=$PGPASSWORD pg_restore --dbname="$suffix" --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" \
      --no-owner --no-acl --exit-on-error "$dump" || { warn "pg_restore thất bại"; return 1; }
    local got; got=$(count_tables_with_db "$suffix")
    compare_counts "$live" "$got"
    return $?
  fi

  # Đường dự phòng: khôi phục vào schema tạm của $PGDATABASE (không cần quyền tạo database).
  suffix="ninja_verify_$ts"
  log "không tạo được database (thiếu quyền superuser) → khôi phục vào schema tạm $suffix trong $PGDATABASE"
  psql -X -q -d "$PGDATABASE" -c "DROP SCHEMA IF EXISTS \"$suffix\" CASCADE" -c "CREATE SCHEMA \"$suffix\""
  trap 'psql -X -q -d "$PGDATABASE" -c "DROP SCHEMA IF EXISTS \"'"$suffix"'\" CASCADE" >/dev/null 2>&1 || true' EXIT
  # pg_restore -f - in ra SQL có tên schema "public." ở các dòng DDL/COPY; đổi sang schema tạm.
  # Chỉ đổi trên dòng bắt đầu bằng lệnh SQL (dữ liệu trong COPY không bị sửa).
  log "  (chỉ khôi phục các bảng của schema $FROM_SCHEMA — đủ để chứng minh bản dump dùng được)"
  if ! { echo "SET search_path = \"$suffix\", $FROM_SCHEMA, public;";
         pg_restore --no-owner --no-acl --schema="$FROM_SCHEMA" -f - "$dump" \
           | sed -E "/^(CREATE|ALTER|COPY|SELECT|COMMENT|REVOKE|GRANT|DROP)/ s/(^|[^A-Za-z0-9_])$FROM_SCHEMA\./\1\"$suffix\"./g"; } \
       | psql -X -q -v ON_ERROR_STOP=1 -d "$PGDATABASE" > /dev/null; then
    warn "khôi phục vào schema tạm thất bại"
    return 1
  fi
  local got; got=$(count_tables "$suffix")
  compare_counts "$live" "$got"
  return $?
}

count_tables_with_db() {
  local db=$1 q=""
  for t in $CORE_TABLES; do q="$q SELECT '$t' t, count(*) n FROM $t;"; done
  PGPASSWORD=$PGPASSWORD psql -X -q -At -F'=' -d "$db" -c "$q" 2>/dev/null | paste -sd' ' -
}

# So bản khôi phục với DB đang chạy: mọi bảng cốt lõi phải có mặt; bảng có dữ liệu ở DB thật thì bản
# khôi phục phải có dữ liệu, và không thể nhiều hơn DB đang chạy (sao lưu là ảnh chụp quá khứ).
compare_counts() {
  local live=$1 got=$2 fails=0 t n_live n_got
  log "bản khôi phục: $got"
  for t in $CORE_TABLES; do
    n_live=$(printf '%s\n' "$live" | tr ' ' '\n' | sed -n "s/^$t=//p")
    n_got=$(printf '%s\n' "$got" | tr ' ' '\n' | sed -n "s/^$t=//p")
    if [ -z "${n_got:-}" ]; then warn "  $t: KHÔNG có trong bản khôi phục"; fails=$((fails + 1)); continue; fi
    if [ "${n_live:-0}" -gt 0 ] && [ "$n_got" -le 0 ]; then warn "  $t: DB thật có $n_live dòng, bản khôi phục 0"; fails=$((fails + 1)); continue; fi
    if [ "$n_got" -gt "${n_live:-0}" ] && [ "${n_live:-0}" -gt 0 ]; then
      warn "  $t: bản khôi phục ($n_got) nhiều hơn DB đang chạy ($n_live) — nghi bản dump của DB khác"; fails=$((fails + 1)); continue
    fi
    log "  OK $t: khôi phục $n_got dòng (đang chạy ${n_live:-?})"
  done
  if [ "$fails" = 0 ]; then
    log "PASS: bản sao lưu khôi phục được, dữ liệu khớp DB đang chạy"
    return 0
  fi
  warn "FAIL: $fails mục không đạt — bản sao lưu này KHÔNG dùng được để khôi phục"
  return 1
}

if [ "$MODE" = check ]; then
  verify_check "$FILE"
fi

# ---------------------------------------------------------------- --to (khôi phục THẬT)
if [ "$MODE" = to ]; then
  [ "$FORCE" = 1 ] || die "khôi phục đè lên DB thật cần --force (dừng game, mất dữ liệu sau thời điểm sao lưu)"
  [ -n "$TO_DB" ] || die "thiếu tên database đích: --to ninja --file <dump> --force"
  if [ "$TO_DB" != "$PGDATABASE" ]; then
    warn "database đích ($TO_DB) khác PGDATABASE trong db.env ($PGDATABASE)"
  fi
  log "DỪNG ninja-game + ninja-admin (khôi phục đè dữ liệu)…"
  systemctl stop ninja-game.service ninja-admin.service 2>/dev/null || true
  log "pg_restore --clean --if-exists → $TO_DB (bỏ qua lỗi quyền của owner cũ)"
  # Extension (citext) do postgres sở hữu: user game không DROP/COMMENT được ("must be owner of extension")
  # — chỉ riêng lỗi đó được bỏ qua (dữ liệu vẫn khôi phục đủ); lỗi khác vẫn chặn.
  RLOG=$(mktemp)
  if ! PGPASSWORD=$PGPASSWORD pg_restore --dbname="$TO_DB" --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" \
      --clean --if-exists --no-owner --no-acl --no-comments "$FILE" 2>"$RLOG"; then
    cat "$RLOG" >&2
    if grep "error:" "$RLOG" | grep -vq "must be owner of extension"; then
      rm -f "$RLOG"; die "pg_restore thất bại — KHÔNG khởi động lại dịch vụ, xem log phía trên"
    fi
    warn "bỏ qua lỗi quyền trên extension (do postgres sở hữu, không phải dữ liệu)"
  fi
  rm -f "$RLOG"
  log "khôi phục xong; số dòng: $(count_tables "")"
  systemctl start ninja-game.service ninja-admin.service
  wait_http "http://127.0.0.1:${GAME_PORT}/static/clientConfigData.json" 45 \
    || die "game không trả lời sau khôi phục — kiểm: journalctl -u ninja-game -n 50"
  log "PASS: đã khôi phục $FILE vào $TO_DB và dịch vụ chạy lại"
fi
