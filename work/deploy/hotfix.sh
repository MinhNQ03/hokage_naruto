#!/usr/bin/env bash
# T14 (J49) — PHÁT HÀNH / LÙI bản CẬP NHẬT NÓNG lên VPS (chạy trên máy dev, trong clone này).
#
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.5.1   # phát hành
#   bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.5.1 --dry-run         # chỉ in việc sẽ làm
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback                          # LÙI = ROLL-FORWARD
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --to 1.0.5.1             # (không cần gói gốc)
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --to pkg                 # J59: về ĐÚNG NHƯ GÓI
#   bash work/deploy/hotfix.sh --rollback --to pkg --dry-run                      # (in việc, không gọi mạng)
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --status                            # bản đang phát hành
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --web-only                          # T190: chỉ dựng + đẩy bản web
#   (mặc định phát hành xong TỰ cập nhật bản web; tắt bằng --no-web)
#
# Bản cập nhật do `node work/tools/hotfix/make.js` sinh ra (thư mục <out>/<lang>/<version>).
# Trên VPS: /var/lib/ninja/hotfix/<lang>/releases/<version>/ + symlink `current` (đổi NGUYÊN TỬ bằng
# rename(2)) — máy chủ game phát đúng thư mục đó qua /static/hotfix/<lang>/... (HOTFIX_DIR).
#
# LÙI BẢN = ROLL-FORWARD (T14/J58): KHÔNG trỏ symlink về bản cũ nữa. Client AssetsManager chỉ tải khi
# version server MỚI HƠN version trong máy, nên trỏ về bản cũ thì máy đã nhận bản mới vẫn giữ nguyên bản
# hỏng. Vì vậy --rollback đọc history/releases trên VPS, sinh một BẢN MỚI version cao hơn mọi bản đã phát
# với LỚP ĐÈ ĐÚNG BẰNG lớp đè của bản đích (tệp lấy từ bộ bản đích trên VPS — không cần gói gốc), rồi đẩy
# + kích hoạt nguyên tử như một lần phát hành bình thường (vẫn qua hotfix_verify).
#
# Địa chỉ VPS KHÔNG nằm trong repo: NINJA_VPS hoặc --host. Khoá mặc định ~/.ssh/ninja_vps_ed25519.
# SSH_BIN / --from / --out để test (ssh giả, bộ releases đã tải sẵn) — không cần VPS thật.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)

HOST=${NINJA_VPS:-}
PORT=22
IDENTITY=""
SSH_BIN=${SSH_BIN:-ssh}
REMOTE_DIR=${HOTFIX_REMOTE_DIR:-/var/lib/ninja/hotfix}
DIR=""
LANG=""
ROLLBACK=0
TO=""
STATUS=0
DRY=0
FORCE=0
FROM=""
OUT=${HOTFIX_OUT:-$REPO/work/hotfix-out}
SSH_READY=0
TMP_SRC=""

usage() { sed -n '2,23p' "$0"; exit "${1:-0}"; }
die() { printf 'LỖI: %s\n' "$*" >&2; exit 1; }
log() { printf '[hotfix] %s\n' "$*"; }
cleanup() { if [ -n "$TMP_SRC" ]; then rm -rf "$TMP_SRC"; fi; return 0; }
trap cleanup EXIT

while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR=${2:-}; shift ;;
    --lang) LANG=${2:-}; shift ;;
    --host) HOST=${2:-}; shift ;;
    --port) PORT=${2:-}; shift ;;
    --identity|-i) IDENTITY=${2:-}; shift ;;
    --root) REMOTE_DIR=${2:-}; shift ;;
    --rollback) ROLLBACK=1 ;;
    --to) TO=${2:-}; shift ;;
    --status) STATUS=1 ;;
    --force) FORCE=1 ;;
    --dry-run) DRY=1 ;;
    --no-web) NO_WEB=1 ;;
    --web-only) WEB_ONLY=1 ;;
    --yes|-y) YES=1 ;;
    --from) FROM=${2:-}; shift ;;
    --out) OUT=${2:-}; shift ;;
    -h|--help) usage 0 ;;
    *) die "tham số lạ: $1 (xem --help)" ;;
  esac
  shift
done

command -v node >/dev/null 2>&1 || die "cần node trên máy dev (kiểm manifest)"

# Tệp KHỞI ĐỘNG: bản cập nhật sửa hỏng nhóm này thì app chết TRƯỚC khi AssetsManager chạy ⇒ máy đã nhận
# KHÔNG tự tải lại được bản sửa (roll-forward cũng phải qua AssetsManager). Cảnh báo RÕ, không chặn.
warn_boot_critical() {
  local hit
  hit=$(cd "$1" && find . -type f \( -name 'AssetsManager.js' -o -name 'InitScene.js' -o -name 'Files.js' -o -name 'main.js' \) \
        | sed 's|^\./||' | sort | tr '\n' ' ')
  [ -n "$hit" ] || return 0
  log "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
  log "CẢNH BÁO: bộ này sửa tệp KHỞI ĐỘNG: $hit"
  log "Nếu bản sửa đó hỏng, app chết TRƯỚC khi AssetsManager chạy ⇒ máy đã nhận KHÔNG tự cứu được"
  log "(kể cả --rollback, vì rollback cũng phải đi qua AssetsManager). Kiểm trên máy thật"
  log "(Waydroid/iPhone) TRƯỚC khi phát hành, hoặc chuẩn bị sẵn gói mới để người chơi tải lại."
  log "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
}

# ---------------------------------------------------------------- SSH (giống update.sh)
ssh_run() { "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "$@"; }
ssh_connect() {
  [ "$SSH_READY" = 0 ] || return 0
  [ -n "$HOST" ] || die "chưa có địa chỉ VPS — đặt NINJA_VPS=<ip> hoặc --host root@<ip>"
  SSH_OPTS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -p "$PORT")
  if [ -z "$IDENTITY" ] && [ -f "$HOME/.ssh/ninja_vps_ed25519" ]; then IDENTITY="$HOME/.ssh/ninja_vps_ed25519"; fi
  if [ -n "$IDENTITY" ]; then SSH_OPTS+=(-i "$IDENTITY" -o IdentitiesOnly=yes); fi
  case "$HOST" in
    *@*) REMOTE_USER=${HOST%@*} ;;
    *)   REMOTE_USER=root; HOST="root@$HOST"; log "không ghi user@ → dùng $HOST" ;;
  esac
  if [ "$REMOTE_USER" = root ]; then SUDO=""; else SUDO="sudo -n "; fi
  log "SSH tới $HOST (cổng $PORT${IDENTITY:+, khoá $IDENTITY})…"
  ssh_run true || die "không SSH được tới $HOST"
  SSH_READY=1
}
# Công cụ kiểm + script thao tác: đặt cạnh dữ liệu, KHÔNG nằm trong thư mục phát hành.
remote_tools() {
  ssh_run "${SUDO}mkdir -p '$REMOTE_DIR' && ${SUDO}chmod 755 '$REMOTE_DIR'" || die "không tạo được $REMOTE_DIR trên VPS"
  "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "${SUDO}tee '$REMOTE_DIR/.hotfix_verify.js' >/dev/null" < "$HERE/hotfix_verify.js" || die "không đẩy được hotfix_verify.js"
  "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "${SUDO}tee '$REMOTE_DIR/.hotfix_remote.sh' >/dev/null" < "$HERE/hotfix_remote.sh" || die "không đẩy được hotfix_remote.sh"
}
remote() { ssh_run "${SUDO}HOTFIX_FORCE=$FORCE bash '$REMOTE_DIR/.hotfix_remote.sh' '$REMOTE_DIR' $*"; }
REL_REMOTE="$REMOTE_DIR/$LANG"

# ---------------------------------------------------------------- T190: bản WEB cập nhật SONG SONG
# Người dùng 14/11: mỗi lần phát cập nhật nóng thì bản web (https://hokage-naruto.duckdns.org) phải lên
# cùng code. Dựng từ CHÍNH clone này (work/client) rồi rsync vào /var/www/hokage-web (Caddy phục vụ).
# Tắt bằng --no-web hoặc NO_WEB=1; chỉ cập nhật web: --web-only. Web lỗi KHÔNG làm hỏng bản cập nhật
# nóng (đã kích hoạt trước bước này).
web_update() {
  [ "${NO_WEB:-0}" = 1 ] && return 0
  local wh="${WEB_HOST:-hokage-naruto.duckdns.org}"
  log "cập nhật bản web $wh song song…"
  if WEB_HOST="$wh" bash "$REPO/work/tools/web/build_web.sh" >/tmp/hotfix_web_build.log 2>&1 \
     && rsync -az --delete -e "$SSH_BIN ${SSH_OPTS[*]}" "$REPO/work/web-out/" "$HOST:/var/www/hokage-web/"; then
    log "XONG web: https://$wh (tải lại trang để nhận code mới)"
  else
    log "CẢNH BÁO: cập nhật web lỗi (log /tmp/hotfix_web_build.log) — chạy lại: NINJA_VPS=<ip> bash work/deploy/hotfix.sh --web-only"
    return 1
  fi
}
if [ "${WEB_ONLY:-0}" = 1 ]; then
  [ "$DRY" = 1 ] && { log "[dry-run] sẽ dựng web + rsync /var/www/hokage-web"; exit 0; }
  ssh_connect; web_update; exit $?
fi

# ---------------------------------------------------------------- 1. kiểm bản cập nhật TRƯỚC khi đẩy
if [ "$ROLLBACK" = 0 ] && [ "$STATUS" = 0 ]; then
  [ -n "$DIR" ] || die "thiếu --dir <out>/<lang>/<version>"
  [ -d "$DIR" ] || die "không thấy thư mục $DIR"
  DIR=$(cd "$DIR" && pwd)
  node "$HERE/hotfix_verify.js" "$DIR" --write-sums || die "bản cập nhật không hợp lệ — KHÔNG đẩy lên VPS"
  if [ -z "$LANG" ]; then
    LANG=$(node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const x=/\/static\/hotfix\/([a-z]{2,3})\/$/.exec(String(m.packageUrl||""));process.stdout.write(x?x[1]:"")' "$DIR/project.manifest")
  fi
  [ -n "$LANG" ] || die "không suy ra được --lang từ project.manifest"
  REL_REMOTE="$REMOTE_DIR/$LANG"
  VER=$(node -e 'process.stdout.write(String(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version))' "$DIR/version.manifest")
  [ "$(basename "$DIR")" = "$VER" ] || die "tên thư mục phải = version $VER"
else
  [ -n "$LANG" ] || LANG="vn"
  REL_REMOTE="$REMOTE_DIR/$LANG"
fi

# ---------------------------------------------------------------- 2. LÙI BẢN = ROLL-FORWARD
prev_in_history() {  # prev_in_history <history-file> <version đang phát> → bản đứng TRƯỚC
  awk -v c="$2" 'BEGIN{last=""} {if ($0==c) {print last; exit} last=$0}' "$1" 2>/dev/null
}
resolve_target() {  # resolve_target <thư mục nguồn> → in version đích (hoặc "pkg")
  local dst=$1 cur prev
  if [ -n "$TO" ]; then printf '%s\n' "$TO"; return 0; fi
  cur=$(cat "$dst/current" 2>/dev/null || true)
  cur=${cur%/}; cur=${cur##*/}
  [ -n "$cur" ] || die "không đọc được bản đang phát hành — chọn bản đích bằng --to <version|pkg>"
  prev=$(prev_in_history "$dst/history" "$cur")
  if [ -z "$prev" ]; then
    # J59: bản cập nhật ĐẦU TIÊN hỏng ⇒ không có bản nào trong history để lùi. Đích duy nhất còn đúng
    # là GÓI đã cài ⇒ phát bản mới có LỚP ĐÈ RỖNG (assets {}) để máy xoá hết tệp đè.
    log "không có bản TRƯỚC $cur trong history — đích mặc định = pkg (về đúng như gói)" >&2
    printf 'pkg\n'
    return 0
  fi
  printf '%s\n' "$prev"
}
fetch_states() {  # fetch_states <thư mục đích>: history + releases list + project.manifest từng bản
  local dst=$1 rel="$REMOTE_DIR/$LANG" v
  mkdir -p "$dst/releases"
  ssh_run "cat '$rel/history' 2>/dev/null || true" > "$dst/history" || true
  ssh_run "readlink '$rel/current' 2>/dev/null || true" > "$dst/current" || true
  ssh_run "ls -1 '$rel/releases' 2>/dev/null || true" > "$dst/releases.list" || true
  [ -s "$dst/releases.list" ] || die "trên VPS chưa có bản nào trong $rel/releases — không có gì để lùi"
  # 2026-11-10: ssh trong `while read` ăn stdin (phần còn lại releases.list) ⇒ chỉ bản ĐẦU được tải, --to bản khác báo "không có". Mọi ssh trong vòng: < /dev/null.
  while IFS= read -r v; do
    case "$v" in ''|.|..|*[!0-9.]*) continue ;; esac
    mkdir -p "$dst/releases/$v"
    ssh_run "cat '$rel/releases/$v/project.manifest'" > "$dst/releases/$v/project.manifest" < /dev/null \
      || die "không đọc được project.manifest của bản $v trên VPS"
    [ -s "$dst/releases/$v/project.manifest" ] || die "project.manifest của bản $v rỗng/hỏng trên VPS"
  done < "$dst/releases.list"
}
fetch_target_dir() {  # fetch_target_dir <thư mục nguồn> <version>: tải CẢ thư mục release (lấy nội dung tệp)
  local dst=$1 v=$2 rel="$REMOTE_DIR/$LANG"
  [ -f "$dst/releases/$v/project.manifest" ] || die "bản $v không có trên VPS (đang có: $(tr '\n' ' ' < "$dst/releases.list"))"
  "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "${SUDO}tar czf - -C '$rel/releases/$v' ." > "$dst/target.tar.gz" \
    || die "không tải được bản $v từ VPS"
  tar xzf "$dst/target.tar.gz" -C "$dst/releases/$v" || die "giải nén bản $v hỏng"
  rm -f "$dst/target.tar.gz"
}

if [ "$ROLLBACK" = 1 ]; then
  if [ -z "$FROM" ] && [ "$DRY" = 1 ]; then
    log "(dry-run) LÙI BẢN = ROLL-FORWARD: không trỏ symlink về bản cũ, mà sinh BẢN MỚI"
    log "  version = cao hơn MỌI version đã từng phát (đọc $REMOTE_DIR/$LANG/history + releases/)"
    log "  nội dung = đúng bản đích ${TO:-<bản đứng trước bản đang phát trong history>}"
    log "  đích pkg (J59) = lớp đè RỖNG: máy xoá hết tệp đè cũ rồi chạy code trong gói"
    log "  (--rollback không có bản trước trong history ⇒ mặc định đích pkg)"
    log "  lớp đè = đúng lớp đè của bản đích (tệp lấy từ bộ bản đích trên VPS — KHÔNG cần gói gốc)"
    log "  sẽ: tải releases (chỉ đọc) → dựng bộ + hotfix_verify (máy dev) → đẩy + activate nguyên tử"
    log "(dry-run) KHÔNG kết nối mạng"
    exit 0
  fi
  if [ -z "$FROM" ]; then
    [ -n "$HOST" ] || die "chưa có địa chỉ VPS — đặt NINJA_VPS=<ip> hoặc --host root@<ip>"
    ssh_connect
    TMP_SRC=$(mktemp -d "${TMPDIR:-/tmp}/hotfix-states.XXXXXX")
    log "đọc lịch sử phát hành trên VPS (chỉ ĐỌC, chưa đổi gì)…"
    fetch_states "$TMP_SRC"
    SRC=$TMP_SRC
  else
    SRC=$(cd "$FROM" && pwd)
    [ -d "$SRC/releases" ] || die "không thấy $SRC/releases — --from phải trỏ thư mục có releases/<version>/"
  fi
  V=$(resolve_target "$SRC")
  if [ "$V" = pkg ]; then
    log "bản đích: pkg (về đúng như gói) — lớp đè RỖNG, không cần tải nội dung từ VPS"
  else
    log "bản đích: $V — tải nội dung bản đó về máy dev…"
    if [ -z "$FROM" ]; then fetch_target_dir "$SRC" "$V"; fi
  fi
  BUILD_ARGS=(--from "$SRC" --to "$V" --out "$OUT" --lang "$LANG")
  DIR=$(node "$HERE/../tools/hotfix/rollback.js" "${BUILD_ARGS[@]}") \
    || die "dựng bản roll-forward thất bại — KHÔNG đổi gì trên VPS (bản đang phát vẫn nguyên)"
  DIR=$(cd "$DIR" && pwd)
  VER=$(basename "$DIR")
  node "$HERE/hotfix_verify.js" "$DIR" --write-sums || die "bản roll-forward không hợp lệ — KHÔNG đẩy lên VPS"
  warn_boot_critical "$DIR"
  log "đã dựng bản roll-forward $VER (nội dung = $V) tại $DIR"
  if [ "$V" = pkg ]; then log "bản này là LỚP ĐÈ RỖNG: máy nhận sẽ xoá hết tệp đè và chạy code trong gói"; fi
  if [ "$DRY" = 1 ]; then
    log "(dry-run) KHÔNG đẩy lên VPS"
    exit 0
  fi
fi

# ---------------------------------------------------------------- 3. chế độ chỉ in (không gọi mạng)
if [ "$DRY" = 1 ]; then
  log "(dry-run) đích $HOST:${REMOTE_DIR:-?} (cổng $PORT)"
  if [ "$STATUS" = 1 ]; then log "  sẽ chạy: bash $REL_REMOTE/.hotfix_remote.sh $REMOTE_DIR status $LANG"; fi
  log "  kiểm: PASS (md5 + manifest) cho $DIR"
  warn_boot_critical "$DIR"
  log "  sẽ đẩy $DIR (nén tar.gz) → $REL_REMOTE/releases/$VER/"
  log "  sẽ đổi symlink nguyên tử: cd $REL_REMOTE && ln -s releases/$VER .current.new && mv -T .current.new current"
  log "  lùi bản sau đó bằng: NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --to <version> [--dry-run]"
  log "(dry-run) KHÔNG kết nối mạng"
  exit 0
fi

# ---------------------------------------------------------------- 4. đọc trạng thái / đẩy
if [ "$STATUS" = 1 ]; then
  ssh_connect
  remote_tools
  remote "status '$LANG'" || die "không đọc được trạng thái trên VPS"
  exit 0
fi

ssh_connect
remote_tools

# ---------------------------------------------------------------- 5. đẩy + kích hoạt nguyên tử
log "đẩy $LANG $VER ($(du -sh "$DIR" | cut -f1))…"
ssh_run "${SUDO}mkdir -p '$REL_REMOTE/releases'" || die "không tạo được $REL_REMOTE/releases"
tar czf - -C "$DIR" . | ssh_run "${SUDO}cat > '$REL_REMOTE/.incoming.tar.gz'" || die "tải bản cập nhật lên VPS thất bại"
remote "extract '$LANG' '$VER'" || die "giải nén/kiểm trên VPS thất bại — bản đang chạy KHÔNG đổi"
remote "activate '$LANG' '$VER'" || die "kích hoạt thất bại — bản đang chạy KHÔNG đổi"
log "XONG: $LANG $VER đang phát hành"
log "  kiểm:   curl -s http://<host>:8899/static/hotfix/$LANG/version.manifest"
log "  lùi:    NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --lang $LANG"
remote "status '$LANG'" || true

web_update || true
