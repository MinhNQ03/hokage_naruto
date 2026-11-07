// T11a — Cứ Điểm: chiếm mỏ theo luật client (#57) + bộ đếm lượt trong ngày (#61 phần DUG_COUNT).
//
// Người chơi thấy: chiếm mỏ bao nhiêu cũng được, mỏ "chín" sau 5 phút thay vì 4 giờ, ninja đang thủ
// mỏ vẫn được đem đi chỗ khác, và màn luôn hiện "chiếm 0/8".
// Luật (work/docs/game_spec/kho_bau.md mục 3-5, tất cả là hằng số client vì chế độ không có config):
//  · khai thác 4 giờ — `TREASURE_FULL_HORE` (MineralView.js:44, :478; LANSTR.MineralExplain_2);
//  · giữ cùng lúc `2 + floor(vip/6)` mỏ, `6 + floor(vip/3)` lượt chiếm/ngày (MineralView.js:41-42);
//  · một ninja chỉ trấn giữ một mỏ — GetAllHeroStatus trả `status` = 2 (Hero.MINING_STATUS,
//    Hero.js:1099) và client chặn chọn lại (MineralTeamItem.js:82-105);
//  · loại cứ điểm 1/2/3 = Làng/Cảng/Rừng (PlunderVo.js:86-88);
//  · DailyInfo.DUG_COUNT = số lượt chiếm đã dùng hôm nay (MineralView.js:71-77).
// Chạy: MOCK_PORT=8941 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j41,public" node work/tools/tests/t11_mineral.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const MINERAL = require(path.join(__dirname, "../../server/mineral_state"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const NOW = () => Math.floor(Date.now() / 1000);
// Nạp bộ đếm ngày trước (side_effects.resetIfDue chạy ở lần DailyInfo đầu tiên của ngày và nếu chưa
// có mốc ngày thì nó reset các bộ đếm "hôm nay" — trong game mock gọi nó sau MỖI lệnh).
handlers.DailyInfo([]);
// Tài khoản mới chỉ có Rock Lee (global_var.INIT_HEROS=10070). Người chơi thật mở 2 rương hướng dẫn
// miễn phí để có thêm Tenten (box 50013) và Naruto (box 50023) — đủ 3 ninja cho hạn mức 3 mỏ.
handlers.BuyBox([1, 1]);
handlers.BuyBox([2, 1]);
const heroIds = Object.keys(S.heroes).map(Number).filter((id) => S.heroes[id]);
const mineList = () => (S.misc.treasures = S.misc.treasures || []);
const clearMines = () => { S.misc.treasures = []; };
const vip = Number(S.attr.vip_lv) || 0;
check(heroIds.length >= 3, "#57 mở 2 rương hướng dẫn có 3 ninja (" + heroIds.join(",") + ") để dựng đủ 3 mỏ");

// ---- #57: thời gian khai thác 4 giờ ----
clearMines();
S.misc.minerals = { dug: 0, plunder: 0 };
const d1 = handlers.DugTreasure([1, String(heroIds[0])]);
const t1 = (d1 && d1.treasure) || {};
const dur = Number(t1.plunder_time) - Number(t1.create_time);
check(dur === 4 * 3600,
  "#57 chiếm mỏ: khai thác " + dur + " s = TREASURE_FULL_HORE 4 giờ (trước: 300 s)");
check(Number(t1.player_lv) === Number(S.attr.team_lv) && String(t1.player_id) === String(S.currentPlayerId()),
  "#57 mỏ của chính mình: player_id/cấp thật (" + t1.player_id + "/Lv" + t1.player_lv + ")");

// ---- #57: một ninja chỉ đứng một mỏ ----
const again = handlers.DugTreasure([2, String(heroIds[0])]);
check(!!(again && again.error), "#57 chiếm mỏ thứ 2 bằng ninja đang thủ mỏ 1 bị từ chối: " + JSON.stringify((again && again.error) || again).slice(0, 80));
const statuses = handlers.GetAllHeroStatus([]).heros || [];
const st1 = (statuses.find((h) => Number(h.hero_id) === heroIds[0]) || {}).status;
check(Number(st1) === 2, "#57 GetAllHeroStatus báo ninja đang thủ mỏ là status 2 = MINING_STATUS (Hero.js:1099): " + st1);
check(statuses.filter((h) => Number(h.status) === 2).length === 1,
  "#57 chỉ ninja đang thủ mỏ mới bận (" + statuses.filter((h) => Number(h.status) === 2).map((h) => h.hero_id).join(",") + ")");

// ---- #57: hạn mức mỏ giữ cùng lúc = 2 + floor(vip/6) ----
const holdCap = MINERAL.holdCap();
check(holdCap === 2 + Math.floor(vip / 6), "#57 hạn mức mỏ cùng lúc = 2 + floor(vip/6) = " + holdCap + " (vip " + vip + ")");
for (let i = mineList().length; i < holdCap; i++) {
  const r = handlers.DugTreasure([1, String(heroIds[i] || heroIds[0])]);
  if (r && r.error) console.log("INFO  dựng mỏ thứ " + (i + 1) + ": " + JSON.stringify(r.error).slice(0, 90));
}
check(mineList().length === holdCap, "#57 dựng được đúng " + holdCap + " mỏ (" + mineList().length + ")");
const over = handlers.DugTreasure([1, String(heroIds[0])]);
check(!!(over && over.error) && /đủ/.test(String(over.error.msg)),
  "#57 mỏ thứ " + (holdCap + 1) + " bị từ chối vì đã đủ hạn mức: " + JSON.stringify((over && over.error) || over).slice(0, 80));

// ---- #57: lượt chiếm trong ngày = 6 + floor(vip/3) ----
clearMines();
S.misc.minerals = { dug: 0, plunder: 0 };
const digCap = MINERAL.digCap();
check(digCap === 6 + Math.floor(vip / 3), "#57 lượt chiếm/ngày = 6 + floor(vip/3) = " + digCap);
let okDigs = 0, lastErr = null;
for (let i = 0; i < digCap + 1; i++) {
  clearMines();                                   // thu hoạch ngay để không vướng hạn mức mỏ
  const r = handlers.DugTreasure([1, String(heroIds[0])]);
  if (r && r.error) lastErr = r.error; else okDigs++;
}
check(okDigs === digCap && !!(lastErr && lastErr.code === 45012),
  "#57 chiếm được " + okDigs + "/" + digCap + " lượt rồi bị chặn (mã " + (lastErr && lastErr.code) + "): " + (lastErr && lastErr.msg));

// ---- #57: loại cứ điểm + bộ đếm DUG_COUNT ----
clearMines();
S.misc.minerals = { dug: 0, plunder: 0 };
const badType = handlers.DugTreasure([9, String(heroIds[0])]);
check(!!(badType && badType.error), "#57 loại cứ điểm 9 (ngoài 1/2/3) bị từ chối: " + JSON.stringify((badType && badType.error) || badType).slice(0, 70));
const okType = handlers.DugTreasure([3, String(heroIds[0])]);
check(!(okType && okType.error) && Number(okType.treasure.types) === 3, "#57 loại 3 (Rừng) vẫn chiếm được");
const daily = handlers.DailyInfo([]).dailyCount || {};
check(Number(daily.DUG_COUNT) === 1, "#61 DailyInfo.DUG_COUNT = " + daily.DUG_COUNT + " sau 1 lượt chiếm");
const got = handlers.DailyGet(["DUG_COUNT"]).value;
check(Number(got) === 1, "#61 DailyGet DUG_COUNT = " + got);
check(Number(daily.PLUNDER_COUNT) === 0, "#61 DailyInfo.PLUNDER_COUNT có mặt (" + daily.PLUNDER_COUNT + ")");

// ---- #58: thu hoạch theo công thức client (loại/cấp/thời gian), không phải 50.000 cố định ----
clearMines();
S.misc.minerals = { dug: 0, plunder: 0 };
S.misc.treasures = [{
  id: 799999, player_id: S.currentPlayerId(), player_name: "", player_lv: S.attr.team_lv, player_icon: 10010,
  fight_value: 0, types: 1, status: 1, has_pick: 0, create_time: NOW() - 4 * 3600, plunder_time: NOW() - 1,
  hero_ids: String(heroIds[0]), heros: "[]",
}];
const sec1 = Number(S.misc.treasures[0].plunder_time) - Number(S.misc.treasures[0].create_time);
const want1 = MINERAL.yieldOf(1, S.attr.team_lv, sec1, false);
const goldBefore = Number(S.attr.gold) || 0;
const cardsBefore = Number(S.items[10210] || 0);
const ticketBefore = Number(S.items[40010] || 0);
const rc = handlers.ReviceTreasure([799999]);
check(!(rc && rc.error), "#58 thu hoạch mỏ: " + JSON.stringify((rc && rc.error) || "ok"));
check(Number(S.attr.gold) - goldBefore === want1.primary && Number(rc.gold) === want1.primary,
  "#58 mỏ Làng Lv" + S.attr.team_lv + ": nhận " + (Number(S.attr.gold) - goldBefore) + " vàng = công thức client 5*floor(" + Math.floor(sec1 / 180) + "*(3000+lv*100)/20) = " + want1.primary + " (trước: 50.000 cố định)");
check(Number(S.items[10210] || 0) - cardsBefore === want1.cards && want1.cards > 0,
  "#58 Kẹo (10210) +" + (Number(S.items[10210] || 0) - cardsBefore) + " = công thức client (" + want1.cards + ")");
check(Number(S.items[40010] || 0) - ticketBefore === Math.floor(want1.cards / 2),
  "#164 Thẻ Càn Quét (40010) +" + (Number(S.items[40010] || 0) - ticketBefore) + " = floor(Kẹo/2)");
check(Number(rc.stone) === want1.stone && want1.stone > 0, "#58 kim cương +" + rc.stone + " = công thức client");
// Mỏ đã bị cướp (status 2) chỉ còn 1/2.
S.misc.treasures = [{
  id: 799998, player_id: S.currentPlayerId(), player_name: "", player_lv: S.attr.team_lv, player_icon: 10010,
  fight_value: 0, types: 1, status: 2, has_pick: 0, create_time: NOW() - 4 * 3600, plunder_time: NOW() - 1,
  hero_ids: String(heroIds[0]), heros: "[]",
}];
const g2 = Number(S.attr.gold) || 0;
const sec2 = Number(S.misc.treasures[0].plunder_time) - Number(S.misc.treasures[0].create_time);
const rc2 = handlers.ReviceTreasure([799998]);
check(!(rc2 && rc2.error) && Number(S.attr.gold) - g2 === MINERAL.yieldOf(1, S.attr.team_lv, sec2, true).primary,
  "#58 mỏ đã bị cướp (status 2) chỉ thu được 1/2: " + (Number(S.attr.gold) - g2) + " vàng");

// ---- #61: bộ đếm reset khi sang ngày mới (một chỗ: side_effects.resetDayCounters) ----
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
S.misc.minerals.dug = 5;
S.misc.minerals.plunder = 3;
const tomorrow = Math.floor(Date.now() / 1000) + 86400;
SIDE.resetIfDue(S.getState(), tomorrow);
check(Number(S.misc.minerals.dug) === 0 && Number(S.misc.minerals.plunder) === 0,
  "#61 sang ngày mới: DUG_COUNT/PLUNDER_COUNT reset 0 (" + S.misc.minerals.dug + "/" + S.misc.minerals.plunder + ")");

console.log(fails ? "T11a mineral: " + fails + " FAIL" : "T11a mineral: PASS (0 FAIL)");
process.exit(fails ? 1 : 0);
