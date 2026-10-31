// T4a — bug class "con số thể lực không hồi" (#40, mục 7 của task).
//
// Người chơi thấy: dùng hết thể lực rồi chờ, đồng hồ hồi cứ quay lại từ đầu và thể lực không tăng.
// Nguyên nhân: `SpInfo` trả `spTime: NOW()` mỗi lần gọi (z_seed_shop.js:43 cũ) — client lấy `spTime` làm
// mốc chu kỳ (MainScene.js:1480,1520) nên mỗi lần hỏi lại là đồng hồ reset; server cũng không cộng điểm.
// Kỳ vọng: oracle.staminaAt(sp, spTime, now, teamLv) — INTERVAL_SP giây/PER_SP_ADD điểm, trần
// level[team_lv].init_sp (docs/game_spec/team_level.md mục 3).
const path = require("path");
const ORACLE = require("../spec/oracle");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const S = require(path.join(__dirname, "../../server/state"));
global.__player = S.attr;
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();

const INTERVAL = Number(S.GV.INTERVAL_SP);
const PER = Number(S.GV.PER_SP_ADD) || 1;
const cap = ORACLE.staminaCap(1);
const now = () => Math.floor(Date.now() / 1000);

check(INTERVAL > 0, "INTERVAL_SP = " + INTERVAL + " giây (global_var)");
check(cap > 0, "trần thể lực cấp đội 1 = " + cap + " (level[1].init_sp)");

// ---- 1. đúng công thức oracle sau N chu kỳ
{
  S.attr.team_lv = 1;
  S.attr.sp = cap - 20;
  const start = now() - INTERVAL * 3 - 1;
  S.misc.spTime = start;
  const r = handlers.SpInfo([]);
  const want = ORACLE.staminaAt(cap - 20, start, now(), 1);
  check(Number(r.sp) === want, "sau 3 chu kỳ: thể lực " + r.sp + " (oracle " + want + ")");
  check(Number(r.sp) > cap - 20, "thể lực TĂNG sau khi chờ (trước " + (cap - 20) + ")");
  check(Number(r.spTime) === start + INTERVAL * 3, "spTime tiến đúng 3 chu kỳ (client đếm ngược tiếp từ đây)");
  const r2 = handlers.SpInfo([]);
  check(Number(r2.spTime) === Number(r.spTime) && Number(r2.sp) === Number(r.sp), "gọi lại ngay: không reset đồng hồ, không cộng thêm");
}

// ---- 2. không vượt trần; đầy thì đồng hồ về hiện tại
{
  S.attr.team_lv = 1;
  S.attr.sp = cap - 1;
  S.misc.spTime = now() - INTERVAL * 100;
  const r = handlers.SpInfo([]);
  check(Number(r.sp) === cap, "hồi không vượt trần (sp = " + r.sp + " / " + cap + ")");
  check(Math.abs(Number(r.spTime) - now()) <= 2, "đầy thể lực: spTime ≈ now để client hiện 'đã đầy'");
}

// ---- 3. tài khoản mới: SpInfo trả đúng thể lực khởi đầu, spTime trong quá khứ gần
{
  const st = S.makeState();
  const prev = S.getState();
  S.setState(st);
  global.__player = st.attr;
  const r = handlers.SpInfo([]);
  check(Number(r.sp) === cap, "tài khoản mới: thể lực " + r.sp + " = " + cap + " (level[1].init_sp)");
  check(Number(r.spTime) > 0 && Number(r.spTime) <= now(), "spTime là mốc thời gian thật, không phải 0/now mỗi lần");
  S.setState(prev);
  global.__player = prev.attr;
}

console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
process.exit(fails ? 1 : 0);
