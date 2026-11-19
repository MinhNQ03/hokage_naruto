// J151 — THẺ của người chơi: tháng / tháng vàng / trọn đời / tuần vàng / tuần bạch kim.
//
// NGUỒN (client là chuẩn, không chế luật):
//   · src/modules/shop/ShopStoneItemRender.js:4 `cards = {3101:0, 3102:19, 3103:1, 3104:21, 3105:23}`
//     (goods id → task_type của quà ngày); :5-10 field Player theo goods id
//     (3101 card_time, 3103 card_gold_time, 3104 card_week_time, 3105 card_week_bo_time, 3102 is_card_forever);
//     :19-20 số KC "Nhận ngay" = first_buy_extra_stone của goods_drop.
//   · ShopStone.js:107-113 PLAYER_GOODS_COUNT_ID_<id> (đã mua ⇒ không còn bonus lần đầu);
//     :116-163 PLAYER_*_EXPIRE_TIME + MONTH_CARD_FOREVER (Shop + DropMenu đọc).
//   · MissionMain.js:52-53 (DailyInfo dailyCount) cùng các khoá thẻ.
//   · ConfigData goods_drop: 3101 type 11 ×30 ngày, 3102 type 14 (trọn đời), 3103 type 12 ×30,
//     3104 type 16 ×7, 3105 type 17 ×7.
//   · docs/game_spec/nhiem_vu_ngay.md: tài khoản mới KHÔNG có thẻ nào.
//
// LƯU: characters.data.misc.cards = {"11":end, "12":end, "14":1, "16":end, "17":end}
// (khoá = goods_drop type, end = giây TUYỆT ĐỐI). st.attr.card_time / is_card_forever vẫn được đồng bộ
// vì client đọc chúng ở baseModel/Player.js:345-346 và admin_notify/db/characters ghi chúng.
const S = require("./state");

const DAY = 86400;
// Mốc 2001-09-09: card_time nhỏ hơn = giá trị "số ngày" kiểu cũ (cộng dồn từ 0 ⇒ hạn năm 1970).
const LEGACY = 1e9;

const TYPES = {
  11: { goods: 3101, task: 0, key: "PLAYER_CARD_EXPIRE_TIME", field: "card_time" },
  12: { goods: 3103, task: 1, key: "PLAYER_GOLD_CARD_EXPIRE_TIME", field: "card_gold_time" },
  14: { goods: 3102, task: 19, key: "MONTH_CARD_FOREVER", field: "is_card_forever", forever: true },
  16: { goods: 3104, task: 21, key: "PLAYER_WEEK_CARD_EXPIRE_TIME", field: "card_week_time" },
  // J334: Thẻ Tháng Bạch Kim (goods 3106, 30 ngày, quà ngày task_type 24) — hàng ConfigData thêm bằng balance_patch.rows_add.
  18: { goods: 3106, task: 24, key: "PLAYER_KEY_CARD_EXPIRE_TIME", field: "card_key_time" },
  17: { goods: 3105, task: 23, key: "PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME", field: "card_week_bo_time" },
};

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// Giây tuyệt đối: thiếu/không hợp lệ thì lấy giờ server (cùng quy ước NOW() của handlers).
const atSec = (v) => { const s = Math.floor(n(v)); return s > 0 ? s : Math.floor(Date.now() / 1000); };

const typeOfGoods = (goodsId) => {
  const id = n(goodsId);
  for (const t of Object.keys(TYPES)) if (TYPES[t].goods === id) return Number(t);
  return 0;
};
const typeOfTask = (taskType) => {
  const tt = n(taskType);
  for (const t of Object.keys(TYPES)) if (TYPES[t].task === tt) return Number(t);
  return 0;
};

function cardsOf(st) {
  if (!st) return {};
  const misc = st.misc || (st.misc = {});
  if (!misc.cards || typeof misc.cards !== "object" || Array.isArray(misc.cards)) misc.cards = {};
  return misc.cards;
}

// Số ngày của thẻ = amount dòng goods_drop của goods đó (ConfigData, không chép số vào code).
function daysOf(type) {
  const meta = TYPES[n(type)];
  if (!meta || meta.forever) return 0;
  const row = ((S.CONFIG && S.CONFIG.goods_drop) || []).find((r) => n(r.goods_id) === meta.goods);
  return Math.max(0, n(row && row.amount));
}

// Đồng bộ hai trường attr mà client/admin đọc (Player.js:345-346).
function syncAttr(st) {
  if (!st) return;
  const attr = st.attr || (st.attr = {});
  const c = cardsOf(st);
  attr.card_time = n(c[11]) || 0;
  attr.is_card_forever = n(c[14]) ? 1 : 0;
}

// DI TRÚ LƯỜI: hồ sơ mua thẻ trước J151 có card_time = số ngày × 86400 (cộng dồn từ 0 ⇒ hạn 1970).
// Dựng lại hạn thật từ sổ ví (kind "buy" + goods_id + t) theo đúng luật grant(), rồi bỏ giá trị cũ.
function ensure(st) {
  let c = cardsOf(st);
  if (!st) return c;
  const misc = st.misc;
  if (misc.cardsMigrated) return c;
  misc.cardsMigrated = 1;
  const attr = st.attr || (st.attr = {});
  if (n(attr.card_time) > 0 && n(attr.card_time) < LEGACY) {
    for (const k of Object.keys(c)) delete c[k];
    const log = misc.wallet && Array.isArray(misc.wallet.log) ? misc.wallet.log.slice() : [];
    log.sort((a, b) => n(a && a.t) - n(b && b.t));
    for (const e of log) {
      if (!e || String(e.kind) !== "buy") continue;
      const type = typeOfGoods(e.goods_id);
      if (!type) continue;
      grant(st, type, daysOf(type), n(e.t));
    }
    if (!n(c[11])) attr.card_time = 0; // thẻ tháng cũ không có trong sổ ⇒ bỏ hạn 1970
  }
  if (n(attr.is_card_forever) === 1) c[14] = 1; // hồ sơ cũ đang giữ trọn đời trong attr
  syncAttr(st);
  c = cardsOf(st);
  return c;
}

// Hạn (giây) của thẻ `type`; 14 = 1 khi đã có thẻ trọn đời, 0 khi chưa từng có.
function endOf(st, type) {
  if (st) ensure(st);
  const t = n(type);
  if (!TYPES[t]) return 0;
  return n(cardsOf(st)[t]) || 0;
}

function active(st, type, now) {
  const t = n(type);
  if (!TYPES[t]) return false;
  const end = endOf(st, t);
  if (TYPES[t].forever) return end === 1;
  return end > atSec(now);
}

// Cấp `days` ngày: end = max(now, end) + ngày×86400 (mua lại khi còn hạn thì CỘNG THÊM).
function grant(st, type, days, at) {
  const t = n(type);
  const meta = TYPES[t];
  if (!st || !meta) return 0;
  ensure(st);
  const c = cardsOf(st);
  if (meta.forever) c[t] = 1;
  else c[t] = Math.max(atSec(at), n(c[t])) + Math.max(0, n(days)) * DAY;
  syncAttr(st);
  return c[t];
}

// J284 (người dùng chốt 17/11) — N ngày còn lại tối đa để MUA GIA HẠN thẻ ngày. MỘT nguồn:
// tunable `wallet.card_renew_days` (admin chỉnh) ⇒ lời từ chối của wallet.createOrder, dữ liệu màn Nạp
// và chữ "Quy tắc nạp" của client đổi theo, không chép cứng số 3 ở đâu khác.
function renewDays() {
  try { return Math.max(0, Math.floor(n(require("./tunables").get("wallet.card_renew_days")))); }
  catch (e) { return 3; } // chưa nạp được bảng tunable (test thuần): giữ đúng mặc định DEFS
}

// Mốc reset ngày KẾ TIẾP (giây tuyệt đối) — CÙNG quy ước với side_effects.dayKey: giờ địa phương,
// mốc RESET_HOUR (5h sáng). Client đếm ngược tới số này (ShopStoneItemRender "Mua lại sau HH:MM:SS").
function nextResetAt(nowSec) {
  const SE = require("./side_effects"); // nạp trễ: side_effects không cần cards
  const at = atSec(nowSec);
  const h = n(SE.RESET_HOUR);
  const d = new Date(at * 1000);
  let next = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0, 0, 0).getTime() / 1000);
  if (next <= at) next += DAY;
  return next;
}

// J284: dữ liệu màn NẠP cần để hiện luật + đếm ngược: gói KC đã mua HÔM NAY (ranh giới = dayKey, cùng
// luật wallet.goodsBoughtToday), mốc reset kế tiếp, N ngày gia hạn, giờ reset. Đi CÙNG ĐƯỜNG với thông
// tin thẻ (serverInfoKeys → ShopStone.js:105-158) và cả trong WalletInfo (wallet.walletInfo).
function rechargeKeys(st, now) {
  if (st) ensure(st);
  const at = atSec(now);
  const SE = require("./side_effects"); // nạp trễ: side_effects không cần cards
  const day = SE.dayKey(at);
  const misc = (st && st.misc) || {};
  const log = misc.wallet && Array.isArray(misc.wallet.log) ? misc.wallet.log : [];
  const ids = [];
  for (const e of log) {
    if (!e || String(e.kind) !== "buy") continue;
    const id = n(e.goods_id);
    if (!id || typeOfGoods(id)) continue;          // thẻ đi đường thẻ, "gói KC" mới đếm ở đây
    if (ids.indexOf(id) >= 0) continue;
    if (SE.dayKey(n(e.t)) !== day) continue;        // mua ngày TRƯỚC thì không tính
    ids.push(id);
  }
  const resetAt = nextResetAt(at);
  return {
    WALLET_GOODS_TODAY: ids,
    WALLET_RESET_AT: resetAt,
    WALLET_RESET_IN: Math.max(0, resetAt - at),
    WALLET_CARD_RENEW_DAYS: renewDays(),
    WALLET_RESET_HOUR: n(SE.RESET_HOUR),
  };
}

// Các khoá `playerInfo`/`dailyCount` client đọc. Gửi cả hạn ĐÃ QUA để Shop hiện "Đã hết hạn"
// (ShopStoneItemRender.js:8-10), còn mission thì client tự so với giờ server.
function dailyKeys(st, now) {
  if (st) ensure(st);
  const c = cardsOf(st);
  const out = {};
  for (const k of Object.keys(TYPES)) {
    const meta = TYPES[k];
    const v = n(c[k]);
    if (meta.forever) { if (v === 1) out[meta.key] = 1; continue; }
    if (v > 0) out[meta.key] = v;
  }
  return out;
}

// ServerInfo.playerInfo = khoá thẻ + PLAYER_GOODS_COUNT_ID_<goods id> cho bonus lần đầu của Shop
// (ShopStone.js:107-113, ShopStoneItemRender.js:17-20: đã mua ⇒ bonus = 0).
function serverInfoKeys(st, now) {
  const out = dailyKeys(st, now);
  // J338: 5 id goods2 reset_type 1 (làm mới Tháp Vô Cực / Tháp Mở rộng) — gửi đúng số lượt ĐÃ DÙNG
  // trong THÁNG NÀY + thời điểm mua để client NOEndTowerView biết còn lượt hay không
  // (NOEndTowerView.js:188-210, chặn ở :497). Lazy require: tower_refresh đọc state.js.
  Object.assign(out, require("./tower_refresh").playerInfoKeys(st, now));
  const misc = (st && st.misc) || {};
  const log = misc.wallet && Array.isArray(misc.wallet.log) ? misc.wallet.log : [];
  const seen = Object.create(null);
  for (const e of log) {
    if (!e || String(e.kind) !== "buy") continue;
    const id = n(e.goods_id);
    if (id) seen[id] = 1;
  }
  for (const id of Object.keys(seen)) out["PLAYER_GOODS_COUNT_ID_" + id] = seen[id];
  // J284: dữ liệu màn Nạp (gói KC đã mua hôm nay, mốc reset kế tiếp, N ngày gia hạn, giờ reset).
  // Khoá WALLET_* — client chỉ đọc đúng tên, vòng lặp PLAYER_GOODS_COUNT_ID_ ở ShopStone bỏ qua.
  const rk = rechargeKeys(st, now);
  for (const k of Object.keys(rk)) out[k] = rk[k];
  return out;
}

module.exports = {
  DAY, LEGACY, TYPES, typeOfGoods, typeOfTask, cardsOf, daysOf, endOf, active, grant, dailyKeys,
  serverInfoKeys, syncAttr, renewDays, nextResetAt, rechargeKeys,
};
