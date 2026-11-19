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
// T186 (14/11) NÂNG QUÀ cho hấp dẫn. Mốc so sánh: tháp EX = 5 Bí đỏ/ải + 10 Chìa bạc; ghép đá lv8→9 cần 30 Mật Quyển,
// lv9→10 cần 100 Chìa khóa vàng ⇒ guild chăm đánh ~1 tháng lên được 1 bậc đá cao.
//   · Mỗi trận (guild_boss.* tunables): 200.000 vàng (trần 600.000/ngày) + 50..150 điểm cống hiến (trần 450/ngày).
//   · Quà hạ boss bậc k: member = 2.000.000×k vàng + (50+20k) KC + Hoa Hồng/Bí đỏ/Mật Quyển/Chìa bạc; top1-3 + killer có Chìa khóa vàng;
//     killer từ bậc 5 thêm Rương Nhẫn cụ huyền thoại.
//     J306: killer chỉ còn 1.000.000×k vàng; phần cắt (vàng 4tr×k, KC, Chìa vàng, Rương HT) chuyển sang top1-3 (60/25/15%), tổng giá trị không đổi.
//     T302 (người dùng 19/11): top1-3 GIỮ NGUYÊN; thêm cột killer_bonus = phần cắt của J306 (4tr×k vàng, KC, Chìa vàng,
//     Rương HT từ bậc 5) — chỉ người kết liễu có đóng góp ≥ guild_boss.killer_bonus_share (10%) nhận ⇒ killer + killer_bonus
//     = quà kết liễu gốc. Người yếu canh đòn cuối (< 10%) chỉ có quà kết liễu nhỏ.
//   · Quà tuần theo hạng guild = thang rương liên server ×2 (vàng ×20 = ×10 so với cũ) + Chìa khóa vàng/Mật Quyển theo hạng.
const { pool } = require("./db/config");
const BPR = require("./bp_rewards");

const STATE_SERVER = 0;
const STATE_NAME = "guildBossRewards";
const TIER_ROWS = 9;
const LISTS = ["member", "top1", "top2", "top3", "killer", "killer_bonus"];
const LIST_LABEL = { member: "Mọi người đã đánh", top1: "Top 1 sát thương", top2: "Top 2", top3: "Top 3", killer: "Người kết liễu",
  killer_bonus: "Kết liễu lớn (đóng góp ≥ ngưỡng)" };
// T302: bảng admin lưu TRƯỚC T302 không có killer_bonus ⇒ dùng mặc định của bậc đó (không làm hỏng cả bảng).
const OPTIONAL = { killer_bonus: true };
const MAX_CELLS = 6;
const MAX_WEEKLY = 20;
const NUM_MAX = 1e9;
const ROSE = 10120; // Hoa Hồng (item) — vật phẩm của rương Boss liên server

const gold = (n) => ({ type: 3, item_id: 0, amount: Math.max(1, Math.round(n)) });
const kc = (n) => ({ type: 4, item_id: 0, amount: Math.max(1, Math.round(n)) });
const item = (id) => (n) => ({ type: 1, item_id: id, amount: Math.max(1, Math.round(n)) });
const pumpkin = item(10140), scroll = item(10040), silver = item(10420), key = item(10430), chest = item(11030);
const rose = (n) => ({ type: 1, item_id: ROSE, amount: Math.max(1, Math.round(n)) });

function defaults() {
  const tiers = [];
  for (let k = 1; k <= TIER_ROWS; k += 1) {
    const t1 = [kc(200 + 50 * k), key(3 + k), scroll(10 + 2 * k)];
    const sc = (f) => [kc(f * (200 + 50 * k)), key(f * (3 + k)), scroll(f * (10 + 2 * k))];
    // J306: quà kết liễu chỉ còn 1.000.000×k vàng; phần cắt ra (4.000.000×k vàng, KC, Chìa vàng, Rương HT) chuyển sang top1-3
    // (top1 60% + Rương HT, top2 25%, top3 15%) ⇒ TỔNG giá trị mỗi bậc không đổi.
    const killer = [gold(1000000 * k)];
    const moved = [gold(4000000 * k), kc(100 + 30 * k), key(2 + k)];
    const split = (a) => { const b = Math.round(a * 0.25), c = Math.round(a * 0.15); return [a - b - c, b, c]; };
    const tops = [t1, sc(0.6), sc(0.4)];
    for (const m of moved) {
      const parts = split(m.amount);
      for (let i = 0; i < 3; i += 1) {
        const cell = tops[i].find((x) => x.type === m.type && x.item_id === m.item_id);
        if (cell) cell.amount += parts[i]; else tops[i].push({ type: m.type, item_id: m.item_id, amount: parts[i] });
      }
    }
    if (k >= 5) t1.push(chest(1));
    tiers.push({
      member: [gold(2000000 * k), kc(50 + 20 * k), rose(3 + k), pumpkin(5 + k), scroll(3 + k), silver(5 + 2 * k)],
      top1: t1,
      top2: tops[1],
      top3: tops[2],
      killer,
      killer_bonus: [gold(4000000 * k), kc(100 + 30 * k), key(2 + k)].concat(k >= 5 ? [chest(1)] : []),
      guild_exp: 300 * k,
      guild_fund: 30000 * k,
    });
  }
  // [từ, đến, hoa hồng, KC, vàng] của box 81951.. (cs_world_boss_rank_box) × 2; vàng ×10; + chìa khóa vàng theo hạng
  const W = [[1, 1, 89, 890, 890000], [2, 2, 55, 550, 550000], [3, 3, 34, 340, 340000], [4, 5, 21, 210, 210000],
    [6, 10, 13, 130, 130000], [11, 20, 8, 80, 80000], [21, 50, 5, 50, 50000], [51, 100, 3, 30, 30000], [101, 200, 2, 20, 20000]];
  const KEYS = { 1: 20, 2: 15, 3: 10, 4: 8, 6: 5, 11: 3, 21: 2, 51: 1 };
  const weekly = W.map((r) => {
    const kk = KEYS[r[0]] || 0;
    const items = [rose(r[2] * 2), kc(r[3] * 2), gold(r[4] * 20)];
    if (kk) items.push(key(kk), scroll(kk * 2));
    return { from: r[0], to: r[1], items };
  });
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
    for (const k of LISTS) {
      if (OPTIONAL[k] && (!row || row[k] === undefined)) { out[k] = defaults().tiers[i][k]; continue; }
      out[k] = cellList(row && row[k], "Bậc " + (i + 1) + " " + LIST_LABEL[k]);
    }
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
