// T11a — Tranh Bá: "Bắt đầu lại" có lượt/ngày + độ khó mở dần (#71) và nút Càn quét (#72).
//
// Người chơi thấy: bấm "Bắt đầu lại" bao nhiêu lần cũng được (không bao giờ hết lượt), và nút
// "Càn quét" không bao giờ hiện dù đã thông quan độ khó 3; bấm được thì màn càn quét văng lỗi.
// Luật (work/docs/game_spec/tranh_ba.md mục 4 + client):
//  · "Bắt đầu lại" = 1 lượt/ngày (client hard-code `totalCount = 1` — ExpeditionMain.js:156-163), MIỄN
//    PHÍ nhưng đếm số lần; client đọc số lần đã dùng qua `DailyGet ["NINJA_FIGHT_RESET_COUNT"]` rồi
//    tính `_remainCount = 1 - value` (:149-163);
//  · độ khó mở dần khi bắt đầu lại: Bình thường cần qua Dễ, Tra tấn cần qua Dễ + Bình thường
//    (ExpeditionAgainView.js:71-84);
//  · `hasPass3 = 1` khi ĐÃ QUA độ khó 3 (ExpeditionMain.js:335 mở nút Càn quét);
//  · `SweepNinja` cần 5 Thẻ Càn Quét 40010 hoặc 50 kim cương (global_var SWEEP_NINJA_COST_*,
//    ExpeditionMain.js:722-750) và trả `allItems`/`gold`/`exp` (MopupView.js:39-44, :75-79).
// Chạy: MOCK_PORT=8941 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j41,public" node work/tools/tests/t11_ninja.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
handlers.DailyInfo([]);                 // nạp mốc ngày (side_effects.resetIfDue)
delete S.misc.ninja;
S.misc.dayCounts = {};

// ---- #71: 1 lượt "Bắt đầu lại" mỗi ngày ----
let r = handlers.ResetNinjaFight([1]);
check(!(r && r.error), "#71 bắt đầu lại lần 1 (độ khó Dễ): " + JSON.stringify((r && r.error) || "ok"));
check(Number(handlers.DailyGet(["NINJA_FIGHT_RESET_COUNT"]).value) === 1,
  "#71 DailyGet NINJA_FIGHT_RESET_COUNT = 1 (client tính _remainCount = 1 - value = 0)");
r = handlers.ResetNinjaFight([1]);
check(!!(r && r.error) && Number(r.error.code) === 45012,
  "#71 bắt đầu lại lần 2 trong ngày bị chặn: " + JSON.stringify((r && r.error) || r).slice(0, 90));

// ---- #71: độ khó phải mở dần ----
S.misc.dayCounts = {};
S.misc.ninja = { difficult: 1, cleared: {}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] };
r = handlers.ResetNinjaFight([2]);
check(!!(r && r.error), "#71 chọn độ khó Bình thường khi CHƯA qua Dễ bị từ chối: " + JSON.stringify((r && r.error) || r).slice(0, 90));
r = handlers.ResetNinjaFight([3]);
check(!!(r && r.error), "#71 chọn độ khó Tra tấn khi chưa qua Dễ/Bình thường bị từ chối");
S.misc.ninja.cleared = { 1: 1 };
r = handlers.ResetNinjaFight([2]);
check(!(r && r.error) && Number(r.ninjaFight.difficult) === 2,
  "#71 đã qua Dễ thì bắt đầu lại ở Bình thường được (difficult = " + ((r && r.ninjaFight) || {}).difficult + ")");
S.misc.dayCounts = {};
S.misc.ninja.cleared = { 1: 1 };
r = handlers.ResetNinjaFight([3]);
check(!!(r && r.error), "#71 qua Dễ nhưng chưa qua Bình thường thì Tra tấn vẫn bị từ chối");

// ---- #71: reset xoá tiến độ lượt (waves về đợt 1, giữ cleared) ----
S.misc.dayCounts = {};
S.misc.ninja = { difficult: 1, cleared: { 1: 1 }, waves: [{ wave: 1, is_win: 1, has_pick: 1, npc_info: "" }, { wave: 2, is_win: 1, has_pick: 1, npc_info: "" }] };
r = handlers.ResetNinjaFight([1]);
check(!(r && r.error) && Number(r.ninjaFight.current_wave) === 1 && (r.fightWaves || []).length === 1,
  "#71 bắt đầu lại xoá tiến độ đợt, giữ độ khó đã thông quan");
check(Number(r.hasPass3) === 0, "#72 hasPass3 = 0 khi chưa qua độ khó 3");

// ---- #72: hasPass3 mở nút Càn quét ----
S.misc.ninja = { difficult: 3, cleared: { 1: 1, 2: 1, 3: 1 }, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] };
check(Number(handlers.NinjaFightInfo([]).hasPass3) === 1, "#72 hasPass3 = 1 khi đã thông quan độ khó 3 (client mở nút Càn quét)");

// ---- #72: SweepNinja có handler, trả allItems/gold/exp, trừ đúng phí ----
S.items[40010] = 20;
const before = Number(S.items[40010]);
const swept = handlers.SweepNinja([]);
check(!(swept && swept.error), "#72 SweepNinja có handler: " + JSON.stringify((swept && swept.error) || "ok").slice(0, 90));
check(Array.isArray(swept.allItems) && swept.allItems.length === 15,
  "#72 SweepNinja trả allItems theo từng đợt chưa thắng (" + ((swept || {}).allItems || []).length + " đợt) — MopupView.js:75-79 đọc data.allItems");
check(before - Number(S.items[40010]) === 5,
  "#72 càn quét trừ 5 Thẻ Càn Quét 40010 (SWEEP_NINJA_COST_ITEM_NUM): " + before + "→" + S.items[40010]);
check(Number(handlers.NinjaFightInfo([]).hasPass3) === 1 && S.misc.ninja.cleared[3] === 1,
  "#72 càn quét đánh dấu thông quan độ khó đang chơi");
const swept2 = handlers.SweepNinja([]);
check(!!(swept2 && swept2.error), "#72 càn quét khi đã thắng hết đợt bị chặn (client cũng chặn — ExpeditionMain.js:724-727)");

// ---- #71: sang ngày mới thì có lại lượt ----
SIDE.resetIfDue(S.getState(), Math.floor(Date.now() / 1000) + 86400);
check(Number(handlers.DailyGet(["NINJA_FIGHT_RESET_COUNT"]).value) === 0,
  "#71 sang ngày mới: NINJA_FIGHT_RESET_COUNT về 0");

console.log(fails ? "T11a ninja: " + fails + " FAIL" : "T11a ninja: PASS (0 FAIL)");
process.exit(fails ? 1 : 0);
