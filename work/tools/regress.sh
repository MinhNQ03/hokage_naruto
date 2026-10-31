#!/usr/bin/env bash
# Regression test suite for the local mock. One command runs every automated check so any task
# can self-verify before committing. Usage:
#   ./regress.sh                    run checks; FAIL only on NEW issues (vs regress_baseline.json)
#   ./regress.sh --update-baseline  (re)capture the current issues into regress_baseline.json
# Writes its log to reports/regress_latest.txt and exits non-zero if any step FAILs.
set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
PORT="${MOCK_PORT:-8899}"
export MOCK_PORT="$PORT"
SERVER="$HERE/../server"
CLIENT_RES="$HERE/../client/res"
REPORT="$HERE/reports/regress_latest.txt"
BASELINE="$HERE/regress_baseline.json"
mkdir -p "$HERE/reports"
: > "$REPORT"

MODE=check
[ "${1:-}" = "--update-baseline" ] && MODE=update

PASS=0
FAIL=0
SUMMARY=""

log() { echo "$*" | tee -a "$REPORT"; }
mark() { # $1=PASS|FAIL  $2=step name  $3=detail
  if [ "$1" = "PASS" ]; then PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); fi
  SUMMARY="$SUMMARY
$(printf '%-6s %-18s %s' "$1" "$2" "$3")"
  log "$(printf '%-6s %-18s %s' "$1" "$2" "$3")"
}

baseline_check() { # $1 = step name (check_paths|check_helpers|check_guards)
  local out rc known new
  out="$(python3 "$HERE/regress_baseline.py" check "$1" 2>&1)"; rc=$?
  log "$out"
  known="$(echo "$out" | grep -oE 'known=[0-9]+' | head -1 | grep -oE '[0-9]+')"
  new="$(echo "$out" | grep -oE 'new=[0-9]+' | head -1 | grep -oE '[0-9]+')"
  if [ "$rc" = "0" ]; then
    mark PASS "$1" "no new issues (${known:-0} known)"
  else
    mark FAIL "$1" "${new:-?} new issue(s) — see NEW: lines above"
  fi
}

log "regress.sh — $(date '+%F %T')"
log "================================================================"

# ---- 0. DB migrations on ninja_test + test-build flags ----
export PGDATABASE="${PGDATABASE:-ninja_test}"   # regress never touches the real "ninja" DB
export MOCK_TEST=1                              # /__shutdown exists only in test builds
export MOCK_RESET="${MOCK_RESET:-1}"            # start from an empty test DB (db/reset.js refuses non *_test)
log "== migrate (PGDATABASE=$PGDATABASE) =="
MIG_OUT="$(cd "$SERVER" && node db/migrate.js 2>&1)"; MIG_RC=$?
log "$MIG_OUT"
if [ "$MIG_RC" = "0" ]; then mark PASS "migrate" "schema up to date on $PGDATABASE"; else mark FAIL "migrate" "exit $MIG_RC"; fi

# ---- 0. restart mock (graceful /__shutdown first; /proc-cwd kill only as fallback, never pkill) ----
log "== restart mock =="
if [ "$(curl -s -m 2 -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/__shutdown")" = "200" ]; then
  log "mock stopped via /__shutdown"
  sleep 1
else
  # Fallback for a mock built before /__shutdown (or hung): kill only node whose cwd is work/server.
  for p in $(pgrep -x node); do
    if [ "$(readlink /proc/$p/cwd 2>/dev/null)" = "$SERVER" ]; then kill "$p"; fi
  done
  sleep 1
fi
(cd "$SERVER" && setsid nohup node index.js > server.log 2>&1 < /dev/null &)
# wait for the mock to serve HTTP
ready=0
for _ in $(seq 1 60); do
  if curl -s -m 1 "http://127.0.0.1:${PORT}/static/clientConfigData.json" > /dev/null 2>&1; then ready=1; break; fi
  sleep 0.25
done
if [ "$ready" = "1" ]; then mark PASS "mock_up" "${PORT} responding"; else mark FAIL "mock_up" "no response on ${PORT}"; fi

# ---- 1. static scans (client listeners) ----
run_scan() { # $1 = script, $2 = label
  local out rc
  out=$(python3 "$1" 2>&1); rc=$?
  log "---- $2 ----"
  log "$out"
  if [ "$rc" = "0" ]; then mark PASS "$2" "$(echo "$out" | head -1)"; else mark FAIL "$2" "exit $rc"; fi
}
run_scan "scan_commands.py"  "scan_commands"
run_scan "scan_helpers.py"   "scan_helpers"
run_scan "scan_helpers2.py"  "scan_helpers2"
run_scan "scan_guards.py"    "scan_guards"

# ---- 1b. lỗi RIÊNG NỀN TẢNG (iOS native JSB vs Android WebView vs web): nhánh cc.sys.isNative/
# OS_IOS/OS_ANDROID/jsb/dgb, new Date(chuỗi), sort cmp trả boolean, tên file khác hoa-thường, API
# engine thiếu ở SpiderMonkey 52. FAIL khi có fingerprint MỚI so với platform_baseline.json.
log "---- scan_platform ----"
if [ "$MODE" = "update" ]; then
  SP_OUT="$(python3 scan_platform.py --update-baseline 2>&1)"; SP_RC=$?
else
  SP_OUT="$(python3 scan_platform.py 2>&1)"; SP_RC=$?
fi
log "$SP_OUT"
SP_KNOWN="$(echo "$SP_OUT" | grep -oE 'baseline [0-9]+' | grep -oE '[0-9]+' | head -1)"
SP_NEW="$(echo "$SP_OUT" | grep -oE 'mới [0-9]+' | grep -oE '[0-9]+' | head -1)"
if [ "$MODE" = "update" ]; then
  mark PASS "scan_platform" "baseline captured (${SP_KNOWN:-0} known)"
elif [ "$SP_RC" = "0" ]; then
  mark PASS "scan_platform" "0 mục mới (${SP_KNOWN:-0} mục đã biết trong baseline)"
else
  mark FAIL "scan_platform" "${SP_NEW:-?} mục nền tảng MỚI — xem dòng NEW ở trên"
fi

# ---- 2. data-shape checks against the running mock ----
log "---- check_paths ----"
CP_OUT="$(node check_paths.js 2>&1)"; log "$CP_OUT"
if [ "$MODE" = "update" ]; then mark PASS "check_paths" "baseline captured"; else baseline_check "check_paths"; fi

log "---- check_helpers ----"
CH_OUT="$(node check_helpers.js 2>&1)"; log "$CH_OUT"
if [ "$MODE" = "update" ]; then mark PASS "check_helpers" "baseline captured"; else baseline_check "check_helpers"; fi

log "---- check_guards ----"
CG_OUT="$(node check_guards.js 2>&1)"; log "$CG_OUT"
if [ "$MODE" = "update" ]; then mark PASS "check_guards" "baseline captured"; else baseline_check "check_guards"; fi

# Bug class "màn mở đầu nhận reply sai DẠNG" (#69 npc*, #80 playerGroup `{}` truthy): check_paths chỉ
# kiểm field CÓ/KHÔNG, bước này kiểm DẠNG theo cách client dùng field (split/duyệt mảng/truthiness).
# Bug class "dữ liệu khởi đầu chép tay" (review T4a điểm 3-4): bảng so ảnh và file dữ liệu khởi đầu phải
# TÁI LẬP được từ ảnh + config, không phải hằng số trong code.
log "---- starter_data ----"
SD_OUT="$( (cd "$HERE/.." && python3 tools/spec/starter_match.py --check && python3 tools/spec/starter_build.py --check) 2>&1 )"; SD_RC=$?
log "$SD_OUT"
if [ "$SD_RC" = "0" ]; then mark PASS "starter_data" "$(echo "$SD_OUT" | tail -1)"; else mark FAIL "starter_data" "bảng so ảnh / data/starter.json không tái lập được"; fi

log "---- shape_audit ----"
SH_OUT="$(node shape_audit.js 2>&1)"; SH_RC=$?
log "$SH_OUT"
if [ "$SH_RC" = "0" ]; then
  mark PASS "shape_audit" "$(echo "$SH_OUT" | grep -oE '[0-9]+ lệnh, [0-9]+ đường dẫn, [0-9]+ luật dạng' | head -1)"
else
  mark FAIL "shape_audit" "$(echo "$SH_OUT" | grep -c '^FAIL') sai dạng — xem log"
fi

log "---- delta_audit ----"
DA_OUT="$(node delta_audit.js 2>&1)"; DA_RC=$?
log "$DA_OUT"
DA_N="$(echo "$DA_OUT" | grep -oE '[0-9]+/[0-9]+ case PASS' | head -1)"
DA_G="$(echo "$DA_OUT" | grep -oE '[0-9]+ handler phủ đủ' | head -1)"
if [ "$DA_RC" = "0" ]; then
  mark PASS "delta_audit" "${DA_N:-?}, ${DA_G:-?}: mọi handler hiệu lực đúng 1 nhóm, số đổi đúng config"
else
  mark FAIL "delta_audit" "$(echo "$DA_OUT" | grep -c '^FAIL') case FAIL (charge-only / no-op / sai lượng) — xem log"
fi

# Data of one player must never show up for another player / another server (T5a review).
log "---- isolation_audit ----"
IA_OUT="$(node isolation_audit.js 2>&1)"; IA_RC=$?
IA_OUT="$(echo "$IA_OUT" | grep -v '^\[')"
log "$IA_OUT"
if [ "$IA_RC" = "0" ]; then
  mark PASS "isolation_audit" "$(echo "$IA_OUT" | grep -oE '[0-9]+ lệnh trên A, [0-9]+ probe' | head -1): B/S1, C/S2, D độc lập"
else
  mark FAIL "isolation_audit" "$(echo "$IA_OUT" | grep -c '^FAIL') rò rỉ giữa nhân vật/server — xem log"
fi

# T5b review point 1: a handler that changes ANOTHER character must persist it (persist.editOther /
# persist.markDirty) and no handler may write the DB itself, bypassing the ledger. Lists every file
# that reaches another character, so "which commands change another player?" is always current.
log "---- check_persist ----"
CPERS_OUT="$(node check_persist.js 2>&1)"; CPERS_RC=$?
log "$CPERS_OUT"
if [ "$CPERS_RC" = "0" ]; then
  mark PASS "check_persist" "$(echo "$CPERS_OUT" | head -1)"
else
  mark FAIL "check_persist" "$(echo "$CPERS_OUT" | grep -c '^FAIL') handler đổi nhân vật khác mà không ghi — xem log"
fi

# T5b review point 2: the per-command state snapshot must stay cheap (< 2 ms/lệnh) even for a full bag.
log "---- persist_bench ----"
PB_OUT="$(node bench_persist.js 2>&1)"; PB_RC=$?
log "$PB_OUT"
PB_FULL="$(echo "$PB_OUT" | grep -oE 'túi đầy: *[0-9.]+ ms/lệnh' | head -1)"
if [ "$PB_RC" = "0" ]; then
  mark PASS "persist_bench" "capture() ${PB_FULL:-dưới 2 ms/lệnh}"
else
  mark FAIL "persist_bench" "capture() vượt 2 ms/lệnh — xem log"
fi

log "---- err_test ----"
ET_OUT="$(node err_test.js 2>&1)"; log "$ET_OUT"
if echo "$ET_OUT" | grep -q 'error at top: {'; then mark PASS "err_test" "handler error reaches pkg.error"; else mark FAIL "err_test" "error not lifted to pkg.error"; fi

log "---- buybox_test ----"
BB_OUT="$(node buybox_test.js 2>&1)"; log "$BB_OUT"
if echo "$BB_OUT" | grep -q '"func_name":"BuyBox"' && ! echo "$BB_OUT" | grep -q '"error"'; then
  mark PASS "buybox_test" "BuyBox reply ok"
else
  mark FAIL "buybox_test" "BuyBox reply missing/error"
fi

# ---- 3. robustness: load every handler, call with bad params, count throws ----
log "---- robustness ----"
RB_FILE="$HERE/.robustness_tmp.js"
cat > "$RB_FILE" <<EOF
const S = require("$SERVER/state");
global.__currency = S.currency;
global.__player = S.attr;
// Same table index.js serves (server/rpc_handlers.js: core + handlers_ext + handlers/*).
const handlers = require("$SERVER/rpc_handlers").loadHandlers();
const cases = [undefined, [], [1], [1, 1], ["x", "y"]];
let throws = 0;
for (const [name, fn] of Object.entries(handlers)) {
  if (typeof fn !== "function") { console.log("NOT A FUNCTION " + name); throws++; continue; }
  for (const c of cases) {
    try { fn(c); } catch (e) { throws++; console.log("THROW " + name + " " + JSON.stringify(c) + " -> " + ((e && e.message) || e)); }
  }
}
console.log("handlers:", Object.keys(handlers).length, "throws:", throws);
process.exit(throws ? 1 : 0);
EOF
RB_OUT="$(node "$RB_FILE" 2>&1)"; RB_RC=$?
rm -f "$RB_FILE"
log "$RB_OUT"
RB_N="$(echo "$RB_OUT" | grep -oE "throws: [0-9]+" | grep -oE "[0-9]+" | tail -1)"
if [ "$RB_RC" = "0" ] && [ -n "$RB_N" ] && [ "$RB_N" = "0" ]; then mark PASS "robustness" "0 handler throws"; else mark FAIL "robustness" "handler throws: ${RB_N:-unknown} (rc $RB_RC)"; fi

# ---- 3b. stuck_audit: bug class "kẹt / đứng im" (T3q2) ----
# Every command the client sends has a handler and answers exactly once, every Before*/After* pair is
# complete, and no file can leave the loading layer up forever.
log "---- stuck_audit ----"
SA_OUT="$(node stuck_audit.js 2>&1)"; SA_RC=$?
log "$SA_OUT"
if [ "$SA_RC" = "0" ]; then
  mark PASS "stuck_audit" "$(echo "$SA_OUT" | grep -E 'reply đúng 1 lần' | head -1)"
else
  mark FAIL "stuck_audit" "$(echo "$SA_OUT" | grep -c '^FAIL') vấn đề — xem log"
fi

# ---- 3c. Loại lỗi "chữ/phông/màu" (T4b #110): quét MỌI chuỗi người chơi thấy được -------------
# scan_chinese.py: giá trị trong res/language/vn.json + literal chữ Hán không phải log trong client/src
# + ảnh nhãn có chữ Hán đóng cứng trong atlas. Mục MỚI so với chinese_baseline.json = FAIL.
log "---- scan_chinese ----"
SC_OUT="$(python3 scan_chinese.py 2>&1)"; SC_RC=$?
log "$SC_OUT"
if [ "$SC_RC" = "0" ]; then
  mark PASS "scan_chinese" "$(echo "$SC_OUT" | head -1)"
else
  mark FAIL "scan_chinese" "$(echo "$SC_OUT" | grep -c '^  MỚI') chuỗi chữ Hán MỚI trong UI — xem log"
fi

# ---- 3d. Loại lỗi "âm thanh/ảnh tải theo ID mà thiếu file" (T4b #109) -------------------------
# Mọi tiếng động phải qua SoundManager (có dò file tồn tại trên web); gọi thẳng cc.audioEngine = FAIL.
log "---- scan_audio_assets ----"
AA_OUT="$(node scan_audio_assets.js 2>&1)"; AA_RC=$?
log "$AA_OUT"
if [ "$AA_RC" = "0" ]; then
  mark PASS "scan_audio_assets" "$(echo "$AA_OUT" | grep -E '^INFO' | head -1)"
else
  mark FAIL "scan_audio_assets" "$(echo "$AA_OUT" | grep -c '^FAIL') vi phạm — xem log"
fi

# ---- 3e. Hành trình người chơi mới: journey.js (1 tài khoản, đối chiếu oracle) + multi.js ------
# (N người chơi song song + kiểm ledger Postgres CHỈ ĐỌC). Cùng MOCK_PORT và DB/schema của regress.
log "---- journey ----"
JN_OUT="$(node journey/journey.js 2>&1)"; JN_RC=$?
log "$JN_OUT"
JN_N="$(echo "$JN_OUT" | grep -oE '[0-9]+/[0-9]+ PASS' | head -1)"
if [ "$JN_RC" = "0" ]; then
  mark PASS "journey" "${JN_N:-?} PASS"
else
  mark FAIL "journey" "$(echo "$JN_OUT" | grep -c '^FAIL') FAIL — xem log"
fi

log "---- multi ----"
MU_OUT="$(node journey/multi.js 2>&1)"; MU_RC=$?
log "$MU_OUT"
MU_N="$(echo "$MU_OUT" | grep -oE '[0-9]+/[0-9]+ PASS' | head -1)"
if [ "$MU_RC" = "0" ]; then
  mark PASS "multi" "${MU_N:-?} PASS (N=5 song song + ledger)"
else
  mark FAIL "multi" "$(echo "$MU_OUT" | grep -c '^FAIL') FAIL — xem log"
fi

# ---- 4. assets: no file under client/res may start with DDS or CCZ! (encrypted) ----
log "---- assets ----"
AS_OUT="$(python3 - "$CLIENT_RES" <<'PYEOF' 2>&1
import os, sys
root = sys.argv[1]
bad, count = [], 0
for dp, _dn, fn in os.walk(root):
    for f in fn:
        p = os.path.join(dp, f)
        try:
            with open(p, "rb") as fh:
                head = fh.read(4)
        except OSError as e:
            bad.append((p, "unreadable")); continue
        count += 1
        if head[:3] == b"DDS" or head[:4] == b"CCZ!":
            bad.append((p, head[:4].decode("latin1")))
print("asset files checked:", count, "encrypted:", len(bad))
for p, h in bad[:60]:
    print("BAD", p, h)
raise SystemExit(1 if bad else 0)
PYEOF
)"
log "$AS_OUT"
AS_N="$(echo "$AS_OUT" | grep -oE "encrypted: [0-9]+" | grep -oE "[0-9]+" | tail -1)"
if [ -n "$AS_N" ] && [ "$AS_N" = "0" ]; then mark PASS "assets" "0 encrypted files"; else mark FAIL "assets" "encrypted files: ${AS_N:-unknown}"; fi

# ---- 5. WS tests in tests/ (they talk to the mock restarted at the top of this run) ----
log "---- tests/ ----"
for t in "$HERE"/tests/*.js; do
  [ -e "$t" ] || continue
  T_OUT="$(node "$t" 2>&1)"; T_RC=$?
  log "---- $(basename "$t") ----"
  log "$T_OUT"
  if [ "$T_RC" = "0" ]; then mark PASS "test:$(basename "$t")" "$(echo "$T_OUT" | tail -1)"; else mark FAIL "test:$(basename "$t")" "exit $T_RC (xem log)"; fi
done

# ---- update baseline (only with --update-baseline) ----
if [ "$MODE" = "update" ]; then
  log "---- update baseline ----"
  UB_OUT="$(python3 "$HERE/regress_baseline.py" update 2>&1)"; UB_RC=$?
  log "$UB_OUT"
  if [ "$UB_RC" != "0" ]; then mark FAIL "update_baseline" "exit $UB_RC"; else mark PASS "update_baseline" "$BASELINE"; fi
fi

# ---- summary ----
log ""
log "===== TÓM TẮT ====="
log "$SUMMARY"
log "-----"
log "PASS: $PASS   FAIL: $FAIL"
log "Log lưu tại: $REPORT"
if [ "$FAIL" -gt 0 ]; then
  log "KẾT QUẢ: FAIL ($FAIL bước lỗi)"
  exit 1
else
  log "KẾT QUẢ: PASS"
  exit 0
fi
