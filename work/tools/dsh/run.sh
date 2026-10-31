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
# Own harness home so the desktop app's settings (v4-pro/high) do not apply; model per job via env.
export DSH_HOME="$HOME/.dsh-worker"; mkdir -p "$DSH_HOME"
printf 'agent-default-model:\n  provider: deepseek-official\n  model: %s\n  reasoningEffort: %s\n' \
  "${DSH_MODEL:-deepseek-v4-flash}" "${DSH_EFFORT:-high}" > "$DSH_HOME/settings.yaml"
DSH_REPO="$repo" DSH_PERMISSION_MODE=workspace-write \
  node /opt/DeepSeek-Harness/resources/harness/lib/bin.js --profile headless \
  --patch "$repo/work/tools/dsh/headless.patch.yml" "$*" \
  > "$out/$label.out" 2> "$out/$label.err"
code=$?
echo "exit=$code branch=$(git branch --show-current) head=$(git log --oneline -1)" >> "$out/$label.out"
exit $code
