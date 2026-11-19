// T306 (người dùng 19/11) — "Bắt đầu lại" Tranh Bá: MỌI người 1 lượt/ngày (đúng client gốc chạy thật:
// ExpeditionMain.js gốc :152-161 `var totalCount = 1;`, chia lượt theo VIP bị comment). Chỉ NGÀY lên
// VIP10 (từ < 10) được thêm `ninja_hard.vip10_extra` lượt; 05:00 hôm sau hết, các ngày sau về 1.
// Trước T306: VIP ≥ 10 được 2 lượt MỖI ngày (lỗi người dùng báo: reset 1 lần, đánh xong vẫn reset thêm).
// Chạy: node work/tools/tests/t306_tb_vip_reset.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const H = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
H.DailyInfo([]);
const fresh = () => { S.misc.ninja = { difficult: 1, cleared: {}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] }; };
const total = () => Number(H.NinjaFightInfo([]).ninjaFight.resetTotal);
const resets = () => { let n = 0; for (let i = 0; i < 5; i++) { fresh(); const r = H.ResetNinjaFight([1]); if (r && r.error) break; n++; } return n; };
const newDay = () => SIDE.resetDayCounters(S.getState());

// 1) VIP 12 từ trước (hồ sơ cũ, chưa có misc.ninjaVip) ⇒ 1 lượt/ngày
S.attr.vip_lv = 12; delete S.misc.ninjaVip; S.misc.dayCounts = {};
check(total() === 1, "[VIP12 cũ] resetTotal = 1 (" + total() + ")");
check(resets() === 1, "[VIP12 cũ] chỉ Bắt đầu lại được 1 lần, lần 2 bị chặn");
newDay();
check(resets() === 1, "[VIP12 cũ] ngày sau vẫn đúng 1 lần");

// 2) VIP 9 → lên VIP10 trong ngày (đường state.addVipExp như nạp) ⇒ ngày đó 2 lượt
S.attr.vip_lv = 9; S.attr.vip_exp = 0; delete S.misc.ninjaVip; newDay();
check(total() === 1, "[VIP9] resetTotal = 1");
check(resets() === 1, "[VIP9] dùng hết 1 lượt trong ngày");
S.addVipExp(10000000);
check(Number(S.attr.vip_lv) >= 10, "[lên VIP] addVipExp đưa lên VIP " + S.attr.vip_lv);
check(total() === 1 + TUNE.get("ninja_hard.vip10_extra"), "[ngày lên VIP10] resetTotal = 1 + vip10_extra (" + total() + ")");
fresh(); let r = H.ResetNinjaFight([1]);
check(!(r && r.error), "[ngày lên VIP10] đã dùng 1 lượt vẫn Bắt đầu lại thêm được 1 lần");
fresh(); r = H.ResetNinjaFight([1]);
check(!!(r && r.error), "[ngày lên VIP10] lần tiếp theo bị chặn");
newDay();
check(total() === 1 && resets() === 1, "[hôm sau lên VIP10] về 1 lượt/ngày");

// 3) Lên VIP10 khi offline (admin cấp thẳng DB) ⇒ phát hiện lười khi mở Tranh Bá cùng ngày
S.attr.vip_lv = 9; delete S.misc.ninjaVip; newDay(); total();
S.attr.vip_lv = 10;
check(total() === 2, "[offline lên VIP10] mở Tranh Bá ⇒ resetTotal 2 (" + total() + "), không cộng lặp khi mở lại");
newDay();
check(total() === 1, "[offline] hôm sau về 1");

// 4) VIP10 → VIP11 không thưởng thêm; vip10_extra = 0 ⇒ ngày lên VIP10 cũng 1
S.addVipExp(10000000); check(total() === 1, "[VIP10→cao hơn] không thêm lượt");
const g = TUNE.get; TUNE.get = (k) => (k === "ninja_hard.vip10_extra" ? 0 : g(k));
S.attr.vip_lv = 9; delete S.misc.ninjaVip; newDay(); total(); S.attr.vip_lv = 10;
check(total() === 1, "[vip10_extra = 0] ngày lên VIP10 vẫn 1 lượt");
TUNE.get = g;
console.log(fails ? fails + " FAIL" : "ALL PASS");
process.exit(fails ? 1 : 0);
