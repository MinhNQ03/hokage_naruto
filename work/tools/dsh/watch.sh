#!/usr/bin/env bash
# Watchdog for a running DeepSeek job: watch.sh <label> [stall_minutes=15]
# Exit 0 = job finished; 2 = stalled; 3 = new commit on the job's branch (review it now);
# 5 = DeepSeek balance ran out (QUOTA) -> Claude takes over; 4 = guard hook blocked rule violations repeatedly;
# 6 = SPINNING: vẫn ghi log nhưng SPIN phút (mặc định 20) cây code không đổi gì (HEAD, file sửa, file mới) —
#     job xong việc mà vẫn "nói tiếp"/hỏi đáp lan man (người dùng 1/11: watch log không nhận ra, cho chạy mãi);
# 7 = OVERTIME: job chạy quá MAX_MIN phút (mặc định 150). WATCH_REPO = worktree the job runs in.
label=$1; stall=${2:-15}; spin=${SPIN:-20}; maxmin=${MAX_MIN:-150}
# 2026-11-10 J127b: SPIN=4 giết job khi còn đang đọc code (chưa kịp sửa) ⇒ sàn 8 phút.
[ "$spin" -lt 8 ] && spin=8
# 19/11 J338: quên WATCH_REPO ⇒ theo dõi nhầm thư mục chính, báo DONE sau 90 s khi job còn chạy.
# ⇒ không có WATCH_REPO thì tự tìm clone có .err của label (mới nhất); không thấy ở đâu ⇒ dừng, không đoán.
if [ -z "${WATCH_REPO:-}" ]; then
  found=$(ls -t "$HOME"/Downloads/ninja-worktrees/*/work/tools/reports/dsh/"$label".err 2>/dev/null | head -1)
  [ -n "$found" ] && WATCH_REPO="${found%/work/tools/reports/dsh/*}"
fi
cd "${WATCH_REPO:-$(dirname "$0")/../../..}" || exit 1
err="work/tools/reports/dsh/$label.err"
[ -f "$err" ] || { sleep 20; [ -f "$err" ] || { echo "watch: không thấy $err ở $(pwd) — đặt WATCH_REPO=<clone>"; exit 1; }; }
start=$(date +%s)
sig() { { git rev-parse HEAD; git status --porcelain; git diff --stat; } 2>/dev/null | md5sum | cut -c1-12; }
sig0=$(sig); sigt=$(date +%s)
head0=$(git rev-parse HEAD); blocked0=$(grep -c "BLOCKED by dsh_guard" "$err" 2>/dev/null; true)
# 2026-11-10 J135/J136: watcher chạy 5 s sau job, harness chưa lên ⇒ báo DONE nhầm, Claude stop_job giết 2 job đang chạy.
# ⇒ chờ tối đa 90 s cho tiến trình job xuất hiện; chỉ sau khi đã thấy job mới được báo DONE.
for _i in $(seq 1 45); do pgrep -f "$(pwd)/work/tools/dsh/headless.patch.yml" > /dev/null && break; sleep 2; done
while true; do
  grep -qE "QUOTA|Insufficient Balance" "$err" 2>/dev/null && { echo "QUOTA $label: DeepSeek hết tiền — Claude làm thay"; tail -c 300 "$err"; exit 5; }
  pgrep -f "$(pwd)/work/tools/dsh/headless.patch.yml" > /dev/null || { echo "DONE $label"; exit 0; }
  head=$(git rev-parse HEAD)
  # Only code commits wake Claude (docs/tests/report commits are reviewed at the end).
  if [ "$head" != "$head0" ]; then
    if git diff --name-only "$head0" "$head" | grep -qE '^work/(server|client)/'; then echo "COMMIT $label:"; git log --oneline "$head0..$head"; exit 3; fi
    head0=$head
  fi
  blocked=$(grep -c "BLOCKED by dsh_guard" "$err" 2>/dev/null; true)
  if [ $(( ${blocked:-0} - ${blocked0:-0} )) -ge 2 ]; then echo "VIOLATIONS $label:"; grep -o "BLOCKED by dsh_guard: [^(]*" "$err" | tail -3; exit 4; fi
  age=$(( ( $(date +%s) - $(stat -c %Y "$err" 2>/dev/null || date +%s) ) / 60 ))
  if [ "$age" -ge "$stall" ]; then echo "STALLED $label: no output for ${age} min"; tail -c 800 "$err"; exit 2; fi
  now=$(date +%s); s1=$(sig)
  if [ "$s1" != "$sig0" ]; then sig0=$s1; sigt=$now; fi
  # 2026-11-10 J124: Claude coi SPIN là báo nhầm, job lan man thêm ~4M token ⇒ SPIN TỰ GIẾT job, không chỉ báo.
  if [ $(( (now - sigt) / 60 )) -ge "$spin" ]; then echo "SPINNING $label: ${spin} phút log vẫn chạy mà code không đổi — có thể đã xong việc nhưng nói tiếp"; git log --oneline -3; tail -c 600 "$err"; bash "$(dirname "$0")/stop_job.sh" "$(basename "$(pwd)")" || true; echo "ĐÃ TỰ DỪNG $label (spin) — giữ nguyên diff/log để review"; exit 6; fi
  # 2026-11-10: người dùng đặt trần thời gian cứng ⇒ quá MAX_MIN là TỰ DỪNG job (như SPIN), không chỉ báo.
  if [ $(( (now - start) / 60 )) -ge "$maxmin" ]; then echo "OVERTIME $label: quá ${maxmin} phút"; git log --oneline -3; bash "$(dirname "$0")/stop_job.sh" "$(basename "$(pwd)")" || true; echo "ĐÃ TỰ DỪNG $label (quá giờ) — giữ diff để review"; exit 7; fi
  sleep 30
done
