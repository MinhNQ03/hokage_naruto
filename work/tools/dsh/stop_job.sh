#!/usr/bin/env bash
# Dừng một job DeepSeek và dọn tiến trình của nó: stop_job.sh <tên-clone>   (vd: stop_job.sh j65)
# Luôn dùng script này thay vì viết vòng lặp ps + kill trong lệnh: mẫu tìm tiến trình viết trong lệnh sẽ
# 21/11: harness DeepSeek (node) hiện tên tiến trình "MainThread" ⇒ trước đây bị bỏ sót, job chạy tiếp sau khi tưởng đã dừng.
# khớp chính shell đang chạy lệnh đó và tự kill nó (exit 144, đã xảy ra nhiều lần 2/11).
# Tìm theo tên chương trình + cwd, không tìm theo nội dung dòng lệnh của người gọi.
set -u
name=${1:?cần tên clone}
dir="$HOME/Downloads/ninja-worktrees/$name"
[ -d "$dir" ] || { echo "không có $dir"; exit 2; }
n=0
for p in $(ps -eo pid=,comm= | awk '$2=="node"||$2=="MainThread"||$2=="chrome"||$2=="bash"||$2=="bwrap"{print $1}'); do
  [ "$p" = "$$" ] && continue
  [ "$p" = "$PPID" ] && continue
  c=$(readlink "/proc/$p/cwd" 2>/dev/null) || continue
  case "$c" in
    "$dir"|"$dir"/*) kill "$p" 2>/dev/null && n=$((n + 1)) ;;
  esac
done
echo "đã dừng $n tiến trình của $name"
