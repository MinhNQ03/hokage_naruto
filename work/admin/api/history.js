// History page: the money log (ledger), the GM action log (admin_audit_log) and the crash log
// (error_log). All three are read-only and paged; the filters are the ones the page shows.
const { pool } = require("../lib/db");
const { httpError, qText, qInt } = require("../lib/http");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");

const MAX_LIMIT = 200;

function paging(ctx) {
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 50), 1), MAX_LIMIT);
  const offset = Math.max(qInt(ctx.query, "offset", 0), 0);
  return { limit, offset };
}

function ts(ctx, name) {
  const v = qText(ctx.query, name);
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw httpError(400, "Thời gian lọc không hợp lệ (" + name + ")");
  return d.toISOString();
}

// Tiny dynamic-WHERE builder: values always travel as $n parameters.
function filters() {
  const parts = [];
  const params = [];
  return {
    add(sql, value) {
      params.push(value);
      parts.push(sql.replace("?", "$" + params.length));
      return this;
    },
    where() {
      return { sql: parts.length ? "WHERE " + parts.join(" AND ") : "", params };
    },
  };
}

async function ledger(ctx) {
  const { limit, offset } = paging(ctx);
  const f = filters();
  const characterId = qInt(ctx.query, "character_id", 0);
  const accountId = qInt(ctx.query, "account_id", 0);
  const serverId = qInt(ctx.query, "server_id", 0);
  const cmd = qText(ctx.query, "cmd").slice(0, 80);
  const kind = qText(ctx.query, "kind").slice(0, 20);
  const source = qText(ctx.query, "source").slice(0, 20);
  const from = ts(ctx, "from");
  const to = ts(ctx, "to");
  if (characterId) f.add("l.character_id = ?", characterId);
  if (accountId) f.add("c.account_id = ?", accountId);
  if (serverId) f.add("c.server_id = ?", serverId);
  if (cmd) f.add("l.cmd = ?", cmd);
  if (kind) f.add("l.kind = ?", kind);
  if (source) f.add("l.source = ?", source);
  if (from) f.add("l.ts >= ?::timestamptz", from);
  if (to) f.add("l.ts <= ?::timestamptz", to);
  const w = f.where();
  const rows = await pool.query(
    `SELECT l.id, l.ts, l.character_id, c.name AS character_name, c.account_id, a.username,
            c.server_id, s.name AS server_name, l.cmd, l.kind, l.ref_id, l.delta, l.before, l.after,
            l.source, l.admin_id, au.username AS admin_username, l.params
       FROM ledger l
       JOIN characters c ON c.id = l.character_id
       JOIN accounts a ON a.id = c.account_id
       JOIN servers s ON s.id = c.server_id
       LEFT JOIN admin_users au ON au.id = l.admin_id
       ${w.sql}
      ORDER BY l.ts DESC, l.id DESC
      LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
    w.params.concat([limit, offset])
  );
  const total = await pool.query(
    `SELECT count(*)::int AS n FROM ledger l JOIN characters c ON c.id = l.character_id ${w.sql}`,
    w.params
  );
  return {
    total: total.rows[0].n,
    limit, offset,
    rows: rows.rows.map((r) => Object.assign({}, r, {
      id: Number(r.id), character_id: Number(r.character_id), account_id: Number(r.account_id),
      server_id: Number(r.server_id), delta: Number(r.delta), before: Number(r.before),
      after: Number(r.after), admin_id: r.admin_id === null ? null : Number(r.admin_id),
      username_display: accountName.display(r.username),
    })),
  };
}

async function audit(ctx) {
  const { limit, offset } = paging(ctx);
  const f = filters();
  const action = qText(ctx.query, "action").slice(0, 60);
  const targetType = qText(ctx.query, "target_type").slice(0, 30);
  const targetId = qInt(ctx.query, "target_id", 0);
  const adminName = qText(ctx.query, "admin").slice(0, 60);
  const from = ts(ctx, "from");
  const to = ts(ctx, "to");
  if (action) f.add("g.action = ?", action);
  if (targetType) f.add("g.target_type = ?", targetType);
  if (targetId) f.add("g.target_id = ?", targetId);
  if (adminName) f.add("u.username::text COLLATE \"default\" ILIKE ?", "%" + adminName + "%");
  if (from) f.add("g.created_at >= ?::timestamptz", from);
  if (to) f.add("g.created_at <= ?::timestamptz", to);
  const w = f.where();
  const rows = await pool.query(
    `SELECT g.id, g.created_at AS ts, g.action, g.target_type, g.target_id, g.before, g.after,
            g.reason, g.ip, g.admin_id, g.actor, u.username AS admin_username, u.role AS admin_role
       FROM admin_audit_log g
       LEFT JOIN admin_users u ON u.id = g.admin_id
       ${w.sql}
      ORDER BY g.created_at DESC, g.id DESC
      LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
    w.params.concat([limit, offset])
  );
  const total = await pool.query(
    `SELECT count(*)::int AS n FROM admin_audit_log g LEFT JOIN admin_users u ON u.id = g.admin_id ${w.sql}`,
    w.params
  );
  return {
    total: total.rows[0].n,
    limit, offset,
    rows: rows.rows.map((r) => Object.assign({}, r, {
      id: Number(r.id), admin_id: r.admin_id === null ? null : Number(r.admin_id),
      target_id: r.target_id === null ? null : Number(r.target_id),
    })),
  };
}

async function errors(ctx) {
  const { limit, offset } = paging(ctx);
  const f = filters();
  const cmd = qText(ctx.query, "cmd").slice(0, 80);
  const q = qText(ctx.query, "q").slice(0, 120);
  const characterId = qInt(ctx.query, "character_id", 0);
  const from = ts(ctx, "from");
  const to = ts(ctx, "to");
  if (cmd) f.add("e.cmd = ?", cmd);
  if (q) f.add("e.message ILIKE ?", "%" + q + "%");
  if (characterId) f.add("e.character_id = ?", characterId);
  if (from) f.add("e.ts >= ?::timestamptz", from);
  if (to) f.add("e.ts <= ?::timestamptz", to);
  const w = f.where();
  const rows = await pool.query(
    `SELECT e.id, e.ts, e.character_id, c.name AS character_name, c.account_id, e.cmd, e.params,
            e.message, e.stack
       FROM error_log e
       LEFT JOIN characters c ON c.id = e.character_id
       ${w.sql}
      ORDER BY e.ts DESC, e.id DESC
      LIMIT $${w.params.length + 1} OFFSET $${w.params.length + 2}`,
    w.params.concat([limit, offset])
  );
  const total = await pool.query(
    `SELECT count(*)::int AS n FROM error_log e ${w.sql}`,
    w.params
  );
  return {
    total: total.rows[0].n,
    limit, offset,
    rows: rows.rows.map((r) => Object.assign({}, r, {
      id: Number(r.id), character_id: r.character_id === null ? null : Number(r.character_id),
    })),
  };
}

// The page's filter dropdowns are filled from what is actually in the tables, not from a hardcoded
// list that would hide a new kind/cmd.
async function facets() {
  const [kinds, cmds, sources, actions] = await Promise.all([
    pool.query("SELECT DISTINCT kind FROM ledger ORDER BY kind"),
    pool.query("SELECT DISTINCT cmd FROM ledger ORDER BY cmd"),
    pool.query("SELECT DISTINCT source FROM ledger ORDER BY source"),
    pool.query("SELECT DISTINCT action FROM admin_audit_log ORDER BY action"),
  ]);
  return {
    kinds: kinds.rows.map((r) => r.kind),
    cmds: cmds.rows.map((r) => r.cmd),
    sources: sources.rows.map((r) => r.source),
    actions: actions.rows.map((r) => r.action),
  };
}

module.exports = { ledger, audit, errors, facets };
