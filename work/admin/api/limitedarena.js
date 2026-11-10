// J120 — cấu hình Đấu Trường Giới Hạn (danh sách tướng được phép + độ dài kỳ).
//
// NGUỒN SỰ THẬT: hàng `server_state` (server_id = 0, name = 'limitedArenaCfg') — server_id 0 = dùng
// chung mọi server. Game đọc hàng này trong `work/server/limited_arena.js` (cache 1 s + nạp lại ở nền),
// nên sửa xong người chơi thấy ngay, không cần restart. Console KHÔNG ghi file nào khác.
// `data = {heroes: [id,…], cycle: 'week'|'month'}`; `heroes` RỖNG = mọi tướng trong ConfigData đều
// được phép (game nói đúng như vậy, không tự thêm luật).
// Luật chơi (5 lượt/ngày, 10 phút/trận, tối đa 5 tướng, quà ngày) là hằng số trong server — không sửa
// ở trang này; nếu chủ game muốn chỉnh thì sửa `limited_arena.js` (chưa có nguồn nào cho phép chỉnh).
const path = require("path");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const CONS = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const NAME = "limitedArenaCfg";
const SERVER_ID = 0;                       // 0 = cấu hình chung cho mọi server
const MAX_HEROES = 300;
const HERO_CFG = new Map((CONS.hero || []).map((r) => [Number(r.id), r]));
const CATALOG = Array.from(HERO_CFG.keys()).sort((a, b) => a - b).map((id) => {
  const r = HERO_CFG.get(id) || {};
  return { id, name: String(r.name || ("Ninja " + id)), quality: Number(r.quality) || 1 };
});

function heroName(id) {
  const r = HERO_CFG.get(Number(id)) || {};
  return String(r.name || ("Ninja " + Number(id)));
}

// Đọc hàng cấu hình hiện có (không có = cấu hình mặc định: rỗng/tuần như game).
async function readConfig(client) {
  const q = client || pool;
  const { rows } = await q.query(
    "SELECT data, updated_at FROM server_state WHERE server_id = $1 AND name = $2", [SERVER_ID, NAME]);
  const row = rows[0] || {};
  const d = row.data || {};
  const cycle = String(d.cycle || "").toLowerCase() === "month" ? "month" : "week";
  const heroes = Array.isArray(d.heroes) ? d.heroes.map(Number).filter((n) => HERO_CFG.has(n)) : [];
  return { present: !!rows[0], heroes, cycle, updated_at: row.updated_at || null, meta: d };
}

async function overview(ctx) {
  const cur = await readConfig();
  const rows = await pool.query("SELECT count(*)::int AS n FROM server_state WHERE server_id = $1 AND name = $2", [SERVER_ID, NAME]);
  return {
    name: NAME, server_id: SERVER_ID, config: { heroes: cur.heroes, cycle: cur.cycle },
    allowed: cur.heroes.map((id) => ({ id, name: heroName(id), quality: (HERO_CFG.get(id) || {}).quality || 1 })),
    allowed_count: cur.heroes.length, catalog_count: CATALOG.length,
    exists: rows.rows[0].n > 0, updated_at: cur.updated_at,
    updated_by: cur.meta.updated_by || null, reason: cur.meta.reason || null,
    heroes: CATALOG,
    note: cur.heroes.length
      ? "Chỉ " + cur.heroes.length + " tướng trong danh sách được dùng — cả đội tấn công và đội phòng thủ."
      : "Danh sách RỖNG = mọi tướng trong ConfigData đều được phép (chưa cấu hình).",
  };
}

// POST body: { heroes: [id,…] | "id,id,…", cycle: "week"|"month", reason }
async function save(ctx) {
  const body = (ctx && ctx.body) || {};
  const reason = bodyText(body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Thiếu lý do sửa (reason) — bắt buộc để ghi audit");
  const cycle = String(body.cycle || "week").toLowerCase();
  if (cycle !== "week" && cycle !== "month") throw httpError(400, "cycle phải là 'week' hoặc 'month'");
  const raw = Array.isArray(body.heroes) ? body.heroes : String(body.heroes || "").split(",");
  const ids = [];
  for (const v of raw) {
    const id = Number(String(v).trim());
    if (!id) continue;
    if (!HERO_CFG.has(id)) throw httpError(400, "Tướng #" + id + " không có trong ConfigData.hero");
    if (ids.indexOf(id) < 0) ids.push(id);
  }
  if (ids.length > MAX_HEROES) throw httpError(400, "Tối đa " + MAX_HEROES + " tướng (đang chọn " + ids.length + ")");
  const adminId = (ctx && ctx.admin && ctx.admin.id) || null;
  const ip = (ctx && ctx.ip) || null;
  const data = { heroes: ids, cycle, reason, updated_by: adminId, updated_at: new Date().toISOString() };
  const before = await readConfig();
  await tx(async (client) => {
    await client.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = $3, updated_at = now()`,
      [SERVER_ID, NAME, JSON.stringify(data)]
    );
    await writeAudit(client, {
      adminId, ip, action: "limited_arena_cfg", targetType: "server_state", targetId: SERVER_ID,
      before: { heroes: before.heroes, cycle: before.cycle }, after: { heroes: ids, cycle }, reason,
    });
    await notify(client, { type: "limited_arena_cfg", cycle, heroes: ids.length });
  });
  return Object.assign({ ok: 1, saved: { heroes: ids, cycle } }, await overview(ctx));
}

module.exports = { overview, save, readConfig, NAME, SERVER_ID, CATALOG };
