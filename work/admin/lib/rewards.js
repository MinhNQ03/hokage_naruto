// Reward lists used by the GM console (mail attachments, gift codes, manual recharge grant).
//
// The numbering is the CLIENT's ActiveItem (work/client/src/modules/active/ActiveItem.js: 1 item,
// 2 equip, 3 gold, 4 stone, 5 sp, 6 pk, 7 pk2, 8 world, 12 ninja tool) — the same numbering the client
// renderer for GM mail uses (MailReward.js "GM 发放", ExchangeRewardView) and the game maps onto its
// own grant() (work/server/state.js: grantActive). Nothing here invents ids: item/equip/tool ids are
// checked against ConfigData.json (work/decoded/res_vn/res/ConfigData.json).
const path = require("path");
const CONFIG = require(path.join(__dirname, "./gameconfig"));
// J286: bảng id ĐỘNG dùng chung với game server (khung 901..999 / avatar 9001..9004).
const LB_IDS = require(path.join(__dirname, "../../server/lb_ids"));

const MAX_ENTRIES = 10;
const MAX_AMOUNT = 1e12;
const MAX_ITEM_AMOUNT = 1e6;

const TYPES = {
  1: { key: "item", label: "Vật phẩm", table: "item" },
  2: { key: "equip", label: "Trang bị", table: "equip" },
  3: { key: "gold", label: "Vàng", currency: true },
  4: { key: "stone", label: "Kim cương", currency: true },
  5: { key: "sp", label: "Thể lực", currency: true },
  6: { key: "arena_point", label: "Điểm đấu trường", currency: true },
  7: { key: "dark_arena_point", label: "Điểm bóng tối", currency: true },
  8: { key: "ninja_point", label: "Điểm ninja", currency: true },
  12: { key: "ninja_tool", label: "Bí kíp", table: "ninja_tool" },
};

const ids = new Set();
for (const [t] of Object.entries(TYPES)) ids.add(Number(t));

const known = { item: new Set(), equip: new Set(), ninja_tool: new Set() };
for (const r of CONFIG.item) known.item.add(Number(r.id));
for (const r of CONFIG.equip) known.equip.add(Number(r.id));
for (const r of CONFIG.ninja_tool) known.ninja_tool.add(Number(r.id));

function typeOf(t) { return TYPES[Number(t)] || null; }
function isType(t) { return !!TYPES[Number(t)]; }

// Validate one attachment: {type, item_id, amount} -> {reward} | {error}.
function one(entry, i) {
  const where = "phần thưởng #" + (i + 1) + ": ";
  if (!entry || typeof entry !== "object") return { error: where + "không phải đối tượng {type,item_id,amount}" };
  const t = typeOf(entry.type);
  if (!t) return { error: where + "loại " + entry.type + " không hỗ trợ (dùng 1,2,3,4,5,6,7,8,12)" };
  const amount = Math.trunc(Number(entry.amount));
  if (!Number.isFinite(amount) || amount === 0) return { error: where + "số lượng phải khác 0" };
  if (t.currency) {
    if (amount < 0) return { error: where + t.label + " phải là số dương (đây là phần thưởng)" };
    if (amount > MAX_AMOUNT) return { error: where + t.label + " quá lớn" };
    return { reward: { type: Number(entry.type), item_id: 0, amount } };
  }
  const itemId = Math.trunc(Number(entry.item_id));
  if (!Number.isFinite(itemId) || itemId <= 0) return { error: where + "chưa chọn " + t.label.toLowerCase() };
  if (!known[t.table].has(itemId)) {
    // J286: id ĐỘNG (khung/avatar động) KHÔNG có trong ConfigData.item ⇒ client không có `item.icon_id`
    // để vẽ ô quà (MailReward.js:269-270 đọc Config.item[id].icon_id KHÔNG guard) ⇒ đính vào thư/giftcode
    // là mở hộp quà sẽ lỗi. Chặn tại đây với lời rõ ràng; đường DUY NHẤT hỗ trợ là tặng trực tiếp ở
    // màn Tài khoản (adjust.grantBag ghi quyền sở hữu vĩnh viễn misc.framesOwned/misc.headsOwned).
    if (LB_IDS.cfg(itemId)) {
      return { error: where + LB_IDS.title(itemId) + " (#" + itemId + ") là " + LB_IDS.label(itemId) +
        " — không đính vào thư/giftcode được (client không có icon vật phẩm cho id này). " +
        "Tặng ở Tài khoản → \"Thêm / bớt đồ & ninja\" (mở quyền vĩnh viễn cho nhân vật)." };
    }
    return { error: where + t.label + " id " + itemId + " không có trong ConfigData" };
  }
  if (amount < 0 || amount > MAX_ITEM_AMOUNT) return { error: where + "số lượng phải trong 1.." + MAX_ITEM_AMOUNT };
  return { reward: { type: Number(entry.type), item_id: itemId, amount } };
}

// Normalise a whole list. `allowEmpty` for pure text mail (no attachment).
function normalize(list, opts) {
  const o = opts || {};
  const arr = Array.isArray(list) ? list : [];
  if (!arr.length && !o.allowEmpty) return { error: "Chưa có phần thưởng nào" };
  if (arr.length > MAX_ENTRIES) return { error: "Tối đa " + MAX_ENTRIES + " phần thưởng mỗi lần" };
  const rewards = [];
  for (let i = 0; i < arr.length; i += 1) {
    const r = one(arr[i], i);
    if (r.error) return { error: r.error };
    rewards.push(r.reward);
  }
  return { rewards };
}

// Human summary used in admin_audit_log and in the UI ("Vàng +100.000 · Vật phẩm #101 ×5").
function describe(rewards) {
  return (rewards || []).map((r) => {
    const t = typeOf(r.type);
    const label = t ? t.label : "Loại " + r.type;
    if (t && t.currency) return label + " +" + r.amount;
    return label + " #" + r.item_id + " ×" + r.amount;
  }).join(" · ");
}

module.exports = { TYPES, MAX_ENTRIES, isType, typeOf, normalize, describe };
