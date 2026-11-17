// Vietnamese names for heroes/items shown in the account detail (the DB stores ids only) and the
// hard caps used when an admin edits level/VIP. Read once from the game config — the same file the
// mock backend already uses — so no id or limit is invented here.
const path = require("path");
const CONFIG = require(path.join(__dirname, "./gameconfig"));
// J286: bảng id + tên của khung/avatar ĐỘNG — dùng CHUNG với game server (nguồn duy nhất, không chép tay).
const LB_IDS = require(path.join(__dirname, "../../server/lb_ids"));

const itemName = new Map();
for (const it of CONFIG.item) itemName.set(Number(it.id), it.name);
const heroName = new Map();
for (const h of CONFIG.hero) heroName.set(Number(h.id), h.name);

// Level cap = highest row in the level table (270); VIP cap = highest vip in vip_level (19).
let LEVEL_MAX = 1;
for (const r of CONFIG.level) LEVEL_MAX = Math.max(LEVEL_MAX, Number(r.level) || 0);
let VIP_MAX = 0;
for (const r of CONFIG.vip_level) VIP_MAX = Math.max(VIP_MAX, Number(r.vip) || 0);

// SP has no cap in the config (INIT_SP=60 is only the starting value); keep a generous ceiling so a
// typo cannot write a billion.
const SP_MAX = 99999;

function nameOfItem(id) {
  return itemName.get(Number(id)) || "Vật phẩm #" + id;
}

function nameOfHero(id) {
  return heroName.get(Number(id)) || "Tướng #" + id;
}

// ---------- pickers for the mail / gift code / account forms (id phải chọn từ danh sách, không gõ tay) ----------
// MỘT luật chung cho mọi ô chọn (vật phẩm, trang bị, bí kíp, ninja) — bug #122: `pick()` cũ cắt cứng
// `limit` mặc định 30 (tối đa 100) trên bảng ConfigData.item 588 dòng, nên ô trống chỉ trả 30 dòng ĐẦU
// (Khung VIP, Svip1–5…) và không bao giờ với tới Kẹo/Búp bê/Bí đỏ/Tem/Chìa; tìm lại so chuỗi CÓ DẤU
// nên "keo"/"bup be"/"chia" ra 0. Nay:
//   1. tìm KHÔNG phân biệt dấu + hoa/thường (bỏ dấu tiếng Việt, đ→d), khớp theo tên hoặc id;
//   2. trả về TOÀN BỘ danh sách theo trang (offset/limit + total) — không có trần cứng 30/100;
//   3. lọc được theo item_type (ô chọn của GM);
//   4. mỗi dòng có sẵn nhãn loại `label` để in "tên · id · loại".
// Bỏ dấu tiếng Việt + hạ chữ thường: GM gõ "keo", "bup be", "chia" vẫn ra Kẹo, Búp bê, Chìa sắt.
function fold(s) {
  return String(s === null || s === undefined ? "" : s)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

// Nghĩa của item_type: NGUYÊN VĂN hằng số ITEMTYPE_* của client
// (work/client/src/baseConfig/ConfigItem.js:8-19). Loại nào client không đặt tên thì in số.
const ITEM_TYPE_LABEL = {
  1: "Đồ tăng EXP ninja",     // ITEMTYPE_EXP      加伙伴经验道具
  2: "Hồn ninja",             // ITEMTYPE_SOUL     伙伴魂魄
  3: "Mảnh nhẫn thuật",       // ITEMTYPE_CHIP     忍术碎片
  4: "Vé càn quét",           // ITEMTYPE_MOPUP    扫荡卷
  5: "Đồ bán lấy tiền",       // ITEMTYPE_SELLMONEY 卖钱道具
  6: "Vĩ thú",                // ITEMTYPE_ANIMAL   尾兽
  7: "Trang bị",              // ITEMTYPE_EQUIP    装备
  8: "Rương mở tất cả",       // ITEMTYPE_BOX_ALl  宝箱开出所有
  9: "Quà dùng để mở",        // ITEMTYPE_TREASURE 使用获得物品
  10: "Khung avatar",         // ITEMTYPE_HEADFRAME 头像框
  11: "Ảnh đại diện",         // ITEMTYPE_HEROHEAD 头像
  12: "Rương mở 1 trong",     // ITEMTYPE_BOX_SINGLE 宝箱开出其中一个
};
function itemTypeLabel(t) {
  const n = Number(t);
  return ITEM_TYPE_LABEL[n] || "Loại " + (Number.isFinite(n) ? n : "?");
}

// Tên loại của ba bảng còn lại (client gọi equip = "Thuật" ở tab túi BagMainLayer_tabName03,
// ninja_tool = "Trang bị" ở ninja_tool_equip) — cùng bộ từ với work/admin/lib/rewards.js.
// J78 (#154): thêm loại "secret" = Bí kíp Học viện. Đây là các dòng `equip.type = 2` (48 dòng): game
// KHÔNG giữ chúng trong túi `character_equips` mà ở `misc.secrets`, mỗi bản MỘT dòng (`state.js`
// addSecret) — client Học viện → Ghép Bí Kíp đọc `GetSecrets`. Vì vậy bảng equip của ô chọn "Trang bị"
// phải BỎ các dòng type 2 (chọn nhầm ở đó chỉ thêm một dòng túi mà Học viện không thấy).
const KIND_LABEL = { item: "Vật phẩm", equip: "Trang bị", tool: "Bí kíp", hero: "Ninja", secret: "Bí kíp Học viện", gem: "Ngọc (đá)" };

// J286: id ĐỘNG (khung động 901..903, avatar động 9001..9004) KHÔNG có dòng nào trong ConfigData.item —
// vì vậy ô "chọn 592 món" của console trước đây không thấy, GM không tặng được. Dòng ẢO dưới đây lấy id
// + tên từ BẢNG CHUNG với game server (work/server/lb_ids.js — cùng nguồn với client LbReward.CFG, không
// chép tay). item_type 10/11 = nhóm khung avatar / avatar để bộ lọc "Loại" vẫn đúng.
const dynItemRows = LB_IDS.LIST.map((id) => ({
  id, name: LB_IDS.title(id), item_type: LB_IDS.cfg(id).kind === "frame" ? 10 : 11, quality: 0,
  label: LB_IDS.label(id),
}));
// Bảng config thật + nhãn loại cho từng dòng. `label` = nghĩa item_type (bảng item) hoặc tên bảng.
const itemRows = CONFIG.item.map((r) => ({
  id: Number(r.id), name: r.name, item_type: Number(r.item_type), quality: Number(r.quality),
  label: itemTypeLabel(r.item_type),
})).concat(dynItemRows);
// Toàn bộ bảng equip (để hiện lại TÊN của phần thưởng đã lưu — thư/giftcode vẫn trao được bí kíp qua
// `grantEquip`), rồi tách hai ô chọn: "Trang bị" = type ≠ 2, "Bí kíp Học viện" = type = 2.
const equipAllRows = CONFIG.equip.map((r) => ({
  id: Number(r.id), name: r.name, item_type: null, quality: Number(r.quality), label: KIND_LABEL.equip,
}));
// T50: ngọc (type 3) có ô chọn riêng kind=gem (cùng kho misc.secrets với bí kíp).
const equipRows = equipAllRows.filter((r, i) => Number(CONFIG.equip[i].type) !== 2 && Number(CONFIG.equip[i].type) !== 3);
const gemRows = equipAllRows
  .filter((r, i) => Number(CONFIG.equip[i].type) === 3)
  .map((r) => Object.assign({}, r, { label: KIND_LABEL.gem }));
const secretRows = equipAllRows
  .filter((r, i) => Number(CONFIG.equip[i].type) === 2)
  .map((r) => Object.assign({}, r, { label: KIND_LABEL.secret }));
const toolRows = CONFIG.ninja_tool.map((r) => ({
  id: Number(r.id), name: r.name, item_type: null, quality: Number(r.quality), label: KIND_LABEL.tool,
}));
// Ninja chơi được (có trong bảng hero của config) — cho ô "Thêm ninja" ở trang Tài khoản.
const heroRows = CONFIG.hero.map((r) => ({
  id: Number(r.id), name: r.name, item_type: null, quality: Number(r.quality) || 0, label: KIND_LABEL.hero,
}));
const ROWS_BY_KIND = { item: itemRows, equip: equipRows, tool: toolRows, hero: heroRows, secret: secretRows, gem: gemRows };

// Số dòng mỗi trang khi ô chọn tải thêm; trần chỉ để một tham số rác không kéo cả bảng qua mạng nhiều
// lần — bảng lớn nhất (item) có 588 dòng nên trần này vẫn cho lấy TRỌN danh sách.
const PAGE_SIZE = 50;
const MAX_LIMIT = 1000;

// Tìm trong một bảng config: lọc theo item_type (chỉ bảng item có), rồi theo chuỗi đã bỏ dấu (tên hoặc
// id), ưu tiên id trùng khít > tên trùng khít > tên bắt đầu bằng > tên chứa chuỗi. Trả về MỘT trang.
function query(kind, opts) {
  const o = opts || {};
  // J78: ô "Trang bị" của form Thêm/bớt đồ MẶC ĐỊNH bỏ dòng `equip.type = 2` (bí kíp Học viện có ô
  // chọn riêng kind=secret). Riêng ô chọn phần thưởng của Hộp thư/Giftcode cần CẢ 186 dòng: type 2 ở
  // đó đi `state.grantEquip` → `addSecret` nên vẫn trao đúng (xem `allEquip` ở api/mail.js).
  const rows = kind === "equip" && o.allEquip ? equipAllRows : ROWS_BY_KIND[kind];
  if (!rows) return null;
  const type = o.type === "" || o.type === null || o.type === undefined ? null : Number(o.type);
  const needle = fold(o.q);
  let hit = rows;
  if (kind === "item" && type !== null && Number.isFinite(type)) hit = hit.filter((r) => r.item_type === type);
  if (needle) {
    const scored = [];
    for (const r of hit) {
      const n = fold(r.name);
      const sid = String(r.id);
      const byId = sid === needle;
      const at = n.indexOf(needle);
      const idAt = sid.indexOf(needle);
      if (!byId && at < 0 && idAt < 0) continue;
      // điểm càng nhỏ càng khớp: 0 id trùng, 1 tên trùng, 2 đầu tên/đầu id, 3 chứa chuỗi ở giữa.
      scored.push({ r, score: byId ? 0 : n === needle ? 1 : (at === 0 || idAt === 0) ? 2 : 3 });
    }
    scored.sort((a, b) => a.score - b.score);   // sort ổn định: cùng điểm thì giữ thứ tự config
    hit = scored.map((x) => x.r);
  }
  const total = hit.length;
  const offset = Math.max(Math.trunc(Number(o.offset) || 0), 0);
  const limit = Math.min(Math.max(Math.trunc(Number(o.limit) || PAGE_SIZE), 1), MAX_LIMIT);
  return { kind, rows: hit.slice(offset, offset + limit), total, offset, limit, hasMore: offset + limit < total };
}

// Danh sách loại để GM lọc nhanh (ô "Loại" của form) — kèm số dòng từng loại trong config.
const itemTypes = (() => {
  const count = new Map();
  for (const r of itemRows) count.set(r.item_type, (count.get(r.item_type) || 0) + 1);
  return [...count.keys()].sort((a, b) => a - b).map((t) => ({ type: t, label: itemTypeLabel(t), count: count.get(t) }));
})();

// id có trong config không (GM chỉ chọn từ danh sách, nhưng API vẫn phải tự kiểm).
function findRef(kind, id) {
  const rows = ROWS_BY_KIND[kind];
  return rows ? rows.find((r) => r.id === Number(id)) || null : null;
}
// Tên để hiện lại phần thưởng đã lưu (mail đã gửi, giftcode đã tạo).
function nameOfEquip(id) {
  const r = equipAllRows.find((x) => x.id === Number(id));
  return r ? r.name : "Trang bị #" + id;
}
function nameOfTool(id) {
  const r = toolRows.find((x) => x.id === Number(id));
  return r ? r.name : "Bí kíp #" + id;
}

module.exports = {
  LEVEL_MAX, VIP_MAX, SP_MAX, nameOfItem, nameOfHero, nameOfEquip, nameOfTool,
  ITEM_TYPE_LABEL, itemTypeLabel, KIND_LABEL, itemTypes, PAGE_SIZE, MAX_LIMIT,
  query, findRef,
};
