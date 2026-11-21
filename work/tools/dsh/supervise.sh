#!/usr/bin/env bash
# Giám sát MỘT job DeepSeek tới khi xong thật, tự xử lý: API lỗi (qua rerun_on_api_error.sh), TREO (log đứng
# > STALL phút ⇒ dừng + chạy lại "làm tiếp", tối đa 2 lần), XONG MÀ KHÔNG DỪNG (đã có commit mới + báo cáo,
# rồi log còn chạy mà không commit thêm > IDLE phút ⇒ dừng), QUÁ GIỜ (> MAXMIN phút ⇒ dừng). In tóm tắt cuối.
#   supervise.sh <clone> <label> <prompt-file>   (env truyền tiếp: DSH_EFFORT, DSH_CLICK_SLOT, DSH_MODEL)
#   STALL=15 IDLE=12 MAXMIN=150 REPORT=work/tools/reports/T<n>.md
clone=$1; label=$2; pf=$3; D=$(cd "$(dirname "$0")" && pwd)
STALL=${STALL:-15}; IDLE=${IDLE:-12}; MAXMIN=${MAXMIN:-150}
base=$(git -C "$clone" rev-parse HEAD); t0=$(date +%s); restarts=0
log() { echo "$(date +%T) [$label] $*"; }
run() { bash "$D/rerun_on_api_error.sh" "$clone" "$label" "$1" & wp=$!; }
run "$pf"; err="$clone/work/tools/reports/dsh/$label.err"; lastc=$(date +%s); lasth=$base
while kill -0 $wp 2>/dev/null; do
  sleep 60; now=$(date +%s)
  h=$(git -C "$clone" rev-parse HEAD); [ "$h" != "$lasth" ] && { lasth=$h; lastc=$now; log "commit $(git -C "$clone" log --oneline -1 | cut -c1-80)"; }
  age=999999; [ -f "$err" ] && age=$(( now - $(stat -c %Y "$err") ))
  [ $(( now - t0 )) -lt 180 ] && continue
  if [ $age -gt $(( STALL*60 )) ]; then
    log "TREO (log đứng ${age}s) ⇒ dừng"; kill $wp 2>/dev/null; bash "$D/stop_job.sh" "$(basename "$clone")" >/dev/null 2>&1; wait $wp 2>/dev/null
    [ $restarts -ge 2 ] && { log "đã chạy lại 2 lần, bỏ"; break; }
    restarts=$((restarts+1)); tmp=$(mktemp); cat "$pf" > "$tmp"; echo "LÀM TIẾP (lần trước bị treo, đã dừng): git log/diff trước, giữ phần đã làm, làm nốt, commit, báo cáo rồi DỪNG." >> "$tmp"; run "$tmp"; continue
  fi
  # 21/11 J356e: báo cáo phải được job SỬA SAU lúc bắt đầu (báo cáo cũ của job trước + một commit tay của
  # Claude từng bị coi là "xong" ⇒ giết job đang làm dở) và cây làm việc phải sạch (còn sửa dở = chưa xong).
  if [ "$h" != "$base" ] && [ -n "${REPORT:-}" ] && [ -f "$clone/$REPORT" ] && [ "$(stat -c %Y "$clone/$REPORT")" -gt "$t0" ] \
     && [ -z "$(git -C "$clone" status --porcelain --untracked-files=no)" ] && [ $(( now - lastc )) -gt $(( IDLE*60 )) ]; then
    log "đã commit + có báo cáo, ${IDLE}′ không commit thêm ⇒ dừng (xong mà không tự dừng)"; kill $wp 2>/dev/null; bash "$D/stop_job.sh" "$(basename "$clone")" >/dev/null 2>&1; break
  fi
  [ $(( now - t0 )) -gt $(( MAXMIN*60 )) ] && { log "QUÁ GIỜ ${MAXMIN}′ ⇒ dừng"; kill $wp 2>/dev/null; bash "$D/stop_job.sh" "$(basename "$clone")" >/dev/null 2>&1; break; }
done
wait $wp 2>/dev/null
log "KẾT THÚC sau $(( ($(date +%s)-t0)/60 ))′, chạy lại $restarts lần, commit mới: $(git -C "$clone" rev-list --count $base..HEAD), token (tổng lần_gọi ngữ_cảnh_max): $(bash "$D/tokens.sh" "$label")"
git -C "$clone" log --oneline $base..HEAD | head -8
git -C "$clone" status --short | grep -v '^??' | head -5
