// J372 (22/11, người dùng): hết lượt, mua 5/10 lượt mới thì đánh LIỀN không thời gian chờ — mọi chế độ:
// Đấu trường thường (goods2 3001), Lôi Đài (12001), Liên server 7v7/3v3 (15001) và 1v1 (18001),
// Đấu trường giới hạn (LimitedArenaBuyFights). Lượt miễn phí vẫn chờ 600 s như cũ.
//   node work/tools/tests/t372_bought_no_cd.js   (không cần DB: chỉ chạy state trong bộ nhớ)
const path = require("path");
const fs = require("fs");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const LIVE = require(path.join(SERVER, "live_state"));
const SHOP = require(path.join(SERVER, "handlers/zzz_shop"));
const CA = require(path.join(SERVER, "cross_arena"));
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
function mk() {
  const st = S.makeState();
  st.attr.team_lv = 80; st.attr.vip_lv = 15; st.attr.stone = 1e7;
  S.setState(st); S.setPlayerId(9372); S.goods2Count = st.goods2Count;
  return st;
}
// [tên, goods2, cdKind, buyKey, đặt "đã dùng hết", đọc số đã dùng]
const MODES = [
  ["Đấu trường", 3001, "arena", "arena", (st) => { st.arena.fight_count = 5; }, (st) => st.arena.fight_count],
  ["Lôi Đài", 12001, "dark", "dark", (st) => { require(path.join(SERVER, "dark_arena")).bag().fightCount = 5; },
    () => require(path.join(SERVER, "dark_arena")).bag().fightCount],
  ["LSV 7v7", 15001, null, "cross_dark_fight", (st) => { CA.info(st, "7v7"); st.misc.dayCounts = { cross_dark_fight: 5 }; }, (st) => st.misc.dayCounts.cross_dark_fight],
  ["LSV 3v3", 15001, null, "cross_3v3_fight", (st) => { CA.info(st, "3v3"); st.misc.crossBuyCtx = "3v3"; st.misc.dayCounts = { cross_3v3_fight: 5 }; }, (st) => st.misc.dayCounts.cross_3v3_fight],
  ["LSV 1v1", 18001, null, "cross_fight", (st) => { CA.info(st, "1v1"); st.misc.dayCounts = { cross_fight: 5 }; }, (st) => st.misc.dayCounts.cross_fight],
];
for (const [name, gid, cdKind0, buyKey, exhaust, used] of MODES) {
  let st;
  try { st = mk(); exhaust(st); } catch (e) { check(false, name + ": dựng state lỗi " + e.message); continue; }
  const cdKind = cdKind0 || { cross_dark_fight: "dark", cross_3v3_fight: "cross3v3", cross_fight: "arena" }[buyKey]   // cross_arena kindOf().liveKind;
  LIVE.setCd(st, cdKind);                                   // trận miễn phí cuối vừa đánh ⇒ đang chờ
  const r = SHOP.BuyGoods2([gid]);
  const give = Number((S.CONFIG.goods2.find((g) => g.id === gid) || {}).value) || 0;   // 3001: 5 lượt, LSV/Lôi Đài: 3
  const bought = Number(st.misc.dayCounts && st.misc.dayCounts["bought_" + buyKey]) || 0;
  check(!r.error && Number(used(st)) === 5 - give && bought === give, name + ": mua " + gid + " ⇒ +" + give + " lượt, " + give + " lượt không CD (" + JSON.stringify(r.error || "") + " used=" + used(st) + " bought=" + bought + ")");
  // Đánh hết lượt mua liền: lượt nào cũng không đặt mốc chờ.
  let allZero = true;
  for (let i = 0; i < give; i++) { const u = LIVE.chargeFightCd(st, cdKind, buyKey); if (!u || LIVE.cdAt(st, cdKind) !== 0) allZero = false; }
  check(allZero, name + ": " + give + " trận lượt mua liền nhau — không trận nào bị chờ");
  // Hoàn trận (refund) trả lại đúng 1 lượt mua.
  LIVE.refundBought(st, buyKey, true);
  check(st.misc.dayCounts["bought_" + buyKey] === 1, name + ": hoàn trận trả lại 1 lượt mua");
  LIVE.chargeFightCd(st, cdKind, buyKey);
  // Hết lượt mua ⇒ quay về luật thường (đặt mốc chờ).
  const u = LIVE.chargeFightCd(st, cdKind, buyKey);
  check(!u && LIVE.cdAt(st, cdKind) > 0, name + ": hết lượt mua ⇒ trận sau lại có thời gian chờ như cũ");
}
// Mua khi còn lượt miễn phí: chỉ số lượt thật sự được trả mới thành lượt mua (không lách CD).
{
  const st = mk(); st.arena.fight_count = 2;
  SHOP.BuyGoods2([3001]);
  check(st.misc.dayCounts.bought_arena === 2, "Đấu trường: mua khi mới dùng 2 lượt ⇒ chỉ 2 lượt không CD (" + st.misc.dayCounts.bought_arena + ")");
}
// 05:00: bộ đếm lượt mua về 0 (nằm trong misc.dayCounts).
{
  const st = mk(); LIVE.addBought(st, "dark", 5);
  require(path.join(SERVER, "side_effects")).resetDayCounters(st);
  check(!(st.misc.dayCounts && st.misc.dayCounts.bought_dark), "05:00: lượt mua về 0");
}
// Mọi chỗ vào trận đều đi qua chargeFightCd (không còn setCd(...) trần sau khi tăng bộ đếm lượt).
{
  const src = (f) => fs.readFileSync(path.join(SERVER, f), "utf8");
  check(/chargeFightCd\(S\.getState\(\), "arena", "arena"\)/.test(src("handlers/zz_arena.js")), "zz_arena: vào trận dùng chargeFightCd");
  check(/chargeFightCd\(S\.getState\(\), "dark", "dark"\)/.test(src("dark_arena.js")), "dark_arena: vào trận dùng chargeFightCd");
  check((src("cross_arena.js").match(/chargeFightCd\(st, k\.liveKind, k\.dayKey\)/g) || []).length === 2, "cross_arena: 2 đường vào trận dùng chargeFightCd");
  check(/b\.lastFightTime = b\.fights > DAILY_FIGHTS \? 0 : t;/.test(src("limited_arena.js")), "limited_arena: trận sau 5 lượt miễn phí không CD");
}
console.log(fails ? "FAIL: " + passes + " PASS, " + fails + " FAIL" : "PASS: " + passes + " PASS");
process.exit(fails ? 1 : 0);
