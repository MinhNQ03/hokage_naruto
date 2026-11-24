// Core "daily life" features that were returning empty data: sign-in, activities (events + progress +
// claim), lottery wheel, marquee (lantern), mail, daily tasks, key/value getters.
// Shapes follow the client readers:
//   SignInView (days[{day}]), ActiveView/Activity (events{kind:[activity]}, process_list[{event_id,
//   player_id,process,has_received}]), ActivityDataManager/LotteryView (luckys{id:basic},
//   items{id:[{seq,lucky_type,item_type,item_id,item_amount}]}, logs[{seq,player_name,item}]),
//   MainScene lantern ({id,from,to,interval,msg}), Mail ({id,box_id,has_read,message_type,params,
//   send_name,create_time}), MissionMain dailyCount (PLAYER_DIALY_TASK_<type>,
//   PLAYER_COMPLETE_DAILT_TASK_<type>, card expiry keys).
// Reward item types follow ActiveItem: 1 item, 2 equip, 3 gold, 4 stone (diamond), 5 sp.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("../vn_time");
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
const { E } = require("../errors");

const S = require("../state");
const GOODS = require("../goods_override"); // J147: quà gói/thẻ đã ghi đè (admin sửa)
const CARD = require("../cards"); // J151: thẻ (hạn + khoá playerInfo) — một nguồn
// Bộ đếm Cứ Điểm trong ngày (DUG_COUNT / PLUNDER_COUNT) — một chỗ giữ luật ở mineral_state.js.
const MINERAL = require("../mineral_state");
// Lượt/ngày + mốc hồi của ải Săn Bắt / Thí Luyện (một chỗ: server/special_fight.js).
const SPECIAL = require("../special_fight");

// Apply a reward list of {type, item_id, amount} (ActiveItem numbering) to the shared player state.
// The ActiveItem -> BoxDrop mapping lives in state.js so gift codes and mail use the same one.
const grant = (rewards) => S.grantActive(rewards);

// ---------------- Sign-in ----------------
// days[] = những NGÀY TRONG THÁNG đã điểm danh (SignInView.js:34-64: "Tích lũy N ngày" = days.length,
// "hôm nay đã điểm danh" = có phần tử day == getDate()). Tài khoản mới: rỗng (diem_danh.md "Kỳ vọng");
// sang tháng mới thì lịch đổi tháng, danh sách về rỗng (SignInView.js:77-80).
const signIn = () => S.miscGet("evSignIn", () => ({ month: 0, days: [] }));
function signInSync() {
  const month = new Date().getMonth() + 1;
  if (signIn().month !== month) { signIn().month = month; signIn().days = []; }
}
// Dòng thưởng của lần điểm danh thứ k = dòng `day == k` của tháng (diem_danh.md mục Quy tắc: thưởng
// theo SỐ LẦN, không theo ngày dương lịch — client tô sáng dòng `day == count + 1`).
function signInRow(k) {
  signInSync();
  return CONF.sign_in.find((r) => r.month === signIn().month && r.day === k);
}

// ---------------- Điểm danh bù (T174) ----------------
// Thiết kế (meta_classic_premium.md §3.5, người dùng giao chốt 13/11, theo kiểu lịch điểm danh tháng của
// game mobile): chỉ bù ngày ĐÃ LỠ của THÁNG HIỆN TẠI, tính từ max(ngày 1, ngày tạo nhân vật) tới hôm qua;
// phải điểm danh hôm nay trước; tối đa `signin.makeup_per_week` lần/tuần (thứ Hai 00:00); lần 1 của tuần
// miễn phí, sau đó vàng gấp đôi dần từ `signin.makeup_gold` (không bao giờ kim cương). Mỗi lần bù = một lần
// điểm danh: nhận dòng thưởng `count+1`, nhân đôi VIP y như SignIn. Tháng mới: lịch về 0 (signInSync).
const TUNE = require("../tunables");
function weekKey(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return m.getFullYear() * 10000 + (m.getMonth() + 1) * 100 + m.getDate();
}
function makeupCost(n) { // n = số lần đã bù trong tuần
  const base = Math.max(0, Number(TUNE.get("signin.makeup_gold")) || 0);
  return n <= 0 ? 0 : base * Math.pow(2, n - 1);
}
function makeupInfo() {
  signInSync();
  const st = signIn();
  const now = new Date();
  const wk = weekKey(now);
  if (!st.mk || st.mk.week !== wk) st.mk = { week: wk, used: 0 };
  const perWeek = Math.max(0, Math.floor(Number(TUNE.get("signin.makeup_per_week")) || 0));
  const created = new Date((Number((S.getState().player || {}).create_time) || 0) * 1000);
  const sameMonth = created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth();
  const from = sameMonth ? created.getDate() : 1;
  const missed = [];
  for (let d = from; d < now.getDate(); d++) if (!st.days.includes(d)) missed.push(d);
  const left = Math.max(0, perWeek - st.mk.used);
  return { missed: missed.length, first: missed[0] || 0, left, per_week: perWeek, used: st.mk.used,
    cost: makeupCost(st.mk.used), signed_today: st.days.includes(now.getDate()) };
}

// ---------------- Activities ----------------
// Danh sách sự kiện + tiến độ nằm ở MỘT chỗ: server/activity_store.js (kind lấy từ
// global_var.ACTIVITI_TITLE, tiến độ do activity_store.advance() cộng từ index.js).
const ACT = require("../activity_store");
const SRDEBT = require("../sr_debt");   // J400: nợ mảnh SR (Scroll Exchange trao nhầm thuật)
// Nhiệm vụ ngày + điểm danh: bộ đếm nằm ở MỘT chỗ (server/side_effects.js, bảng TABLE) — handler này chỉ
// ĐỌC bộ đếm để trả DailyInfo và TRAO thưởng khi người chơi bấm nhận.
const SIDE = require("../side_effects");

function parseItems(str) {
  return String(str || "").split("-").filter(Boolean).map((s) => {
    const [type, item_id, amount] = s.split(",").map(Number);
    return { type, item_id, amount };
  });
}

// ---------------- Lottery wheel ----------------
// Tiêu đề màn vòng quay: client đọc `basic.name.split(";")[1]` (LotteryView.js:88) — cùng định dạng
// "tên;phụ đề" như tiêu đề SỰ KIỆN của chính vòng quay đó (data/events.json, chép từ ảnh game thật).
// Trước đây mock gửi tên không có ";" ⇒ băng tiêu đề của màn quay TRỐNG (cùng họ với #127).
const luckyName = (id) => {
  const ev = ACT.activityById(id);
  return ev && ev.title ? String(ev.title) : "Vòng quay may mắn";
};
// J110 — 3 vòng quay (Vật phẩm/Medal, Vàng, Kim cương) đọc từ MỘT chỗ: data/lucky_wheels.json
// (12 ô + số lượng + giá + trọng số mỗi vòng; nguồn + cách suy ra id ghi trong `_doc` của file đó).
// File là JSON riêng, KHÔNG nhét vào events.json: events_schema giới hạn 10 phần thưởng một sự kiện
// (events_schema.js:283) và không có trường giá/trọng số ⇒ 36 ô không vừa schema sự kiện.
const LUCKY = require("../data/lucky_wheels.json");
const XMAS = require("../xmas");
const LUCKY_RINGS = (LUCKY.rings || []).filter((r) => Array.isArray(r.cells) && r.cells.length);
const LUCKY_DISCOUNT = Math.min(100, Math.max(1, Number(LUCKY.discount_x10) || 100)); // 90 = "10%off"
const luckyRing = (tab) => LUCKY_RINGS.find((r) => Number(r.tab) === Number(tab)) || null;
const ringCost = (tab, field, dflt) => {
  const r = luckyRing(tab);
  return r ? (field === "amount" ? Number(r.cost && r.cost.amount) || 0 : Number(r.cost && r.cost[field]) || 0) : dflt;
};
const LUCKY_LIMITS = LUCKY.limits || {};
// J113 — khung "Quy tắc" (phải, dưới lịch sử): client CHỈ vẽ khi `basic.descble` có dấu "$"
// (LotteryView.js:194 vẽ khối nếu ruleText khác rỗng, :928-940 lấy phần SAU "$", ";" = xuống dòng).
// Trước đây descble không có "$" ⇒ khung trống. Nội dung 3 dòng = nguyên văn ảnh gốc, giữ MỘT chỗ
// trong data/lucky_wheels.json (`rule`).
const LUCKY_RULE = typeof LUCKY.rule === "string" ? LUCKY.rule.trim() : "";
const luckyBasic = {
  id: ACT.LOTTERY_ID, name: luckyName(ACT.LOTTERY_ID),
  descble: "Mỗi lượt quay nhận ngẫu nhiên một phần thưởng." + (LUCKY_RULE ? "$" + LUCKY_RULE : ""),
  // Cả 3 tab đều mở: ảnh game gốc có 3 tab trái (Vật phẩm rút thưởng / Vàng rút thưởng / KC rút thưởng).
  gold_enable: luckyRing(1) ? 1 : 0, stone_enable: luckyRing(2) ? 1 : 0, item_enable: luckyRing(3) ? 1 : 0,
  gold_cost: ringCost(1, "amount", 0), stone_cost: ringCost(2, "amount", 0),
  item_id: ringCost(3, "item_id", 0), item_amount: ringCost(3, "amount", 0),
  gold_limit: Number(LUCKY_LIMITS.gold) || 0, stone_limit: Number(LUCKY_LIMITS.stone) || 0,
  item_limit: Number(LUCKY_LIMITS.item) || 0,
};
// Ô thứ i của mỗi vòng = đúng thứ tự client vẽ (LotteryView.js:521-533: góc 15+30i, ngược chiều kim
// đồng hồ) nên `seq` phải giữ nguyên thứ tự trong file, client tra ô trúng bằng `seq` (:637,:904).
const luckyItems = [];
for (const ring of LUCKY_RINGS) {
  const tab = Number(ring.tab);
  ring.cells.forEach((c, i) => {
    luckyItems.push({
      seq: tab * 100 + i, lucky_type: tab,
      item_type: Number(c.item_type) || 1, item_id: Number(c.item_id) || 0,
      item_amount: Number(c.amount) || 1, weight: Math.max(1, Number(c.weight) || 1),
    });
  });
}
// Giá một lượt (hoặc một lần bấm x10 = 10 lượt) theo tab: client kiểm `cost * 10 * _disCount / 100`
// cho x10 (LotteryView.js:675,683,691) và `_disCount` = 90 in ra "10%off" (:43,:243).
function luckyPrice(ring, count) {
  const n = Math.max(1, Math.min(10, Number(count) || 1));
  const base = Number(ring.cost && ring.cost.amount) || 0;
  return Math.floor((base * n * (n >= 10 ? LUCKY_DISCOUNT : 100)) / 100);
}
// Bộ đếm lượt theo tab của client: tab 1 = gold, 2 = stone, 3 = item (LotteryView.js:545,551,563).
const LUCKY_TAB_FIELD = { 1: "gold", 2: "stone", 3: "item" };
const luckyLogs = () => S.miscGet("evLuckyLogs", () => []);
// Lượt đã quay tính RIÊNG cho từng vòng quay (mỗi mục Roulette có giới hạn của nó trong game thật — client
// hỏi `PlayerLuckyInfo [id sự kiện]` rồi hiện "còn lại = limit - đã quay"). Bộ đếm nằm trong `S.misc` theo
// NHÂN VẬT, khoá là id sự kiện vòng quay; dùng lại ĐÚNG khoá `evLuckyUsed` đã được phân loại trong
// server/live_state.js MISC_KINDS (không thêm khoá mới — state_audit bắt mọi khoá `S.misc` phải khai báo).
// Số liệu phẳng cũ {gold,stone,item} không đọc nữa: đây chỉ là bộ đếm lượt, không phải tiến độ.
const luckyUsedBag = () => S.miscGet("evLuckyUsed", () => ({}));
function luckyUsed(id) {
  const bag = luckyUsedBag();
  const key = Number(id) || 0;
  if (!bag[key] || typeof bag[key] !== "object") bag[key] = { gold: 0, stone: 0, item: 0 };
  return bag[key];
}

// ---------------- Mail ----------------
// Hòm thư là bảng Postgres `mail` (T7b): web admin INSERT dòng (gửi cả server = 1 dòng/1 nhân vật),
// game chỉ ĐỌC. TSb "thư" chốt tài khoản mới có 0 thư (quà khởi đầu đến từ INIT_*), nên không còn
// thư nào được seed ở đây. `state.mails` được mail_store.refresh() nạp lúc Login; ReadMessage trao
// quà qua đường ghi state bình thường (T5b ghi túi + ledger) và đánh dấu read_at/claimed_at.
const mailStore = require("../mail_store");
const announceStore = require("../announce_store");
const mails = () => S.mails || [];
// Chữ chạy trong làng: thông báo admin tạo; không có thì giữ câu chào mặc định của mock.
const LANTERN_DEFAULT = "Chào mừng đến với Hokage Naruto!";
function marquees() {
  const list = announceStore.lanterns(S.server_id);
  if (list.length) return list;
  return [{ id: 1, from: NOW() - 60, to: NOW() + 7 * DAY, interval: 5, msg: LANTERN_DEFAULT }];
}
// Thư trong state đã ở đúng dạng client đọc (params là CHUỖI json), nên chỗ cần đọc lại phải parse.
function parseParams(p) {
  if (!p) return {};
  if (typeof p === "object") return p;
  try { return JSON.parse(p); } catch (e) { return {}; }
}

// ---------------- Daily tasks ----------------
const CARD_KEYS = ["PLAYER_CARD_EXPIRE_TIME", "PLAYER_GOLD_CARD_EXPIRE_TIME", "PLAYER_WHITE_GOLD_EXPIRE_TIME",
  "PLAYER_WEEK_CARD_EXPIRE_TIME", "PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME", "PLAYER_KEY_CARD_EXPIRE_TIME"];
function dailyCount() {
  // Month cards / first recharge only exist on the MOCK_ADMIN profile; a new account has none.
  const out = S.ADMIN ? { MONTH_CARD_FOREVER: 1, FIRST_RECHARGE: 1 } : {};
  if (S.ADMIN) CARD_KEYS.forEach((k) => { out[k] = NOW() + 30 * DAY; });
  const draws = S.boxDraws || {};
  out.GOLD_BOX_COUNT = draws[2] || 0;
  out.BEAST_STONE_EXP = S.dayCount("BEAST_STONE_EXP"); // lượt nâng Vĩ thú bằng KC hôm nay (zzz_beast.js)
  out.FIRST_BUY_NONE_FREE_BRONZE_BOX = draws[1] ? 1 : 0;
  out.FIRST_BUY_NONE_FREE_GOLD_BOX = draws[2] ? 1 : 0;
  // Tiến độ là bộ đếm THẬT (side_effects.advance cộng theo bảng TABLE), không gán sẵn max(1, amount)
  // như mock cũ — nhờ vậy tài khoản mới vào 0/mục tiêu và mỗi hành động đúng làm tiến độ +1.
  const st = S.getState();
  SIDE.resetIfDue(st, NOW());
  // J151: thẻ THẬT của người chơi. Trước đây chỉ hồ sơ ADMIN mới có khoá thẻ, nên người mua thẻ xong
  // không thấy dòng thẻ trong Nhiệm vụ ngày (MissionMain.js:52-53,61-95) và Shop không có hạn
  // (ShopStoneItemRender.js:5-10). ADMIN vẫn giữ nhánh giả lập phía trên, không đổi.
  if (!S.ADMIN) Object.assign(out, CARD.dailyKeys(st, NOW()));
  const prog = SIDE.dailyProgress(st);
  const done = SIDE.dailyDone(st);
  const windows = SIDE.dailyWindows(st);
  for (const t of CONF.daily_task) {
    out["PLAYER_DIALY_TASK_" + t.task_type] = Number(prog[t.task_type]) || 0;
    if (done[t.task_type]) out["PLAYER_COMPLETE_DAILT_TASK_" + t.task_type] = 1;
  }
  // 3 khung nhận thể lực (MissionMain.js:195-247): cờ riêng từng khung.
  out["PLAYER_COMPLETE_DAILT_TASK_12_12"] = windows["12"] ? 1 : 0;
  out["PLAYER_COMPLETE_DAILT_TASK_12_18"] = windows["18"] ? 1 : 0;
  out["PLAYER_COMPLETE_DAILT_TASK_12_21"] = windows["21"] ? 1 : 0;
  // Hạng cao nhất từng đạt của Đấu trường: thành tựu 70001-70004 (DropMenu.js:453-456 đọc
  // `ARENA_BEAST_RANK` trong ServerInfo.playerInfo; ở đây trả cùng khoá để lệnh DailyGet thấy).
  out.ARENA_BEAST_RANK = Number(S.arena.best_rank) || 0;
  // Cứ Điểm: số cứ điểm đã chiếm và số lượt cướp đã dùng hôm nay. Client đọc đúng 2 khoá này
  // (MineralView.js:71-77: `_hold_num_today` và `_plunder_num = _plunder_max - PLUNDER_COUNT`); thiếu
  // thì màn luôn hiện "chiếm 0/8" và lượt cướp luôn đầy (kho_bau.md mục 5).
  const mine = MINERAL.bag();
  out.DUG_COUNT = Number(mine.dug) || 0;
  out.PLUNDER_COUNT = Number(mine.plunder) || 0;
  // Ải Săn Bắt / Thí Luyện: CHAPTER_DIFFICULT_5500..5504 (lượt đã dùng) + SPECIAL_CHAPTER_TIME_*
  // (mốc đánh trước) — TrainChooseView.js:54-59 đọc đúng 2 khoá này; thiếu thì đánh vô hạn (#64).
  SPECIAL.dailyKeys(out);
  return out;
}
// sign_in.item_type and daily_task.award_type dùng bảng TaskReward (client modules/honor/
// RewardPopup.js:44-55). Type 3 (exp đội) và 10 (exp VIP) KHÔNG phải vật phẩm, nên bảng số hiệu +
// cách trao nằm ở MỘT chỗ: state.grantTask (T3q7) — trước đây file này tự map 5/10 type nên hai loại
// đó bị bỏ im lặng. Việc lên cấp VIP theo mốc `vip_level.upg_vip_exp` cũng ở đó (state.giveRewards).

// ---------------- Key/value getters ----------------
// Tài khoản mới CHƯA nạp lần nào ⇒ LAST_RECHARGE_TIME = 0 (trước T4c mock để "hôm qua", tức là coi
// như vừa nạp). Client ActiveView.js:240-266 chỉ hiện mốc này theo giá trị server trả.
const keyValues = () => S.miscGet("evKeyValues", () => ({ LAST_RECHARGE_TIME: 0, DAILY_RECHARGE: 0 }));

// ---- types 15: đổi thưởng (Activity.js:59-87 + ActivityItemRender.js:60-63,116-118) ----
// conditions = "lượt;VIP;type,item,amount-type,item,amount": phần 1 = số lượt tối đa, phần 2 = VIP tối
// thiểu, phần 3 = vật phẩm phải trả mỗi lượt. Client vẽ thanh "<đã đổi>/<lượt>" và nút Đổi (KHÔNG dùng
// has_received), nên mỗi lượt: kiểm VIP → kiểm đủ vật phẩm (báo đúng món thiếu, chưa trừ gì) → trừ vật
// phẩm → trao quà qua state.giveRewards → cộng 1 lượt vào bộ đếm của NHÂN VẬT (S.misc.evProgress).
function needRow(n) {
  const item = Number(n.type) === 2 ? CONF.equip.find((r) => r.id === Number(n.item_id))
    : CONF.item.find((r) => r.id === Number(n.item_id));
  const name = item ? item.name : ("vật phẩm " + n.item_id);
  return { ...n, name };
}
// ActiveItem (số của sự kiện) → priceType của state.currency: 3 vàng, 4 kim cương, 5 thể lực. Trừ tiền
// dùng CHUNG luật state.charge + errors.money (một chỗ giữ luật tiêu tiền, báo đúng loại tiền — T3q5).
const PRICE_TYPE = { 3: 1, 4: 2, 5: 50 };
function money_field(n) {
  const f = S.currency[PRICE_TYPE[Number(n.type)]];
  return f || null;
}
function haveOf(st, n) {
  if (Number(n.type) === 1) return Number(st.items[n.item_id]) || 0;
  if (Number(n.type) === 2) return Number(st.equips[n.item_id]) || 0;
  const f = money_field(n);
  return f ? Number(st.attr[f]) || 0 : 0;
}
function takeOf(st, n) {
  if (Number(n.type) === 1) return S.addItem(n.item_id, -n.amount);
  if (Number(n.type) === 2) return S.addEquip(n.item_id, -n.amount);
  S.charge(PRICE_TYPE[Number(n.type)], n.amount);       // đã kiểm đủ ở vòng trên nên không trả lỗi
}
// J369 ĐỔI NHANH: `count` = số lượt muốn đổi trong MỘT lệnh (client mới gửi params[2]; client cũ không gửi
// ⇒ 1 như trước). Kiểm TRỌN N lượt trước khi trừ bất cứ thứ gì (lượt còn lại, VIP, đủ vật phẩm × N) ⇒ không bao
// giờ đổi dở dang; thiếu thì báo đúng món thiếu với số cần cho N lượt. Hợp lệ ⇒ trừ × N, trao quà × N (gộp số
// lượng, một lượt push), cộng N vào bộ đếm. Trần EXCHANGE_MAX chặn số lượng vô lý từ gói tự chế.
const EXCHANGE_MAX = 999;
function exchangeClaim(a, countArg) {
  const parts = String(a.conditions).split(";");
  const times = Number(parts[0]) || 0;
  const needVip = Number(parts[1]) || 0;
  const needs = String(parts[2] || "").split("-").filter(Boolean).map((x) => {
    const [type, item_id, amount] = x.split(",").map(Number);
    return needRow({ type, item_id, amount });
  });
  const count = Math.max(1, Math.min(EXCHANGE_MAX, Math.floor(Number(countArg) || 1)));
  const st = S.getState();
  const bag = ACT.progress(st);
  const done = Number(bag[a.id]) || 0;
  if (times > 0 && done >= times) return E.noUses("đổi ở mục này", false);
  if (times > 0 && done + count > times) return E.invalidMsg("Mục này chỉ còn " + (times - done) + " lượt đổi");
  if (needVip > 0 && (Number(st.attr.vip_lv) || 0) < needVip) return E.noVip(needVip);
  for (const n of needs) {
    const want = n.amount * count;
    if (haveOf(st, n) < want) {
      const price = PRICE_TYPE[Number(n.type)];
      if (price) return E.money(price, want);
      if (Number(n.type) === 2) return E.noEquip(want);
      return E.noItem(n.name, want);
    }
  }
  for (const n of needs) takeOf(st, Object.assign({}, n, { amount: n.amount * count }));
  grant(SRDEBT.applyExchange(st, parseItems(a.items), count));
  bag[a.id] = done + count;
  return { process_list: ACT.processList(), exchanged: count };
}

// T220/J296 Single Recharge: mốc pack_usd NHẬN MIỄN PHÍ khi có một đơn mua gói ≥ giá mốc
// (activity_store.packQualified). J296 (người dùng chốt 17/11): KHÔNG còn khoá `pack_days` — mua ĐƠN MỚI
// là mốc mở lại ngay (gói KC đã bị J282 giới hạn 1 lần/ngày nên không cày được trong ngày). Không trừ ví.
// Hàm đồng bộ ⇒ state đổi trong lệnh, index.js lưu DB như mọi lệnh khác.
function buyPack(a) {
  const st = S.getState();
  const now = NOW();
  if (ACT.packActive(st, a, now)) return E.claimed("mốc " + a.pack_usd + "$");
  if (!ACT.processOf(a, ACT.progress(), st)) {
    return E.invalidMsg("Cần mua một gói nạp từ $" + a.pack_usd + " trở lên (trong thời gian sự kiện) để nhận mốc này");
  }
  (st.misc.packBuys || (st.misc.packBuys = {}))[a.id] = now;
  grant(parseItems(a.items));
  return { process_list: ACT.processList() };
}

module.exports = {
  // `makeup` là trường THÊM (client cũ bỏ qua) cho nút "Bù" của SignInView.
  SignInInfo: () => { signInSync(); return { days: signIn().days.map((day) => ({ day })), makeup: makeupInfo() }; },
  // T174 điểm danh bù: ghi ngày lỡ SỚM NHẤT, nhận dòng count+1 (nhân đôi VIP như SignIn), trừ vàng theo lần.
  SignInMakeup: () => {
    const info = makeupInfo();
    if (info.per_week <= 0) return E.invalidMsg("Điểm danh bù đang tạm tắt");
    if (!info.signed_today) return E.invalidMsg("Hãy điểm danh hôm nay trước rồi mới bù ngày đã lỡ");
    if (!info.missed) return E.invalidMsg("Tháng này bạn không có ngày nào bị lỡ để bù");
    if (info.left <= 0) return E.invalidMsg("Tuần này bạn đã bù đủ " + info.per_week + " lần, tuần sau quay lại nhé");
    const st = signIn();
    const row = signInRow(st.days.length + 1);
    if (!row) return E.signInAll();
    if (info.cost > 0) { const err = S.charge(1, info.cost); if (err) return err; }
    st.days.push(info.first);
    st.mk.used += 1;
    const vipNeed = Number(row.twice_drop_vip_lv) || 0;
    const twice = vipNeed > 0 && (Number(S.attr.vip_lv) || 0) >= vipNeed;
    S.grantTask([{ type: row.item_type, item_id: row.item_id, amount: (Number(row.amount) || 0) * (twice ? 2 : 1) }]);
    return { day: info.first, row: row.day, cost: info.cost, days: st.days.map((day) => ({ day })), makeup: makeupInfo() };
  },
  // Điểm danh: nhận dòng thưởng của lần thứ count+1 của tháng, nhân đôi khi VIP đủ mức
  // `twice_drop_vip_lv` (diem_danh.md mục Quy tắc + SignInReward.js:16-33).
  SignIn: () => {
    signInSync();
    const today = new Date().getDate();
    if (signIn().days.includes(today)) return E.signInDone();
    const row = signInRow(signIn().days.length + 1);
    if (!row) return E.signInAll();
    signIn().days.push(today);
    const vipNeed = Number(row.twice_drop_vip_lv) || 0;
    const twice = vipNeed > 0 && (Number(S.attr.vip_lv) || 0) >= vipNeed;
    S.grantTask([{ type: row.item_type, item_id: row.item_id, amount: (Number(row.amount) || 0) * (twice ? 2 : 1) }]);
    return { day: today };
  },

  // Thời gian sự kiện: mỗi sự kiện có khoảng THẬT trong data/events.json (activity_store.windowOf).
  GetAllEvents: () => ({ events: SRDEBT.viewEvents(S.getState(), ACT.eventsForClient(NOW())) }),
  GetAllEventsProcess: () => ({ process_list: ACT.processList() }),
  GetEventProcess: () => ({ process_list: ACT.processList() }),
  ReceivedEventAward: (params = []) => {
    const id = Number(params[1]);
    const a = ACT.activityById(id);
    if (!a) return E.activityMissing();
    // Ngoài khung thời gian của chu kỳ thì hoạt động chưa chạy (GetAllEvents dùng cùng windowOf).
    const w = ACT.windowOf(a, NOW());
    if (NOW() < w.from || NOW() > w.to) return E.activityOff();
    // Đường NHẬN cũng phải tự sang chu kỳ mới trước khi đọc tiến độ/đã nhận: người chơi mở màn Hoạt
    // động từ tuần trước rồi bấm nhận (hoặc client cũ) sẽ đọc tiến độ + cờ "đã nhận" của chu kỳ CŨ —
    // vừa chặn oan mục đã hết chu kỳ, vừa cho nhận sớm bằng tiến độ cũ. processList cũng gọi hàm này.
    ACT.resetIfNewCycle(NOW(), S.getState());
    const types = Number(a.types);
    // types 100 = dòng "Đang cập nhật" của mục chưa chụp bên trong: client ẩn nút nhận, server cũng chặn.
    if (types === 100) return E.invalid("hoạt động này chỉ để xem, chưa có nội dung để nhận");
    if (types === 15) return exchangeClaim(a, params[2]);   // J369: params[2] = số lượt đổi nhanh
    if (ACT.packUsdOf(a) > 0) return buyPack(a);
    if (ACT.received()[id]) return E.claimed("phần thưởng hoạt động");
    const cond = String(a.conditions).split(",");
    // types 1 "Tổng nạp đạt mốc": mốc là SỐ $ ở conditions[1] khi có 2 phần ("1,20" = nạp đủ $20),
    // còn "20" (lịch cũ) thì mốc ở conditions[0]. Tiến độ = tổng $ trong khung sự kiện
    // (activity_store.processOf đọc misc.recharge.log).
    const target = types === 1 && cond.length > 1 ? (Number(cond[1]) || 0) : (Number(cond[0]) || 0);
    // types 13 = mốc VIP: tiến độ là cấp VIP hiện tại, mốc chặn ở conditions[1] (client
    // ActivityItemRender.js:97-106 tô xám nút khi `gamePlayer.vip_lv < conditions[1]`).
    const process = ACT.processOf(a, ACT.progress(), null);
    if (types === 13) {
      const needVip = Number(cond[1]) || 0;
      if ((Number(S.attr.vip_lv) || 0) < needVip) return E.noVip(needVip);
    }
    if (process < target) return E.activityNotMet(process, target);
    ACT.received()[id] = 1;
    grant(parseItems(a.items));
    // J283/J287: dòng quà có `grant_frame` (khung động, vd mốc $800 "Nạp Mỗi Ngày" ⇒ 903) hoặc
    // `grant_head` (avatar động 9001..9004) = MỞ VĨNH VIỄN id động đó, không phải quà vật phẩm.
    // state.ownDynamic là ĐƯỜNG DUY NHẤT mở quyền (khung ⇒ misc.framesOwned, avatar ⇒ misc.headsOwned,
    // rồi syncFrameIds hợp vào attr.lb_owned) — dùng chung với đường admin tặng tay J286; nhận lại các
    // ngày sau chỉ là no-op vì ownDynamic không thêm id đã có.
    for (const field of ["grant_frame", "grant_head"]) {
      const id = Number(a[field]) || 0;
      if (id > 0) S.ownDynamic(id);
    }
    return { process_list: ACT.processList() };
  },

  // Màn vòng quay: MỌI sự kiện VÒNG QUAY (types 101 = ActiveView.TYPE_ZUAN_PAN) có một vòng quay cùng
  // id, vì client vẽ icon bánh xe rồi mở màn quay theo id sự kiện (`ActivityDataManager.js:30-45`,
  // hoat_dong.md mục "1. Thẻ và kind" #6). Ảnh game thật là MỘT màn có 3 tab trái (Vật phẩm/Medal, Vàng,
  // KC) ⇒ mỗi vòng quay trả cả 3 vòng của data/lucky_wheels.json; giá/ô/trọng số nằm ở file đó, không
  // bịa ở đây. KHÔNG trả map rỗng vì như vậy là tắt tính năng đang chạy.
  LuckyInfo: (params = []) => {
    // J366: vòng quay Giáng sinh KHÔNG nằm trong events.json (để không chiếm icon vòng quay ở làng) — màn
    // Lễ Hội gọi `LuckyInfo [id vòng Giáng sinh]` và chỉ nhận đúng vòng đó, chỉ tab vật phẩm (Chocolate).
    const reqId = Number((params || [])[0]) || 0;
    if (XMAS.isWheel(reqId)) {
      const ring = XMAS.wheelRing();
      const basic = { id: reqId, name: ring.name, descble: "Mỗi lượt quay tốn 1 Chocolate.$" + XMAS.DATA.wheel.rule,
        gold_enable: 0, stone_enable: 0, item_enable: 1, gold_cost: 0, stone_cost: 0,
        item_id: ring.cost.item_id, item_amount: ring.cost.amount, gold_limit: 0, stone_limit: 0,
        item_limit: Number(LUCKY_LIMITS.item) || 999999 };
      const pool = ring.cells.map((c, i) => ({ seq: 300 + i, lucky_type: 3, item_type: Number(c.item_type) || 1,
        item_id: Number(c.item_id) || 0, item_amount: Number(c.amount) || 1, weight: Math.max(1, Number(c.weight) || 1) }));
      return { luckys: { [reqId]: basic }, items: { [reqId]: pool } };
    }
    // Tên biến tránh chữ `items` trần: reward_audit quét tĩnh coi `items[...] = ...` là handler tự ghi túi.
    const wheelBasicById = {}, wheelPoolById = {};
    for (const id of ACT.LOTTERY_IDS) {
      // Tên riêng của từng vòng quay (Gold/Diamond/Medal) = tiêu đề sự kiện của chính nó — xem luckyName.
      wheelBasicById[id] = Object.assign({}, luckyBasic, { id, name: luckyName(id) });
      wheelPoolById[id] = luckyItems;
    }
    return { luckys: wheelBasicById, items: wheelPoolById };
  },
  // `PlayerLuckyInfo [id]` = số lượt đã quay CỦA VÒNG QUAY ĐÓ; không truyền id (hoặc id lạ) thì trả bộ đếm
  // rỗng — vẫn là 3 số như hợp đồng client (ActivityDataManager.js:65-75).
  PlayerLuckyInfo: (params = []) => Object.assign({}, luckyUsed(Number((params || [])[0]))),
  LuckyLogs: () => ({ logs: luckyLogs().slice(-30) }),
  // Lucky [id sự kiện, tab 1 vàng / 2 KC / 3 vật phẩm (Medal), số lượt 1 hoặc 10].
  // · Trừ tiền: tab 1 `gold`, tab 2 `stone`, tab 3 trừ ĐÚNG vật phẩm `cost.item_id` (Huân Chương 10050);
  //   số lượt 10 ⇒ giá = 9 lượt (client in "10%off", LotteryView.js:43,675).
  // · Thiếu tiền ⇒ lỗi tiếng Việt của errors.js, KHÔNG trừ gì.
  // · Ô trúng chọn theo `weight` (tab 1,3 chia đều, tab 2 KC chỉnh 15/11 hồn ≈25,7%·mảnh ≈62,5%·chìa ≈11,8% (chìa ×1 7,4% > chìa ×2 4,4%); chưa có tỉ lệ gốc, xem `_doc` của file dữ liệu);
  //   quà về túi qua grantActive (push Item/Equip), log ghi `seq` của ĐÚNG tab để client tra ra tên ô
  //   trúng (LotteryView.js:637,890-891) và hiện "Chúc mừng <tên> nhận được: Đạo cụ: <tên>".
  Lucky: (params = []) => {
    const wheelId = Number(params[0]);
    const tab = Number(params[1]);
    const count = Math.max(1, Math.min(10, Number(params[2]) || 1));
    // J366: vòng Giáng sinh = bể ô + giá RIÊNG (xmas_2026.json), chỉ tab 3, chỉ khi Lễ Hội đang mở.
    const xmasWheel = XMAS.isWheel(wheelId);
    if (xmasWheel && !XMAS.wheelLive()) return E.invalidMsg("Vòng Quay Giáng Sinh đã đóng");
    if (xmasWheel && XMAS.lvDeny()) return E.invalidMsg(XMAS.lvDeny());   // J366d: dưới xmas.min_lv — từ chối TRƯỚC khi trừ Chocolate
    if (xmasWheel && tab !== 3) return E.lotteryMissing();
    const ring = xmasWheel ? XMAS.wheelRing() : luckyRing(tab);
    const pool = xmasWheel
      ? ring.cells.map((c, i) => ({ seq: 300 + i, lucky_type: 3, item_type: Number(c.item_type) || 1,
          item_id: Number(c.item_id) || 0, item_amount: Number(c.amount) || 1, weight: Math.max(1, Number(c.weight) || 1) }))
      : luckyItems.filter((x) => x.lucky_type === tab);
    if (!ring || !pool.length) return E.lotteryMissing();
    const field = LUCKY_TAB_FIELD[tab];
    const used = luckyUsed(wheelId);            // bộ đếm của ĐÚNG vòng quay client đang mở
    const price = luckyPrice(ring, count);
    const cost = ring.cost || {};
    const kind = String(cost.kind || "");
    if (kind === "gold") {
      if ((Number(S.attr.gold) || 0) < price) return E.gold(price);
      S.attr.gold -= price;
    } else if (kind === "stone") {
      if ((Number(S.attr.stone) || 0) < price) return E.stone(price);
      S.attr.stone -= price;
    } else if (kind === "item") {
      const itemId = Number(cost.item_id) || 0;
      if ((Number(S.items[itemId]) || 0) < price) return E.noItem(cost.item_name || "vật phẩm", price);
      S.addItem(itemId, -price);
    }
    used[field] = (Number(used[field]) || 0) + count;
    // Chọn ô trúng theo trọng số: rơi vào khoảng [0,total) rồi trừ dần ⇒ ô nặng ra nhiều hơn.
    const total = pool.reduce((a, x) => a + (Number(x.weight) || 1), 0);
    const pick = () => {
      let r = Math.random() * total;
      for (const x of pool) { r -= Number(x.weight) || 1; if (r < 0) return x; }
      return pool[pool.length - 1];
    };
    const logs = [], wonRows = [];
    for (let i = 0; i < count; i++) {
      // J366: bảo hiểm vòng Giáng sinh — lượt thứ 50, 100… chắc chắn ra ô lớn (đếm trước noteSpins).
      const forced = xmasWheel ? XMAS.pityCell(i) : -1;
      const won = forced >= 0 && pool[forced] ? pool[forced] : pick();
      grant([{ type: won.item_type, item_id: won.item_id, amount: won.item_amount }]);
      const log = { seq: won.seq, player_name: String(S.attr.team_name || ""), item: won.item_id };
      logs.push(log);
      luckyLogs().push(log);
      if (xmasWheel) wonRows.push({ type: won.item_type, item_id: won.item_id, amount: won.item_amount });
    }
    if (xmasWheel) XMAS.noteSpins(count, wonRows);
    return { logs };
  },

  // Chữ chạy trong làng = thông báo kind='marquee' do web admin tạo (bảng `announcements`). Không có
  // thông báo nào thì giữ câu chào cũ để làng vẫn có marquee như trước.
  LanternInfo: () => ({ lanterns: marquees() }),
  Lantern: () => {
    const list = marquees();
    const l = list[list.length - 1];
    return { lantern: { id: l.id, type: 1, msg: l.msg, params: [] } };
  },

  // Lọc lại theo hạn dùng tại thời điểm gọi (thư có thể hết hạn trong lúc nhân vật đang online, khi đó
  // state.mails là ảnh chụp lúc Login).
  MessageInfo: () => {
    const now = NOW();
    return { messages: mails().filter((m) => !m.expires_at || Number(m.expires_at) > now) };
  },
  // Nhận thư: trao quà (một lần) rồi đánh dấu đã đọc/đã nhận. Thư đã nhận thì từ chối, để bấm hai
  // lần (hoặc hai tab) không nhân đôi phần thưởng; cột claimed_at trong DB là bản ghi bền.
  ReadMessage: (params = []) => {
    const id = Number((params || [])[0]);
    const m = mails().find((x) => x.id === id);
    if (!m) return E.mailMissing();
    const data = parseParams(m.params);
    const items = data.items || [];
    // Rương của thư: client đọc `data.box_id` TRƯỚC, không có thì mới dùng `data.params.boxId`
    // (MailReward.js:321-345) ⇒ server phải nhận đúng cả hai, không chỉ cột `mail.box_id`.
    const boxId = Number(m.box_id) > 0 ? Number(m.box_id) : Number(data.boxId) || 0;
    const bonusPoint = (Number(m.message_type) === 16 || Number(m.message_type) === 18) ? Math.max(0, Number(data.bonus_point) || 0) : 0;
    const hasReward = bonusPoint > 0 || items.length > 0 || (Array.isArray(data.goods) && data.goods.length > 0) || boxId > 0;
    if (m.has_read && hasReward) return E.mailRead();
    if (m.has_read) return E.claimed("đọc thư");
    // J330: thư quà Huyết Nguyệt mà trận đã nhận ở màn kết quả ⇒ không trao lần hai (khép khe hở refresh)
    const ck = String(data.kind || "");
    if (ck.startsWith("coboss_") && require("../coboss").claimedByKind(ck)) {
      m.has_read = 1;
      mailStore.markClaimedByKind(S.currentPlayerId(), ck).catch(() => {});
      return E.claimed("đọc thư");
    }
    m.has_read = 1;
    // Quà của thư đi qua HAI bảng số hiệu khác nhau của client: `params.items`/attachments của GM dùng
    // ActiveItem (work/admin/lib/rewards.js), còn dòng `box_drop` dùng BOXDROPTYPE — trao qua CÙNG một
    // hàm (state.giveRewards) với đúng cách đánh số, để món nào cũng vào túi và có push.
    S.giveRewards(items, "active");
    // LSV 7vs7 (thư loại 16): Duel Coin LSV = cs_dark_arena_point (ActiveItem 11, state.js:896), không phải
    // dark_arena_point của Lôi Đài thường.
    if (bonusPoint > 0) S.grantActive([{ type: 11, item_id: 0, amount: bonusPoint }]);
    // J147: quà của GÓI/THẺ (admin Cấp tay) nằm ở `params.goods` — mail_store.view tách ra khỏi `items`
    // vì bảng số hiệu ActiveItem đã dùng 11/12/14 cho thứ khác; trao bằng ĐÚNG quy tắc trao gói
    // (goods_override.applyDrops: kim cương / số ngày thẻ / trọn đời / vật phẩm).
    const goodsRows = Array.isArray(data.goods) ? data.goods : [];
    if (goodsRows.length) GOODS.applyDrops(S.getState(), goodsRows);
    // Thư có rương thưởng (loại 2 = thưởng hạng Đấu trường, 17 = tháp vô hạn…): trao CẢ rương theo bảng
    // `box_drop`, đúng danh sách client vẽ trong thư (MailReward.js:321-345), bội `params.multi + 1`.
    const multi = Math.max(1, Number(data.multi || 0) + 1);
    const boxRows = boxId > 0 ? S.boxDropRows(boxId) : [];
    S.giveRewards(boxRows.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount * multi })), "box");
    // Phần thưởng này do GM phát (thư trong bảng `mail`) nên ledger ghi source='admin' + admin_id.
    if (m.admin_id) S.getState().ledgerOpts = { source: "admin", adminId: m.admin_id };
    // Ghi dấu vào DB (game là chủ ghi của hai cột này). Lỗi ghi không làm hỏng lượt nhận đã trả lời:
    // state RAM đã chặn nhận hai lần trong phiên này.
    const charId = S.currentPlayerId();
    if (!hasReward) {
      // T142: thư KHÔNG có quà — bấm OK (ReadMessage) là đọc xong ⇒ XOÁ hẳn khỏi DB + khỏi danh sách,
      // không giữ dòng "đã đọc" làm hộp thư tồn đọng. Client khớp sẵn: sau ReadMessage nó bỏ dòng
      // (MailView.js updateMail → `mails.splice` khi Mail.READ_NONE) và lần mở hộp thư sau cũng lọc bỏ
      // "đã đọc + thư hệ thống + không items" (MailView.js:59-60) ⇒ không cần đổi client.
      const list = S.mails;
      if (Array.isArray(list)) {
        const at = list.indexOf(m);
        if (at >= 0) list.splice(at, 1);
      }
      mailStore.deleteMail(charId, id)
        .catch((e) => console.log("[mail] không xoá được thư không quà " + id + ": " + e.message));
      return {};
    }
    const save = mailStore.markClaimed(charId, id);
    save.catch((e) => console.log("[mail] không ghi được trạng thái thư " + id + ": " + e.message));
    return {};
  },

  DailyInfo: () => ({ dailyCount: dailyCount() }),
  // Nhận thưởng nhiệm vụ ngày. Điều kiện đủ mục tiêu kiểm Ở SERVER (trước đây thiếu, nên nhận được
  // thưởng dù chưa làm), thưởng trao đủ 3 dòng TaskReward (KC + exp đội + exp VIP), và type 12 (thể lực)
  // theo đúng khung giờ với cờ riêng từng khung.
  DailyTaskAward: (params = []) => {
    const type = Number(params[0]);
    const t = CONF.daily_task.find((x) => x.task_type === type);
    if (!t) return E.taskMissing();
    const st = S.getState();
    SIDE.resetIfDue(st, NOW());
    const done = SIDE.dailyDone(st);
    if (type === 12) {
      const win = SIDE.staminaWindow(NOW());
      if (!win) return E.invalid("chưa tới khung giờ nhận thể lực");
      const windows = SIDE.dailyWindows(st);
      if (windows[win.key]) return E.claimed("thể lực khung này");
      windows[win.key] = 1;
      S.attr.sp = (Number(S.attr.sp) || 0) + win.sp;
      return {};
    }
    if (done[type]) return E.taskClaimed();
    // J151: dòng quà của THẺ (task_type 0/1/19/21/23) chỉ nhận được khi ĐANG có thẻ. Trước đây
    // `amount` của các dòng này = 0 nên kiểm tiến độ bên dưới luôn đạt ⇒ ai cũng nhận 6.000 KC +
    // 10tr vàng/ngày dù chưa từng mua thẻ (ConfigData daily_task + docs/game_spec/nhiem_vu_ngay.md).
    const cardType = CARD.typeOfTask(type);
    if (cardType && !CARD.active(st, cardType, NOW())) {
      return E.invalidMsg("Bạn chưa có " + (t.name || "thẻ") + " hoặc thẻ đã hết hạn");
    }
    // Type 13 (thẻ càn quét) chỉ mở cho tài khoản VIP (MissionMain.js:96-101, Mission.getReach:13).
    if (type === 13 && !(Number(S.attr.vip_lv) > 0)) return E.noVip(1);
    if (type !== 13 && (Number(SIDE.dailyProgress(st)[type]) || 0) < (Number(t.amount) || 0)) {
      return E.taskNotDone();
    }
    done[type] = 1;
    const rewards = [];
    // Bug #132: dòng nhiệm vụ VIP (task_type 13) cộng thêm 10 mỗi cấp VIP trên MỌI dòng thưởng —
    // `HonorItemRender.js:71` (câu giới thiệu) và `:86` (nhãn "×N" cạnh từng icon) đều vẽ
    // `amount + max(vip_lv - 1, 0) * 10`, nên số server trao phải bằng số màn hình hiện. Config
    // `daily_task` type 13 = thẻ càn quét 40010 ×20 ⇒ VIP 8 = 20 + 7×10 = 90 thẻ (đúng số người chơi báo).
    const vipBonus = type === 13 ? Math.max((Number(S.attr.vip_lv) || 0) - 1, 0) * 10 : 0;
    // J147: thẻ có GHI ĐÈ quà ngày (bảng goods_override) thì trao đúng dòng admin đã sửa — client nhận
    // cùng danh sách qua gói GoodsOverride lúc Login nên "quà nhận = quà hiển thị".
    const ovDaily = GOODS.dailyOfTask(type);
    if (ovDaily) {
      for (const r of ovDaily) rewards.push({ type: r.type, item_id: r.item_id, amount: r.amount + vipBonus });
    } else {
    for (let i = 1; i <= 4; i++) { // J334: thẻ Chìa có 4 dòng quà ngày
      if (t["award_type_" + i]) rewards.push({ type: t["award_type_" + i], item_id: t["award_id_" + i], amount: (Number(t["award_amount_" + i]) || 0) + vipBonus });
    }
    }
    S.grantTask(rewards);
    return {};
  },

  Get: (params = []) => { const key = String(params[0] || ""); return { key, value: keyValues()[key] || 0 }; },
  // Client ghi cờ hướng dẫn bằng `Set` (GameGuide.setGuideResult: addEmbattle/enterFight/releaseSkill/
  // callHero/openChat/openGroupFight/LAST_RECHARGE_TIME). Trước đây `Set` là no-op nên cờ không bao giờ
  // được lưu: mask hướng dẫn đã làm rồi lại hiện lại (và mask thứ hai chặn click, xem #105 T4b).
  Set: (params = []) => {
    const key = String((params && params[0]) || "");
    if (!key) return E.invalid("thiếu tên biến cần lưu");
    keyValues()[key] = Number(params[1]) || 0;
    return { key, value: keyValues()[key] };
  },
  MidnightGet: (params = []) => { const key = String(params[0] || ""); return { key, value: keyValues()[key] || 0 }; },
};
