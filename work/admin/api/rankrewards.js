// J159 — QUÀ XẾP HẠNG 8 CHẾ ĐỘ (web admin).
//
// Người dùng 12/11: quà hạng đang lấy cứng từ ConfigData (`*_rank_box` → `box_id` → `box_drop`), admin
// không có trang nào sửa. Trang này sửa theo (chế độ, mốc hạng) — KHÔNG sửa `box_drop`, vì nhiều chế
// độ dùng CHUNG một hộp (80001 = Đấu trường hạng 1 VÀ Guild chiến hạng 1; 81951 = LSV 1vs1 VÀ Boss LSV).
//
// Một nguồn dữ liệu: bảng `server_state` (server_id 0, name 'rankRewards') — hình dạng + chuẩn hoá do
// work/server/rank_rewards.js giữ. Ghi xong NOTIFY `rank_rewards`: tiến trình game nạp lại ngay và đẩy
// lệnh `RankRewardOverride` cho người đang online (work/server/admin_notify.js onRankRewards).
// Lý do ≥ 3 ký tự, mọi lần ghi đều vào nhật ký admin. KHÔNG có khoá = dùng ConfigData như cũ.
const path = require("path");
const { tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText, qText } = require("../lib/http");
const RANKR = require("../../server/rank_rewards");

// Tên vật phẩm để admin đọc được bảng quà (ConfigData là nguồn tên duy nhất của game).
const CONFIG = require(path.join(__dirname, "../lib/gameconfig"));
const ITEM = new Map();
for (const r of CONFIG.item) ITEM.set(Number(r.id), String(r.name || ""));
// J290: bí kíp = bảng ninja_tool (BOXDROPTYPE 13 → ActiveItem 12) — quà hạng BXH Nạp.
const TOOL = new Map();
for (const r of CONFIG.ninja_tool) TOOL.set(Number(r.id), String(r.name || ""));

function nameOf(id) { return ITEM.get(Number(id)) || ""; }
function nameOfTool(id) { return TOOL.get(Number(id)) || ""; }

const TYPES = [
  { type: 4, label: "Vàng", currency: true },
  { type: 5, label: "Kim cương", currency: true },
  { type: 1, label: "Vật phẩm", currency: false },
  { type: 13, label: "Bí kíp", currency: false },
  // T221: rương gốc Đấu trường/Guild chiến có Xu đấu trường (box 9), Lôi Đài có Xu Kage (box 11). Thiếu
  // hai loại này ⇒ ô chọn rơi về "Vàng" và lưu đè thành vàng (người chơi nhận vàng thay xu).
  { type: 9, label: "Xu đấu trường", currency: true },
  { type: 11, label: "Xu Kage (Lôi Đài)", currency: true },
  // J340: Duel Coin + Chìa bạc là quà THƯ LSV — 1vs1 ghi đè được, và 7vs7 (thư 22:00) sửa như 1v1.
  { type: 14, label: "Duel Coin LSV", currency: true, only: ["cross_1v1", "cross_7v7_mail"] },   // cross_arena.mailJob/splitOverrideMail
];
const AMOUNT_MAX = 99999999;

function rowText(r) {
  if (Number(r.type) === 4) return "Vàng +" + r.amount;
  if (Number(r.type) === 5) return "Kim cương +" + r.amount;
  if (Number(r.type) === 9) return "Xu đấu trường +" + r.amount;
  if (Number(r.type) === 11) return "Xu Kage +" + r.amount;
  if (Number(r.type) === 14) return "Duel Coin LSV +" + r.amount;
  if (Number(r.type) === 13) return "Bí kíp #" + r.item_id + (nameOfTool(r.item_id) ? " · " + nameOfTool(r.item_id) : "") + " ×" + r.amount;
  return "Vật phẩm #" + r.item_id + (nameOf(r.item_id) ? " · " + nameOf(r.item_id) : "") + " ×" + r.amount;
}

function deco(rows) {
  return (rows || []).map((r) => ({
    rank_start: r.rank_start, rank_end: r.rank_end, level: r.level || 0,
    point: r.point === undefined ? null : r.point,
    items: (r.items || []).map((x) => ({ type: x.type, item_id: x.item_id, amount: x.amount })),
    texts: (r.items || []).map(rowText),
    box_id: r.box_id || 0,
  }));
}

// GET /api/rankrewards — 9 chế độ (8 chế độ cũ + J290 BXH Nạp) + quà hiện tại (đã sửa hay mặc định) để dựng trang.
async function overview() {
  const cfg = await RANKR.readCfg();
  const rows = {};
  const defaults = {};
  const custom = {};
  for (const m of RANKR.MODES) {
    defaults[m.key] = deco(RANKR.defaults(m.key));
    if (Array.isArray(cfg[m.key]) && cfg[m.key].length) { rows[m.key] = deco(cfg[m.key]); custom[m.key] = true; } else { rows[m.key] = defaults[m.key]; custom[m.key] = false; }
  }
  // J290: kèm TÊN của mọi món đang có (vật phẩm + bí kíp) để trang hiện tên thay vì "—"
  // ngay lần mở đầu (trước đây chỉ tra tên sau khi GM sửa ô id).
  const names = {};
  const put = (list) => (list || []).forEach((r) => (r.items || []).forEach((x) => {
    if (!x.item_id || names[x.item_id] !== undefined) return;
    names[x.item_id] = nameOf(x.item_id) || nameOfTool(x.item_id) || "";
  }));
  for (const k of Object.keys(rows)) put(rows[k]);
  for (const k of Object.keys(defaults)) put(defaults[k]);
  return { modes: RANKR.modes(), rows, defaults, custom, types: TYPES, names };
}

// Đọc + kiểm tra đầu vào. Mốc xếp theo `level` (0 = mọi cấp) rồi theo hạng: bắt đầu từ 1, liền nhau,
// không chồng — đúng luật "Hạng từ/Hạng đến" của bảng xếp hạng.
function readRows(list, mode) {
  if (!Array.isArray(list)) throw httpError(400, "Danh sách mốc hạng không hợp lệ");
  const rows = list.map((r) => {
    const rs = Number(r && r.rank_start), re = Number(r && r.rank_end), lv = Number((r && r.level) || 0);
    if (!(rs > 0) || !(re >= rs)) throw httpError(400, "Mốc hạng không hợp lệ (Hạng từ phải ≥ 1 và ≤ Hạng đến)");
    const out = { rank_start: rs, rank_end: re, level: lv, items: [], point: null };
    const point = r && r.point !== undefined && r.point !== null && r.point !== "" ? Number(r.point) : null;
    if (point !== null) {
      if (!(point >= 0) || point > AMOUNT_MAX) throw httpError(400, "Điểm thưởng không hợp lệ (0…" + AMOUNT_MAX + ")");
      out.point = point;
    }
    const items = Array.isArray(r && r.items) ? r.items : [];
    for (const it of items) {
      const type = Number(it && it.type), amount = Number(it && it.amount), itemId = Number(it && it.item_id) || 0;
      if (TYPES.every((t) => t.type !== type || (t.only && [].concat(t.only).indexOf(mode) < 0))) throw httpError(400, "Loại quà không hợp lệ (Vàng / Kim cương / Vật phẩm / Xu đấu trường / Xu Kage)");
      if (!(amount > 0) || amount > AMOUNT_MAX) throw httpError(400, "Số lượng quà phải trong 1…" + AMOUNT_MAX);
      if (type === 1 && !nameOf(itemId)) throw httpError(400, "Vật phẩm #" + itemId + " không có trong ConfigData");
      if (type === 13 && !nameOfTool(itemId)) throw httpError(400, "Bí kíp #" + itemId + " không có trong ConfigData.ninja_tool");
      out.items.push({ type, item_id: type === 1 || type === 13 ? itemId : 0, amount });
    }
    if (!out.items.length && out.point === null) throw httpError(400, "Mốc hạng " + rs + "-" + re + " chưa có quà");
    return out;
  });
  const byLevel = {};
  for (const r of rows) (byLevel[r.level] = byLevel[r.level] || []).push(r);
  const warnings = [];
  for (const lv of Object.keys(byLevel)) {
    const g = byLevel[lv].slice().sort((a, b) => a.rank_start - b.rank_start);
    if (g[0].rank_start !== 1) throw httpError(400, "Cấp " + lv + ": mốc đầu tiên phải bắt đầu từ hạng 1");
    for (let i = 1; i < g.length; i += 1) {
      if (g[i].rank_start <= g[i - 1].rank_end) throw httpError(400, "Cấp " + lv + ": mốc hạng bị chồng nhau (" + g[i - 1].rank_start + "-" + g[i - 1].rank_end + " và " + g[i].rank_start + "-" + g[i].rank_end + ")");
      // Hở mốc KHÔNG phải lỗi: hạng không có dòng nào thì rơi về quà ConfigData như trước khi sửa
      // (rank_rewards.rewardFor trả null) — chỉ cảnh báo để admin biết mốc nào còn dùng quà gốc.
      if (g[i].rank_start !== g[i - 1].rank_end + 1) {
        warnings.push("Cấp " + lv + ": hạng " + (g[i - 1].rank_end + 1) + "-" + (g[i].rank_start - 1) + " không đặt quà riêng ⇒ dùng quà ConfigData");
      }
    }
    const last = g[g.length - 1].rank_end;
    if (last < 100000) {
      warnings.push("Cấp " + lv + ": hạng " + (last + 1) + " trở đi chưa đặt quà riêng ⇒ vẫn dùng quà ConfigData");
    }
  }
  return { rows: rows.sort((a, b) => (a.level - b.level) || (a.rank_start - b.rank_start)), warnings };
}

async function saveOne(mode, rows) {
  const before = await RANKR.readCfg();
  const after = RANKR.sanitize(Object.assign({}, before, { [mode]: rows }));
  await tx(async (client) => {
    await client.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
      [RANKR.STATE_SERVER, RANKR.STATE_NAME, JSON.stringify(after)]);
  });
  return { before, after };
}
// POST /api/rankrewards — lưu một chế độ: {mode, rows, reason}.
async function save(ctx) {
  const body = ctx.body || {};
  const mode = String(body.mode || "");
  const m = RANKR.MODES.find((x) => x.key === mode);
  if (!m) throw httpError(400, "Chế độ không hợp lệ");
  if (m.active === false) throw httpError(400, m.note || "Chế độ này chưa hoạt động");
  const reason = bodyText(body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  const rows = readRows(body.rows, body.mode);
  const { before, after } = await saveOne(mode, rows.rows);
  await tx(async (client) => {
    await writeAudit(client, {
      adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action: "rankrewards.save",
      targetType: "rank_rewards", targetId: RANKR.STATE_SERVER,
      before: before[mode] || null, after: after[mode] || null, reason: reason + " [" + mode + "]",
    });
    await notify(client, { type: "rank_rewards" });
  });
  await RANKR.load(true);   // cache của tiến trình console dùng ngay, không chờ 5 s
  return { mode, rows: deco(after[mode] || []), warnings: rows.warnings };
}

// POST /api/rankrewards/reset — "Về mặc định" một chế độ (bỏ khoá ⇒ ConfigData như cũ).
async function reset(ctx) {
  const body = ctx.body || {};
  const mode = String(body.mode || "");
  const m = RANKR.MODES.find((x) => x.key === mode);
  if (!m) throw httpError(400, "Chế độ không hợp lệ");
  if (m.active === false) throw httpError(400, m.note || "Chế độ này chưa hoạt động");
  const reason = bodyText(body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  const before = await RANKR.readCfg();
  const next = Object.assign({}, before);
  delete next[mode];
  await tx(async (client) => {
    await client.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
      [RANKR.STATE_SERVER, RANKR.STATE_NAME, JSON.stringify(next)]);
    await writeAudit(client, {
      adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action: "rankrewards.reset",
      targetType: "rank_rewards", targetId: RANKR.STATE_SERVER,
      before: before[mode] || null, after: null, reason: reason + " [" + mode + "]",
    });
    await notify(client, { type: "rank_rewards" });
  });
  await RANKR.load(true);
  return { mode, rows: deco(RANKR.defaults(mode)) };
}

// GET /api/rankrewards/item?id=101 (hoặc ?q=táo) — tra tên vật phẩm theo ConfigData.
async function item(ctx) {
  const q = qText(ctx.query, "id") || qText(ctx.query, "q");
  if (!q) throw httpError(400, "Thiếu id hoặc tên vật phẩm");
  const id = Number(q);
  if (id > 0) {
    const name = nameOf(id) || nameOfTool(id);
    if (!name) throw httpError(404, "Vật phẩm/bí kíp #" + id + " không có trong ConfigData");
    return { item_id: id, name };
  }
  const needle = q.toLowerCase();
  const out = [];
  for (const [iid, name] of ITEM) {
    if (name.toLowerCase().indexOf(needle) >= 0) out.push({ item_id: iid, name });
    if (out.length >= 20) break;
  }
  // J290: tìm cả bí kíp (ninja_tool) để GM gõ tên thay vì nhớ id.
  if (out.length < 20) for (const [iid, name] of TOOL) {
    if (name.toLowerCase().indexOf(needle) >= 0) out.push({ item_id: iid, name });
    if (out.length >= 20) break;
  }
  if (!out.length) throw httpError(404, "Không tìm thấy vật phẩm nào khớp \"" + q + "\"");
  return { items: out };
}

module.exports = { overview, save, reset, item };
