// "Thiết lập GM" (T7b): hồ sơ của chính mình + quản lý tài khoản quản trị (chỉ owner).
//
// Cùng luật với các trang khác: mọi thao tác ghi chạy trong transaction có `admin_audit_log`; mật
// khẩu KHÔNG bao giờ vào audit (chỉ ghi `password_reset: true`), không log ra console.
const crypto = require("crypto");
const { pool, tx } = require("../lib/db");
const { writeAudit } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const auth = require("../lib/auth");
const { cfg } = require("../lib/db");

async function overview(ctx) {
  const [users, stats, sessions] = await Promise.all([
    pool.query(
      `SELECT u.id, u.username, u.role, u.created_at,
              (SELECT count(*) FROM admin_audit_log a WHERE a.admin_id = u.id)::int AS actions,
              (SELECT max(a.created_at) FROM admin_audit_log a WHERE a.admin_id = u.id) AS last_action
         FROM admin_users u ORDER BY u.id`
    ),
    pool.query(
      `SELECT (SELECT count(*) FROM admin_users)::int AS admins,
              (SELECT count(*) FROM admin_audit_log)::int AS audit_rows,
              (SELECT count(*) FROM admin_sessions WHERE expires_at > now())::int AS sessions,
              (SELECT count(*) FROM characters)::int AS characters,
              (SELECT count(*) FROM accounts)::int AS accounts`
    ),
    pool.query("SELECT count(*)::int AS n FROM admin_sessions WHERE admin_id = $1 AND expires_at > now()", [ctx.admin.id]),
  ]);
  return {
    me: ctx.admin,
    roles: auth.ROLE_RANK,
    session_seconds: auth.SESSION_SECONDS,
    my_sessions: sessions.rows[0].n,
    admins: users.rows.map((r) => ({
      id: Number(r.id), username: r.username, role: r.role, created_at: r.created_at,
      actions: Number(r.actions), last_action: r.last_action,
    })),
    stats: stats.rows[0],
    env: {
      database: cfg.PGDATABASE, host: cfg.PGHOST, port: Number(cfg.PGPORT) || 5432,
      admin_port: Number(process.env.ADMIN_PORT) || 8890,
      game_port: Number(process.env.MOCK_PORT) || 8899,
      node: process.version,
    },
  };
}

// Đổi mật khẩu của chính mình: phải nhập mật khẩu cũ (cookie bị lộ vẫn không đổi được).
async function changeOwnPassword(ctx) {
  const old = String(ctx.body.old_password || "");
  const next = String(ctx.body.new_password || "");
  const bad = auth.validatePassword(next);
  if (bad) throw httpError(400, bad);
  if (old === next) throw httpError(400, "Mật khẩu mới phải khác mật khẩu cũ");
  return tx(async (client) => {
    const cur = await client.query("SELECT id, username, pass_hash FROM admin_users WHERE id = $1 FOR UPDATE", [ctx.admin.id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy tài khoản quản trị");
    const [salt, hash] = String(cur.rows[0].pass_hash).split(":");
    if (!auth.verifyPassword(old, salt, hash)) throw httpError(400, "Mật khẩu cũ không đúng");
    const nu = auth.hashPassword(next);
    await client.query("UPDATE admin_users SET pass_hash = $2 WHERE id = $1", [ctx.admin.id, nu.salt + ":" + nu.hash]);
    // Đăng xuất các phiên khác của chính mình, giữ phiên đang dùng.
    await client.query("DELETE FROM admin_sessions WHERE admin_id = $1 AND token_hash <> $2",
      [ctx.admin.id, crypto.createHash("sha256").update(String(ctx.token || "")).digest("hex")]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "admin_password_change", targetType: "admin",
      targetId: ctx.admin.id, before: null, after: { password_reset: true }, reason: "Tự đổi mật khẩu",
    });
    return { audit };
  });
}

// Owner tạo tài khoản quản trị mới (viewer / gm / owner).
async function createAdmin(ctx) {
  const username = bodyText(ctx.body, "username", 40);
  const password = String(ctx.body.password || "");
  const role = String(bodyText(ctx.body, "role", 10) || "viewer");
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const r = await auth.createAdmin(username, password, role);
  if (r.error) throw httpError(400, r.error);
  return tx(async (client) => {
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "admin_create", targetType: "admin",
      targetId: r.admin.id, before: null, after: { username: r.admin.username, role: r.admin.role }, reason,
    });
    return { admin: r.admin, audit };
  });
}

// Owner đổi vai trò (không đổi vai trò của chính mình để không tự khoá quyền).
async function setRole(ctx) {
  const id = Number(ctx.params[0]);
  const role = String(bodyText(ctx.body, "role", 10));
  const reason = bodyText(ctx.body, "reason", 300);
  if (!auth.ROLE_RANK[role]) throw httpError(400, "Vai trò phải là viewer, gm hoặc owner");
  if (id === Number(ctx.admin.id)) throw httpError(400, "Không tự đổi vai trò của chính mình");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const cur = await client.query("SELECT id, username, role FROM admin_users WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy tài khoản quản trị");
    if (cur.rows[0].role === role) throw httpError(400, "Tài khoản đang ở vai trò này rồi");
    await client.query("UPDATE admin_users SET role = $2 WHERE id = $1", [id, role]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "admin_role", targetType: "admin", targetId: id,
      before: { role: cur.rows[0].role }, after: { role }, reason,
    });
    return { admin: { id, username: cur.rows[0].username, role }, audit };
  });
}

// Owner đặt lại mật khẩu cho một quản trị viên khác.
async function resetAdminPassword(ctx) {
  const id = Number(ctx.params[0]);
  const password = String(ctx.body.password || "");
  const reason = bodyText(ctx.body, "reason", 300);
  const bad = auth.validatePassword(password);
  if (bad) throw httpError(400, bad);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const cur = await client.query("SELECT id, username FROM admin_users WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy tài khoản quản trị");
    const nu = auth.hashPassword(password);
    await client.query("UPDATE admin_users SET pass_hash = $2 WHERE id = $1", [id, nu.salt + ":" + nu.hash]);
    await client.query("DELETE FROM admin_sessions WHERE admin_id = $1", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "admin_password_reset", targetType: "admin", targetId: id,
      before: null, after: { username: cur.rows[0].username, password_reset: true }, reason,
    });
    return { audit };
  });
}

module.exports = { overview, changeOwnPassword, createAdmin, setRole, resetAdminPassword };
