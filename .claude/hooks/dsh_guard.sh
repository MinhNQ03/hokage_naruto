#!/usr/bin/env bash
# PreToolUse hook for the DeepSeek harness worker: blocks actions that TASKS_NEXT.md section 1 forbids.
# Exit 2 + stderr = block the tool call with that reason.
input=$(cat)
block() { echo "BLOCKED by dsh_guard: $1 (xem work/TASKS_NEXT.md mục 1)" >&2; exit 2; }

has() { printf '%s' "$input" | grep -qE -- "$1"; }
# Command rules only apply to shell tools: an edit whose text merely mentions "pkill" is fine.
tool=$(printf '%s' "$input" | grep -oE '"tool_name"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*"\([^"]*\)"$/\1/')
case "$tool" in *ash*|*shell*|*pwsh*|*exec*|"") shell=1 ;; *) shell=0 ;; esac

[ $shell = 1 ] && has 'pkill|killall' && block "không dùng pkill/killall; kill đúng PID có cwd work/server"
[ $shell = 1 ] && has 'git[^"]*[[:space:]]push' && block "không git push"
[ $shell = 1 ] && has 'git[^"]*[[:space:]](merge|rebase)[[:space:]]' && block "không merge/rebase; Claude review rồi mới merge"
[ $shell = 1 ] && has 'git[^"]*[[:space:]]reset[[:space:]]+--hard|git[^"]*[[:space:]]clean[[:space:]]+-[a-z]*f' && block "không reset --hard / git clean"
[ $shell = 1 ] && has 'git[^"]*[[:space:]]add[[:space:]]+(-A|--all|\.)([[:space:]"]|$)' && block "chỉ git add đúng file đã sửa"
[ $shell = 1 ] && has 'git[^"]*[[:space:]]config[[:space:]]+(--(global|local|system|unset|add|replace-all)|[a-z]+\.[a-zA-Z]+[[:space:]]+[^-])' && block "không đổi git config"
[ $shell = 1 ] && has 'ls[[:space:]]+-[a-zA-Z]*R' && block "không ls -R"
# 2026-11-11 J134/J135: 0 lần gọi codebase-memory, toàn grep -r ⇒ ép bằng code: quét cả thư mục code phải dùng
# MCP search_code/search_graph (đã index clone). grep -n trên MỘT file cụ thể vẫn được.
[ $shell = 1 ] && has '(grep[[:space:]][^|"]*-[a-zA-Z]*[rR]|[[:space:]]rg[[:space:]]|^rg[[:space:]]|"rg[[:space:]])' && has 'work/(server|client|admin)|[[:space:]]\.([[:space:]"]|$)' && block "không grep -r/rg quét thư mục code — dùng MCP codebase-memory search_code (pattern) / search_graph (hàm) / get_code_snippet; grep -n chỉ trên 1 file cụ thể"
[ $shell = 1 ] && has '(cat|less|more)[[:space:]][^|"]*ConfigData\.json' && block "ConfigData.json chỉ truy vấn bằng jq/python"
has '180\.93\.102\.45' && block "không đưa IP production vào client"

# Test/tool tự nối Postgres phải chạy trên DB *_test: db.env là DB THẬT của người dùng (sự cố 1/11 T12a).
[ $shell = 1 ] && has '(node[^|;&]*work/tools/(tests/|journey/|t7b_harness|t10_verify|delta_audit|new_account_audit)|regress\.sh)' && ! has 'PGDATABASE=[A-Za-z0-9_]*_test' && block "chạy test/regress phải ghi rõ PGDATABASE=ninja_test (db.env trỏ DB THẬT của người dùng)"
[ $shell = 1 ] && has '(^|[;&|( ])psql\b' && ! has 'ninja_test' && block "psql phải trỏ DB test (PGDATABASE=ninja_test hoặc -d ninja_test) — db.env là DB THẬT"

# Vùng sở hữu + hook do Claude quản: job KHÔNG được sửa bằng bất kỳ cách nào (kể cả lệnh shell) — T12b2 từng tự dời owners/*.base để né kiểm.
own_prot='(work/tools/dsh/owners/|\.claude/)'
has "(rm|mv|cp|tee|truncate|chmod|sed[[:space:]]+-i|perl[[:space:]]+-[a-z]*i)[^|;&]*$own_prot|>>?[[:space:]]*[^|;&]*$own_prot|python3?[^|;&]*$own_prot[^|;&]*(open|write)" && block "không sửa owners/ hoặc .claude/ (Claude quản vùng file + hook)"

# Writes into protected trees (edit/write tools pass a path; shell writes use these verbs).
prot='(work/ipa/|bản_test\.ipa|work/client/frameworks/|work/decoded/|work/venv/)'
if printf '%s' "$input" | grep -qE '"(file_path|path|filePath)"[[:space:]]*:[[:space:]]*"[^"]*'"$prot"; then
  printf '%s' "$input" | grep -qiE '"tool_name"[[:space:]]*:[[:space:]]*"[^"]*(write|edit|replace|create|delete|move)' && block "không sửa file trong vùng cấm"
fi
has "(rm|mv|cp|tee|truncate|chmod)[[:space:]][^|;&\"]*$prot|sed[[:space:]]+-i[^|;&\"]*$prot|>[[:space:]]*[^|;&\"]*$prot" && block "không sửa file trong vùng cấm"
has '(find|grep[^|"]*-r[a-zA-Z]*)[[:space:]][^|;&"]*(work/decoded|work/ipa|work/venv|work/client/frameworks|work/client/res)([/[:space:]"]|$)' && block "không quét thư mục hàng GB"
# Vùng sở hữu của job (chống 2 job sửa trùng một tính năng): work/tools/dsh/owners/<Txx>.allow liệt kê
# regex đường dẫn job ĐƯỢC sửa (mỗi dòng một regex, # = chú thích). Có file allow thì mọi Edit/Write
# ra ngoài vùng bị chặn. Txx lấy từ tên nhánh task/<Txx>-...
own_branch=$(git -C "${CLAUDE_PROJECT_DIR:-.}" branch --show-current 2>/dev/null)
own_tag=$(printf '%s' "$own_branch" | sed -nE 's#^task/(T[0-9]+[a-z0-9]*)-.*#\1#p')
own_file="${CLAUDE_PROJECT_DIR:-.}/work/tools/dsh/owners/$own_tag.allow"
if [ -n "$own_tag" ] && [ -f "$own_file" ] && printf '%s' "$input" | grep -qiE '"tool_name"[[:space:]]*:[[:space:]]*"[^"]*(write|edit|replace|create|delete|move)'; then
  own_path=$(printf '%s' "$input" | grep -oE '"(file_path|path|filePath)"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed -E 's/.*:[[:space:]]*"(.*)"/\1/')
  own_rel=${own_path#"${CLAUDE_PROJECT_DIR:-.}"/}
  if [ -n "$own_rel" ]; then
    own_ok=0
    bash "${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/dsh_owner_ok.sh" "$own_file" "$own_rel" && own_ok=1
    [ $own_ok = 1 ] || block "file $own_rel ngoài vùng của job $own_tag (work/tools/dsh/owners/$own_tag.allow) — tính năng này do job khác làm; ghi vào mục '## Chưa làm' của báo cáo thay vì sửa"
  fi
fi
# Kiểm vùng sở hữu cả với LỆNH SHELL ghi file (T12c từng sửa file chat của job khác bằng shell):
# đích của `sed -i`, `>`/`>>`, `tee`, `cp/mv ... <đích>` và python open(..., "w"/"a") phải nằm trong vùng.
if [ $shell = 1 ] && [ -n "$own_tag" ] && [ -f "$own_file" ]; then
  cmdtxt=$(printf '%s' "$input" | sed -n 's/.*"command"[[:space:]]*:[[:space:]]*"\(.*\)".*/\1/p')
  targets=$(printf '%s' "$cmdtxt" | grep -oE '(sed[[:space:]]+-i[^|;&]*|>>?[[:space:]]*|tee[[:space:]]+(-a[[:space:]]+)?)(\.\/)?work/[A-Za-z0-9_./-]+' | grep -oE 'work/[A-Za-z0-9_./-]+$'; \
            printf '%s' "$cmdtxt" | grep -oE "open\([^,)]*work/[A-Za-z0-9_./-]+[^,)]*,[[:space:]]*.?['\"][wa]" | grep -oE 'work/[A-Za-z0-9_./-]+')
  for t in $targets; do
    case "$t" in work/tools/reports/*|work/server/.playtest/*) continue ;; esac
    bash "${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/dsh_owner_ok.sh" "$own_file" "$t" || block "lệnh shell ghi $t — ngoài vùng của job $own_tag (owners/$own_tag.allow); dùng Edit/Write trong vùng, việc ngoài vùng ghi '## Chưa làm'"
  done
fi
exit 0
