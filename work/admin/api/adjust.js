// "Tiền & Thể lực": add/subtract gold, diamond, stamina, VIP level and character level.
// Every change is a delta typed by the GM, kept as one transaction: characters row + one ledger row
// per changed field (source='admin') + admin_audit_log (before/after + the mandatory reason) +
// pg_notify so an online player gets PlayerAttr pushed right away.
const { pool, tx } = require("../lib/db");
const { writeAudit, writeLedger, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");
const { characterView } = require("../lib/character-view");
const { LEVEL_MAX, VIP_MAX, SP_MAX } = require("../lib/catalog");

const AMOUNT_MAX = 1e12; // sentinel against a typo (a trillion gold), not a game rule

// column in characters | ledger kind | label used in messages and the audit diff
const FIELDS = [
  { key: "gold", column: "gold", kind: "gold", label: "Vàng", min: 0, max: AMOUNT_MAX },
  { key: "stone", column: "stone", kind: "stone", label: "Kim cương", min: 0, max: AMOUNT_MAX },
  { key: "sp", column: "sp", kind: "sp", label: "Thể lực", min: 0, max: SP_MAX },
  { key: "vip", column: "vip_lv", kind: "vip", label: "VIP", min: 0, max: VIP_MAX },
  { key: "level", column: "level", kind: "level", label: "Cấp", min: 1, max: LEVEL_MAX },
];

async function search(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 20), 1), 100);
  const { rows } = await pool.query(
    `SELECT c.id, c.account_id, c.server_id, s.name AS server_name, c.name, c.level, c.vip_lv,
            c.gold, c.stone, c.sp, c.last_seen_at, a.username
       FROM characters c
       JOIN servers s ON s.id = c.server_id
       JOIN accounts a ON a.id = c.account_id
      WHERE ($1 = '' OR c.name ILIKE $2 OR c.id::text = $1 OR a.username ILIKE $2)
        AND ($3 = 0 OR c.server_id = $3)
      ORDER BY c.id DESC
      LIMIT $4`,
    [q, "%" + q + "%", serverId, limit]
  );
  return {
    query: q,
    characters: rows.map((r) => ({
      id: Number(r.id), account_id: Number(r.account_id), username: r.username,
      server_id: Number(r.server_id), server_name: r.server_name, name: r.name,
      level: Number(r.level), vip_lv: Number(r.vip_lv),
      gold: Number(r.gold), stone: Number(r.stone), sp: Number(r.sp), last_seen_at: r.last_seen_at,
    })),
  };
}

async function detail(ctx) {
  const view = await characterView(pool, Number(ctx.params[0]));
  if (!view) throw httpError(404, "Không tìm thấy nhân vật");
  return { character: view, limits: { level: LEVEL_MAX, vip: VIP_MAX, sp: SP_MAX } };
}

async function adjust(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  const deltas = {};
  for (const f of FIELDS) deltas[f.key] = bodyInt(ctx.body, f.key, AMOUNT_MAX);
  if (!FIELDS.some((f) => deltas[f.key] !== 0)) throw httpError(400, "Chưa nhập thay đổi nào");

  return tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, account_id, server_id, name, level, vip_lv, gold, stone, sp FROM characters WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const cur = rows[0];
    const before = {};
    const after = {};
    const changes = [];
    for (const f of FIELDS) {
      const was = Number(cur[f.column]);
      before[f.key] = was;
      const now = was + deltas[f.key];
      if (deltas[f.key] !== 0) {
        if (now < f.min) throw httpError(400, f.label + " sau khi trừ không được nhỏ hơn " + f.min + " (hiện " + was + ")");
        if (now > f.max) throw httpError(400, f.label + " sau khi cộng vượt mức tối đa " + f.max + " (hiện " + was + ")");
      }
      after[f.key] = now;
      if (now !== was) changes.push({ key: f.key, kind: f.kind, label: f.label, delta: deltas[f.key], before: was, after: now });
    }

    const cols = [];
    const vals = [];
    for (const ch of changes) {
      const f = FIELDS.find((x) => x.key === ch.key);
      cols.push(f.column + " = $" + (vals.length + 2));
      vals.push(ch.after);
    }
    await client.query(
      "UPDATE characters SET " + cols.join(", ") + " WHERE id = $1",
      [id].concat(vals)
    );

    for (const ch of changes) {
      const row = await writeLedger(client, {
        characterId: id, cmd: "admin_adjust", kind: ch.kind, delta: ch.delta,
        before: ch.before, after: ch.after, source: "admin", adminId: ctx.admin.id,
        params: { reason, field: ch.key },
      });
      ch.ledger_id = row.id;
    }

    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "character_adjust", targetType: "character",
      targetId: id, before: pick(before, changes), after: pick(after, changes), reason,
    });

    // Online players: the game server subscribes to 'ninja_admin' and pushes PlayerAttr/refresh.
    await notify(client, {
      type: "character_adjust", character_id: id, account_id: Number(cur.account_id),
      server_id: Number(cur.server_id), admin_id: ctx.admin.id,
      changes: changes.map((c) => ({ key: c.key, kind: c.kind, before: c.before, after: c.after })),
    });

    return {
      character: {
        id, name: cur.name, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
        level: after.level, vip_lv: after.vip, gold: after.gold, stone: after.stone, sp: after.sp,
      },
      changes, audit,
    };
  });
}

// The audit diff only lists the fields that actually moved (no noise from untouched columns).
function pick(obj, changes) {
  const out = {};
  for (const ch of changes) out[ch.key] = obj[ch.key];
  return out;
}

module.exports = { search, detail, adjust, FIELDS, AMOUNT_MAX };
