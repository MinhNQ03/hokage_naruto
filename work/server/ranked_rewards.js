// J462 — BẢNG QUÀ ĐẤU HẠNG: một nguồn cho server, client (RankedInfo/RankedCup) và admin (trang "Đấu Hạng").
//
// Mặc định = server/data/ranked.json (tiers[].up / tiers[].season / top / cup.prize / cup.vote_reward / fight).
// Admin ghi đè từng phần ở server_state(0, 'rankedRewards'); lưu xong NOTIFY {type:"ranked_rewards"} ⇒ admin_notify
// gọi load(true). Phần nào không ghi đè ⇒ dùng mặc định. Dữ liệu ghi đè luôn đi qua validate() (admin + lúc nạp).
//
// Một dòng quà = [type, id, amount] theo bảng ActiveItem (S.grantActive — KHÔNG phải box/task, xem ghi nhớ 3 bảng):
//   1 vật phẩm (ConfigData.item; id 901..999 / 9001.. = KHUNG/AVATAR ĐỘNG ⇒ mở quyền vĩnh viễn, state.addItem)
//   2 trang bị / NGỌC / bí kíp (ConfigData.equip; ngọc + bí kíp tự vào túi ngọc — state.grantEquip)
//   3 vàng · 4 KC · 99 = VÍ $ (đơn vị CENT; không đi thư — cộng thẳng ví qua pending_edits "rankusd", một lần/khóa)
const { pool } = require("./db/config");
const S = require("./state");
const LB_IDS = require("./lb_ids");
const D = require("./data/ranked.json");

const STATE_SERVER = 0, STATE_NAME = "rankedRewards";
const USD = 99;
const TYPES = [
  { type: 1, label: "Vật phẩm / Khung động" }, { type: 2, label: "Ngọc / Trang bị / Bí kíp" },
  { type: 3, label: "Vàng" }, { type: 4, label: "Kim cương" }, { type: USD, label: "Ví $ (cent)" },
];
const AMOUNT_MAX = { 1: 100000, 2: 100, 3: 1e9, 4: 1e7, [USD]: 50000 };   // $ ≤ 500 / dòng — chặn gõ nhầm số 0
const PLACES = ["champ", "final", "sf", "qf", "r16"];
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- mặc định từ ranked.json (một chỗ sửa số liệu cho dev)
function defaults() {
  return {
    up: D.tiers.map((t) => clone(t.up || [])),
    season: D.tiers.map((t) => clone(t.season || [])),
    top: clone(D.top || []),
    prize: clone((D.cup && D.cup.prize) || {}),
    vote: clone((D.cup && D.cup.vote_reward) || []),
    win_gold: num(D.fight.win_gold), lose_gold: num(D.fight.lose_gold),
  };
}

// ---- kiểm tra 1 dòng / cả bảng (dùng cho admin lưu và lúc nạp — dữ liệu hỏng không bao giờ tới đường phát quà)
const cfgTable = (n) => (S.CONFIG && S.CONFIG[n]) || [];
let ITEM = null, EQUIP = null;
function maps() {
  if (!ITEM) {
    ITEM = new Map(); for (const r of cfgTable("item")) ITEM.set(num(r.id), String(r.name || ""));
    EQUIP = new Map(); for (const r of cfgTable("equip")) EQUIP.set(num(r.id), { name: String(r.name || ""), type: num(r.type), q: num(r.quality) });
  }
}
function nameOf(type, id) {
  maps();
  const t = num(type), i = num(id);
  if (t === 3) return "Vàng"; if (t === 4) return "Kim cương"; if (t === USD) return "Ví $";
  if (t === 1) { const dyn = LB_IDS.cfg(i); if (dyn) return LB_IDS.title(i); return ITEM.get(i) || ""; }
  if (t === 2) return (EQUIP.get(i) || {}).name || "";
  return "";
}
function rowErr(r) {
  if (!Array.isArray(r) || r.length !== 3) return "dòng phải là [loại, id, số lượng]";
  const [t, id, n] = r.map(num);
  if (!AMOUNT_MAX[t]) return "loại " + r[0] + " không hỗ trợ (1/2/3/4/99)";
  if (!Number.isInteger(n) || n < 1 || n > AMOUNT_MAX[t]) return "số lượng " + r[2] + " ngoài 1.." + AMOUNT_MAX[t];
  if (t === 1 || t === 2) { if (!nameOf(t, id)) return "id " + id + " không có trong " + (t === 1 ? "vật phẩm/khung động" : "trang bị/ngọc"); }
  else if (id !== 0) return "loại " + t + " phải có id 0";
  return null;
}
function listErr(list, where, errs) {
  if (!Array.isArray(list)) { errs.push(where + ": phải là danh sách"); return; }
  if (list.length > 12) errs.push(where + ": tối đa 12 dòng");
  list.forEach((r, i) => { const e = rowErr(r); if (e) errs.push(where + " dòng " + (i + 1) + ": " + e); });
}
// v: bản ghi đè (một phần) ⇒ {errors[], value} (value = bản đã chuẩn hoá, chỉ các khoá hợp lệ)
function validate(v) {
  const errs = [], out = {}, d = defaults();
  if (!v || typeof v !== "object") return { errors: ["dữ liệu rỗng"], value: {} };
  for (const k of ["up", "season"]) if (v[k] !== undefined) {
    if (!Array.isArray(v[k]) || v[k].length !== d[k].length) errs.push(k + ": cần đủ " + d[k].length + " bậc");
    else { v[k].forEach((l, i) => listErr(l, k + " bậc " + D.tiers[i].name, errs)); out[k] = v[k].map((l) => l.map((r) => r.map(num))); }
  }
  if (v.top !== undefined) {
    if (!Array.isArray(v.top) || v.top.length > 20) errs.push("top: tối đa 20 mốc");
    else {
      const seen = {};
      v.top.forEach((x, i) => {
        const rk = num(x && x.rank), mt = num(x && x.min_tier);
        if (rk < 1 || rk > 100 || seen[rk]) errs.push("top mốc " + (i + 1) + ": hạng " + rk + " sai hoặc trùng"); seen[rk] = 1;
        if (mt < 0 || mt >= D.tiers.length) errs.push("top hạng " + rk + ": bậc tối thiểu 0.." + (D.tiers.length - 1));
        listErr(x && x.reward, "top hạng " + rk, errs);
      });
      out.top = v.top.map((x) => ({ rank: num(x.rank), min_tier: num(x.min_tier), reward: (x.reward || []).map((r) => r.map(num)) })).sort((a, b) => a.rank - b.rank);
    }
  }
  if (v.prize !== undefined) { out.prize = {}; for (const p of PLACES) { listErr((v.prize || {})[p] || [], "Giải " + p, errs); out.prize[p] = ((v.prize || {})[p] || []).map((r) => r.map(num)); } }
  if (v.vote !== undefined) {
    if (!Array.isArray(v.vote) || v.vote.length !== 4) errs.push("dự đoán: cần đủ 4 vòng");
    else { v.vote.forEach((l, i) => { listErr(l, "dự đoán vòng " + (i + 1), errs); if ((l || []).some((r) => num(r[0]) === USD)) errs.push("dự đoán vòng " + (i + 1) + ": không cho thưởng ví $"); }); out.vote = v.vote.map((l) => l.map((r) => r.map(num))); }
  }
  for (const k of ["win_gold", "lose_gold"]) if (v[k] !== undefined) {
    const n = num(v[k]); if (!Number.isInteger(n) || n < 0 || n > 1e7) errs.push(k + ": 0..10.000.000"); else out[k] = n;
  }
  // thăng bậc nhận ngay trong game (online) — cho phép $; dự đoán thì không (vé free, chặn cày ví)
  return { errors: errs, value: out };
}

// ---- cache + nạp
let over = {}, loadedAt = 0, loading = null;
async function readOver() {
  const { rows } = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [STATE_SERVER, STATE_NAME]);
  const v = validate((rows[0] && rows[0].data) || {});
  if (v.errors.length) console.log("[ranked_rewards] bản ghi đè có lỗi — bỏ phần lỗi, dùng mặc định: " + v.errors.slice(0, 3).join("; "));
  return v.errors.length ? {} : v.value;
}
function load(force) {
  if (!force && loadedAt && Date.now() - loadedAt < 60000) return Promise.resolve(over);
  if (loading) return loading;
  loading = readOver().then((o) => { over = o; loadedAt = Date.now(); loading = null; return o; })
    .catch((e) => { loading = null; loadedAt = Date.now(); console.log("[ranked_rewards] đọc lỗi (giữ bản cũ): " + e.message); return over; });
  return loading;
}
async function save(value) {   // admin: value đã validate
  await pool.query("INSERT INTO server_state (server_id, name, data) VALUES ($1, $2, $3::jsonb) ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data",
    [STATE_SERVER, STATE_NAME, JSON.stringify(value || {})]);
  return load(true);
}
const cur = () => Object.assign(defaults(), over);

// ---- đọc cho đường phát quà
const up = (t) => cur().up[t] || [];
const season = (t) => cur().season[t] || [];
const top = () => cur().top;
const prize = () => cur().prize;
const vote = () => cur().vote;
const gold = (win) => num(win ? cur().win_gold : cur().lose_gold);
// tách phần ví $ (không gửi thư được) khỏi danh sách {type,item_id,amount}
function splitUsd(items) {
  let cents = 0; const rest = [];
  for (const r of items || []) { if (num(r.type) === USD) cents += num(r.amount); else rest.push(r); }
  return { items: rest, cents };
}
// thư: ngoài ví $, KHUNG/AVATAR ĐỘNG (901..999, 9001..) cũng KHÔNG được đính vào thư — client (MailReward.js) đọc
// Config.item[id].icon_id không kiểm, id động không có trong ConfigData ⇒ mở thư là lỗi (cả máy chưa nhận gói nóng).
// ⇒ tách ra, mở quyền thẳng qua pending_edits (ranked.grantUsd … dyn) như ví $.
function splitMail(items) {
  const { items: rest, cents } = splitUsd(items), keep = [], dyn = [];
  for (const r of rest) { if (num(r.type) === 1 && LB_IDS.cfg(num(r.item_id))) { if (!dyn.includes(num(r.item_id))) dyn.push(num(r.item_id)); } else keep.push(r); }
  return { items: keep, cents, dyn };
}
const usdText = (c) => "$" + (Math.round(num(c)) / 100).toLocaleString("en-US");

module.exports = { USD, TYPES, PLACES, STATE_NAME, defaults, validate, load, save, cur, up, season, top, prize, vote, gold, splitUsd, splitMail, usdText, nameOf, overrides: () => over };
