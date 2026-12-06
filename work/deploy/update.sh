#!/usr/bin/env bash
# Đẩy bản master ĐÃ REVIEW từ máy dev này lên VPS (Ubuntu 24.04, xem work/deploy/README.md).
# Chạy trên MÁY DEV, trong clone này:
#
#   NINJA_VPS=<ip> bash work/deploy/update.sh                # cập nhật (hoặc CÀI LẦN ĐẦU trên VPS mới)
#   NINJA_VPS=<ip> bash work/deploy/update.sh --dry-run      # chỉ IN danh sách file + dung lượng
#   NINJA_VPS=<ip> bash work/deploy/update.sh --admin-user hokage_gm   # cài lần đầu + tạo tài khoản GM owner
#   bash work/deploy/update.sh --host root@<ip> --yes        # (cách cũ: truyền thẳng địa chỉ)
#
# Địa chỉ VPS KHÔNG nằm trong repo: lấy từ biến môi trường NINJA_VPS (hoặc --host).
# Khoá SSH triển khai của máy này: ~/.ssh/ninja_vps_ed25519 (comment "ninja-game-deploy", đã đưa người
# dùng dán vào VPS lúc đặt mua) — mặc định dùng khoá đó, đổi bằng --identity <file>. Lần đầu đăng nhập
# bằng root (install.sh tạo user `ninja` rồi TẮT đăng nhập root bằng mật khẩu, GIỮ đăng nhập bằng khoá).
#
# Việc nó làm:
#   1. lấy ĐÚNG nội dung commit <ref> (mặc định master) bằng `git archive` — không phải cây đang sửa dở;
#   2. chỉ đẩy: work/server, work/admin, work/deploy + work/decoded/res_vn/res/ConfigData.json
#      (config thật mà server/admin đọc). KHÔNG đẩy work/ipa, work/client, work/decoded khác,
#      node_modules, *.ipa/*.apk, *.log; tổng phải < 50 MB (chặn ngay trên máy dev);
#   3. giải nén vào /opt/ninja trên VPS, rồi chạy activate.sh (npm ci --omit=dev → migrate →
#      dừng game CHỜ GHI XONG → khởi động lại → health check). Lần đầu: chạy install.sh (bootstrap).
#
# Không chứa bí mật, không push git, không đụng gì trên máy này ngoài đọc repo.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)

DROP=${DEPLOY_DROP:-}       # J384: số commit prod sẽ bị gỡ khi phát lùi/rẽ nhánh (phải khớp đúng)
HOST=${NINJA_VPS:-}          # địa chỉ VPS: biến môi trường NINJA_VPS hoặc --host (không ghi IP vào repo)
REF=${DEPLOY_REF:-master}
ACK=${DEPLOY_ACK:-}          # J379: số commit server/admin MỚI so với bản đang chạy trên VPS — phải khớp mới cho đẩy
PORT=22
IDENTITY=""
REMOTE_DIR=${DEPLOY_REMOTE_DIR:-/opt/ninja}   # đổi được để chạy thử trên máy dev (test)
YES=0
DRY=0
ADMIN_USER=""
FORCE_INSTALL=0
SSH_BIN=${SSH_BIN:-ssh}          # test tự đặt /bin/false để chứng minh --dry-run không gọi mạng
MAX_BYTES=$((50 * 1024 * 1024))  # trần dung lượng bản đẩy lên (yêu cầu T9: < 50 MB)

usage() { sed -n '2,20p' "$0"; exit "${1:-0}"; }
die() { printf 'LỖI: %s\n' "$*" >&2; exit 1; }
log() { printf '[%s] %s\n' "$(basename "$0")" "$*"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --host) HOST=${2:-}; shift ;;
    --drop) DROP=${2:-}; shift ;;
    --ref) REF=${2:-}; shift ;;
    --ack) ACK=${2:-}; shift ;;
    --port) PORT=${2:-}; shift ;;
    --identity|-i) IDENTITY=${2:-}; shift ;;
    --admin-user) ADMIN_USER=${2:-}; shift ;;
    --dry-run) DRY=1 ;;
    --yes|-y) YES=1 ;;
    --bootstrap) FORCE_INSTALL=1 ;;
    -h|--help) usage 0 ;;
    *) die "tham số lạ: $1 (xem --help)" ;;
  esac
  shift
done
# Tên GM phải ≥ 4 ký tự (luật của admin/lib/auth) — trước đây gm1 bị từ chối âm thầm ở cuối bước cài.
if [ -n "${ADMIN_USER:-}" ] && [ "${#ADMIN_USER}" -lt 4 ]; then echo "LỖI: --admin-user phải có ít nhất 4 ký tự (đang là '$ADMIN_USER')" >&2; exit 2; fi
[ "$DRY" = 1 ] || [ -n "$HOST" ] || { echo "LỖI: chưa có địa chỉ VPS — đặt NINJA_VPS=<ip> hoặc --host root@<ip>" >&2; usage 2; }
# Khoá triển khai của dự án, có sẵn trên máy này (không chứa IP/bí mật gì trong repo).
DEFAULT_IDENTITY="$HOME/.ssh/ninja_vps_ed25519"
if [ -z "$IDENTITY" ] && [ -f "$DEFAULT_IDENTITY" ]; then IDENTITY=$DEFAULT_IDENTITY; fi
[ -d "$REPO/work/server" ] || die "không thấy $REPO/work/server — chạy script trong clone của dự án"

# ---------------------------------------------------------------- 1. danh sách file của đúng commit
# "master" có thể là nhánh local (clone khác) hoặc remote (clone này: remote tên `main`, nhánh master).
REF_USED=""
for cand in "$REF" "main/$REF" "origin/$REF"; do
  if git -C "$REPO" rev-parse --verify --quiet "$cand^{commit}" >/dev/null; then REF_USED=$cand; break; fi
done
[ -n "$REF_USED" ] || die "không có ref '$REF' trong repo (đã thử: $REF, main/$REF, origin/$REF)"
SHA=$(git -C "$REPO" rev-parse --verify "$REF_USED^{commit}")
SUBJECT=$(git -C "$REPO" log -1 --format='%h %s' "$SHA")

# Bốn nhóm cần đẩy. ConfigData.json là config THẬT (7,7 MB) mà server + admin đọc lúc chạy.
PATHS=(work/server work/admin work/deploy work/decoded/res_vn/res/ConfigData.json)

# Bỏ ra khỏi bản đẩy: node_modules (VPS chạy `npm ci`), test của admin (cần work/tools, không có trên VPS),
# log; mọi đường dẫn bị cấm đẩy; và mọi thứ không nằm trong bốn nhóm trên.
keep_path() {
  local p=$1
  case "$p" in
    work/decoded/res_vn/res/ConfigData.json) return 0 ;;             # config thật: ĐƯỢC đẩy
    work/server/node_modules/*) return 1 ;;
    work/admin/test/*) return 1 ;;
    work/ipa/*|work/client/*|work/decoded/*|work/venv/*|work/tools/*) return 1 ;;
    *.ipa|*.apk|*.log|*.dump|*.sql.gz) return 1 ;;
    work/server/*|work/admin/*|work/deploy/*) return 0 ;;
  esac
  return 1
}

LIST_FILE=$(mktemp)   # danh sách "size<TAB>path" (không để trong /tmp: chỉ là biến tạm của lần chạy)
trap 'rm -f "$LIST_FILE"' EXIT
# git ls-tree -l in ra: "<mode> <type> <sha>    <size>\t<path>"
while IFS=$'\t' read -r size path; do
  [ -n "${path:-}" ] || continue
  keep_path "$path" || continue
  printf '%s\t%s\n' "$size" "$path" >> "$LIST_FILE"
done < <(git -C "$REPO" ls-tree -r -l --full-name "$SHA" -- "${PATHS[@]}" \
           | awk -F'\t' 'NF==2 { n=split($1, f, " "); print f[n] "\t" $2 }')

COUNT=$(wc -l < "$LIST_FILE" | tr -d ' ')
TOTAL=$(awk -F'\t' '{s+=$1} END{printf "%d", s+0}' "$LIST_FILE")
TOTAL_MB=$(awk -v b="$TOTAL" 'BEGIN{printf "%.1f", b/1048576}')

# ---------------------------------------------------------------- 2. in danh sách (--dry-run dừng ở đây)
log "ref: $REF_USED → $SUBJECT"
log "$COUNT file, tổng $TOTAL byte (~$TOTAL_MB MB), trần $((MAX_BYTES / 1024 / 1024)) MB"
if [ "$DRY" = 1 ]; then
  echo
  echo "== Danh sách file sẽ đẩy lên $REMOTE_DIR (giải nén đè, KHÔNG gồm node_modules) =="
  awk -F'\t' '{ printf "  %8.1f KB  %s\n", $1/1024, $2 }' "$LIST_FILE"
  echo
  echo "== KHÔNG đẩy (chủ ý) =="
  echo "  work/ipa/, work/decoded/ (trừ res_vn/res/ConfigData.json), work/client/ (res + src), work/tools/"
  echo "  work/server/node_modules/ (VPS tự chạy npm ci --omit=dev), work/admin/test/, *.log, *.ipa, *.apk"
  echo
  if [ "$TOTAL" -lt "$MAX_BYTES" ]; then
    log "PASS: tổng $TOTAL byte < $MAX_BYTES (50 MB)"
    exit 0
  fi
  log "FAIL: tổng $TOTAL byte ≥ $MAX_BYTES (50 MB) — kiểm lại danh sách đẩy"
  exit 1
fi

# ---------------------------------------------------------------- 3. kiểm tra đích
SSH_OPTS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -p "$PORT")
if [ -n "$IDENTITY" ]; then SSH_OPTS+=(-i "$IDENTITY" -o IdentitiesOnly=yes); fi
case "$HOST" in
  *@*) REMOTE_USER=${HOST%@*} ;;
  *)   REMOTE_USER=root; HOST="root@$HOST"; log "không ghi user@ → dùng $HOST" ;;
esac
if [ "$REMOTE_USER" = root ]; then SUDO=""; else
  SUDO="sudo -n "   # user không phải root: cần NOPASSWD cho sudo (hoặc dùng root@ — xem README)
fi
ssh_run() { "$SSH_BIN" "${SSH_OPTS[@]}" "$HOST" "$@"; }

log "SSH tới $HOST (cổng $PORT${IDENTITY:+, khoá $IDENTITY})…"
ssh_run true || die "không SSH được tới $HOST — thêm khoá công khai vào ~/.ssh/authorized_keys của VPS trước"
INSTALLED=0
if ssh_run "test -f /etc/ninja-game/installed" >/dev/null 2>&1; then INSTALLED=1; fi
[ "$FORCE_INSTALL" = 1 ] && INSTALLED=0
if [ "$INSTALLED" = 1 ]; then
  log "VPS đã cài trước đó → chỉ cập nhật code (activate.sh)"
else
  log "lần đầu trên VPS này → cài hệ thống (install.sh: Node, Postgres 16, db.env, systemd, ufw, swap)"
fi

# J379 (23/11): CỔNG "chỉ phát cái đã duyệt". Lần deploy 23/11 từ master đã kéo theo J366/J374 (HANDOFF ghi
# "CHƯA PHÁT") lên prod. VPS ghi commit đang chạy vào /etc/ninja-game/deployed_rev; mọi commit server/admin
# MỚI so với nó được liệt kê và PHẢI xác nhận bằng --ack <số commit> (hoặc DEPLOY_ACK) — không khớp ⇒ dừng.
PREV_REV=$(ssh_run "cat /etc/ninja-game/deployed_rev 2>/dev/null" 2>/dev/null | tr -d '[:space:]')
if [ -n "$PREV_REV" ] && git -C "$REPO" cat-file -e "$PREV_REV^{commit}" 2>/dev/null; then
  NEWC=$(git -C "$REPO" log --oneline "$PREV_REV..$SHA" -- work/server work/admin | wc -l | tr -d ' ')
  if [ "$NEWC" != 0 ]; then
    log "commit server/admin MỚI so với bản đang chạy ($PREV_REV):"
    git -C "$REPO" log --oneline "$PREV_REV..$SHA" -- work/server work/admin | sed 's/^/    /' | cut -c1-150 >&2
    [ "$ACK" = "$NEWC" ] || die "dừng: có $NEWC commit chưa từng lên prod — đọc danh sách trên (HANDOFF: việc nào 'CHƯA PHÁT'?) rồi chạy lại với --ack $NEWC"
  fi
  if ! git -C "$REPO" merge-base --is-ancestor "$PREV_REV" "$SHA"; then
    log "CHÚ Ý: $SHA không chứa bản đang chạy $PREV_REV (lùi/rẽ nhánh) — commit chỉ có ở prod sẽ mất:"
    git -C "$REPO" log --oneline "$SHA..$PREV_REV" -- work/server work/admin | sed 's/^/    /' | cut -c1-150 >&2
    # J384 (23/11): --ack bất kỳ từng cho qua ⇒ J390d phát nhánh riêng đè mất J384 trên prod. Nay PHẢI khai đúng
    # số commit sẽ MẤT bằng --drop <N> (hoặc DEPLOY_DROP). Cách đúng thường là gộp vào master rồi phát master.
    LOST=$(git -C "$REPO" log --oneline "$SHA..$PREV_REV" -- work/server work/admin | wc -l | tr -d ' ')
    [ "$DROP" = "$LOST" ] || die "dừng: phát bản này sẽ GỠ $LOST commit đang chạy trên prod (danh sách trên). Gộp chúng vào nhánh phát (thường: phát từ master), hoặc nếu thật sự muốn gỡ thì thêm --drop $LOST"
  fi
elif [ -n "$PREV_REV" ]; then
  log "CHÚ Ý: bản đang chạy $PREV_REV không có trong repo này (chưa fetch?) — không kiểm được commit mới"
  [ -n "$ACK" ] || die "dừng: thêm --ack <số> sau khi tự kiểm danh sách commit"
fi

# J477 (04/12): CỔNG SÁT THƯƠNG BOSS. J472 đổi cách đo sát thương, chỉ thử đội thường ⇒ đội Mu bị tính 2,3 tỷ trên prod.
# Commit sắp phát đụng engine trận / Boss Guild / Boss Liên server / Huyết Nguyệt / snapshot ninja ⇒ chạy t477 (đội THẬT
# chép prod: máu mất == tổng đòn, số phải y hệt số vàng) trên ĐÚNG nội dung commit $SHA. FAIL ⇒ không phát.
GUARD_RE='^work/server/(battle/|guild_boss\.js|cs_boss\.js|coboss\.js|hero_snapshot\.js|arena_replay\.js)'
GUARD_FILES=""
if [ -n "$PREV_REV" ] && git -C "$REPO" cat-file -e "$PREV_REV^{commit}" 2>/dev/null; then
  GUARD_FILES=$(git -C "$REPO" diff --name-only "$PREV_REV" "$SHA" | grep -E "$GUARD_RE" || true)
else
  GUARD_FILES="(không biết bản đang chạy — kiểm luôn)"
fi
if [ -n "$GUARD_FILES" ]; then
  log "J477: commit đụng sát thương boss ⇒ chạy cổng t477_boss_guard trên $SHA:"
  echo "$GUARD_FILES" | sed 's/^/    /' >&2
  GT=$(mktemp -d)
  git -C "$REPO" archive "$SHA" -- work/server work/tools/tests work/tools/sim/boss_replay.js | tar -x -C "$GT" || die "J477: không dựng được cây $SHA để kiểm"
  rm -rf "$GT/work/server/node_modules"; ln -s "$REPO/work/server/node_modules" "$GT/work/server/node_modules"   # git chỉ giữ 125 file node_modules ⇒ dùng bản đầy đủ
  for d in decoded client; do [ -e "$GT/work/$d" ] || ln -s "$REPO/work/$d" "$GT/work/$d"; done   # dữ liệu game (ConfigData…), chỉ đọc
  if ! (cd "$GT/work" && timeout 1200 node tools/tests/t477_boss_guard.js > "$GT/t477.log" 2>&1); then
    grep -E "FAIL|TỔNG" "$GT/t477.log" | head -20 >&2
    die "J477: cổng sát thương boss ĐỎ (log: $GT/t477.log) — không phát. Cố ý đổi số thì ghi vàng mới bằng T477_RECORD=1 T477_REASON=\"…\" (commit kèm) sau khi kiểm MỌI chế độ boss bằng đội thật."
  fi
  log "J477: cổng sát thương boss XANH ($(grep TỔNG "$GT/t477.log"))"
  # J480: client đọc biên bản boss máu lớn (2^31 / 2^32 / 34 tỷ) — máu đọc âm ⇒ boss biến mất giữa trận (04/12 bậc 12)
  if ! (cd "$GT/work" && timeout 600 node tools/tests/t480_gboss_hp_overflow.js > "$GT/t480.log" 2>&1); then
    grep -E "FAIL|PASS /" "$GT/t480.log" | head -20 >&2
    die "J480: client đọc máu boss lớn SAI (log: $GT/t480.log) — không phát."
  fi
  log "J480: máu boss lớn XANH ($(tail -1 "$GT/t480.log"))"
  # J490: log trận boss phải mang ảnh đội (snap) + sát thương từng ninja (hd) và chạy lại khớp 100% — thiếu ⇒ lần sau lại không tra được
  if ! (cd "$GT/work" && timeout 900 node tools/tests/t490_boss_fight_snap.js > "$GT/t490.log" 2>&1); then
    { grep -E "FAIL|TỔNG|Error" "$GT/t490.log" || tail -20 "$GT/t490.log"; } | head -20 >&2
    die "J490: log trận boss mất ảnh đội / chạy lại lệch (log: $GT/t490.log) — không phát."
  fi
  log "J490: log trận boss tái hiện được XANH ($(grep TỔNG "$GT/t490.log"))"
  rm -rf "$GT"
fi

if [ "$YES" != 1 ] && [ -t 0 ]; then
  printf 'Tiếp tục đẩy %s file (~%s MB) lên %s? [y/N] ' "$COUNT" "$TOTAL_MB" "$HOST"
  read -r ans
  case "$ans" in y|Y|yes|YES) ;; *) die "đã huỷ" ;; esac
fi

# ---------------------------------------------------------------- 4. đẩy code (đúng nội dung commit)
log "đẩy code…"
ssh_run "${SUDO}mkdir -p '$REMOTE_DIR'" || die "không tạo được $REMOTE_DIR trên VPS"
# DỮ LIỆU ADMIN GHI LÚC CHẠY (không phải code): admin Chu kỳ lưu lịch sự kiện vào file này trên VPS.
# Deploy cũ giải nén đè bản repo ⇒ mất mọi sửa đổi của GM ở MỖI lần deploy (2026-11-08, Scroll Exchange
# về types 100). Nay: --skip-old-files ⇒ chỉ đặt file khi VPS CHƯA có (cài mới), có rồi thì giữ nguyên.
# J445: vòng quay cũng do admin ghi lúc chạy.
RUNTIME_DATA=(work/server/data/events.json work/server/data/lucky_wheels.json)
RT_EXCL=""; for f in "${RUNTIME_DATA[@]}"; do RT_EXCL="$RT_EXCL --exclude='$f'"; done
git -C "$REPO" archive --format=tar.gz "$SHA" -- "${PATHS[@]}" \
  | ssh_run "${SUDO}tar -xzf - -C '$REMOTE_DIR' --exclude='work/server/node_modules' --exclude='work/admin/test'$RT_EXCL" \
  || die "giải nén thất bại trên VPS"
# J379: file .js trên VPS KHÔNG có trong commit (vd handler của bản đã lùi) vẫn bị nạp (handlers/*.js nạp hết)
# ⇒ dời vào /root/deploy_orphans_<giờ> (không xoá, lấy lại được).
git -C "$REPO" ls-tree -r --name-only "$SHA" -- work/server work/admin | grep '\.js$' | grep -v node_modules | LC_ALL=C sort > /tmp/ninja_deploy_want.$$
ssh_run "cd '$REMOTE_DIR' && find work/server work/admin -type f -name '*.js' -not -path '*/node_modules/*' -not -path 'work/admin/test/*' | LC_ALL=C sort" > /tmp/ninja_deploy_have.$$ 2>/dev/null || true
# 23/11: sort theo locale máy dev ≠ locale VPS ⇒ comm báo 'not in sorted order' và dời NHẦM 8 file có trong
# commit (handlers_ext.js…) ⇒ activate.sh hỏng. Cả hai phía + comm đều LC_ALL=C; comm lỗi thứ tự ⇒ DỪNG.
LC_ALL=C comm --check-order -3 /tmp/ninja_deploy_want.$$ /tmp/ninja_deploy_have.$$ >/dev/null 2>&1 || die "dừng: danh sách file không cùng thứ tự (locale) — không dời file nào"
ORPHANS=$(LC_ALL=C comm --check-order -13 /tmp/ninja_deploy_want.$$ /tmp/ninja_deploy_have.$$ | grep -E '^work/(server|admin)/' || true)
rm -f /tmp/ninja_deploy_want.$$ /tmp/ninja_deploy_have.$$
if [ -n "$ORPHANS" ]; then
  OB="/root/deploy_orphans_$(date +%m%d%H%M%S)"
  log "dời $(echo "$ORPHANS" | wc -l) file .js không có trong commit sang $OB:"; echo "$ORPHANS" | sed 's/^/    /' >&2
  echo "$ORPHANS" | ssh_run "${SUDO}mkdir -p '$OB' && cd '$REMOTE_DIR' && while read -r f; do ${SUDO}mkdir -p '$OB'/\$(dirname \"\$f\") && ${SUDO}mv \"\$f\" '$OB'/\"\$f\"; done" \
    || die "không dời được file thừa trên VPS"
fi
git -C "$REPO" archive --format=tar.gz "$SHA" -- "${RUNTIME_DATA[@]}" \
  | ssh_run "${SUDO}tar -xzf - -C '$REMOTE_DIR' --skip-old-files" \
  || die "không đặt được file dữ liệu mặc định trên VPS"
log "giữ nguyên dữ liệu admin đã có trên VPS: ${RUNTIME_DATA[*]}"
log "đã đẩy $COUNT file vào $REMOTE_DIR"

# ---------------------------------------------------------------- 5. cài lần đầu / cập nhật
# backup.sh chạy trực tiếp từ systemd nên file trên VPS phải +x (git không phải lúc nào cũng giữ mode).
ssh_run "${SUDO}chmod +x '$REMOTE_DIR'/work/deploy/*.sh" || die "không đặt được quyền chạy cho script trên VPS"
if [ "$INSTALLED" = 1 ]; then
  log "chạy activate.sh trên VPS (npm ci, migrate, restart có chờ ghi xong)…"
  ssh_run "${SUDO}bash '$REMOTE_DIR/work/deploy/activate.sh'" || die "activate.sh thất bại trên VPS"
else
  ARGS=""
  [ -n "$ADMIN_USER" ] && ARGS="--admin-user '$ADMIN_USER'"
  log "chạy install.sh trên VPS (lần đầu)…"
  ssh_run "${SUDO}bash '$REMOTE_DIR/work/deploy/install.sh' $ARGS" || die "install.sh thất bại trên VPS"
fi

# J379: ghi commit đang chạy ⇒ lần sau cổng --ack biết commit nào là MỚI.
ssh_run "${SUDO}mkdir -p /etc/ninja-game && echo '$SHA' | ${SUDO}tee /etc/ninja-game/deployed_rev >/dev/null" \
  || log "CHÚ Ý: không ghi được /etc/ninja-game/deployed_rev"

# ---------------------------------------------------------------- 6. tổng kết
cat <<EOF

XONG: $SUBJECT
  VPS       : $HOST   (code ở $REMOTE_DIR)
  dịch vụ   : systemctl status ninja-game ninja-admin
  nhật ký   : ssh -p $PORT $HOST 'journalctl -u ninja-game -n 50'
  GM console: ssh -L 8890:127.0.0.1:8890 -p $PORT $HOST   rồi mở http://127.0.0.1:8890

Kiểm sau khi lên sóng: xem work/deploy/README.md mục "Kiểm sau khi cài".
EOF
