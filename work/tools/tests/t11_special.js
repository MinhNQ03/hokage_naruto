// T11a — Ải Săn Bắt / Thí Luyện: lượt/ngày + thời gian hồi 600 s (#64).
//
// Người chơi thấy: đánh Săn Bắt/Thí Luyện bao nhiêu lần cũng được và "Thời gian chờ" không bao giờ
// đếm ngược. Nguyên nhân: DailyInfo thiếu `CHAPTER_DIFFICULT_5500..5504` (lượt đã dùng) và
// `SPECIAL_CHAPTER_TIME_5500..5504` (mốc đánh trước) nên client luôn tính 0 lượt đã dùng / hồi = now.
// Luật (work/docs/game_spec/san_bat_thi_luyen.md A3.4 + client TrainChooseView.js):
//  · lượt/ngày = chapter.per_day_count × (multi+1); multi = 0 (g2.js:44); VIP ≥ 4 cộng 1 cho ải
//    difficult 5 (Săn Bắt) — TrainChooseView.js:96;
//  · hồi `chapter.cd_time` = 600 s, VIP ≥ 11 không bị tính (TrainChooseView.js:180, :220-223);
//  · càn quét ải đặc biệt cũng tiêu 1 lượt/ngày.
// Chạy: MOCK_PORT=8941 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j41,public" node work/tools/tests/t11_special.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const SPECIAL = require(path.join(__dirname, "../../server/special_fight"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
S.attr.sp = 999;
// Ải Săn Bắt/Thí Luyện có chapter.lv_limit = 14 (TrainChooseItem.js:54-62, T11b #90): tài khoản Lv.1
// không vào được, nên dựng cấp đội như một người chơi đã lên cấp (không đổi luật nào đang kiểm).
S.attr.team_lv = 14;
const NOW = () => Math.floor(Date.now() / 1000);
const chapterById = {};
for (const c of CONF.chapter) chapterById[c.id] = c;
const daily = () => handlers.DailyInfo([]).dailyCount || {};
const heroes = String(Object.keys(S.heroes).slice(0, 1).join(","));

handlers.DailyInfo([]);          // nạp mốc ngày trước (side_effects.resetIfDue)
S.misc.specialFight = {};

// ---- #64: DailyInfo có đủ 2 khoá cho cả 5 khu ----
const d0 = daily();
const missing = [];
for (const f of SPECIAL.FAMILIES) for (const k of ["CHAPTER_DIFFICULT_", "SPECIAL_CHAPTER_TIME_"]) {
  if (d0[k + f] === undefined) missing.push(k + f);
}
check(missing.length === 0, "#64 DailyInfo có đủ CHAPTER_DIFFICULT_/SPECIAL_CHAPTER_TIME_ cho 5 khu (thiếu: " + (missing.join(",") || "không") + ")");

// ---- #64: một lượt + mốc hồi thật sự chạy ----
const bf = handlers.BeforeSpecialFight([55041, 5, heroes]);
check(!!bf.sign, "#64 vào ải Săn Bắt 55041 lần đầu được cấp sign");
const af = handlers.AfterFight([bf.sign, 1, 3]);
check(!(af && af.error), "#64 AfterFight nhận trận 55041: " + JSON.stringify((af && af.error) || "ok"));
const d1 = daily();
check(Number(d1.CHAPTER_DIFFICULT_5504) === 1,
  "#64 DailyInfo.CHAPTER_DIFFICULT_5504 = " + d1.CHAPTER_DIFFICULT_5504 + " sau 1 lượt (trước luôn 0)");
const at = Number(d1.SPECIAL_CHAPTER_TIME_5504) || 0;
check(at > 0 && Math.abs(NOW() - at) <= 2,
  "#64 SPECIAL_CHAPTER_TIME_5504 = mốc vừa đánh (" + at + "), client đếm ngược 600 s từ đây");
const again = handlers.BeforeSpecialFight([55041, 5, heroes]);
check(!!(again && again.error) && Number(again.error.code) === 17002,
  "#64 đánh lại ngay bị chặn vì còn thời gian hồi: " + JSON.stringify((again && again.error) || again).slice(0, 90));

// ---- #64: lượt/ngày = per_day_count (+1 cho Săn Bắt khi VIP ≥ 4) ----
const ch = chapterById[55041];
const want = Number(ch.per_day_count) + (Number(ch.difficult) === 5 && Number(S.attr.vip_lv) >= 4 ? 1 : 0);
check(SPECIAL.perDay(ch) === want, "#64 lượt/ngày của 55041 = " + want + " (per_day_count " + ch.per_day_count + ", VIP " + S.attr.vip_lv + ")");
// Tua mốc hồi về quá khứ để đếm lượt (không chờ 600 s thật).
let used = Number(d1.CHAPTER_DIFFICULT_5504) || 0;
let lastErr = null;
while (used < want) {
  SPECIAL.stateOf(5504).at = NOW() - Number(ch.cd_time) - 1;
  const b = handlers.BeforeSpecialFight([55041, 5, heroes]);
  if (!b.sign) { lastErr = b.error; break; }
  handlers.AfterFight([b.sign, 1, 3]);
  used += 1;
}
check(used === want, "#64 đánh được đúng " + used + "/" + want + " lượt trong ngày");
SPECIAL.stateOf(5504).at = NOW() - Number(ch.cd_time) - 1;
const over = handlers.BeforeSpecialFight([55041, 5, heroes]);
check(!!(over && over.error) && Number(over.error.code) === 17000,
  "#64 hết lượt thì bị chặn: " + JSON.stringify((over && over.error) || over).slice(0, 90));

// ---- #64: khu Thí Luyện (difficult 4) cũng có lượt riêng, và ải thường thì không bị chặn ----
S.misc.specialFight = {};
const trial = handlers.BeforeSpecialFight([55001, 4, heroes]);
check(!!trial.sign, "#64 Thí Luyện 55001 vào được");
handlers.AfterFight([trial.sign, 1, 3]);
const td = daily();
check(Number(td.CHAPTER_DIFFICULT_5500) === 1 && Number(td.CHAPTER_DIFFICULT_5504) === 0,
  "#64 bộ đếm tách theo KHU (5500 = " + td.CHAPTER_DIFFICULT_5500 + ", 5504 = " + td.CHAPTER_DIFFICULT_5504 + ")");
let ordinary = 0;
for (let i = 0; i < 3; i++) {
  const b = handlers.BeforeFight([50011, 1, heroes]);
  if (b.sign) ordinary += 1;
}
check(ordinary === 3, "#64 ải cốt truyện (50011) không bị giới hạn lượt/ngày (" + ordinary + "/3)");

// ---- #64: càn quét ải đặc biệt cũng tiêu lượt ----
S.misc.specialFight = {};
handlers.DailyInfo([]);
const sw = handlers.SweepSpecial([55041, 5, 1]);
check(!(sw && sw.error), "#64 SweepSpecial 55041 chạy được: " + JSON.stringify((sw && sw.error) || "ok").slice(0, 60));
check(Number(SPECIAL.stateOf(5504).count) === 1, "#64 càn quét cũng tính 1 lượt/ngày (" + SPECIAL.stateOf(5504).count + ")");

// ---- #64: reset mỗi ngày ----
SIDE.resetIfDue(S.getState(), Math.floor(Date.now() / 1000) + 86400);
check(Number(SPECIAL.stateOf(5504).count) === 0 && Number(SPECIAL.stateOf(5504).at) === 0,
  "#64 sang ngày mới: lượt + mốc hồi reset (" + JSON.stringify(SPECIAL.stateOf(5504)) + ")");

console.log(fails ? "T11a special: " + fails + " FAIL" : "T11a special: PASS (0 FAIL)");
process.exit(fails ? 1 : 0);
