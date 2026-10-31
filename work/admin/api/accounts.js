// Account page: search by username / character name / id, per-server character detail, ban & unban
// with a reason and a duration, and password reset. Every write goes through db.tx() and records
// admin_audit_log (never the new password) plus a notify for the game server.
const path = require("path");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyText } = require("../lib/http");
const { characterView, characterSummaries } = require("../lib/character-view");
const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
const { validatePassword } = require("../lib/auth");

const n = (v) => Number(v || 0);

function accountRow(r) {
  return {
    id: n(r.id),
    username: r.username,
    created_at: r.created_at,
    last_login_at: r.last_login_at,
    last_ip: r.last_ip,
    banned_until: r.banned_until,
    ban_reason: r.ban_reason,
    banned: !!(r.banned_until && new Date(r.banned_until).getTime() > Date.now()),
  };
}

async function search(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 20), 1), 100);
  const like = "%" + q + "%";
  // $3 is the raw text so "12" finds account 12 as well as a username containing 12. When a server
  // is selected in the header the account must actually have a character there ($4 = 0 means all).
  const where =
    `($4 = 0 OR EXISTS (SELECT 1 FROM characters sc WHERE sc.account_id = a.id AND sc.server_id = $4))
     AND (a.username::text COLLATE "default" ILIKE $1 OR a.id::text = $3
          OR EXISTS (SELECT 1 FROM characters c WHERE c.account_id = a.id AND c.name ILIKE $1))`;
  const { rows } = await pool.query(
    `SELECT a.id, a.username, a.created_at, a.last_login_at, a.last_ip, a.banned_until, a.ban_reason
       FROM accounts a
      WHERE ${where}
      ORDER BY a.id DESC
      LIMIT $2`,
    [like, limit, q, serverId]
  );
  const accounts = rows.map(accountRow);
  const chars = await characterSummaries(pool, accounts.map((a) => a.id));
  for (const a of accounts) a.characters = chars.get(a.id) || [];
  return { query: q, server_id: serverId, accounts };
}

async function detail(ctx) {
  const id = Number(ctx.params[0]);
  const { rows } = await pool.query(
    `SELECT id, username, created_at, last_login_at, last_ip, banned_until, ban_reason
       FROM accounts WHERE id = $1`,
    [id]
  );
  if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
  const account = accountRow(rows[0]);
  const { rows: chars } = await pool.query(
    "SELECT id FROM characters WHERE account_id = $1 ORDER BY server_id",
    [id]
  );
  account.characters = [];
  for (const c of chars) account.characters.push(await characterView(pool, c.id));
  return { account };
}

const MAX_BAN_DAYS = 36500; // ~100 years: how a permanent ban is expressed (banned_until far future)

async function ban(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  const days = Number(ctx.body.days);
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do khoá tài khoản (ít nhất 3 ký tự)");
  if (!Number.isInteger(days) || days < 1 || days > MAX_BAN_DAYS) {
    throw httpError(400, "Thời hạn khoá phải là số ngày từ 1 đến " + MAX_BAN_DAYS);
  }
  const out = await tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, banned_until, ban_reason FROM accounts WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const before = { banned_until: rows[0].banned_until, ban_reason: rows[0].ban_reason };
    const upd = await client.query(
      "UPDATE accounts SET banned_until = now() + ($2 || ' days')::interval, ban_reason = $3 WHERE id = $1 RETURNING banned_until, ban_reason",
      [id, String(days), reason]
    );
    const after = { banned_until: upd.rows[0].banned_until, ban_reason: upd.rows[0].ban_reason };
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_ban", targetType: "account", targetId: id,
      before, after, reason,
    });
    // A ban must also drop the player's game sessions: notify the game server so it can kick.
    await notify(client, { type: "account_ban", account: id, until: after.banned_until, days });
    return { audit, account: { id, username: rows[0].username, ...after, days } };
  });
  return out;
}

async function unban(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do mở khoá (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, banned_until, ban_reason FROM accounts WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const before = { banned_until: rows[0].banned_until, ban_reason: rows[0].ban_reason };
    await client.query("UPDATE accounts SET banned_until = NULL, ban_reason = NULL WHERE id = $1", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_unban", targetType: "account", targetId: id,
      before, after: { banned_until: null, ban_reason: null }, reason,
    });
    await notify(client, { type: "account_unban", account: id });
    return { audit, account: { id, username: rows[0].username, banned_until: null, ban_reason: null } };
  });
}

async function resetPassword(ctx) {
  const id = Number(ctx.params[0]);
  const password = String(ctx.body.password || "");
  const bad = validatePassword(password);
  if (bad) throw httpError(400, bad);
  const { salt, hash } = hashPassword(password);
  return tx(async (client) => {
    const { rows } = await client.query("SELECT id, username FROM accounts WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    await client.query("UPDATE accounts SET pass_hash = $1 WHERE id = $2", [salt + ":" + hash, id]);
    // The audit row records THAT the password changed, never the new password itself.
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_reset_password", targetType: "account",
      targetId: id, before: null, after: { password_reset: true },
      reason: bodyText(ctx.body, "reason", 300) || "Đặt lại mật khẩu qua trang quản trị",
    });
    await notify(client, { type: "account_password_reset", account: id });
    return { audit, account: { id, username: rows[0].username } };
  });
}

module.exports = { search, detail, ban, unban, resetPassword, accountRow, MAX_BAN_DAYS };
