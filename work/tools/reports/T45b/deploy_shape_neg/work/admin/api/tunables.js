// T31 (#176) — trang "Thông số server": xem khoá + giá trị hiện hành, đổi giá trị, đặt lại mặc định.
//
// Bảng khoá (mặc định/min/max/mô tả/nguồn) nằm ở work/server/tunables.js — MỘT nguồn cho cả game và
// console. Route ở đây chỉ: đọc giá trị đã lưu (bảng server_tunables), kiểm min/max, ghi + audit +
// pg_notify để tiến trình game nạp lại ngay (không restart).
const { pool } = require("../lib/db");
const { writeAudit } = require("../lib/audit");
const { httpError, qText, bodyText } = require("../lib/http");
const TUNE = require("../../server/tunables");

// Kênh NOTIFY của THÔNG SỐ SERVER — khác kênh admin (ninja_admin) để game phân biệt hai loại việc.
// Cùng luật đặt tên với server/admin_channel.js: mang SCHEMA của kết nối vì ninja_test dùng chung cho
// nhiều job song song.
async function notifyTunable(client, payload) {
  const r = await client.query("SELECT current_schema() AS schema");
  const channel = TUNE.channelName(r.rows[0] && r.rows[0].schema);
  await client.query("SELECT pg_notify($1, $2)", [channel, JSON.stringify(payload)]);
}

function needReason(ctx) {
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return reason;
}

function needKey(ctx) {
  const key = bodyText(ctx.body, "key", 120);
  if (!TUNE.DEFS[key]) throw httpError(400, "Không có thông số này: " + key);
  return key;
}

function needValue(ctx, def) {
  const raw = ctx.body ? ctx.body.value : undefined;
  const n = Number(raw);
  if (raw === "" || raw === null || raw === undefined || !Number.isFinite(n)) {
    throw httpError(400, "Giá trị phải là một số");
  }
  if (n < def.min || n > def.max) {
    throw httpError(400, "Giá trị phải trong khoảng " + def.min + " … " + def.max);
  }
  return n;
}

// Giá trị đang lưu trong DB (khoá chưa ai chỉnh thì không có dòng ⇒ dùng mặc định).
async function stored() {
  const { rows } = await pool.query(
    `SELECT t.key, t.value, t.reason, t.updated_at, u.username AS admin_username
       FROM server_tunables t
       LEFT JOIN admin_users u ON u.id = t.admin_id
      WHERE t.server_id = $1`, [TUNE.GLOBAL_SERVER]);
  const out = new Map();
  for (const r of rows) out.set(r.key, r);
  return out;
}

async function list() {
  const saved = await stored();
  return {
    rows: TUNE.definitions().map((d) => {
      const r = saved.get(d.key);
      return {
        key: d.key, label: d.key, def: d.def, min: d.min, max: d.max, unit: d.unit || "",
        step: d.step || 1, desc: d.desc, src: d.src, warn: d.warn || null,
        value: r ? Number(r.value) : d.def,
        changed: !!r,
        reason: r ? r.reason : null,
        updated_at: r ? r.updated_at : null,
        admin_username: r ? r.admin_username : null,
      };
    }),
  };
}

async function overview() {
  return list();
}

async function set(ctx) {
  const key = needKey(ctx);
  const def = TUNE.DEFS[key];
  const value = needValue(ctx, def);
  const reason = needReason(ctx);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = await client.query(
      "SELECT value FROM server_tunables WHERE server_id = $1 AND key = $2 FOR UPDATE",
      [TUNE.GLOBAL_SERVER, key]);
    const beforeValue = before.rows.length ? Number(before.rows[0].value) : def.def;
    await client.query(
      `INSERT INTO server_tunables (server_id, key, value, admin_id, reason, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (server_id, key) DO UPDATE
         SET value = EXCLUDED.value, admin_id = EXCLUDED.admin_id, reason = EXCLUDED.reason,
             updated_at = now()`,
      [TUNE.GLOBAL_SERVER, key, value, ctx.admin.id, reason]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "tunable_set", targetType: "server_tunable",
      targetId: null, before: { key, value: beforeValue }, after: { key, value }, reason,
    });
    await notifyTunable(client, {
      type: "tunable_change", key, value, audit_id: audit.id, admin_id: ctx.admin.id, admin_username: ctx.admin.username,
    });
    await client.query("COMMIT");
    return { key, value, def: def.def, before: beforeValue, audit };
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch (_) { /* connection gone */ }
    throw e;
  } finally {
    client.release();
  }
}

async function reset(ctx) {
  const key = needKey(ctx);
  const def = TUNE.DEFS[key];
  const reason = needReason(ctx);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = await client.query(
      "SELECT value FROM server_tunables WHERE server_id = $1 AND key = $2 FOR UPDATE",
      [TUNE.GLOBAL_SERVER, key]);
    if (!before.rows.length) {
      throw httpError(400, "Thông số này đang dùng mặc định (" + def.def + "), không cần đặt lại");
    }
    const beforeValue = Number(before.rows[0].value);
    await client.query("DELETE FROM server_tunables WHERE server_id = $1 AND key = $2",
      [TUNE.GLOBAL_SERVER, key]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "tunable_reset", targetType: "server_tunable",
      targetId: null, before: { key, value: beforeValue }, after: { key, value: def.def }, reason,
    });
    await notifyTunable(client, {
      type: "tunable_change", key, value: def.def, reset: true, audit_id: audit.id, admin_id: ctx.admin.id,
      admin_username: ctx.admin.username,
    });
    await client.query("COMMIT");
    return { key, value: def.def, def: def.def, before: beforeValue, audit };
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch (_) { /* connection gone */ }
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { overview, set, reset, needKey, needValue, needReason };
