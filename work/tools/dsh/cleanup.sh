#!/usr/bin/env bash
# Dọn sau MỖI đợt gộp (và tự chạy khi newjob.sh thấy đĩa < 15 GB). Mặc định CHỈ IN; --yes mới xoá.
#   cleanup.sh [--yes]
# Xoá: (1) clone job trong ~/Downloads/ninja-worktrees mà HEAD đã nằm trong master và không còn thay đổi
# chưa commit (bỏ qua file chưa track), trừ master + clone có job đang chạy; (2) mock/Chrome sót lại của
# job/regress (cwd trong ninja-worktrees, KHÔNG đụng server người dùng ở thư mục chính); (3) thư mục
# ~/.dsh-worker/jobs/* cũ hơn 2 ngày. In RAM/đĩa trước và sau.
yes=0; [ "${1:-}" = "--yes" ] && yes=1
W="$HOME/Downloads/ninja-worktrees"; M="$W/master"
say() { echo "[cleanup] $*"; }
say "trước: đĩa trống $(df -h ~ | awk 'NR==2{print $4}'), RAM trống $(free -m | awk 'NR==2{print $7}') MB"
running=$(for p in $(pgrep -f "dsh/run.sh"); do readlink /proc/$p/cwd; done 2>/dev/null | sort -u)
for d in "$W"/*/; do d=${d%/}; n=$(basename "$d"); [ -d "$d/.git" ] || continue; [ "$n" = master ] && continue
  echo "$running" | grep -qx "$d" && { say "giữ $n (job đang chạy)"; continue; }
  # Clone mới tạo < 3 giờ (job sắp/đang khởi động, chưa commit) KHÔNG xoá dù HEAD == master (2026-11-07 xoá nhầm j100).
  own=$(git -C "$d" rev-list --count main/master..HEAD 2>/dev/null || echo 1)
  [ "$own" = 0 ] && [ -n "$(find "$d" -maxdepth 0 -mmin -180)" ] && { say "giữ $n (mới tạo < 3 giờ, chưa có commit)"; continue; }
  sha=$(git -C "$d" rev-parse HEAD 2>/dev/null) || continue
  dirty=$(git -C "$d" status --porcelain --untracked-files=no 2>/dev/null | wc -l)
  if git -C "$M" cat-file -e "$sha" 2>/dev/null && git -C "$M" merge-base --is-ancestor "$sha" master && [ "$dirty" -eq 0 ]; then
    if [ $yes = 1 ]; then rm -rf -- "$d"; say "xoá $n"; else say "sẽ xoá $n"; fi
  else say "giữ $n (chưa gộp hoặc còn $dirty thay đổi)"; fi
done
# Node 24 đặt tên tiến trình "MainThread" ⇒ pgrep -x node bỏ sót (mock mồ côi sống mãi, 2026-11-08 ×3).
# Node: CHỈ tắt khi thư mục làm việc đã bị xoá (" (deleted)") — không đụng mock của job đang chạy.
for p in $(ps -eo pid=,comm= | awk '$2=="node"||$2=="MainThread"{print $1}'); do c=$(readlink /proc/$p/cwd 2>/dev/null); case "$c" in *" (deleted)")
  if [ $yes = 1 ]; then kill "$p" 2>/dev/null; sleep 1; kill -0 "$p" 2>/dev/null && kill -9 "$p"; say "tắt mock mồ côi $p ($c)"; else say "sẽ tắt mock mồ côi $p ($c)"; fi;; esac; done
# Mock/Chrome test BỎ QUÊN: chạy > 90 phút trong một clone KHÔNG có job DeepSeek đang chạy ⇒ tắt (máy đơ 2026-11-08).
# Regress/click dài nhất ~40 phút nên 90 phút là chắc chắn đã bỏ quên. CLEANUP_IDLE_MIN đổi được.
idle=$(( ${CLEANUP_IDLE_MIN:-90} * 60 ))
for p in $(ps -eo pid=,comm= | awk '$2=="node"||$2=="MainThread"||$2=="chrome"{print $1}'); do
  c=$(readlink /proc/$p/cwd 2>/dev/null); e=$(ps -o etimes= -p "$p" 2>/dev/null | tr -d ' ')
  case "$c" in "$W"/*) ;; *) continue;; esac
  [ -n "$e" ] && [ "$e" -gt "$idle" ] || continue
  clone=$(printf '%s' "$c" | sed -E "s#^($W/[^/]+).*#\1#")
  printf '%s\n' "$running" | grep -qx "$clone" && continue
  if [ $yes = 1 ]; then kill "$p" 2>/dev/null; sleep 1; kill -0 "$p" 2>/dev/null && kill -9 "$p"; say "tắt tiến trình bỏ quên $p ($((e/60)) phút, $c)"; else say "sẽ tắt tiến trình bỏ quên $p ($((e/60)) phút, $c)"; fi
done
for p in $(pgrep -f "chrome.*--remote-debugging-port=3[0-9]{4}"); do c=$(readlink /proc/$p/cwd 2>/dev/null); case "$c" in "$W"/*)
  if [ $yes = 1 ]; then kill "$p" 2>/dev/null; sleep 3; kill -0 "$p" 2>/dev/null && kill -9 "$p"; say "tắt tiến trình $p ($c)"; else say "sẽ tắt $p ($c)"; fi;; esac; done
find "$HOME/.dsh-worker/jobs" -mindepth 1 -maxdepth 1 -type d -mtime +2 2>/dev/null | while read j; do
  if [ $yes = 1 ]; then rm -rf -- "$j"; say "xoá $j"; else say "sẽ xoá $j"; fi; done
say "sau: đĩa trống $(df -h ~ | awk 'NR==2{print $4}'), RAM trống $(free -m | awk 'NR==2{print $7}') MB"
