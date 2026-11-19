// J147 — GHI ĐÈ tên + quà của GÓI/THẺ (bảng `goods_override`, migration 016).
//
// MỘT nguồn cho cả ba nơi dùng:
//   · shop/thanh toán: client thấy tên + quà nào thì server trao đúng quà đó (quà nhận = quà hiển thị);
//   · mua bằng ví (wallet.dropRows / wallet.grantToState) — dùng dropsOf + applyDrops;
//   · admin Cấp tay (thư GM) và quà NGÀY của thẻ (DailyTaskAward) — dùng dropsOf + dailyOf.
//
// Quy tắc trao quà của `goods_drop` (type 5 = kim cương, 11/12/16/17 = số NGÀY thẻ, 14 = thẻ trọn đời,
// 1/15 = vật phẩm) KHÔNG phải luật mới: nó chép nguyên từ wallet.grantToState (J135) — chuyển sang đây
// để mọi đường trao dùng chung một bản, không có bản thứ hai lệch nhau.
const { pool } = require("./db/config");
const S = require("./state");
const CARD = require("./cards"); // J151: hạn thẻ tính ở MỘT chỗ (cards.grant)

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const day = 86400;

// Thẻ → task_type quà ngày trong ConfigData `daily_task` (đúng bảng client đọc:
// client/src/modules/shop/ShopStoneItemRender.js:5 `cards`). Giữ ở đây để server trao quà ngày của
// thẻ đúng dòng mà màn hình hiện (client nhận cùng dữ liệu qua gói GoodsOverride).
const CARD_TASK = { 3101: 0, 3102: 19, 3103: 1, 3104: 21, 3105: 23, 3106: 24 };

let MAP = new Map();
let loadedAt = 0;
// J166: đã cảnh báo gói thẻ nào thiếu dòng thẻ trong goods_override (1 lần/gói, không spam log).
const warnedCardFallback = new Set();

function normDrops(list) {
  return (Array.isArray(list) ? list : []).map((d) => ({
    type: n(d && d.type), item_id: n(d && (d.item_id !== undefined ? d.item_id : d.id)), amount: n(d && d.amount),
  }));
}

// Nạp lại toàn bộ bảng. Gọi ở Login (force=true) nên admin sửa là người chơi đăng nhập lại thấy ngay.
async function load(force) {
  if (!force && loadedAt) return MAP;
  const { rows } = await pool.query(
    "SELECT goods_id, name, drops, first_buy_stone, daily, price_cents FROM goods_override");
  const next = new Map();
  for (const r of rows) {
    next.set(n(r.goods_id), {
      id: n(r.goods_id), name: String(r.name || ""),
      drops: normDrops(r.drops), first_buy_stone: n(r.first_buy_stone), daily: normDrops(r.daily),
      // J162: giá admin đặt (cent USD). null = KHÔNG sửa giá ⇒ giữ giá mặc định như trước.
      price_cents: r.price_cents === null || r.price_cents === undefined ? null : n(r.price_cents),
    });
  }
  MAP = next;
  loadedAt = Date.now();
  return MAP;
}

const get = (goodsId) => MAP.get(n(goodsId)) || null;
const clear = () => { MAP = new Map(); loadedAt = 0; };

// Quà của gói/thẻ, cùng hình dạng `wallet.dropRows` cũ: {type, item_id, amount, first_buy_extra_stone}.
// null = gói này không có ghi đè (dùng ConfigData như trước).
function dropsOf(goodsId) {
  const ov = get(goodsId);
  if (!ov) return null;
  const id = n(goodsId);
  const rows = ov.drops.map((d, i) => ({
    type: d.type, item_id: d.item_id, amount: d.amount,
    first_buy_extra_stone: i === 0 ? ov.first_buy_stone : 0,
  }));
  // J166: gói THẺ mà drops ghi đè THIẾU dòng loại thẻ (dữ liệu cũ trên VPS: admin chỉ đặt giá mà form
  // bỏ dòng amount 0 ⇒ drops []) ⇒ vẫn trao thẻ theo dòng ConfigData goods_drop của đúng thẻ đó
  // (cards.daysOf; 14 = thẻ trọn đời amount 0), thay vì mất thẻ + KC. Cảnh báo 1 lần/gói.
  const cardType = CARD.typeOfGoods(id);
  if (cardType && !rows.some((r) => n(r.type) === cardType)) {
    if (!warnedCardFallback.has(id)) {
      warnedCardFallback.add(id);
      console.warn("[J166] gói thẻ " + id + " thiếu dòng thẻ loại " + cardType
        + " trong goods_override ⇒ trao theo ConfigData goods_drop");
    }
    rows.push({ type: cardType, item_id: 0, amount: CARD.daysOf(cardType), first_buy_extra_stone: 0 });
    // Ghi đè có quà khác thì dòng đầu đã mang first_buy_stone; drops [] thì dòng thẻ vừa thêm là dòng đầu.
    if (rows.length === 1) rows[0].first_buy_extra_stone = ov.first_buy_stone;
  }
  return rows;
}

// J166: KC "Nhận ngay" của ghi đè (first_buy_stone). null = gói không có ghi đè.
const firstBuyOf = (goodsId) => { const ov = get(goodsId); return ov ? ov.first_buy_stone : null; };

const nameOf = (goodsId) => { const ov = get(goodsId); return ov ? ov.name : null; };

// J162: giá admin đặt cho gói/thẻ (CENT USD — 5990 = $59.90) hoặc null = không sửa giá.
// MỘT nguồn cho cả giá THU (wallet.priceOf) lẫn giá client HIỆN (Config.applyGoodsOverride).
function priceCentsOf(goodsId) {
  const ov = get(goodsId);
  return ov && ov.price_cents !== null ? ov.price_cents : null;
}

// Quà NGÀY của thẻ theo task_type (bảng CARD_TASK) — null = không ghi đè.
function dailyOfTask(taskType) {
  const tt = n(taskType);
  for (const id of Object.keys(CARD_TASK)) {
    if (CARD_TASK[id] !== tt) continue;
    const ov = get(id);
    if (ov && ov.daily.length) return ov.daily.map((d) => ({ type: d.type, item_id: d.item_id, amount: d.amount }));
  }
  return null;
}

// Gói cho client (chỉ gói CÓ ghi đè): client thay Config.goods[id].name, Config.goodsDrop[id],
// Config.daily_task[CARD_TASK[id]] trước khi mở shop.
function forClient() {
  const goods = [];
  for (const [id, ov] of MAP) {
    const g = {
      id, name: ov.name,
      drops: ov.drops.map((d, i) => ({
        type: d.type, target_id: d.item_id, amount: d.amount,
        first_buy_extra_stone: i === 0 ? ov.first_buy_stone : 0,
      })),
      daily: ov.daily,
      task_type: CARD_TASK[id] === undefined ? null : CARD_TASK[id],
    };
    // J162: chỉ gửi giá khi admin ĐẶT giá; thiếu trường ⇒ client giữ giá ConfigData như trước.
    if (ov.price_cents !== null) g.price_cents = ov.price_cents;
    goods.push(g);
  }
  return { goods };
}

// Trao quà của gói vào state — QUY TẮC DUY NHẤT (trước đây là thân hàm wallet.grantToState).
function applyDrops(st, rewards) {
  const p = [];
  for (const r of rewards || []) {
    const amount = n(r.amount);
    if (r.type === 5) { st.attr.stone = n(st.attr.stone) + amount; p.push("stone"); }
    else if (r.type === 11 || r.type === 12 || r.type === 16 || r.type === 17 || r.type === 18) {
      // J151: hạn = max(now, end) + ngày×86400. Trước đây cộng dồn từ 0 nên hạn ra năm 1970 và CẢ
      // 5 thẻ dùng CHUNG card_time. Luật + bảng goods→type nằm ở server/cards.js (một nguồn).
      if (amount > 0) CARD.grant(st, r.type, amount);
      p.push("card_time");
    } else if (r.type === 14) { CARD.grant(st, 14, 0); p.push("is_card_forever"); }
    else if ((r.type === 1 || r.type === 15) && n(r.item_id)) { S.addItem(n(r.item_id), amount); p.push("item"); }
  }
  if (p.length && st.push) st.push("PlayerAttr", st.attr); // client cập nhật ngay
  return rewards || [];
}

module.exports = { load, clear, get, dropsOf, firstBuyOf, nameOf, priceCentsOf, dailyOfTask, forClient, applyDrops, CARD_TASK };
