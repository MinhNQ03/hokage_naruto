// T178 — BẢNG QUÀ BATTLE PASS 30 cấp × {free, premium}, admin sửa được (bảng `server_state`
// server_id 0, name 'bpRewards'), cùng mẫu rank_rewards.js (J159).
//
// Không có bản ghi ⇒ DEFAULTS (bảng cứng cũ, y nguyên). Đổi giữa mùa: `claims` lưu theo (tier, track)
// nên ô đã nhận giữ nguyên, ô chưa nhận nhận quà mới (z_seed_battlepass.claimOne đọc current()).
//
// Số hiệu `type` = ActiveItem (client/src/modules/active/ActiveItem.js:160-171); màn Battle Pass vẽ
// tên + ảnh bằng Activity.getRewardName/getItemIcon (baseModel/Activity.js REWARD_KIND.active) và
// state.giveRewards(…,"active") trao. Chỉ cho chọn các type CẢ HAI đầu hiểu: 1 vật phẩm, 2 trang bị
// (bí kíp), 3 vàng, 4 kim cương, 5 thể lực, 10 exp đội, 12 nhẫn cụ.
const { pool } = require("./db/config");
const S = require("./state");
const BP = require("./battlepass_state");

const STATE_SERVER = 0;
const STATE_NAME = "bpRewards";
const HC = 10050; // Huân Chương
const AMOUNT_MAX = 1e9;
const TRACKS = ["free", "premium"];
// table = bảng ConfigData tra item_id; null = tiền tệ (item_id = 0).
const TYPES = [
  { type: 1, label: "Vật phẩm", table: "item" },
  { type: 2, label: "Bí kíp / trang bị", table: "equip" },
  { type: 12, label: "Nhẫn cụ", table: "ninja_tool" },
  { type: 3, label: "Vàng", table: null },
  { type: 4, label: "Kim cương", table: null },
  { type: 5, label: "Thể lực", table: null },
  { type: 10, label: "Exp đội", table: null },
];
const typeDef = (t) => TYPES.find((x) => x.type === Number(t));

// Bảng chốt cũ: free cấp %5 = 500 KC, cấp lẻ = 100.000×cấp vàng, cấp chẵn = 3 HC; premium cấp %10 =
// 2.000 KC, cấp lẻ = 300 KC, cấp chẵn = 10 HC.
function defaults() {
  return Array.from({ length: BP.MAX_LEVEL }, (_, i) => {
    const lv = i + 1;
    return {
      free: lv % 5 === 0 ? { type: 4, item_id: 0, amount: 500 }
        : (lv % 2 ? { type: 3, item_id: 0, amount: 100000 * lv } : { type: 1, item_id: HC, amount: 3 }),
      premium: lv % 10 === 0 ? { type: 4, item_id: 0, amount: 2000 }
        : (lv % 2 ? { type: 4, item_id: 0, amount: 300 } : { type: 1, item_id: HC, amount: 10 }),
    };
  });
}

const cfgTable = (name) => (S.CONFIG && S.CONFIG[name]) || [];
const idSets = {};
function hasId(table, id) {
  if (!idSets[table]) idSets[table] = new Set(cfgTable(table).map((r) => Number(r.id)));
  return idSets[table].has(Number(id));
}

// Kiểm 1 ô; trả {ok, cell} hoặc {error}.
function checkCell(raw, where) {
  const type = Number(raw && raw.type), amount = Number(raw && raw.amount);
  const def = typeDef(type);
  if (!def) return { error: where + ": loại quà " + (raw && raw.type) + " client không vẽ được (cho phép " + TYPES.map((t) => t.type).join(", ") + ")" };
  if (!Number.isInteger(amount) || amount < 1 || amount > AMOUNT_MAX) return { error: where + ": số lượng phải là số nguyên 1…" + AMOUNT_MAX };
  let itemId = 0;
  if (def.table) {
    itemId = Number(raw && raw.item_id);
    if (!Number.isInteger(itemId) || !hasId(def.table, itemId)) return { error: where + ": vật phẩm #" + (raw && raw.item_id) + " không có trong ConfigData (" + def.table + ")" };
  }
  return { cell: { type, item_id: itemId, amount } };
}

// Kiểm cả bảng (admin). Ném Error có .message tiếng Việt.
function validate(tiers) {
  if (!Array.isArray(tiers) || tiers.length !== BP.MAX_LEVEL) throw new Error("Bảng phải đủ " + BP.MAX_LEVEL + " cấp");
  return tiers.map((row, i) => {
    const out = {};
    for (const tr of TRACKS) {
      const r = checkCell(row && row[tr], "Cấp " + (i + 1) + " " + (tr === "free" ? "Thường" : "Cao cấp"));
      if (r.error) throw new Error(r.error);
      out[tr] = r.cell;
    }
    return out;
  });
}

// Đọc DB: bản ghi hỏng ⇒ null (dùng mặc định), không làm hỏng game.
function sanitize(raw) {
  try { return validate(raw && raw.tiers); } catch (e) { return null; }
}

let cache = null;
let cacheAt = 0;
let loading = null;
async function readCfg() {
  const { rows } = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [STATE_SERVER, STATE_NAME]);
  return sanitize(rows[0] && rows[0].data);
}
function load(force) {
  const now = Date.now();
  if (!force && cacheAt && now - cacheAt < 5000) return Promise.resolve(cache);
  if (loading) return loading;
  loading = readCfg()
    .then((d) => { cache = d; cacheAt = Date.now(); loading = null; return d; })
    .catch((e) => { loading = null; throw e; });
  return loading;
}
// Bảng đang chạy (đồng bộ): bản admin đã nạp, không có ⇒ mặc định.
function current() { return cache || defaults(); }

module.exports = { checkCell, STATE_SERVER, STATE_NAME, TYPES, AMOUNT_MAX, defaults, validate, sanitize, readCfg, load, current };
