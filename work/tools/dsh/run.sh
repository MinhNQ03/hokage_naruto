#!/usr/bin/env bash
# Run one DeepSeek headless job on this repo: work/tools/dsh/run.sh <label> "<task text>"
# Output: work/tools/reports/dsh/<label>.out (final answer) and .err (reasoning/tool stream).
set -u
label=$1; shift
repo=$(cd "$(dirname "$0")/../../.." && pwd)
out="$repo/work/tools/reports/dsh"; mkdir -p "$out"
cd "$repo" || exit 1
# DEEPSEEK_API_KEY lives outside the repo (chmod 600), written by the user: export DEEPSEEK_API_KEY=...
if [ -f "$HOME/.dsh/deepseek.env" ]; then
  if grep -q '^export ' "$HOME/.dsh/deepseek.env"; then . "$HOME/.dsh/deepseek.env"
  else DEEPSEEK_API_KEY=$(tr -d ' \r\n' < "$HOME/.dsh/deepseek.env"); fi
fi
[ -z "${DEEPSEEK_API_KEY:-}" ] && { echo "missing DEEPSEEK_API_KEY (~/.dsh/deepseek.env)" > "$out/$label.err"; exit 3; }
export DEEPSEEK_API_KEY
# Click slot riêng của job: các lệnh work/tools/click lấy làm mặc định và từ chối slot khác.
[ -n "${DSH_CLICK_SLOT:-}" ] && export CLICK_SLOT="$DSH_CLICK_SLOT"
# Own harness home so the desktop app's settings (v4-pro/high) do not apply; model per job via env.
base="$HOME/.dsh-worker"; export DSH_HOME="$base/jobs/$label"   # per job: parallel jobs must not overwrite each other's model
[ -d "$DSH_HOME/profiles" ] || { mkdir -p "$DSH_HOME"; cp -r "$base/profiles" "$base/llm-deepseek" "$DSH_HOME/" 2>/dev/null; }
# deepseek-flash chỉ nhận low/high: "medium" làm job chết ngay (UNSUPPORTED_REASONING_EFFORT).
[ "${DSH_EFFORT:-high}" = medium ] && case "${DSH_MODEL:-deepseek-flash}" in deepseek-flash) DSH_EFFORT=low ;; esac
# T226 (người dùng 15/11): nhà cung cấp. DSH_PROVIDER=xingchi (GPT qua cổng OpenAI tương thích
# api.xingchiapi.com, key ~/.dsh/xingchi.env chmod 600) là MẶC ĐỊNH khi có key; hết quota (wrapper kiểm
# /v1/usage) ⇒ DSH_PROVIDER=deepseek. Model: gpt-6.1-sol (rẻ, code/test thường) | gpt-6-astra (đắt ~8×:
# thiết kế UI/UX, logic khó nhiều file). Plugin dsh-llm-pi-ai có sẵn trong dsh-base (dormant tới khi có
# mục `llm-pi-ai:` trong settings).
prov=${DSH_PROVIDER:-auto}
if [ "$prov" = auto ]; then prov=deepseek; fi   # 16/11 người dùng: bỏ GPT mặc định (lỗi nhiều, tốn); GPT chỉ khi DSH_PROVIDER=xingchi
if [ "$prov" = xingchi ]; then
  XINGCHI_API_KEY=$(tr -d ' \r\n' < "$HOME/.dsh/xingchi.env"); export XINGCHI_API_KEY
  case "${DSH_MODEL:-}" in gpt-*) ;; *) DSH_MODEL=gpt-6.1-sol ;; esac
  # 15/11 (người dùng: GPT chậm): mặc định effort THẤP cho GPT — "high" làm mỗi bước ~45 s. Việc khó đặt DSH_EFFORT=high rõ ràng.
  [ -z "${DSH_EFFORT:-}" ] && DSH_EFFORT=low
  [ "${DSH_EFFORT:-high}" = medium ] && DSH_EFFORT=low
  cat > "$DSH_HOME/settings.yaml" <<YAML
llm-pi-ai:
  providers:
    xingchi:
      displayName: Xingchi GPT
      apiKeyEnv: XINGCHI_API_KEY
      api: openai-completions
      baseURL: https://api.xingchiapi.com/v1
      models:
        - id: gpt-6.1-sol
          name: GPT 6.1 Sol
          contextWindow: 262144
          reasoningEfforts:
            low: low
            high: high
        - id: gpt-6-astra
          name: GPT 6 Astra
          contextWindow: 262144
          reasoningEfforts:
            low: low
            high: high
agent-default-model:
  provider: xingchi
  model: ${DSH_MODEL}
  reasoningEffort: ${DSH_EFFORT:-high}
YAML
else
printf 'agent-default-model:\n  provider: deepseek-official\n  model: %s\n  reasoningEffort: %s\n' \
  "${DSH_MODEL:-deepseek-flash}" "${DSH_EFFORT:-high}" > "$DSH_HOME/settings.yaml"
fi
export DSH_PROVIDER_USED=$prov
# Tiết kiệm token: MỌI job có index riêng của đúng clone + luật đọc code; index xoá khi job xong.
cbm="$HOME/.local/bin/codebase-memory-mcp"
project=$("$cbm" cli --quiet index_repository "{\"repo_path\":\"$repo\"}" 2>/dev/null | sed -nE 's/.*"project":"([^"]+)".*/\1/p' | head -1)
[ -z "$project" ] && echo "CẢNH BÁO: không index được $repo" >> "$out/$label.err"
rules=$(sed "s/@PROJECT@/${project:-(chưa index, dùng grep)}/" "$repo/work/tools/dsh/JOB_PREFIX.txt")
# NGÂN SÁCH TOKEN (cứng, mọi job): DSH_BUDGET_M triệu token cộng dồn theo label (cả các lần chạy lại).
# Vượt ⇒ giết job, ghi "VƯỢT NGÂN SÁCH" vào .err, exit 9. Muốn nhiều hơn: Claude phải ghi lý do vào prompt.
# 2026-11-10 J124: job click (vision) tiêu 9,5M cho 5 ca ⇒ trần cứng 8M, muốn hơn phải có DSH_BUDGET_WHY.
case "${DSH_MODEL:-}" in *vision*) [ -z "${DSH_BUDGET_WHY:-}" ] && [ "${DSH_BUDGET_M:-8}" -gt 8 ] && { echo "[run] job vision: DSH_BUDGET_M ép về 8"; DSH_BUDGET_M=8; } ; DSH_BUDGET_M=${DSH_BUDGET_M:-8} ;; esac
# 2026-11-11 người dùng: còn $5,8 tới cuối tháng 11 ⇒ trần mặc định 15M (hook chặn > 15 thiếu DSH_BUDGET_WHY).
budget=$(( ${DSH_BUDGET_M:-15} * 1000000 ))
head0=$(git -C "$repo" rev-parse HEAD)
# Tiến triển = có thay đổi code/test (không tính báo cáo). Quá NỬA trần mà chưa có ⇒ coi như không tái
# hiện được ⇒ dừng sớm, hỏi người dùng (J130: 25M không tái hiện; J131: lan man).
progress() { { git -C "$repo" diff --name-only "$head0" HEAD; git -C "$repo" status --porcelain | cut -c4-; } 2>/dev/null \
  | grep -E '^work/(server|client|admin|tools)/' | grep -vqE '^work/tools/(reports|click/logs)/' ; }
# Giết theo cwd MỌI tiến trình của clone (harness đổi tên tiến trình, pkill -P bỏ sót cháu — J131 +31M).
killall_cwd() { for sig in TERM KILL; do for p in $(ps -eo pid=); do { [ "$p" = "$$" ] || [ "$p" = "$PPID" ]; } && continue
    c=$(readlink "/proc/$p/cwd" 2>/dev/null) || continue; case "$c" in "$repo"|"$repo"/*) kill -$sig "$p" 2>/dev/null ;; esac
  done; sleep 3; done; }
read -r used _ _ < <(bash "$repo/work/tools/dsh/tokens.sh" "$label")
[ "$used" -ge "$budget" ] && { echo "VƯỢT NGÂN SÁCH trước khi chạy: $used/$budget token" >> "$out/$label.err"; exit 9; }
DSH_REPO="$repo" DSH_PERMISSION_MODE=workspace-write \
  node /opt/DeepSeek-Harness/resources/harness/lib/bin.js --profile headless \
  --patch "$repo/work/tools/dsh/headless.patch.yml" "$rules

$*" \
  > "$out/$label.out" 2> "$out/$label.err" &
npid=$!; over=0
while kill -0 $npid 2>/dev/null; do
  sleep 10   # 2026-11-10: 30 s ⇒ J135 vượt 8M thành 10M, J136 6M thành 8,3M; 10 s cho trần sát hơn
  read -r used calls mx < <(bash "$repo/work/tools/dsh/tokens.sh" "$label")
  if [ "$used" -ge "$budget" ]; then
    over=1; echo "VƯỢT NGÂN SÁCH: $used/$budget token, $calls lần gọi, ngữ cảnh max $mx ⇒ dừng job" >> "$out/$label.err"
    killall_cwd; break
  fi
  # 2026-11-11 người dùng: job phải dùng codebase-memory (J134/J135 gọi MCP 0 lần, toàn grep). Quá 15 lần gọi mà
  # chưa có lần MCP nào ⇒ dừng "KHÔNG DÙNG MCP" (wrapper không chạy lại).
  mcp=$(grep -cE 'search_code|search_graph|get_code_snippet|get_file_outline|trace_path|query_graph' "$out/$label.err" 2>/dev/null); mcp=${mcp:-0}
  # T227: provider xingchi (pi-ai) KHÔNG in tên công cụ ra .err ⇒ đếm thêm khối tool-call MCP trong nhật ký phiên.
  if [ "$mcp" -eq 0 ]; then
    mcp=$(for z in "$DSH_HOME"/sessions/*/session-*/session.jsonl.zstd; do [ -f "$z" ] && zstd -dc "$z" 2>/dev/null; done \
      | grep -cE '"type":"tool-call","id":"[^"]*","name":"mcp__codebase-memory__'); mcp=${mcp:-0}
  fi
  if [ "${calls:-0}" -ge 15 ] && [ "$mcp" -eq 0 ]; then
    over=1; echo "KHÔNG DÙNG MCP: $calls lần gọi, 0 lần codebase-memory ⇒ dừng job" >> "$out/$label.err"
    killall_cwd; break
  fi
  if [ "$used" -ge $((budget / 2)) ] && ! progress; then
    over=1; echo "KHÔNG TIẾN TRIỂN: $used/$budget token (quá nửa trần) mà chưa đổi code/test ⇒ dừng, hỏi người dùng" >> "$out/$label.err"
    killall_cwd; break
  fi
done
wait $npid; code=$?; [ $over = 1 ] && code=9
read -r used calls mx < <(bash "$repo/work/tools/dsh/tokens.sh" "$label")
echo "TOKEN $label: $used/$budget, $calls lần gọi, ngữ cảnh max $mx" >> "$out/$label.out"
# Dọn môi trường click của job kể cả khi job chết giữa chừng.
[ -n "${CLICK_SLOT:-}" ] && bash "$repo/work/tools/click/env.sh" down "$CLICK_SLOT" >/dev/null 2>&1
[ -n "$project" ] && "$cbm" cli --quiet delete_project "{\"project\":\"$project\"}" >/dev/null 2>&1
# 16/11 J279a/J280: hết ngân sách giữa chừng làm mất 1.500 dòng chưa commit ⇒ tự commit WIP để lần "làm tiếp" giữ được.
if [ "$code" = 9 ] && [ -n "$(git status --porcelain -- work 2>/dev/null)" ]; then
  git add -A work >/dev/null 2>&1 && git commit -qm "$label WIP: tự commit khi hết ngân sách token (chưa xong, chưa review)" >/dev/null 2>&1 && echo "WIP đã tự commit" >> "$out/$label.out"
fi
echo "exit=$code branch=$(git branch --show-current) head=$(git log --oneline -1)" >> "$out/$label.out"
exit $code
