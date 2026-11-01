// Write helpers used by every mutating admin route: one audit row per action, one ledger row per
// changed currency/attribute, and a Postgres NOTIFY so the game server can push PlayerAttr to a
// player who is online (the game side listens on the same channel — server/admin_channel.js).
const path = require("path");
const AC = require(path.join(__dirname, "../../server/admin_channel"));
// T12n: `actor` = 'admin' (mặc định, mọi route console) hoặc 'system' (tiến trình tự xoá vĩnh viễn
// sau 30 ngày — không có admin_users.id, nên adminId = null; migration 010 đã nới cột này).
async function writeAudit(client, { adminId, actor, ip, action, targetType, targetId, before, after, reason }) {
  const { rows } = await client.query(
    `INSERT INTO admin_audit_log (admin_id, actor, action, target_type, target_id, before, after, reason, ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, created_at`,
    [adminId === undefined ? null : adminId, actor || "admin", action, targetType || null, targetId || null,
      JSON.stringify(before === undefined ? null : before),
      JSON.stringify(after === undefined ? null : after),
      reason || null, ip || null]
  );
  return { id: Number(rows[0].id), created_at: rows[0].created_at };
}

// kind: gold | stone | sp | vip | level (the ledger table also allows item/hero for T5b).
async function writeLedger(client, { characterId, cmd, kind, refId, delta, before, after, source, adminId, params }) {
  const { rows } = await client.query(
    `INSERT INTO ledger (character_id, cmd, kind, ref_id, delta, before, after, source, admin_id, params)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, ts`,
    [characterId, cmd, kind, refId || null, delta, before, after, source || "admin", adminId || null,
      JSON.stringify(params || {})]
  );
  return { id: Number(rows[0].id), ts: rows[0].ts };
}

// Fire-and-forget notification inside the same transaction: Postgres delivers it on COMMIT, so the
// game server never sees a change that was rolled back. Tên kênh mang SCHEMA của chính kết nối này:
// ninja_test dùng chung cho nhiều job chạy song song, kênh cố định 'ninja_admin' làm mock của job
// khác nhận delta/ban của mình (nhân vật id trùng nhau).
async function notify(client, payload) {
  const channel = await AC.channelOf(client);
  await client.query("SELECT pg_notify($1, $2)", [channel, JSON.stringify(payload)]);
}

module.exports = { writeAudit, writeLedger, notify };
