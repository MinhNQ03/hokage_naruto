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
// Ải Săn Bắt (difficult 5): khu 5504 chỉ mở Thứ Ba/T5/T7/CN ("2/4/6/7"), khu 5503 mở T2/T4/T6/CN — nên
// cứng id 55041 thì hôm khác test ĐỎ trong khi server ĐÚNG (`gate` kiểm `open_weekday` của config,
// z_seed_fight.js; client TrainChooseView.js:225-227). Chọn khu Săn Bắt MỞ HÔM NAY có lv_limit thấp
// nhất — cùng luật (per_day_count 2, cd_time 600), không nới phép kiểm nào.
const todayW = SIDE.weekday();
const openOn = (ch) => {
  const days = String(ch.open_weekday || "").split("/").map(Number).filter((d) => d > 0);
  return !days.length || days.indexOf(todayW) >= 0;
};
const huntRow = CONF.chapter
  .filter((c) => Number(c.difficult) === 5 && SPECIAL.familyOf(c.id) && openOn(c))
  .sort((a, b) => Number(a.lv_limit) - Number(b.lv_limit))[0];
const hunt = huntRow.id;
const huntFam = SPECIAL.familyOf(hunt);
// Tài khoản mới chỉ có Rock Lee (INIT_HEROS=10070) + Lv.1: ải Săn Bắt/Thí Luyện có chapter.lv_limit
// nhỏ nhất 14 và cần đội hình. Như t11_fight_rules, fixture của test dựng đúng điều kiện mà
// người chơi thật đạt được (mở 2 rương hướng dẫn để có 3 ninja, đội đã lên cấp 14) — không nới luật.
handlers.BuyBox([1, 1]);
handlers.BuyBox([2, 1]);
S.attr.team_lv = 14;
const heroes = String(Object.keys(S.heroes).map(Number).join(","));
check(Object.keys(S.heroes).length >= 3 && Number(S.attr.team_lv) >= Number(chapterById[hunt].lv_limit),
  "#64 setup như người chơi thật: " + Object.keys(S.heroes).length + " ninja, cấp đội " + S.attr.team_lv +
  " ≥ lv_limit " + chapterById[hunt].lv_limit + " của " + hunt);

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
const bf = handlers.BeforeSpecialFight([hunt, 5, heroes]);
check(!!bf.sign, "#64 vào ải Săn Bắt " + hunt + " (khu " + huntFam + ", mở hôm nay) lần đầu được cấp sign");
// Ải Săn Bắt/Thí Luyện kết thúc bằng AfterSpecialFight (client: FightScene → AfterSpecialFight);
// AfterFight chỉ nhận phiên của ải thường (z_seed_fight.js beforeChapter("special")).
const af = handlers.AfterSpecialFight([bf.sign, 1, 3]);
check(!(af && af.error), "#64 AfterSpecialFight nhận trận " + hunt + ": " + JSON.stringify((af && af.error) || "ok"));
const d1 = daily();
check(Number(d1["CHAPTER_DIFFICULT_" + huntFam]) === 1,
  "#64 DailyInfo.CHAPTER_DIFFICULT_" + huntFam + " = " + d1["CHAPTER_DIFFICULT_" + huntFam] + " sau 1 lượt (trước luôn 0)");
const at = Number(d1["SPECIAL_CHAPTER_TIME_" + huntFam]) || 0;
check(at > 0 && Math.abs(NOW() - at) <= 2,
  "#64 SPECIAL_CHAPTER_TIME_" + huntFam + " = mốc vừa đánh (" + at + "), client đếm ngược 600 s từ đây");
const again = handlers.BeforeSpecialFight([hunt, 5, heroes]);
check(!!(again && again.error) && Number(again.error.code) === 17002,
  "#64 đánh lại ngay bị chặn vì còn thời gian hồi: " + JSON.stringify((again && again.error) || again).slice(0, 90));

// ---- #64: lượt/ngày = per_day_count (+1 cho Săn Bắt khi VIP ≥ 4) ----
const ch = chapterById[hunt];
const want = Number(ch.per_day_count) + (Number(ch.difficult) === 5 && Number(S.attr.vip_lv) >= 4 ? 1 : 0);
check(SPECIAL.perDay(ch) === want, "#64 lượt/ngày của " + hunt + " = " + want + " (per_day_count " + ch.per_day_count + ", VIP " + S.attr.vip_lv + ")");
// Tua mốc hồi về quá khứ để đếm lượt (không chờ 600 s thật).
let used = Number(d1["CHAPTER_DIFFICULT_" + huntFam]) || 0;
let lastErr = null;
while (used < want) {
  SPECIAL.stateOf(huntFam).at = NOW() - Number(ch.cd_time) - 1;
  const b = handlers.BeforeSpecialFight([hunt, 5, heroes]);
  if (!b.sign) { lastErr = b.error; break; }
  handlers.AfterSpecialFight([b.sign, 1, 3]);
  used += 1;
}
check(used === want, "#64 đánh được đúng " + used + "/" + want + " lượt trong ngày");
SPECIAL.stateOf(huntFam).at = NOW() - Number(ch.cd_time) - 1;
const over = handlers.BeforeSpecialFight([hunt, 5, heroes]);
check(!!(over && over.error) && Number(over.error.code) === 17000,
  "#64 hết lượt thì bị chặn: " + JSON.stringify((over && over.error) || over).slice(0, 90));

// ---- #64: khu Thí Luyện (difficult 4) cũng có lượt riêng, và ải thường thì không bị chặn ----
// gate() kiểm `open_weekday` cho MỌI ải (B): không giả định một ải cụ thể, chọn ải Thí Luyện MỞ HÔM NAY
// có lv_limit thấp nhất rồi nâng đội lên đúng mức đó (như t11_fight_rules — fixture, không nới luật).
S.misc.specialFight = {};
const trialRow = CONF.chapter
  .filter((c) => Number(c.difficult) === 4 && SPECIAL.familyOf(c.id) && openOn(c))
  .sort((a, b) => Number(a.lv_limit) - Number(b.lv_limit))[0];
S.attr.team_lv = Math.max(Number(S.attr.team_lv) || 0, Number(trialRow.lv_limit));
const trialFam = SPECIAL.familyOf(trialRow.id);
const trial = handlers.BeforeSpecialFight([trialRow.id, 4, heroes]);
check(!!trial.sign, "#64 Thí Luyện " + trialRow.id + " (khu " + trialFam + ", mở hôm nay, lv_limit " +
  trialRow.lv_limit + ", đội Lv." + S.attr.team_lv + ") vào được" + (trial.error ? ": " + JSON.stringify(trial.error) : ""));
handlers.AfterSpecialFight([trial.sign, 1, 3]);
const td = daily();
const trialKey = "CHAPTER_DIFFICULT_" + trialFam;
check(Number(td[trialKey]) === 1 && Number(td["CHAPTER_DIFFICULT_" + huntFam]) === 0,
  "#64 bộ đếm tách theo KHU (" + trialKey + " = " + td[trialKey] + ", " + huntFam + " = " + td["CHAPTER_DIFFICULT_" + huntFam] + ")");
let ordinary = 0;
for (let i = 0; i < 3; i++) {
  const b = handlers.BeforeFight([50011, 1, heroes]);
  if (b.sign) ordinary += 1;
}
check(ordinary === 3, "#64 ải cốt truyện (50011) không bị giới hạn lượt/ngày (" + ordinary + "/3)");

// ---- #64: càn quét ải đặc biệt cũng tiêu lượt ----
S.misc.specialFight = {};
handlers.DailyInfo([]);
const sw = handlers.SweepSpecial([hunt, 5, 1]);
check(!(sw && sw.error), "#64 SweepSpecial " + hunt + " chạy được: " + JSON.stringify((sw && sw.error) || "ok").slice(0, 60));
check(Number(SPECIAL.stateOf(huntFam).count) === 1, "#64 càn quét cũng tính 1 lượt/ngày (" + SPECIAL.stateOf(huntFam).count + ")");

// ---- #64: reset mỗi ngày ----
SIDE.resetIfDue(S.getState(), Math.floor(Date.now() / 1000) + 86400);
check(Number(SPECIAL.stateOf(huntFam).count) === 0 && Number(SPECIAL.stateOf(huntFam).at) === 0,
  "#64 sang ngày mới: lượt + mốc hồi reset (" + JSON.stringify(SPECIAL.stateOf(huntFam)) + ")");

console.log(fails ? "T11a special: " + fails + " FAIL" : "T11a special: PASS (0 FAIL)");
process.exit(fails ? 1 : 0);
