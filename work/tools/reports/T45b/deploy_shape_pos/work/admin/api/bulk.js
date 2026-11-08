// T31 (#176A) — buff HÀNG LOẠT: một form áp cho NHIỀU nhân vật.
//
// Mỗi nhân vật đi qua ĐÚNG đường đã có của console (api/adjust.js):
//   · fields (delta vàng/KC/thể lực/VIP/cấp/điểm kỹ năng) → `adjust.adjust`
//   · items (nhiều vật phẩm, số lượng từng món)          → `adjust.grantBag`
// nên luật online/offline, ledger source='admin', admin_pending_changes + NOTIFY và audit đều y như khi
// GM sửa từng người. KHÁC BIỆT duy nhất: cả hai lời gọi dùng CHUNG một transaction của nhân vật đó
// (`ctx.bulkClient`, xem `withDb` trong api/adjust.js) ⇒ mỗi nhân vật đúng MỘT transaction; lỗi một
// người chỉ rollback người đó, không chặn người khác.
//
// Giới hạn (luật chủ game): gm tối đa 200 nhân vật/lần; owner không giới hạn nhưng luôn chạy theo lô
// 50 kèm tiến độ (mỗi lời gọi API xử lý một lô, client gọi tiếp bằng `cursor`).
const fs = require("fs");
const path = require("path");
const { pool, tx } = require("../lib/db");
const { writeAudit } = require("../lib/audit");
const { httpError, bodyText, bodyInt } = require("../lib/http");
const adjust = require("./adjust");

// Preset (nút "Gói test đầy đủ") nằm trong MỘT file JSON chủ game sửa được, không phải trong code.
const CONFIG_PATH = path.join(__dirname, "../config/bulk_preset.json");

function presetConfig() {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch (e) {
    throw httpError(500, "Không đọc được " + CONFIG_PATH + ": " + e.message);
  }
  const limits = raw.limits || {};
  return {
    presets: Array.isArray(raw.presets) ? raw.presets : [],
    gm_max: Number(limits.gm_max) || 200,
    chunk: Math.min(Math.max(Number(limits.chunk) || 50, 1), 200),
  };
}

// Tab "buff hàng loạt" cần: preset + trần + nhãn/min/max của từng trường (một nguồn: api/adjust.js).
async function limits() {
  const cfg = presetConfig();
  return {
    presets: cfg.presets,
    gm_max: cfg.gm_max,
    chunk: cfg.chunk,
    fields: adjust.FIELDS.map((f) => ({ key: f.key, label: f.label, min: f.min, max: f.max })),
    bag_kinds: Object.keys(adjust.BAG_KINDS).map((k) => ({ kind: k, label: adjust.BAG_KINDS[k].label, max: adjust.BAG_KINDS[k].max })),
  };
}

const newBatchId = () => "b" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

// Chọn nhân vật đích. Keyset theo id (`cursor`) nên mỗi lô là một câu SQL rẻ, không OFFSET cả bảng.
async function targets(plan, cursor, chunk) {
  if (plan.mode === "server") {
    const sv = await pool.query("SELECT id, name FROM servers WHERE id = $1", [plan.serverId]);
    if (!sv.rows.length) throw httpError(404, "Không tìm thấy server");
    const name = String(sv.rows[0].name || "");
    if (String(plan.confirm) !== name) {
      throw httpError(400, "Chế độ TẤT CẢ nhân vật của server: gõ lại đúng tên server \"" + name + "\" để xác nhận");
    }
    const total = await pool.query("SELECT count(*)::int AS n FROM characters WHERE server_id = $1", [plan.serverId]);
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.server_id, c.online_at
         FROM characters c WHERE c.server_id = $1 AND c.id > $2 ORDER BY c.id LIMIT $3`,
      [plan.serverId, cursor, chunk]);
    return { total: total.rows[0].n, rows };
  }
  const total = await pool.query("SELECT count(*)::int AS n FROM characters WHERE id = ANY($1::int[])", [plan.ids]);
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.server_id, c.online_at
       FROM characters c WHERE c.id = ANY($1::int[]) AND c.id > $2 ORDER BY c.id LIMIT $3`,
    [plan.ids, cursor, chunk]);
  return { total: total.rows[0].n, rows };
}

// Body → kế hoạch chạy. Ném lỗi 400 nếu thiếu lý do / không có thay đổi / sai giới hạn vai trò.
function planOf(ctx) {
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  const mode = bodyText(ctx.body, "mode", 10) === "server" ? "server" : "ids";
  const fields = {};
  let hasFields = false;
  for (const f of adjust.FIELDS) {
    const v = bodyInt(ctx.body.fields || {}, f.key, adjust.AMOUNT_MAX);
    fields[f.key] = v;
    if (v !== 0) hasFields = true;
  }
  const rawItems = Array.isArray(ctx.body.items) ? ctx.body.items : [];
  const items = rawItems.map((r) => ({
    kind: String((r && r.kind) || ""),
    ref_id: Number(r && r.ref_id),
    delta: Number(r && r.delta),
  }));
  if (!hasFields && !items.length) throw httpError(400, "Chưa nhập thay đổi nào (delta chỉ số hoặc vật phẩm)");

  const ids = mode === "ids"
    ? [].concat(ctx.body.character_ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (mode === "ids" && !ids.length) throw httpError(400, "Chưa chọn nhân vật nào");
  if (mode === "server" && ctx.role !== "owner") {
    throw httpError(403, "Chỉ owner được buff TẤT CẢ nhân vật của một server");
  }

  return {
    mode, reason, fields, hasFields, items, ids,
    serverId: Number(ctx.body.server_id) || 0,
    confirm: bodyText(ctx.body, "confirm_name", 120),
  };
}

// Một nhân vật = MỘT transaction: adjust (nếu có delta) + grantBag (nếu có vật phẩm) + 1 dòng audit
// mang batch id. Lỗi ⇒ rollback người này rồi ghi MỘT dòng audit thất bại (để tra được ai không nhận).
async function runOne(ctx, row, plan, batchId) {
  const id = Number(row.id);
  const inner = [];
  try {
    const out = await tx(async (client) => {
      const bctx = { admin: ctx.admin, ip: ctx.ip, params: [id], body: null, bulkClient: client };
      let mode = null;
      let detail = {};
      if (plan.hasFields) {
        bctx.body = Object.assign({ reason: plan.reason }, plan.fields);
        const r = await adjust.adjust(bctx);
        mode = r.mode;
        inner.push(r.audit.id);
        detail.character = r.character;
        detail.changes = r.changes;
      }
      if (plan.items.length) {
        bctx.body = { reason: plan.reason, items: plan.items };
        const r = await adjust.grantBag(bctx);
        mode = mode || r.mode;
        for (const a of r.audits) inner.push(a.id);
        detail.bag = r.changes;
      }
      const audit = await writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: "character_bulk", targetType: "character", targetId: id,
        before: { batch_id: batchId, fields: plan.fields, items: plan.items },
        after: { batch_id: batchId, mode, ok: true, inner_audits: inner, changes: detail.changes || [], bag: detail.bag || [] },
        reason: plan.reason,
      });
      return { mode, audit_id: audit.id, detail };
    });
    return { character_id: id, name: row.name, server_id: Number(row.server_id), online: !!row.online_at, ok: true, mode: out.mode, audit_id: out.audit_id, changes: out.detail.changes || [], bag: out.detail.bag || [] };
  } catch (e) {
    const msg = String((e && e.message) || e).slice(0, 300);
    let auditId = null;
    try {
      const a = await tx((client) => writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: "character_bulk", targetType: "character", targetId: id,
        before: { batch_id: batchId, fields: plan.fields, items: plan.items },
        after: { batch_id: batchId, ok: false, error: msg },
        reason: plan.reason,
      }));
      auditId = a.id;
    } catch (_) { /* không ghi được audit: kết quả vẫn báo lỗi cho GM */ }
    return { character_id: id, name: row.name, server_id: Number(row.server_id), online: !!row.online_at, ok: false, error: msg, audit_id: auditId };
  }
}

async function run(ctx) {
  const plan = planOf(ctx);
  const cfg = presetConfig();
  const chunk = cfg.chunk;
  const cursor = Math.max(0, Number(ctx.body.cursor) || 0);
  const batchId = /^b[a-z0-9]{4,40}$/.test(String(ctx.body.batch_id || "")) ? String(ctx.body.batch_id) : newBatchId();

  const t = await targets(plan, cursor, chunk);
  if (plan.mode === "ids" && ctx.role !== "owner" && t.total > cfg.gm_max) {
    throw httpError(400, "Vai trò gm chỉ buff tối đa " + cfg.gm_max + " nhân vật một lần (đang chọn " + t.total + ")");
  }

  const results = [];
  for (const row of t.rows) results.push(await runOne(ctx, row, plan, batchId));

  const done = t.rows.length < chunk;
  const nextCursor = t.rows.length ? Number(t.rows[t.rows.length - 1].id) : cursor;
  const summary = done ? await writeSummary(ctx, plan, batchId, t.total) : null;

  return {
    batch_id: batchId,
    mode: plan.mode,
    chunk,
    gm_max: cfg.gm_max,
    role: ctx.role,
    total: t.total,
    done,
    cursor: nextCursor,
    processed: t.rows.length,
    results,
    summary,
  };
}

// Một dòng audit TỔNG cho cả lần buff (mang batch_id), ghi khi lô cuối xong.
async function writeSummary(ctx, plan, batchId, total) {
  const counts = await pool.query(
    `SELECT count(*)::int AS n FROM admin_audit_log
      WHERE action = 'character_bulk' AND after->>'batch_id' = $1`, [batchId]);
  const failed = await pool.query(
    `SELECT count(*)::int AS n FROM admin_audit_log
      WHERE action = 'character_bulk' AND after->>'batch_id' = $1 AND after->>'ok' = 'false'`, [batchId]);
  const audit = await tx((client) => writeAudit(client, {
    adminId: ctx.admin.id, ip: ctx.ip, action: "character_bulk_batch", targetType: "character_batch",
    targetId: null,
    before: { batch_id: batchId, mode: plan.mode, server_id: plan.serverId || null, total },
    after: {
      batch_id: batchId, characters: counts.rows[0].n, failed: failed.rows[0].n,
      fields: plan.fields, items: plan.items,
    },
    reason: plan.reason,
  }));
  return { batch_id: batchId, total, characters: counts.rows[0].n, failed: failed.rows[0].n, audit_id: audit.id };
}

module.exports = { limits, run, planOf, runOne, presetConfig, CONFIG_PATH, newBatchId };
