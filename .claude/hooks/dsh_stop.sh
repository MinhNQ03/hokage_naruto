#!/usr/bin/env bash
# Stop hook for the DeepSeek harness worker: on a task branch, do not stop until the
# report exists with evidence and every change is committed. stop_hook_active prevents a loop.
input=$(cat)
printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true' && exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
branch=$(git branch --show-current 2>/dev/null)
t=$(printf '%s' "$branch" | sed -nE 's#^task/(T[0-9]+[a-z0-9]*)-.*#\1#p')
[ -z "$t" ] && exit 0
reasons=()
rep="work/tools/reports/$t.md"
if [ ! -f "$rep" ]; then
  reasons+=("thiếu báo cáo $rep")
else
  for h in "## Đã làm" "## Bằng chứng" "## Chưa làm"; do grep -q "^$h" "$rep" || reasons+=("$rep thiếu mục '$h'"); done
fi
git ls-files --error-unmatch "$rep" >/dev/null 2>&1 || [ ! -f "$rep" ] || reasons+=("báo cáo $rep chưa được commit")
pend="work/tools/reports/$t.review-pending.md"
[ -f "$pend" ] && reasons+=("Claude để lại nhận xét giữa chừng trong $pend: sửa từng điểm, ghi kết quả vào mục '## Sửa theo review' của $rep, rồi xoá $pend (không commit file pending)")
# Vùng sở hữu: file đã commit trên nhánh (so với nhánh gốc ghi trong owners/<Txx>.base) phải nằm trong vùng.
allow="work/tools/dsh/owners/$t.allow"; basef="work/tools/dsh/owners/$t.base"
if [ -f "$allow" ] && [ -f "$basef" ]; then
  base=$(head -1 "$basef")
  out=""
  for f in $(git diff --name-only "$base"...HEAD 2>/dev/null); do
    case "$f" in work/tools/dsh/LESSONS.md) ;; .claude/*|work/tools/dsh/*) continue ;; esac   # Claude quản hạ tầng dsh (guard chặn job sửa)
    bash .claude/hooks/dsh_owner_ok.sh "$allow" "$f" || out="$out $f"
  done
  [ -n "$out" ] && reasons+=("đã commit file NGOÀI vùng của $t:$out — hoàn lại các file đó (git checkout $base -- <file> rồi commit) và ghi việc cần làm vào '## Chưa làm'")
fi
dirty=$(git status --porcelain --untracked-files=no | head -5)
[ -n "$dirty" ] && reasons+=("còn thay đổi chưa commit: $(echo $dirty)")
if [ ${#reasons[@]} -gt 0 ]; then
  msg=$(printf '%s; ' "${reasons[@]}")
  printf '{"decision":"block","reason":"Chưa được dừng: %s Chỉ sửa đúng điều vừa nêu. Không đọc TASKS_NEXT.md, không viết lại báo cáo, không chạy lại test nếu chỉ sửa báo cáo."}\n' "$(printf '%s' "$msg" | sed 's/"/\\"/g')"
fi
exit 0
