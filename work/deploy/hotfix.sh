#!/usr/bin/env bash
# T14 (J49) — PHÁT HÀNH / LÙI bản CẬP NHẬT NÓNG lên VPS (chạy trên máy dev, trong clone này).
#
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.5.1   # phát hành
#   bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.5.1 --dry-run         # chỉ in việc sẽ làm
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback                          # lùi về bản trước
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --to 1.0.5.1            # lùi/chuyển về bản chỉ định
#   NINJA_VPS=<ip> bash work/deploy/hotfix.sh --status                            # bản đang phát hành
#
# Bản cập nhật do `node work/tools/hotfix/make.js` sinh ra (thư mục <out>/<lang>/<version>).
# Trên VPS: /var/lib/ninja/hotfix/<lang>/releases/<version>/ + symlink `current` (đổi NGUYÊN TỬ bằng
# rename(2)) — máy chủ game phát đúng thư mục đó qua /static/hotfix/<lang>/... (HOTFIX_DIR).
# Lùi bản = đổi symlink về bản trước trong `history`, KHÔNG xoá bản mới ⇒ phát hành lại được ngay.
#
# Địa chỉ VPS KHÔNG nằm trong repo: NINJA_VPS hoặc --host. Khoá mặc định ~/.ssh/ninja_vps_ed25519.
# SSH_BIN để test (dry-run + ssh giả như work/tools/tests/t9_deploy.sh) — không cần VPS thật.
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

usage() { sed -n '2,20p' "$0"; exit "${1:-0}"; }
die() { printf 'LỖI: %s\n' "$*" >&2; exit 1; }
log() { printf '[hotfix] %s\n' "$*"; }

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
    --yes|-y) YES=1 ;;
    -h|--help) usage 0 ;;
    *) die "tham số lạ: $1 (xem --help)" ;;
  esac
  shift
done

command -v node >/dev/null 2>&1 || die "cần node trên máy dev (kiểm manifest)"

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
  VER=$(node -e 'process.stdout.write(String(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version))' "$DIR/version.manifest")
  [ "$(basename "$DIR")" = "$VER" ] || die "tên thư mục phải = version $VER"
else
  [ -n "$LANG" ] || LANG="vn"
fi

# ---------------------------------------------------------------- 2. chế độ chỉ in (không gọi mạng)
REL_REMOTE="$REMOTE_DIR/$LANG"
if [ "$DRY" = 1 ]; then
  log "(dry-run) đích $HOST:${REMOTE_DIR:-?} (cổng $PORT)"
  if [ "$STATUS" = 1 ]; then log "  sẽ chạy: bash $REL_REMOTE/.hotfix_remote.sh $REMOTE_DIR status $LANG"; fi
  if [ "$ROLLBACK" = 1 ]; then
    log "  sẽ đổi symlink nguyên tử: $REL_REMOTE/current → releases/${TO:-<bản trước trong history>}"
  else
    log "  kiểm: PASS (md5 + manifest) cho $DIR"
    log "  sẽ đẩy $DIR (nén tar.gz) → $REL_REMOTE/releases/$VER/"
    log "  sẽ đổi symlink nguyên tử: cd $REL_REMOTE && ln -s releases/$VER .current.new && mv -T .current.new current"
    log "  lùi bản sau đó bằng: NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback"
  fi
  log "(dry-run) KHÔNG kết nối mạng"
  exit 0
fi

[ -n "$HOST" ] || die "chưa có địa chỉ VPS — đặt NINJA_VPS=<ip> hoặc --host root@<ip>"

# ---------------------------------------------------------------- 3. SSH (giống update.sh)
SSH_OPTS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -p "$PORT")
if [ -z "$IDENTITY" ] && [ -f "$HOME/.ssh/ninja_vps_ed25519" ]; then IDENTITY="$HOME/.ssh/ninja_vps_ed25519"; fi
if [ -n "$IDENTITY" ]; then SSH_OPTS+=(-i "$IDENTITY" -o IdentitiesOnly=yes); fi
case "$HOST" in
  *@*) REMOTE_USER=${HOST%@*} ;;
  *)   REMOTE_USER=root; HOST="root@$HOST"; log "không ghi user@ → dùng $HOST" ;;
esac
if [ "$REMOTE_USER" = root ]; then SUDO=""; else SUDO="sudo -n "; fi
ssh_run() { "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "$@"; }

log "SSH tới $HOST (cổng $PORT${IDENTITY:+, khoá $IDENTITY})…"
ssh_run true || die "không SSH được tới $HOST"
ssh_run "${SUDO}mkdir -p '$REMOTE_DIR' && ${SUDO}chmod 755 '$REMOTE_DIR'" || die "không tạo được $REMOTE_DIR trên VPS"
# Công cụ kiểm + script thao tác: đặt cạnh dữ liệu, KHÔNG nằm trong thư mục phát hành.
"$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "${SUDO}tee '$REMOTE_DIR/.hotfix_verify.js' >/dev/null" < "$HERE/hotfix_verify.js" || die "không đẩy được hotfix_verify.js"
"$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "${SUDO}tee '$REMOTE_DIR/.hotfix_remote.sh' >/dev/null" < "$HERE/hotfix_remote.sh" || die "không đẩy được hotfix_remote.sh"
remote() { ssh_run "${SUDO}HOTFIX_FORCE=$FORCE bash '$REMOTE_DIR/.hotfix_remote.sh' '$REMOTE_DIR' $*"; }

if [ "$STATUS" = 1 ]; then
  remote "status '$LANG'" || die "không đọc được trạng thái trên VPS"
  exit 0
fi

if [ "$ROLLBACK" = 1 ]; then
  log "LÙI bản $LANG trên VPS${TO:+ về $TO}…"
  remote "rollback '$LANG' ${TO:+'$TO'}" || die "lùi bản thất bại — xem lỗi phía trên (hết bản cũ hơn trong history? bản đã bị dọn?)"
  remote "status '$LANG'" || true
  exit 0
fi

# ---------------------------------------------------------------- 4. đẩy + kích hoạt nguyên tử
log "đẩy $LANG $VER ($(du -sh "$DIR" | cut -f1))…"
ssh_run "${SUDO}mkdir -p '$REL_REMOTE/releases'" || die "không tạo được $REL_REMOTE/releases"
tar czf - -C "$DIR" . | ssh_run "${SUDO}cat > '$REL_REMOTE/.incoming.tar.gz'" || die "tải bản cập nhật lên VPS thất bại"
remote "extract '$LANG' '$VER'" || die "giải nén/kiểm trên VPS thất bại — bản đang chạy KHÔNG đổi"
remote "activate '$LANG' '$VER'" || die "kích hoạt thất bại — bản đang chạy KHÔNG đổi"
log "XONG: $LANG $VER đang phát hành"
log "  kiểm:   curl -s http://<host>:8899/static/hotfix/$LANG/version.manifest"
log "  lùi:    NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --lang $LANG"
remote "status '$LANG'" || true
