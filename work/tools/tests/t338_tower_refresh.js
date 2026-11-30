// J338 (người dùng 19/11) — LÀM MỚI Tháp Vô Cực / Tháp Mở Rộng: 1 lượt/THÁNG cho mỗi tháp, bộ đếm
// RIÊNG theo id, CHỈ sửa server. Trước J338: BuyGoods2 [17001] ⇒ E.unsupported (type 19/21-24 không có
// trong GOODS_SUPPORTED) nên nút làm mới không chạy; và resetDayCounters xoá MỌI goods2Count lúc 05:00
// nên nếu mua được thì mỗi NGÀY lại có lượt mới (sai luật tháng).
// Nguồn luật: ConfigData goods2 — ĐÚNG 5 id 17001/19001-19004 có reset_type 1 (mọi id khác 0), mỗi id 2
// dòng: dòng 1 price 0, dòng 2 price 15000; client Chapter.GetNoendTowerRefreshId (baseModel/Chapter.js:
// 59-78) + NOEndTowerView.js:188-210 (count/TIME) và :497 ("Mỗi tháp chỉ được làm mới 1 lần mỗi tháng!").
// Chạy: node work/tools/tests/t338_tower_refresh.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const H = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let TR = null;
try { TR = require(path.join(__dirname, "../../server/tower_refresh")); } catch (e) { TR = null; }
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

global.__player = S.attr;
const st = () => S.getState();
const stone = () => Number(S.attr.stone) || 0;          // price_type 2 = "stone" (kim cương)
const info = (d) => H.NoEndTowerInfo([d]);
const pi = (id) => {
  const p = H.ServerInfo([]).playerInfo || {};
  return { count: Number(p["PLAYER_GOODS2_COUNT_ID_" + id]) || 0, time: Number(p["PLAYER_GOODS2_COUNT_ID_TIME_" + id]) || 0 };
};
const daily = (id) => Number(H.DailyGet(["PLAYER_GOODS2_COUNT_ID_" + id]).value) || 0;
const buy = (id) => H.BuyGoods2([id]);
const newDay = () => SIDE.resetDayCounters(st());
const clearMonthly = () => {
  for (const k of Object.keys(S.goods2Count)) delete S.goods2Count[k];
  if (S.misc.goods2CountTime) delete S.misc.goods2CountTime;
};
const noTimes = () => !S.misc.goods2CountTime || Object.keys(S.misc.goods2CountTime).length === 0;

check(!!TR, "[module] có work/server/tower_refresh.js");
check(!!TR && TR.isMonthly(17001) && TR.isMonthly(19004) && !TR.isMonthly(2001), "[config] reset_type 1 = 5 id 17001/19001-19004, id khác không phải");

// ---- 1) Lần 1 trong tháng: OK, giá 0, về tầng 1, GIỮ max_layer, playerInfo count = 1 ----
clearMonthly();
S.attr.stone = 20000;
S.misc.noEnd = { 10: { layer: 7, max_layer: 9, chest: 1 } };
let d0 = stone();
check(pi(17001).count === 0 && daily(17001) === 0, "[đầu tháng] count = 0 (playerInfo + DailyGet)");
let r = buy(17001);
check(!(r && r.error), "[lần 1 trong tháng] mua được làm mới 17001 (" + JSON.stringify(r) + ")");
check(stone() === d0, "[lần 1] giá 0 (dòng 1 price 0) — túi giữ nguyên " + stone());
let t = info(10);
check(t.layer === 0 && Number(t.max_layer) === 9 && t.status === 0,
  "[lần 1] về tầng 1 CHƯA ĐÁNH, giữ max_layer (layer=" + t.layer + " max=" + t.max_layer + " status=" + t.status + ")");
check(pi(17001).count === 1 && pi(17001).time > 0, "[lần 1] playerInfo count = 1 + có thời điểm (client left = 1 lượt KC)");

// ---- 2) J452 luật gốc: lần 2 cùng tháng trả tower_vc.refresh_kc (800) KC; lần 3 từ chối ----
const VK = TUNE.get("tower_vc.refresh_kc");
check(VK === 800, "[J452] tunable tower_vc.refresh_kc mặc định 800 (" + VK + ")");
S.misc.noEnd[10].layer = 4;
d0 = stone();
r = buy(17001);
check(!(r && r.error) && r.count === 2, "[lần 2 cùng tháng] mua được bằng KC (" + JSON.stringify(r) + ")");
check(stone() === d0 - VK, "[lần 2] trừ đúng " + VK + " KC (" + d0 + " → " + stone() + ")");
check(info(10).layer === 0 && Number(info(10).max_layer) === 9, "[lần 2] về tầng 1, giữ max_layer");
check(pi(17001).count === 2, "[lần 2] playerInfo count = 2 (client left = 0)");
d0 = stone();
r = buy(17001);
check(!!(r && r.error), "[lần 3 cùng tháng] BỊ TỪ CHỐI (" + JSON.stringify(r) + ")");
check(stone() === d0, "[lần 3] túi không đổi " + stone());
S.attr.stone = 20000;

// ---- 3) Tháp 10 hết lượt ⇒ tháp 11 vẫn còn lượt (bộ đếm RIÊNG theo id) ----
S.misc.noEnd[11] = { layer: 3, max_layer: 4, chest: 0 };
r = buy(19001);
check(!(r && r.error), "[tháp 11] tháp 10 hết lượt nhưng tháp 11 vẫn mua được");
check(S.misc.noEnd[11].layer === 0 && S.misc.noEnd[11].max_layer === 4, "[tháp 11] về tầng 1, giữ max_layer 4");
r = buy(19001);
check(!!(r && r.error), "[tháp 11] lần 2 bị chặn");

// ---- 4) Qua 05:00 hôm sau (resetDayCounters) ⇒ VẪN hết lượt ----
newDay();
check(pi(17001).count === 2 && pi(19001).count === 1, "[qua 05:00 hôm sau] vẫn hết lượt (reset ngày không xoá id reset_type 1)");
d0 = stone();
r = buy(17001);
check(!!(r && r.error) && stone() === d0, "[qua 05:00 hôm sau] vẫn bị chặn, túi không đổi");

// ---- 5) Mốc tháng theo giờ VN: 23:59 ngày cuối tháng vs 00:00 ngày 1 ----
const s1 = Date.UTC(2026, 9, 31, 16, 59, 0) / 1000;   // 23:59 31/10 giờ VN (UTC+7)
const s2 = Date.UTC(2026, 9, 31, 17, 0, 0) / 1000;    // 00:00 01/11 giờ VN
check(TR.monthKey(s1) === "2026-10" && TR.monthKey(s2) === "2026-11", "[mốc tháng VN] 23:59 31/10 ⇒ 2026-10, 00:00 01/11 ⇒ 2026-11");
S.misc.goods2CountTime[17001] = s2;   // lượt dùng lúc 00:00 01/11 giờ VN
check(TR.usedInMonth(st(), 17001, s2) >= 1 && TR.usedInMonth(st(), 17001, s2 + 30 * 86400) === 0,
  "[mốc tháng VN] dùng 01/11 còn lượt cả tháng 11, sang tháng 12 thì trả lại");

// ---- 6) Sang tháng mới: count tự về 0, mua đúng 1 lần; người chưa dùng tháng trước vẫn 1 ----
clearMonthly();
S.attr.stone = 20000;
S.misc.noEnd = { 10: { layer: 5, max_layer: 6, chest: 1 } };
buy(17001);
S.misc.goods2CountTime[17001] = TR.nowSec() - 32 * 86400;   // lượt đã dùng từ THÁNG TRƯỚC
check(pi(17001).count === 0, "[sang tháng] playerInfo count tự về 0");
d0 = stone();
r = buy(17001);
check(!(r && r.error) && stone() === d0, "[sang tháng] lượt 1 miễn phí, giá 0");
d0 = stone();
r = buy(17001);
check(!(r && r.error) && stone() === d0 - VK, "[sang tháng] lượt 2 trả " + VK + " KC");
r = buy(17001);
check(!!(r && r.error), "[sang tháng] lượt 3 trong tháng mới bị chặn (chỉ 1 free + 1 KC, không cộng dồn)");
clearMonthly();
check(pi(19002).count === 0, "[chưa dùng tháng trước] sang tháng vẫn 1 lượt (count = 0, KHÔNG cộng dồn 2)");
S.misc.noEnd[12] = { layer: 1, max_layer: 1, chest: 0 };
r = buy(19002);
check(!(r && r.error), "[chưa dùng tháng trước] mua được 1 lần");
r = buy(19002);
check(!!(r && r.error), "[chưa dùng tháng trước] lần 2 bị chặn");

// ---- 7) Bản ghi CŨ (count > 0, KHÔNG có thời điểm): không văng, hết lượt tháng này, tháng sau có lại ----
clearMonthly();
S.attr.stone = 20000;
S.misc.noEnd = { 10: { layer: 2, max_layer: 2, chest: 0 } };
S.goods2Count[17001] = 1;
check(pi(17001).count === 1, "[bản ghi cũ] coi như đã dùng trong tháng này");
d0 = stone();
r = buy(17001);
// J452: bản ghi cũ = đã dùng lượt MIỄN PHÍ ⇒ còn đúng lượt trả KC, rồi hết.
check(!(r && r.error) && stone() === d0 - VK, "[bản ghi cũ] còn lượt 2 trả " + VK + " KC, không văng");
r = buy(17001);
check(!!(r && r.error), "[bản ghi cũ] lượt 3 bị chặn");
newDay();                                                   // đường GHI: đóng dấu thời điểm
check(pi(17001).time > 0, "[bản ghi cũ] reset ngày đóng dấu thời điểm tháng này");
S.misc.goods2CountTime[17001] = TR.nowSec() - 32 * 86400;   // sang tháng mới
check(pi(17001).count === 0, "[bản ghi cũ] tháng sau có lại");
r = buy(17001);
check(!(r && r.error), "[bản ghi cũ] tháng sau mua được 1 lần");

// ---- 8) Lệnh ĐỌC không ghi state (khởi động lại server khi chưa ai đăng nhập) ----
clearMonthly();
S.goods2Count[17001] = 1;
pi(17001); daily(17001); info(10); H.ServerInfo([]);
check(noTimes(), "[chỉ đọc] ServerInfo/DailyGet/NoEndTowerInfo không tạo khoá thời điểm");
check(Number(S.goods2Count[17001]) === 1, "[chỉ đọc] giá trị goods2Count giữ nguyên");

// ---- 9) J338b: PHÍ làm mới — tháp 11-14 tốn `tower_ex.refresh_kc` Kim cương MỖI lần; tháp 10 vẫn 0 ----
// Nguồn: RuleText.js:137 "Tháp mở rộng chỉ làm mới bằng kim cương … (không có lượt làm mới miễn phí)"
// + người dùng 19/11 (5.000 KC). Trước J338b: BuyGoods2 [19001] trừ 0 KC vì bán dòng 1 price 0.
clearMonthly();
S.attr.stone = 30000;
S.misc.noEnd = { 10: { layer: 4, max_layer: 7, chest: 1 }, 11: { layer: 6, max_layer: 8, chest: 2 } };
let kc0 = stone();
r = buy(19001);
check(!(r && r.error), "[phí] tháp 11 đủ KC ⇒ làm mới được (" + JSON.stringify(r) + ")");
check(kc0 - stone() === 5000, "[phí] trừ ĐÚNG 5000 KC (delta túi " + (kc0 - stone()) + ")");
check(info(11).layer === 0 && Number(info(11).max_layer) === 8, "[phí] tháp 11 về tầng 1, GIỮ max_layer 8");
d0 = stone();
r = buy(19001);
check(!!(r && r.error) && stone() === d0, "[phí] lần 2 cùng tháng bị từ chối, KC không đổi");

// Thiếu KC ⇒ từ chối, KHÔNG trừ lượt (lượt còn nguyên), giá KHÔNG trừ ví.
clearMonthly();
S.attr.stone = 4999;
S.misc.noEnd = { 11: { layer: 5, max_layer: 5, chest: 0 } };
d0 = stone();
r = buy(19001);
check(!!(r && r.error) && stone() === d0, "[thiếu KC] bị từ chối, không trừ KC (" + JSON.stringify(r && r.error) + ")");
check(pi(19001).count === 0 && info(11).layer === 5, "[thiếu KC] KHÔNG mất lượt, tháp không đổi (layer=" + info(11).layer + ")");

// Tháp Vô Cực (10) KHÔNG đổi hành vi: miễn phí.
S.attr.stone = 30000;
d0 = stone();
r = buy(17001);
check(!(r && r.error) && stone() === d0, "[tháp 10] vẫn MIỄN PHÍ, KC không đổi (" + stone() + ")");

// ---- 10) Đổi tunable tower_ex.refresh_kc = 7000 ⇒ server trừ 7000 + RuleVars gửi 7000 (một nguồn giá) ----
(async () => {
  await TUNE.reload({ query: async () => ({ rows: [{ key: "tower_ex.refresh_kc", value: "7000" }] }) });
  clearMonthly();
  S.attr.stone = 30000;
  S.misc.noEnd = { 12: { layer: 2, max_layer: 2, chest: 0 } };
  d0 = stone();
  r = buy(19002);
  check(!(r && r.error) && (d0 - stone()) === 7000, "[tunable 7000] server trừ 7000 KC (delta " + (d0 - stone()) + ")");
  const rv = H.RuleVars([]);
  check(Number(rv.tower_ex_refresh_kc) === 7000, "[tunable 7000] RuleVars gửi tower_ex_refresh_kc = " + rv.tower_ex_refresh_kc);
  await TUNE.reload({ query: async () => ({ rows: [] }) });
  check(Number(H.RuleVars([]).tower_ex_refresh_kc) === 5000, "[tunable mặc định] trả lại 5000");

  console.log(fails ? ("=== FAIL " + fails + " mục ===") : "=== ALL PASS ===");
  process.exit(fails ? 1 : 0);
})();
