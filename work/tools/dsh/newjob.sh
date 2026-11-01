#!/usr/bin/env bash
# Workspace for a parallel DeepSeek job: newjob.sh <name> <branch>  -> ~/Downloads/ninja-worktrees/<name>
# A shared clone (own .git inside the folder), not a git worktree: the DeepSeek sandbox can only write
# under one root, and a worktree's git data lives in the main repo's .git, so commits would be denied.
# Bring results back with: git -C <main repo> fetch ~/Downloads/ninja-worktrees/<name> <branch>:<branch>
set -eu
name=$1; branch=$2; from=${3:-master}   # nhánh gốc (mặc định master)
main="/home/minhnq03/Downloads/game ninja tự làm"
dir="$HOME/Downloads/ninja-worktrees/$name"
[ -e "$dir" ] && { echo "exists: $dir"; exit 1; }
git clone -q --shared --no-checkout "$main" "$dir"
cd "$dir"
git config core.fileMode false
git remote rename origin main
git checkout -q -b "$branch" "main/$from"
chmod +x work/tools/dsh/*.sh .claude/hooks/*.sh work/tools/regress.sh 2>/dev/null || true
# Copy EVERY dependency (not only when ws is missing): a clone with ws but without pg/pg-protocol
# fails migrate and every DB test.
[ -d "$main/work/server/node_modules" ] && { mkdir -p work/server/node_modules; cp -r "$main/work/server/node_modules/." work/server/node_modules/; }
echo "$dir on $branch ($(git log --oneline -1))"
