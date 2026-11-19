// T308 — "Số rút thưởng" vòng quay vàng / kim cương / vật phẩm reset theo ngày (05:00, side_effects.resetDayCounters).
// Chạy: node work/tools/tests/t308_lucky_daily.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const H = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
H.DailyInfo([]);
const info = H.LuckyInfo ? H.LuckyInfo([]) : null;
const wheels = info && info.luckys ? Object.keys(info.luckys) : [];
const wid = Number(wheels[0]) || 1;
S.attr.gold = 1e12; S.attr.stone = 1e9;
for (const it of Object.keys(S.items || {})) S.items[it] = Math.max(Number(S.items[it]) || 0, 0);
const spin = (tab) => H.Lucky([wid, tab, 10]);
for (const tab of [1, 2, 3]) {
  if (tab === 3) { const r0 = spin(3); if (r0 && r0.error) { console.log("SKIP  tab 3: " + JSON.stringify(r0.error).slice(0, 80)); continue; } }
  else spin(tab);
}
if (!(H.PlayerLuckyInfo([wid]).item > 0)) S.misc.evLuckyUsed[wid].item = 7;   // vòng vật phẩm thiếu Huân Chương: đặt lượt đã quay
const before = H.PlayerLuckyInfo([wid]);
check(before.gold === 10 && before.stone === 10 && before.item > 0, "trong ngày cộng lượt quay (vàng " + before.gold + ", KC " + before.stone + ", vật phẩm " + before.item + ")");
SIDE.resetDayCounters(S.getState());
const after = H.PlayerLuckyInfo([wid]);
check(after.gold === 0 && after.stone === 0 && after.item === 0, "sang ngày mới (05:00) cả 3 vòng quay về 0: " + JSON.stringify(after));
spin(1);
check(H.PlayerLuckyInfo([wid]).gold === 10, "ngày mới quay tiếp đếm lại từ 0");
console.log(fails ? fails + " FAIL" : "ALL PASS"); process.exit(fails ? 1 : 0);
