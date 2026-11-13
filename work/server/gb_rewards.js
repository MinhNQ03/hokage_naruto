// T183a — BẢNG QUÀ BOSS GUILD (admin sửa được): server_state server_id 0, name 'guildBossRewards'; cùng mẫu
// bp_rewards.js (T178). Không có bản ghi ⇒ DEFAULTS. Ghi xong admin NOTIFY `gb_rewards` ⇒ game nạp lại ngay.
//
// Hình dạng: { tiers: [9 dòng, bậc ≥ 9 dùng dòng 9], weekly: [{from, to, items}] }
//   tiers[i] = { member: [ô], top1: [ô], top2: [ô], top3: [ô], killer: [ô], guild_exp, guild_fund }
//   ô = { type, item_id, amount } — số hiệu ActiveItem (1 vật phẩm, 2 bí kíp, 3 vàng, 4 KC, 5 thể lực, 10 exp
//   đội, 12 nhẫn cụ) y như bp_rewards.TYPES, đi thẳng vào `attachments` của thư (S.giveRewards "active").
//   weekly = quà THƯ TUẦN theo HẠNG guild (BXH toàn server): mỗi thành viên có ≥ 1 trận trong tuần.
//
// MỐC GIÁ TRỊ (spec mục 4): người đánh tích cực ≈ quà Boss liên server hạng TRUNG BÌNH ≈ hạng 11-20
// (`cs_world_boss_rank_box` → box_drop 81956 = 8 Hoa Hồng 10120 + 80 KC + 80.000 vàng) MỖI NGÀY.
//   · Mỗi trận (guild_boss.* tunables): 10.000 vàng + 20..100 điểm cống hiến, 3 trận/ngày ⇒ 30.000 vàng/ngày.
//   · Quà hạ boss bậc k (≈ 1 lần/1-2 ngày/bậc thấp): member = 20.000×k vàng + (20+10k) KC + (2+k) Hoa Hồng.
//   · Quà tuần theo hạng guild = 2 ngày của rương liên server cùng hạng (hạng 1 = 2×box 81951 …).
const { pool } = require("./db/config");
const BPR = require("./bp_rewards");

const STATE_SERVER = 0;
const STATE_NAME = "guildBossRewards";
const TIER_ROWS = 9;
const LISTS = ["member", "top1", "top2", "top3", "killer"];
const LIST_LABEL = { member: "Mọi người đã đánh", top1: "Top 1 sát thương", top2: "Top 2", top3: "Top 3", killer: "Người kết liễu" };
const MAX_CELLS = 6;
const MAX_WEEKLY = 20;
const NUM_MAX = 1e9;
const ROSE = 10120; // Hoa Hồng (item) — vật phẩm của rương Boss liên server

const gold = (n) => ({ type: 3, item_id: 0, amount: Math.max(1, Math.round(n)) });
const kc = (n) => ({ type: 4, item_id: 0, amount: Math.max(1, Math.round(n)) });
const rose = (n) => ({ type: 1, item_id: ROSE, amount: Math.max(1, Math.round(n)) });

function defaults() {
  const tiers = [];
  for (let k = 1; k <= TIER_ROWS; k += 1) {
    tiers.push({
      member: [gold(20000 * k), kc(20 + 10 * k), rose(2 + k)],
      top1: [kc(100 + 30 * k), rose(10 + 3 * k)],
      top2: [kc(0.6 * (100 + 30 * k)), rose(0.6 * (10 + 3 * k))],
      top3: [kc(0.4 * (100 + 30 * k)), rose(0.4 * (10 + 3 * k))],
      killer: [kc(50 + 10 * k), gold(50000 * k)],
      guild_exp: 300 * k,
      guild_fund: 30000 * k,
    });
  }
  // [từ, đến, hoa hồng, KC, vàng] của box 81951.. (cs_world_boss_rank_box) × 2
  const W = [[1, 1, 89, 890, 890000], [2, 2, 55, 550, 550000], [3, 3, 34, 340, 340000], [4, 5, 21, 210, 210000],
    [6, 10, 13, 130, 130000], [11, 20, 8, 80, 80000], [21, 50, 5, 50, 50000], [51, 100, 3, 30, 30000], [101, 200, 2, 20, 20000]];
  const weekly = W.map((r) => ({ from: r[0], to: r[1], items: [rose(r[2] * 2), kc(r[3] * 2), gold(r[4] * 2)] }));
  return { tiers, weekly };
}

function cellList(raw, where) {
  if (!Array.isArray(raw)) throw new Error(where + ": phải là danh sách ô quà");
  if (raw.length > MAX_CELLS) throw new Error(where + ": tối đa " + MAX_CELLS + " ô quà");
  return raw.map((c, i) => {
    const r = BPR.checkCell(c, where + " ô " + (i + 1));
    if (r.error) throw new Error(r.error);
    return r.cell;
  });
}
const wholeNum = (v, where) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > NUM_MAX) throw new Error(where + ": phải là số nguyên 0…" + NUM_MAX);
  return n;
};

// Kiểm cả bảng (admin). Ném Error có .message tiếng Việt.
function validate(data) {
  if (!data || !Array.isArray(data.tiers) || data.tiers.length !== TIER_ROWS) throw new Error("Bảng phải đủ " + TIER_ROWS + " bậc");
  const tiers = data.tiers.map((row, i) => {
    const out = {};
    for (const k of LISTS) out[k] = cellList(row && row[k], "Bậc " + (i + 1) + " " + LIST_LABEL[k]);
    out.guild_exp = wholeNum(row && row.guild_exp, "Bậc " + (i + 1) + " exp guild");
    out.guild_fund = wholeNum(row && row.guild_fund, "Bậc " + (i + 1) + " quỹ guild");
    return out;
  });
  if (!Array.isArray(data.weekly) || data.weekly.length > MAX_WEEKLY) throw new Error("Bảng tuần: tối đa " + MAX_WEEKLY + " mốc hạng");
  const weekly = data.weekly.map((r, i) => {
    const from = wholeNum(r && r.from, "Mốc hạng " + (i + 1) + " từ"), to = wholeNum(r && r.to, "Mốc hạng " + (i + 1) + " đến");
    if (from < 1 || to < from) throw new Error("Mốc hạng " + (i + 1) + ": phải 1 ≤ từ ≤ đến");
    return { from, to, items: cellList(r && r.items, "Mốc hạng " + from + "-" + to) };
  }).sort((a, b) => a.from - b.from);
  for (let i = 1; i < weekly.length; i += 1) {
    if (weekly[i].from <= weekly[i - 1].to) throw new Error("Mốc hạng " + weekly[i - 1].from + "-" + weekly[i - 1].to + " chồng với " + weekly[i].from + "-" + weekly[i].to);
  }
  return { tiers, weekly };
}
function sanitize(raw) { try { return validate(raw); } catch (e) { return null; } }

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
function current() { return cache || defaults(); }
const tierRow = (tier) => current().tiers[Math.min(TIER_ROWS, Math.max(1, Number(tier) || 1)) - 1];
function weeklyItems(rank) {
  const r = current().weekly.find((x) => rank >= x.from && rank <= x.to);
  return r ? r.items : [];
}

module.exports = { STATE_SERVER, STATE_NAME, TIER_ROWS, LISTS, LIST_LABEL, MAX_CELLS, MAX_WEEKLY, NUM_MAX, TYPES: BPR.TYPES,
  defaults, validate, sanitize, readCfg, load, current, tierRow, weeklyItems };
