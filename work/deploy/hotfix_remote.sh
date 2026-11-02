#!/usr/bin/env bash
# T14 (J49) — phần chạy TRÊN VPS (work/deploy/hotfix.sh trên máy dev gọi qua ssh):
# giải nén một bản cập nhật, đổi symlink `current` NGUYÊN TỬ, ghi lịch sử, lùi bản.
#
#   bash hotfix_remote.sh <root> extract  <lang> <version>   # .incoming.tar.gz → releases/<version>
#   bash hotfix_remote.sh <root> activate <lang> <version>
#   bash hotfix_remote.sh <root> status   <lang>
#
# `rollback` (trỏ symlink `current` về bản cũ) đã BỎ ở T14/J49b: client AssetsManager chỉ tải khi
# version server MỚI HƠN version trong máy, nên lùi symlink không tới được máy đã nhận bản mới. Lùi bản
# nay là ROLL-FORWARD: `work/deploy/hotfix.sh --rollback` sinh BẢN MỚI (version cao hơn) rồi activate.
#
# KHÔNG phụ thuộc python; chỉ bash + tar + md5sum + node (VPS đã có Node vì chạy game server).
# Máy chủ game chỉ ĐỌC <root>/<lang>/current/... nên mọi tệp phải cho user `ninja` đọc được.
set -euo pipefail
ROOT=${1:-}; CMD=${2:-}; shift 2 2>/dev/null || true
export LC_ALL=C
die() { echo "LỖI (hotfix_remote): $*" >&2; exit 1; }
log() { echo "[hotfix_remote] $*"; }

[ -n "$ROOT" ] && [ -n "$CMD" ] || die "dùng: hotfix_remote.sh <root> <extract|activate|rollback|status> ..."
mkdir -p "$ROOT"

lang_dir() {
  case "$1" in *[!a-z0-9]*|"") die "lang không hợp lệ: $1" ;; esac
  [ "${#1}" -ge 2 ] && [ "${#1}" -le 3 ] || die "lang không hợp lệ: $1"
  echo "$ROOT/$1"
}
ver_ok() { case "$1" in *[!0-9.]*|.*|*.|*..*|"") die "version không hợp lệ: $1" ;; esac; case "$1" in *.*.*) ;; *) die "version phải dạng x.y.z[.n]: $1" ;; esac; }

current_version() {  # in version đang phát hành (rỗng nếu chưa có)
  local d; d=$(lang_dir "$1")
  [ -L "$d/current" ] || return 0
  local t; t=$(readlink "$d/current") || return 0
  t=${t%/}; echo "${t##*/}"
}

verify_release() {  # verify_release <lang> <version>
  local d v rel
  d=$(lang_dir "$1"); v=$2; rel="$d/releases/$v"
  [ -d "$rel" ] || die "không có bản $v trong $d/releases"
  [ -f "$rel/.md5sums" ] || die "bản $v thiếu .md5sums — không kiểm được tệp"
  # J59: bản "về đúng như gói" có LỚP ĐÈ RỖNG ⇒ .md5sums rỗng (md5sum -c từ chối tệp rỗng, không phải lỗi).
  if [ -s "$rel/.md5sums" ]; then
    ( cd "$rel" && md5sum -c --quiet .md5sums >/dev/null ) || die "md5 tệp trong bản $v SAI (tải lên hỏng?)"
  fi
  command -v node >/dev/null 2>&1 || die "không có node trên VPS để kiểm manifest"
  node "$ROOT/.hotfix_verify.js" "$rel" >/dev/null || die "manifest của bản $v không hợp lệ"
  log "kiểm xong $1 $v (md5 + manifest)"
}

do_extract() {
  local lang=$1 ver=$2 d
  ver_ok "$ver"; d=$(lang_dir "$lang")
  [ -f "$d/.incoming.tar.gz" ] || die "thiếu $d/.incoming.tar.gz"
  mkdir -p "$d/releases"
  local tmp="$d/releases/.$ver.tmp.$$"
  rm -rf "$tmp"; mkdir -p "$tmp"
  tar xzf "$d/.incoming.tar.gz" -C "$tmp" || { rm -rf "$tmp"; die "giải nén hỏng"; }
  rm -f "$d/.incoming.tar.gz"
  if [ -d "$d/releases/$ver" ]; then
    [ "${HOTFIX_FORCE:-0}" = 1 ] || { rm -rf "$tmp"; die "bản $ver đã có trên VPS — dùng HOTFIX_FORCE=1 nếu muốn ghi đè"; }
    old="$d/releases/.$ver.old.$$"; mv "$d/releases/$ver" "$old"; mv "$tmp" "$d/releases/$ver"; rm -rf "$old"
  else
    mv "$tmp" "$d/releases/$ver"
  fi
  chmod -R a+rX "$d/releases/$ver"
  verify_release "$lang" "$ver"
  log "đã giải nén $lang $ver"
}

from_node() {  # đọc field JSON của manifest: from_node <tệp> <field>
  node -e 'try{const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const v=d[process.argv[2]];if(v!=null)process.stdout.write(String(v))}catch(e){}' "$1" "$2"
}

# swap: chỉ đổi symlink `current` (NGUYÊN TỬ) + in version — KHÔNG sửa history.
do_swap() {
  local lang=$1 ver=$2 d rel prev
  ver_ok "$ver"; d=$(lang_dir "$lang"); rel="$d/releases/$ver"
  [ -d "$rel" ] || die "chưa có bản $ver trên VPS (chạy extract trước)"
  verify_release "$lang" "$ver"
  chmod -R a+rX "$d"
  prev=$(readlink "$d/current" 2>/dev/null || true)
  # Tạo symlink mới rồi rename(2) đè lên `current` cũ — không có khoảnh khắc nào app đọc phải symlink
  # nửa vời; không cần restart máy chủ game (nó đọc `current` mỗi request).
  rm -f "$d/.current.new"
  ln -s "releases/$ver" "$d/.current.new"
  mv -T "$d/.current.new" "$d/current"
  log "ĐANG PHÁT HÀNH $lang → $ver (bản trước: ${prev:-<chưa có>})"
  local got
  got=$(from_node "$rel/version.manifest" version)
  [ "$got" = "$ver" ] || die "manifest phát hành ghi '$got' ≠ $ver"
}

do_prune() {
  local lang=$1 d cur i=0 p
  d=$(lang_dir "$lang"); cur=$(current_version "$lang")
  # Dọn bản cũ: giữ 10 bản gần nhất; KHÔNG BAO GIỜ xoá bản đang phát hành.
  for p in $(ls -1dt "$d"/releases/*/ 2>/dev/null); do
    i=$((i + 1)); [ "$i" -le 10 ] && continue
    p=${p%/}; [ "${p##*/}" = "$cur" ] && continue
    rm -rf "$p"; log "xoá bản cũ ${p##*/}"
  done
}

do_activate() {
  local lang=$1 ver=$2 d hist
  ver_ok "$ver"; d=$(lang_dir "$lang"); hist="$d/history"
  do_swap "$lang" "$ver"
  # history = THỨ TỰ PHÁT HÀNH (chỉ ghi khi phát hành bản mới). Rollback KHÔNG sửa history, nhờ vậy
  # bấm lùi lần hai sẽ báo "không còn bản trước" thay vì nhảy lên bản hỏng vừa lùi.
  touch "$hist"
  { grep -vx -- "$ver" "$hist" || true; printf '%s\n' "$ver"; } > "$d/.history.tmp"
  tail -n 50 "$d/.history.tmp" > "$hist"; rm -f "$d/.history.tmp"
  do_prune "$lang"
}

do_rollback() {
  # Không còn đường lùi bằng symlink: nó KHÔNG tới được người chơi (máy đã nhận bản mới thấy version
  # server cũ hơn ⇒ client bỏ qua, vẫn giữ bản hỏng; bộ của bản cũ cũng thiếu tệp bản sau đã đổi ⇒ 404).
  die "đã BỎ lùi bản bằng symlink (T14/J49b) — nó không tới được máy đã nhận bản mới.
     Lùi bản = ROLL-FORWARD: trên máy dev chạy
       NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --lang ${1:-vn} [--to <version>] --base <gói gốc>
     (sinh BẢN MỚI version cao hơn, nội dung = bản đích, rồi activate nguyên tử)"
}

do_status() {
  local lang=$1 d cur
  d=$(lang_dir "$lang"); cur=$(current_version "$lang")
  echo "lang=$lang root=$d current=${cur:-<chưa phát hành>}"
  if [ -n "$cur" ] && [ -f "$d/releases/$cur/version.manifest" ]; then
    echo "  version.manifest=$(from_node "$d/releases/$cur/version.manifest" version)"
    echo "  packageUrl=$(from_node "$d/releases/$cur/version.manifest" packageUrl)"
    echo "  tệp=$(find "$d/releases/$cur" -type f ! -name '*.manifest' ! -name '.md5sums' ! -name 'changes.json' | wc -l)"
  fi
  echo "  releases: $(ls -1 "$d/releases" 2>/dev/null | tr '\n' ' ')"
  echo "  history : $(tail -n 5 "$d/history" 2>/dev/null | tr '\n' ' ')"
}

case "$CMD" in
  extract)  do_extract "$@" ;;
  activate) do_activate "$@" ;;
  rollback) do_rollback "$@" ;;
  status)   do_status "$@" ;;
  *) die "lệnh lạ: $CMD" ;;
esac
