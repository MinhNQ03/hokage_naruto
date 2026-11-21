#!/usr/bin/env bash
# Worktree cho job: TẠO THƯA (~1 GB thay vì 8 GB) + DỌN cái đã gộp. Bài học 21/11: ổ còn 13 GB vì
# 15 worktree + 16 clone cũ (mỗi cái 3–8 GB) không ai xoá.
#   bash work/tools/dsh/wt.sh new J361 ten-viec     # tạo ../j361 nhánh task/J361-ten-viec từ master
#   bash work/tools/dsh/wt.sh clean                 # liệt kê worktree/clone đã gộp, sạch, không chạy
#   bash work/tools/dsh/wt.sh clean --yes           # xoá thật (lưu diff dở vào ../_patches trước)
set -euo pipefail
ROOT=$HOME/Downloads/ninja-worktrees; M=$ROOT/master
KEEP="master rel70 _patches _prompts hotfix_out hotfix_test t189out"
cmd=${1:-}; shift || true
case "$cmd" in
new)
  id=$1; name=$2; d=$ROOT/$(echo "$id" | tr A-Z a-z)
  [ -e "$d" ] && { echo "ĐÃ CÓ $d (job khác đang dùng mã $id?) — chọn mã khác"; exit 1; }
  git -C "$M" worktree add -q --no-checkout -b "task/$id-$name" "$d" master
  git -C "$d" sparse-checkout set --no-cone '/*' '!/work/ipa/' '!/work/venv/' '!/work/tools/reports/' '!/work/tools/playtest/'
  git -C "$d" checkout -q
  # node_modules có phần được git theo dõi (thiếu pg-protocol/dist, esm…) ⇒ ln sẽ lồng sai; chép bù phần thiếu
  rsync -a --ignore-existing "$M/work/server/node_modules/" "$d/work/server/node_modules/"
  echo "OK $d"; df -h ~ | tail -1 ;;
clean)
  yes=${1:-}; mh=$(git -C "$M" rev-parse master); mkdir -p "$ROOT/_patches"
  for p in "$ROOT"/*/; do
    n=$(basename "$p"); [[ " $KEEP " == *" $n "* ]] && continue; [ -e "$p/.git" ] || continue
    h=$(git -C "$p" rev-parse HEAD 2>/dev/null) || continue
    git -C "$M" merge-base --is-ancestor "$h" "$mh" 2>/dev/null || { echo "GIU (chua gop) $n"; continue; }
    pgrep -f "$ROOT/$n/" >/dev/null && { echo "GIU (dang chay) $n"; continue; }
    # job mới chưa commit có HEAD = master ⇒ trông như "đã gộp": giữ nếu còn sửa dở hoặc index đụng < 24 giờ
    [ -n "$(git -C "$p" status --porcelain -uno 2>/dev/null | head -1)" ] && { echo "GIU (dang sua) $n"; continue; }
    idx=$(git -C "$p" rev-parse --path-format=absolute --git-path index)
    [ $(( $(date +%s) - $(stat -c %Y "$idx" 2>/dev/null || echo 0) )) -lt 86400 ] && { echo "GIU (moi dung <24h) $n"; continue; }
    if [ "$yes" = "--yes" ]; then
      git -C "$p" diff --quiet || git -C "$p" diff > "$ROOT/_patches/$n.patch"
      if [ -f "$p/.git" ]; then git -C "$M" worktree remove --force "$p"; else rm -rf "$p"; fi
      echo "XOA $n"
    else echo "SE XOA $n"; fi
  done
  git -C "$M" worktree prune; df -h ~ | tail -1 ;;
*) sed -n 2,6p "$0"; exit 1 ;;
esac
