#!/usr/bin/env bash
# PreToolUse hook for the DeepSeek harness worker: blocks actions that TASKS_NEXT.md section 1 forbids.
# Exit 2 + stderr = block the tool call with that reason.
input=$(cat)
block() { echo "BLOCKED by dsh_guard: $1 (xem work/TASKS_NEXT.md mục 1)" >&2; exit 2; }

has() { printf '%s' "$input" | grep -qE -- "$1"; }

has 'pkill|killall' && block "không dùng pkill/killall; kill đúng PID có cwd work/server"
has 'git[^"]*[[:space:]]push' && block "không git push"
has 'git[^"]*[[:space:]](merge|rebase)[[:space:]]' && block "không merge/rebase; Claude review rồi mới merge"
has 'git[^"]*[[:space:]]reset[[:space:]]+--hard|git[^"]*[[:space:]]clean[[:space:]]+-[a-z]*f' && block "không reset --hard / git clean"
has 'git[^"]*[[:space:]]add[[:space:]]+(-A|--all|\.)([[:space:]"]|$)' && block "chỉ git add đúng file đã sửa"
has 'git[^"]*[[:space:]]config[[:space:]]+(--(global|local|system|unset|add|replace-all)|[a-z]+\.[a-zA-Z]+[[:space:]]+[^-])' && block "không đổi git config"
has 'ls[[:space:]]+-[a-zA-Z]*R' && block "không ls -R"
has '(cat|less|more)[[:space:]][^|"]*ConfigData\.json' && block "ConfigData.json chỉ truy vấn bằng jq/python"
has '180\.93\.102\.45' && block "không đưa IP production vào client"

# Writes into protected trees (edit/write tools pass a path; shell writes use these verbs).
prot='(work/ipa/|bản_test\.ipa|work/client/frameworks/|work/decoded/|work/venv/)'
if printf '%s' "$input" | grep -qE '"(file_path|path|filePath)"[[:space:]]*:[[:space:]]*"[^"]*'"$prot"; then
  printf '%s' "$input" | grep -qiE '"tool_name"[[:space:]]*:[[:space:]]*"[^"]*(write|edit|replace|create|delete|move)' && block "không sửa file trong vùng cấm"
fi
has "(rm|mv|cp|tee|truncate|chmod)[[:space:]][^|;&\"]*$prot|sed[[:space:]]+-i[^|;&\"]*$prot|>[[:space:]]*[^|;&\"]*$prot" && block "không sửa file trong vùng cấm"
has '(find|grep[^|"]*-r[a-zA-Z]*)[[:space:]][^|;&"]*(work/decoded|work/ipa|work/venv|work/client/frameworks|work/client/res)([/[:space:]"]|$)' && block "không quét thư mục hàng GB"
exit 0
