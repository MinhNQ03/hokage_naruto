#!/usr/bin/env bash
# Chạy nền ưu tiên thấp (người dùng 21/11: regress làm lag YouTube/Brave). NINJA_NICE=0 để tắt.
[ "${NINJA_NICE:-1}" = "0" ] || { renice -n 19 -p $$ >/dev/null 2>&1; ionice -c3 -p $$ 2>/dev/null; }
# Regression test suite for the local mock. One command runs every automated check so any task
# can self-verify before committing. Usage:
#   ./regress.sh                    run checks; FAIL only on NEW issues (vs regress_baseline.json)
#   ./regress.sh --update-baseline  (re)capture the current issues into regress_baseline.json
# Writes its log to reports/regress_latest.txt and exits non-zero if any step FAILs.
set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
# Cổng 8899 là server NGƯỜI DÙNG (DB thật `ninja`): regress tạo hàng trăm tài khoản test, nên bắt buộc
# chạy trên cổng riêng + DB ninja_test (23:00 31/10: chạy thiếu MOCK_PORT đã ghi 280 tài khoản test vào DB thật).
PORT="${MOCK_PORT:-}"
if [ -z "$PORT" ] || [ "$PORT" = 8899 ] || [ "${PGDATABASE:-}" != "ninja_test" ]; then
  echo "regress: cần MOCK_PORT riêng (khác 8899) và PGDATABASE=ninja_test, ví dụ:" >&2
  echo "  MOCK_PORT=<cổng riêng của job> PGDATABASE=ninja_test PGOPTIONS='-c search_path=<schema job>,public' bash work/tools/regress.sh" >&2
  exit 2
fi
export MOCK_PORT="$PORT"
# Bộ test tự dựng tiến trình (T7b, journey/multi, Chrome) lấy cổng + schema từ work/tools/ports.js
# (MOCK_PORT + 100/200 + k), không cần biến riêng ở đây.
SERVER="$HERE/../server"
CLIENT_RES="$HERE/../client/res"
# Chạy SONG SONG cho nhanh (người dùng: "40 phút ai đợi nổi"): REGRESS_PART=head (quét + audit + hành trình,
# mục 1–4 và 5b–6) | tests (mục 5 tests/*.js) | rỗng = tất cả. TEST_SHARD=i/N chia tests/*.js theo thứ tự.
# Mỗi phần chạy một MOCK_PORT + schema riêng (work/tools/regress_par.sh lo việc này và gộp kết quả).
PART="${REGRESS_PART:-}"
SHARD="${TEST_SHARD:-}"
want() { [ -z "$PART" ] || [ "$PART" = "$1" ]; }
REPORT="$HERE/reports/regress_latest${PART:+_$PART}${SHARD:+_$(echo "$SHARD" | tr / of)}.txt"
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
export BATTLE_SYNC_REPLY="${BATTLE_SYNC_REPLY:-1}"   # T45d: test cũ dùng reply đồng bộ có biên bản; hybrid thật do t45g + click kiểm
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
  # Fallback for a mock built before /__shutdown (or hung): kill only the node that LISTENS ON ${PORT}
  # and whose cwd is work/server. J357c (21/11): bản cũ giết MỌI node cwd work/server ⇒ chạy song song
  # (regress_par), mảnh khởi động sau giết mock vừa bật của mảnh kia ⇒ cả mảnh đỏ dây chuyền ECONNREFUSED
  # (108 FAIL giả, 3 lượt liền). Cổng là tài nguyên riêng của mảnh; thư mục work/server là CHUNG.
  for p in $(ss -ltnpH "sport = :${PORT}" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
    if [ "$(readlink /proc/$p/cwd 2>/dev/null)" = "$SERVER" ]; then kill "$p"; fi
  done
  sleep 1
fi
# Log mock theo cổng: các mảnh song song cùng ghi work/server/server.log thì log mảnh lỗi bị ghi đè mất.
MOCK_LOG="$SERVER/server_${PORT}.log"
mock_alive() { curl -s -m 2 -o /dev/null "http://127.0.0.1:${PORT}/static/clientConfigData.json" 2>/dev/null; }
start_mock() { # $1 = append (log nối tiếp khi bật lại giữa lượt)
  if [ -n "${1:-}" ]; then (cd "$SERVER" && MOCK_RESET=0 setsid nohup node index.js >> "$MOCK_LOG" 2>&1 < /dev/null &)
  else (cd "$SERVER" && setsid nohup node index.js > "$MOCK_LOG" 2>&1 < /dev/null &); fi
  ready=0
  for _ in $(seq 1 60); do mock_alive && { ready=1; break; }; sleep 0.25; done
}
start_mock
if [ "$ready" = "1" ]; then mark PASS "mock_up" "${PORT} responding"; else mark FAIL "mock_up" "no response on ${PORT}"; fi

if want head; then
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

log "---- listener_shape_audit ----"
# #182 (J118): loại lỗi "handler giả/thiếu trường ⇒ client đọc thẳng ⇒ listener văng 'Có lỗi khi hiển
# thị dữ liệu' / màn trống". shape_audit chỉ kiểm field CẤP 1; bước này suy đường dẫn SÂU client đọc
# không guard (`data.data.a.b`, `this._X = data.data` rồi `this._X.a.b`) từ chính listener, rồi gọi lệnh
# bằng tài khoản MỚI + tài khoản CÓ BANG. Đối chứng âm: bỏ `opponent: []` ở zz_fix_lists.js ⇒ 4 ĐỎ.
LS_OUT="$(node listener_shape_audit.js 2>&1)"; LS_RC=$?
log "$LS_OUT"
if [ "$LS_RC" = "0" ]; then
  mark PASS "listener_shape_audit" "$(echo "$LS_OUT" | grep -oE '[0-9]+ đường dẫn / [0-9]+ lệnh nghe' | head -1) sạch"
else
  mark FAIL "listener_shape_audit" "$(echo "$LS_OUT" | grep -c '^FAIL') đường dẫn client đọc thẳng bị undefined/null — xem log"
fi

log "---- listener_shape_deep ----"
# Cùng lớp #182 nhưng đi NHIỀU BƯỚC (listener -> alias -> hàm thành viên đệ quy -> container
# `this.X.push(e)` rồi `this.X[i]` -> `new Class(arg)` đọc `ctor`): bắt được đường J117
# (CrossArenaAllRankInfo -> CrossPKMainViewItem.js:31 `data.data.icon`) mà bước nông ở trên không thấy.
# `--static` không cần mock; `--ws` gọi lệnh trên mock đang chạy (0 ĐỎ mới xanh).
LSD_OUT="$(node listener_shape_deep.js --ws 2>&1)"; LSD_RC=$?
log "$LSD_OUT"
if [ "$LSD_RC" = "0" ]; then
  mark PASS "listener_shape_deep" "$(echo "$LSD_OUT" | grep -oE '[0-9]+ đường dẫn / [0-9]+ lệnh gọi, [0-9]+ ĐỎ' | head -1)"
else
  mark FAIL "listener_shape_deep" "$(echo "$LSD_OUT" | grep -c '^FAIL') đường dẫn client đọc sâu nhiều bước bị thiếu — xem log"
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

# T4c: bug class "dữ liệu mồi/seed của mock cũ còn sót" — tài khoản MỚI có sẵn thứ game thật không cho
# (Vĩ thú mở sẵn cho Naruto, đội hình thủ toàn ninja cấp 100, ải đã 3 sao, "đã nạp" từ hôm qua, ...).
# Tự liệt kê MỌI lệnh đọc trạng thái (READ_ONLY của delta_audit + Get*/Info/List trong rpc_handlers) và
# bắt mỗi lệnh thuộc một nhóm; tài khoản mới phải trống đúng như account.md/beast.md/oracle.
log "---- new_account_audit ----"
NA_OUT="$(node new_account_audit.js 2>&1)"; NA_RC=$?
log "$NA_OUT"
NA_N="$(echo "$NA_OUT" | grep -oE 'đã gọi [0-9]+/[0-9]+ lệnh đọc trạng thái' | head -1)"
if [ "$NA_RC" = "0" ]; then
  mark PASS "new_account_audit" "${NA_N:-?}: tài khoản mới không có seed"
else
  mark FAIL "new_account_audit" "$(echo "$NA_OUT" | grep -c '^FAIL') mục có sẵn cho tài khoản mới — xem log"
fi

# T4c (đợt kiểm toán bổ sung): 6 nhóm "seed còn sót" còn lại — Bát Môn/bí kíp, ninja tool/kỹ năng,
# avatar/khung, thư-bạn-bang, tháp-ải-chiến dịch-học viện, lượt mua/bộ đếm/điểm danh/vòng quay. Chỉ giữ
# các lệnh new_account_audit CHƯA phủ (bang hội mẫu, GetTowerLayer, GetNinjaPassData, GoodsInfo, LuckyInfo,
# chat...) và canh đúng loại: reply rỗng ở chỗ client so `== 0`, buyCount phải là cột config, đội thủ tháp
# phải là hero id có thật. Lỗi đã ghi đặc tả nhưng chưa sửa nằm trong KNOWN_BUGS (không làm đỏ regress).
log "---- seed_groups_audit ----"
SGA_OUT="$(node seed_groups_audit.js 2>&1)"; SGA_RC=$?
log "$SGA_OUT"
SGA_N="$(echo "$SGA_OUT" | grep -oE 'PASS — [0-9]+/[0-9]+ lệnh sạch' | head -1)"
if [ "$SGA_RC" = "0" ]; then
  mark PASS "seed_groups_audit" "${SGA_N:-?} (6 nhóm còn lại của loại seed)"
else
  mark FAIL "seed_groups_audit" "$(echo "$SGA_OUT" | grep -c '^FAIL') lệnh còn seed/sai dạng — xem log"
fi

# T4c: canh chính chỗ bộ canh seed đang MIỄN KIỂM (nhóm NOT_OWN của new_account_audit: NPC/cấu hình).
# Quét 73 lệnh đó trên tài khoản mới, lọc field "có mùi tiến độ" (is_win/has_pass/star/exp/count/left/
# rank/lv/wave/layer/status/amount…), so fingerprint "LỆNH:đường.dẫn" với seed_notown_baseline.json:
# mục MỚI = FAIL (seed mới ẩn trong nhóm miễn kiểm), mục hết = in FIXED.
log "---- seed_notown ----"
SN_OUT="$(node seed_notown_scan.js --check 2>&1)"; SN_RC=$?
log "$SN_OUT"
if [ "$SN_RC" = "0" ]; then
  mark PASS "seed_notown" "$(echo "$SN_OUT" | grep -oE 'PASS — [0-9]+ lệnh NOT_OWN[^)]*' | head -1)"
else
  mark FAIL "seed_notown" "$(echo "$SN_OUT" | grep -c '^NEW') field 'có mùi tiến độ' MỚI trong nhóm miễn kiểm — xem log"
fi

# T3q4: bug class "thiếu hiệu ứng phụ" — mọi handler hiệu lực phải thuộc một nhóm (có dòng trong bảng
# server/side_effects.js TABLE | không đụng bộ đếm | EXEMPT kèm lý do), và MỖI dòng của bảng được chạy
# thật qua WebSocket: nhiệm vụ ngày / Hoạt động / battle pass / điểm danh phải tăng đúng như bảng khai.
log "---- side_effect_audit ----"
SEA_OUT="$(node side_effect_audit.js 2>&1)"; SEA_RC=$?
log "$SEA_OUT"
SEA_N="$(echo "$SEA_OUT" | grep -oE 'kiểm qua WebSocket: [0-9]+/[0-9]+' | head -1)"
if [ "$SEA_RC" = "0" ]; then
  SEA_T="$(echo "$SEA_OUT" | grep -oE '\(a\) lệnh có hiệu ứng phụ \(TABLE\)[^0-9]*[0-9]+ dòng' | grep -oE '[0-9]+ dòng' | head -1)"
  mark PASS "side_effect_audit" "${SEA_T:-?} trong bảng, ${SEA_N:-?} dòng bảng chạy qua WS đạt, 0 hook lén"
else
  mark FAIL "side_effect_audit" "$(echo "$SEA_OUT" | grep -c '^FAIL') lỗi thiếu/thừa hiệu ứng phụ — xem log"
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

# ---- 3c. state_audit: bug class "không vào được màn khi đang ở trạng thái khác" (T3q3) ----
# Liệt kê MỌI cờ trạng thái server giữ cho một người chơi (server/live_state.js: phiên trận, phòng raid,
# mỏ, CD đấu trường) — mỗi cờ phải có hạn tự huỷ + hàm xoá, mọi key S.misc phải được phân loại, mọi
# listener After* trong FightScene phải hạ gamePlayer.isFighting, bộ đếm ngày phải reset. Rồi chạy THẬT
# qua WS: với mỗi (trạng thái × đường thoát: thắng/thua/bỏ đi/đăng nhập lại) phải vào được MỌI chế độ.
log "---- state_audit ----"
ST_OUT="$(node state_audit.js 2>&1)"; ST_RC=$?
log "$ST_OUT"
if [ "$ST_RC" = "0" ]; then
  mark PASS "state_audit" "$(echo "$ST_OUT" | grep -E 'cặp, vào lại được mọi chế độ' | head -1)"
else
  mark FAIL "state_audit" "$(echo "$ST_OUT" | grep -c '^FAIL') vấn đề — xem log"
fi

# ---- 3d. error_audit: bug class "báo lỗi sai" (T3q5) ----
# Mọi lỗi phải do server/errors.js dựng (một chỗ), mã phải có dòng error_<code> trong bảng lỗi client,
# câu phải là tiếng Việt đúng lý do (không "thất bại", không từ kỹ thuật). Chạy THẬT: mọi handler với
# params rác, mọi chỗ trừ tiền khi ví rỗng, mọi lệnh nhận thưởng gọi hai lần.
log "---- error_audit ----"
EA_OUT="$(node error_audit.js 2>&1)"; EA_RC=$?
log "$EA_OUT"
if [ "$EA_RC" = "0" ]; then
  mark PASS "error_audit" "$(echo "$EA_OUT" | grep -E 'fuzz [0-9]+ lệnh' | head -1)"
else
  mark FAIL "error_audit" "$(echo "$EA_OUT" | grep -c '^FAIL') vấn đề — xem log"
fi

# ---- 3e. fuzz_audit: bug class "văng game" (T3q1) ----
# Mọi lệnh client gửi × tham số biên qua WS: không lệnh nào thiếu/nhân đôi reply, reply luôn có `data`
# là object, lỗi là câu tiếng Việt, handler không ném (index.js gắn code -1), lệnh trả lỗi không đổi
# state, server sống sau khi fuzz; kèm quét tĩnh câu lỗi tiếng Anh + kiểm client còn bọc lỗi listener.
log "---- fuzz_audit ----"
FA_OUT="$(node fuzz_audit.js 2>&1)"; FA_RC=$?
log "$FA_OUT"
if [ "$FA_RC" = "0" ]; then
  mark PASS "fuzz_audit" "$(echo "$FA_OUT" | grep -oE '[0-9]+ lệnh, [0-9]+ ca' | head -1), 0 lỗi"
else
  mark FAIL "fuzz_audit" "$(echo "$FA_OUT" | grep -c '^FAIL') lỗi — xem log"
fi

# ---- 3d. reward_audit: bug class "vật phẩm không về túi / client không thấy ngay" (T3q7) ----
# Mọi lệnh × tham số lấy từ config: túi tăng id nào phải có push đúng loại cho id đó, tiền/điểm/cấp
# đổi phải có PlayerAttr, mọi loại thưởng trong config (TaskReward/ActiveItem/BOXDROPTYPE) phải trao
# thật, và không handler nào tự ghi túi/tiền ngoài hàm trao thưởng chung.
log "---- reward_audit ----"
RA_OUT="$(node reward_audit.js 2>&1)"; RA_RC=$?
log "$RA_OUT"
if [ "$RA_RC" = "0" ]; then
  mark PASS "reward_audit" "$(echo "$RA_OUT" | grep -oE '[0-9]+ lệnh, [0-9]+ ca, [0-9]+ loại thưởng' | head -1)"
else
  mark FAIL "reward_audit" "$(echo "$RA_OUT" | grep -c '^FAIL') lỗi — xem log"
fi

# ---- 3e. listener_guard (T3q17 review 1): công cụ trình duyệt không được MÙ khi client bọc lỗi ----
# Sau T3q1, listener ném bị `EventDispatcher.reportListenerError` bắt (log + toast) nên sweep cũ
# (bắt exception/console.error) sẽ PASS GIẢ. Bước này: (a) mọi công cụ trình duyệt phải đọc bộ đếm
# `_listenerErrorCount`; (b) ĐỐI CHỨNG ÂM bằng Chrome thật — một trang có listener ném thì bộ đếm phải
# tăng và bộ đọc phải trả FAIL, trang không lỗi thì không báo động giả.
log "---- listener_guard ----"
LG_OUT="$(node tests/t3q17_listener_guard.js 2>&1)"; LG_RC=$?
log "$LG_OUT"
if [ "$LG_RC" = "0" ]; then
  mark PASS "listener_guard" "$(echo "$LG_OUT" | grep -c '^PASS') kiểm tra (đối chứng âm: reply thiếu field -> FAIL)"
else
  mark FAIL "listener_guard" "$(echo "$LG_OUT" | grep -c '^FAIL') lỗi — công cụ có thể PASS giả"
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

# ---- 3d2. Loại lỗi "test/tool tự dựng tiến trình ở cổng/schema CỐ ĐỊNH" (review T4b điểm 1) ----
# Nhiều job chạy song song; một test hard-code cổng 88xx/89xx/93xx hoặc tên schema (j7, j9b_*) là đụng
# job khác hoặc cổng người dùng. Cổng phải suy ra từ MOCK_PORT qua work/tools/ports.js.
log "---- port_audit ----"
PA_OUT="$(node port_audit.js 2>&1)"; PA_RC=$?
log "$PA_OUT"
if [ "$PA_RC" = "0" ]; then
  mark PASS "port_audit" "$(echo "$PA_OUT" | head -1)"
else
  mark FAIL "port_audit" "$(echo "$PA_OUT" | grep -c '^FAIL') cổng/schema cố định — dùng work/tools/ports.js"
fi

# ---- 3d2b. Loại lỗi "test/tool tự khớp reply theo THỨ TỰ" (T13a) ----
# Test cũ tự viết một slot `pending` cho lệnh đang chờ ⇒ gặp máy tải, reply của lệnh trước tới muộn
# và bị lệnh sau nhận nhầm (t3q5_error_text: CrossArenaFight nhận "Không đủ kim cương" của BuyBox).
# Luôn có MỘT client dùng chung (work/tools/ws_client.js, khớp theo func_name); bước này FAIL nếu file
# test/tool viết lại mẫu pending-theo-thứ tự, hoặc mở WebSocket mà không khớp reply theo func_name.
# ĐỐI CHỨNG ÂM (--self-test): tự dựng file chứa mẫu cũ ⇒ phải bắt được, và không báo oan file sạch.
log "---- ws_client_audit (một client WS dùng chung) ----"
WSC_OUT="$(node ws_client_audit.js --self-test 2>&1)"; WSC_RC=$?
log "$WSC_OUT"
if [ "$WSC_RC" = "0" ]; then
  mark PASS "ws_client_audit" "$(echo "$WSC_OUT" | tail -1)"
else
  mark FAIL "ws_client_audit" "$(echo "$WSC_OUT" | sed -n 's/^FAIL \([^:]*\):.*/\1/p' | sort -u | wc -l) file tự khớp reply theo thứ tự — dùng work/tools/ws_client.js"
fi

# ---- 3d3. Loại lỗi "test/tool tự kết nối Postgres vào NHẦM database" (T12a, 12h 1/11) ----
# `db.env` đặt PGDATABASE=ninja (DB NGƯỜI DÙNG) nhưng tiến trình mock con lại nhận `|| "ninja_test"`:
# chạy test mà quên biến môi trường ⇒ DROP/CREATE SCHEMA + UPDATE/INSERT chạm DB thật (đã xảy ra với
# tests/t11i_beast.js; khôi phục từ backup ở reports/T12a.md). Mọi kết nối DB của test phải qua
# work/tools/ports.js testDatabase() — chỉ DB *_test.
log "---- db_audit ----"
DB_OUT="$(node db_audit.js 2>&1)"; DB_RC=$?
log "$DB_OUT"
if [ "$DB_RC" = "0" ]; then
  mark PASS "db_audit" "$(echo "$DB_OUT" | tail -1 | sed 's/^db_audit: //')"
else
  mark FAIL "db_audit" "$(echo "$DB_OUT" | grep -c '^FAIL') file chọn DB không qua ports.testDatabase()"
fi

# ---- 3d3. Bộ triển khai (T9): script phải còn parse được + bản đẩy vẫn < 50 MB ----
# Một lỗi cú pháp trong work/deploy/*.sh hoặc danh sách đẩy vượt trần sẽ chỉ lộ ra lúc deploy lên VPS
# (đúng lúc không muốn) — canh rẻ ở đây: bash -n mọi script + chạy update.sh --dry-run (không gọi mạng).
log "---- deploy_audit ----"
DEPLOY_DIR="$HERE/../deploy"
DA_BAD=""
if [ -d "$DEPLOY_DIR" ]; then
  for f in "$DEPLOY_DIR"/*.sh; do
    [ -e "$f" ] || continue
    bash -n "$f" >/dev/null 2>&1 || DA_BAD="$DA_BAD $(basename "$f")"
  done
  DA_DRY="$(cd "$HERE/.." && SSH_BIN=/bin/false bash "$DEPLOY_DIR/update.sh" --dry-run 2>&1)"
  DA_RC=$?
  DA_TOTAL="$(printf '%s\n' "$DA_DRY" | grep -o 'tổng [0-9]* byte' | head -1)"
  if [ "$DA_RC" != "0" ] || ! printf '%s\n' "$DA_DRY" | grep -q '^\[update.sh\] PASS'; then
    DA_BAD="$DA_BAD update.sh-dry-run"
  fi
  log "$(printf '%s\n' "$DA_DRY" | grep -E '^\[update.sh\] (ref:|[0-9]+ file|PASS)' | head -3)"
  if [ -n "$DA_BAD" ]; then
    mark FAIL "deploy_audit" "script lỗi:$DA_BAD"
  else
    mark PASS "deploy_audit" "bash -n sạch, bản đẩy < 50 MB (${DA_TOTAL:-?})"
  fi
else
  log "SKIP   deploy_audit       chưa có work/deploy (nhánh khác thì bỏ qua)"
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

# ---- 3f. T3q8/T3q9: mẫu code đã sinh lỗi "nút không phản ứng"/"chữ sai, đè nhãn" --------------
# Quét TĨNH 4 mẫu (getChildByTag dùng ngay không kiểm null, Config.level[x].init_sp trực tiếp, huy hiệu
# khoá trong khung tên, _lanternSys.push) — đây đúng là các tầng đã sinh lỗi thật ở task này nên chặn
# được loại lỗi quay lại ở file mới. ĐỐI CHỨNG ÂM: --self-test sinh file chứa đủ 4 mẫu sai và bắt buộc
# công cụ phải báo 4/4 luật (PASS giả sẽ bị phát hiện).
log "---- scan_ui_patterns (T3q8 nút / T3q9 chữ) ----"
SUP_OUT="$( { python3 scan_ui_patterns.py --self-test && python3 scan_ui_patterns.py; } 2>&1 )"; SUP_RC=$?
log "$SUP_OUT"
SUP_NEG="$(echo "$SUP_OUT" | grep -oE '[0-9]+/[0-9]+ luật bắt được' | head -1)"
SUP_HITS="$(echo "$SUP_OUT" | grep -c '^VI PHẠM')"
if [ "$SUP_RC" = "0" ]; then
  mark PASS "scan_ui_patterns" "${SUP_HITS} vi phạm, đối chứng âm ${SUP_NEG:-?}"
else
  mark FAIL "scan_ui_patterns" "${SUP_HITS} mẫu code lỗi mới (hoặc đối chứng âm hỏng) — xem log"
fi

# ---- 3g. eol_audit: không được đổi kiểu xuống dòng của file đã có trong git -----------------------
# File gốc CRLF mà công cụ sửa ghi lại bằng LF thì 1 dòng sửa thành 1146 dòng diff (review T3q89 #1).
# So `git diff --numstat` với bản `--ignore-cr-at-eol`: file nào lệch số dòng ⇒ đã đổi kiểu xuống dòng.
# ĐỐI CHỨNG ÂM: --self-test tự dựng repo tạm (1 file CRLF sửa 1 dòng nhưng ghi bằng LF) và bắt buộc
# phải bắt được file đó, đồng thời KHÔNG báo oan file LF sửa 1 dòng.
log "---- eol_audit (kiểu xuống dòng) ----"
EOL_OUT="$( { python3 eol_audit.py --self-test && python3 eol_audit.py; } 2>&1 )"; EOL_RC=$?
log "$EOL_OUT"
EOL_N="$(echo "$EOL_OUT" | grep -oE '[0-9]+ file đổi kiểu xuống dòng' | grep -oE '^[0-9]+' | head -1)"
EOL_NEG="$(echo "$EOL_OUT" | grep -oE 'đối chứng âm: bắt [0-9]+ file' | head -1)"
if [ "$EOL_RC" = "0" ]; then
  mark PASS "eol_audit" "0 file đổi kiểu xuống dòng (${EOL_NEG:-?}, không báo oan)"
else
  mark FAIL "eol_audit" "${EOL_N:-?} file đổi kiểu xuống dòng (hoặc đối chứng âm hỏng) — xem log"
fi

# Bộ quét ĐỘNG (Chrome) của T3q8/T3q9: work/tools/t3q8_button_sweep.js (mọi nút mọi màn) và
# work/tools/t3q9_text_scan.js (chữ/phông/đè nhãn). Cần Chrome + tài khoản đã qua tutorial nên KHÔNG
# chạy trong regress mặc định; bật bằng T3Q89_BROWSER=1 (client + player tự dựng theo ports.js).
# Tài khoản đã qua tutorial: T3Q89_BROWSER=1 T3Q8_ACC=<acc> T3Q8_PASS=<pass> (mặc định tạo tài khoản mới).
if [ "${T3Q89_BROWSER:-0}" = "1" ]; then
  log "---- ui_check (trình duyệt) ----"
  UI_OUT="$(node t3q8_browser_check.js 2>&1)"; UI_RC=$?
  log "$UI_OUT"
  UI_LINE="$(echo "$UI_OUT" | grep -oE '[0-9]+ lần bấm, [0-9]+ nút chết, [0-9]+ lỗi listener, đối chứng âm (PASS|FAIL)' | head -1)"
  if [ "$UI_RC" = "0" ]; then mark PASS "ui_check" "${UI_LINE:-0 nút chết}"; else mark FAIL "ui_check" "${UI_LINE:-xem log}"; fi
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

fi # want head (1–4)
if want tests; then
# ---- 5. WS tests in tests/ (they talk to the mock restarted at the top of this run) ----
# Vài test (T7b) tự dựng mock + console của chúng: cổng suy ra từ MOCK_PORT để hai job song song không
# giẫm cổng nhau (bài học "tool/test không trỏ cứng cổng" ở work/tools/dsh/LESSONS.md).
export T7B_MOCK_PORT="${T7B_MOCK_PORT:-$((PORT + 20))}"
export T7B_ADMIN_PORT="${T7B_ADMIN_PORT:-$((PORT + 21))}"
log "---- tests/ ----"
T_I=0
for t in "$HERE"/tests/*.js; do
  [ -e "$t" ] || continue
  if [ -n "$SHARD" ]; then T_I=$((T_I + 1)); [ $(( (T_I - 1) % ${SHARD#*/} + 1 )) = "${SHARD%/*}" ] || continue; fi
  # TEST_ONLY="t218_single_recharge,t92_mail_box_frame" ⇒ chỉ chạy các test này (có mock như regress thật) — kiểm lại
  # nhanh các mục đỏ, không chạy cả bộ (token-lean: --only).
  if [ -n "${TEST_ONLY:-}" ]; then case ",$TEST_ONLY," in *",$(basename "$t" .js),"*) ;; *) continue ;; esac; fi
  # 18/11: trần thời gian MỖI test (t3q2_account_id/t3q17_item_grant treo 2 giờ làm kẹt cả regress_par).
  T_OUT="$(timeout -k 10 "${TEST_TIMEOUT:-480}" node "$t" 2>&1)"; T_RC=$?
  [ "$T_RC" = "124" ] && T_OUT="$T_OUT
FAIL TREO: quá ${TEST_TIMEOUT:-480}s (TEST_TIMEOUT) — test không tự kết thúc"
  log "---- $(basename "$t") ----"
  log "$T_OUT"
  # Mã thoát 0 KHÔNG đủ: một test in `FAIL ...` rồi dừng giữa dòng (event loop rỗng, promise không bao
  # giờ trả về) vẫn thoát 0 — t5c_login_pool in 2 dòng FAIL mà lượt chạy song song vẫn chấm PASS. Cùng
  # một luật cho MỌI test: output có dòng bắt đầu bằng FAIL ⇒ FAIL.
  if [ "$T_RC" = "0" ] && ! printf '%s\n' "$T_OUT" | grep -q '^FAIL'; then
    mark PASS "test:$(basename "$t")" "$(echo "$T_OUT" | tail -1)"
  else
    mark FAIL "test:$(basename "$t")" "exit $T_RC, $(printf '%s\n' "$T_OUT" | grep -c '^FAIL') dòng FAIL (xem log)"
  fi
  # J357c: test làm CHẾT mock chung của mảnh (vd /__shutdown trên MOCK_PORT thay vì cổng riêng PORTS.mockPort)
  # ⇒ mọi test sau đỏ dây chuyền ECONNREFUSED. Đánh đỏ ĐÚNG test thủ phạm rồi bật lại mock để lượt chạy còn giá trị.
  if ! mock_alive; then
    mark FAIL "mock_killed_by:$(basename "$t")" "test để mock ${PORT} chết — dùng cổng riêng (ports.js), không đụng MOCK_PORT chung"
    start_mock append
    [ "$ready" = "1" ] || mark FAIL "mock_restart" "không bật lại được mock ${PORT} sau $(basename "$t")"
  fi
done

fi # want tests
if want head; then
# ---- 5b. auth_latency (T5c): 100 lượt /auth dồn cùng lúc không được chặn lệnh trong game ----
# Lỗi loại "việc CPU nặng chạy đồng bộ trên event loop": băm mật khẩu bằng crypto.scryptSync chặn cả
# mock, RTT của người đang chơi nhảy từ 0,7 ms lên p95 25 ms (đo được ở T5c). Nay băm bất đồng bộ.
log "---- auth_latency ----"
AL_OUT="$(node bench_auth.js 100 2>&1)"; AL_RC=$?
log "$AL_OUT"
AL_LINE="$(echo "$AL_OUT" | grep 'RTT trong lúc' | head -1)"
if [ "$AL_RC" = "0" ]; then mark PASS "auth_latency" "${AL_LINE:-p95 ổn}"; else mark FAIL "auth_latency" "${AL_LINE:-xem log}"; fi

# ---- 6. load_smoke (T5c): 30 bot/server × 3 server × 45 s, có ngưỡng ----
# Người chơi thật (đăng ký /auth rồi Login, lệnh thường gặp, nhịp 0,5–2 s) chạy cùng lúc trên mock này.
# Ngưỡng: p95 < 200 ms mỗi lệnh, 0 lỗi bất thường, pool Postgres của mock ≤ 20, RAM không phình
# quá 60%, và state cuối == starter + tổng ledger (0 lệch). Ngắt đột ngột 10% bot + restart mock giữa
# tải để kiểm "đã trả lời thành công thì không mất". Bản đầy đủ: LOAD_BOTS=150 LOAD_DURATION_MS=300000.
log "---- load_smoke ----"
LS_OUT="$(LOAD_OUT="$HERE/reports/T5c/smoke" LOAD_TAG=smoke LOAD_BOTS=30 LOAD_SERVERS=3 \
  LOAD_DURATION_MS=45000 LOAD_RAMP_MS=6000 LOAD_KILL_PCT=10 LOAD_RESTART=1 LOAD_ENFORCE=1 \
  LOAD_MAX_P95=200 LOAD_MAX_PG=20 node load_test.js 2>&1)"; LS_RC=$?
log "$LS_OUT"
LS_LINE="$(echo "$LS_OUT" | grep '^LOAD_SUMMARY ' | tail -1)"
LS_OK="$(echo "$LS_LINE" | grep -oE 'ok=[01]' | cut -d= -f2)"
# neo bằng dấu cách đầu: " p95=" chứ KHÔNG phải persist_wait_p95=... trong cùng dòng
LS_P95="$(echo "$LS_LINE" | grep -oE '(^| )p95=[0-9.]+' | head -1 | cut -d= -f2)"
LS_ABN="$(echo "$LS_LINE" | grep -oE '(^| )abnormal=[0-9]+' | head -1 | cut -d= -f2)"
LS_PG="$(echo "$LS_LINE" | grep -oE 'pool_max=[0-9]+' | head -1 | cut -d= -f2)"
LS_MIS="$(echo "$LS_LINE" | grep -oE 'verify_mismatch=[0-9]+' | head -1 | cut -d= -f2)"
LS_KILL="$(echo "$LS_OUT" | grep -oE 'Restart mock giữa tải: đăng nhập lại [0-9]+/[0-9]+' | head -1)"
if [ "$LS_RC" = "0" ] && [ "$LS_OK" = "1" ]; then
  mark PASS "load_smoke" "p95 ${LS_P95:-?} ms, ${LS_ABN:-?} lỗi, pool PG ${LS_PG:-?}/20, ${LS_MIS:-?} lệch ledger"
else
  mark FAIL "load_smoke" "p95 ${LS_P95:-?} ms, ${LS_ABN:-?} lỗi, ${LS_PG:-?} kết nối PG, ${LS_MIS:-?} lệch ledger (rc $LS_RC) ${LS_KILL}"
fi

# T10: bug class "danh sách bug không đếm được / trạng thái nằm rải rác" — work/tools/bugs.md là nguồn
# trạng thái DUY NHẤT; mỗi bug 1 dòng, bảng đếm khớp số dòng, mỗi dòng `open` phải có phép kiểm
# (run/skip) trong t10_verify.js, mỗi `fixed <hash>` phải là commit thật, playtest_log/CLAUDE.md trỏ về.
log "---- bugs_ledger ----"
BL_OUT="$(node bugs_audit.js 2>&1)"; BL_RC=$?
log "$BL_OUT"
if [ "$BL_RC" = "0" ]; then
  mark PASS "bugs_ledger" "$(echo "$BL_OUT" | grep -oE '[0-9]+ bug' | head -1) nhất quán, mọi open có phép kiểm, mọi fixed có commit"
else
  mark FAIL "bugs_ledger" "$(echo "$BL_OUT" | grep -c '^FAIL') mục lệch trong work/tools/bugs.md — xem log"
fi

fi # want head (5b–6)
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
