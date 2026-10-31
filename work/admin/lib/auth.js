// Admin accounts + sessions for the GM console.
// - passwords are stored exactly like player accounts: crypto.scrypt + per-user salt, "salt:hash"
//   (reuses work/server/db/accounts.js so both sides use one implementation);
// - the login cookie is an opaque random token sent HttpOnly; only its sha256 is stored, so a DB
//   dump cannot be replayed as a live session;
// - roles: viewer (read only) < gm (writes) < owner (everything, including creating admins).
const crypto = require("crypto");
const path = require("path");
const { hashPassword, verifyPassword } = require(path.join(__dirname, "../../server/db/accounts"));
const { pool } = require("./db");
const { httpError } = require("./http");

const COOKIE = "ninja_admin_session";
const SESSION_SECONDS = 12 * 60 * 60;
const ROLE_RANK = { viewer: 1, gm: 2, owner: 3 };

const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

// Timing equaliser for unknown usernames: verify against a throwaway salt so a miss costs the same
// as a wrong password (no "user does not exist" oracle from response time).
const DUMMY = hashPassword("not-a-real-password", "0123456789abcdef0123456789abcdef");

function publicAdmin(row) {
  return { id: Number(row.id), username: row.username, role: row.role };
}

function can(role, need) {
  return (ROLE_RANK[role] || 0) >= (ROLE_RANK[need] || 99);
}

function validatePassword(pw) {
  if (!pw || String(pw).length < 4) return "Mật khẩu phải có ít nhất 4 ký tự";
  if (String(pw).length > 200) return "Mật khẩu quá dài";
  return null;
}

async function createAdmin(username, password, role) {
  const u = String(username || "").trim();
  if (u.length < 4) return { error: "Tên đăng nhập phải có ít nhất 4 ký tự" };
  const bad = validatePassword(password);
  if (bad) return { error: bad };
  const r = String(role || "viewer");
  if (!ROLE_RANK[r]) return { error: "Vai trò phải là viewer, gm hoặc owner" };
  const { salt, hash } = hashPassword(password);
  try {
    const { rows } = await pool.query(
      "INSERT INTO admin_users (username, pass_hash, role) VALUES ($1, $2, $3) RETURNING id, username, role",
      [u, salt + ":" + hash, r]
    );
    return { admin: publicAdmin(rows[0]) };
  } catch (e) {
    if (e.code === "23505") return { error: "Tên đăng nhập quản trị đã tồn tại" };
    throw e;
  }
}

// Simple login throttle: 8 bad passwords per IP in 5 minutes, then 429. Keeps a brute force script
// from grinding scrypt on this machine (the console is loopback-only until TLS exists).
const attempts = new Map();
const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILS = 8;

function throttle(ip) {
  const now = Date.now();
  const rec = attempts.get(ip) || { count: 0, first: now };
  if (now - rec.first > WINDOW_MS) { rec.count = 0; rec.first = now; }
  return rec;
}

function assertNotThrottled(ip) {
  if (throttle(ip).count >= MAX_FAILS) throw httpError(429, "Sai mật khẩu quá nhiều lần, thử lại sau 5 phút");
}

function noteFailure(ip) {
  const rec = throttle(ip);
  rec.count += 1;
  attempts.set(ip, rec);
}

async function login(username, password, ip, userAgent) {
  assertNotThrottled(ip);
  const { rows } = await pool.query("SELECT id, username, role, pass_hash FROM admin_users WHERE username = $1", [String(username || "").trim()]);
  const row = rows[0];
  const [salt, hash] = row ? String(row.pass_hash).split(":") : [DUMMY.salt, DUMMY.hash];
  const ok = verifyPassword(String(password || ""), salt, hash);
  if (!row || !ok) {
    noteFailure(ip);
    throw httpError(401, "Sai tên đăng nhập hoặc mật khẩu");
  }
  attempts.delete(ip);
  const token = crypto.randomBytes(32).toString("hex");
  await pool.query(
    `INSERT INTO admin_sessions (token_hash, admin_id, ip, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' seconds')::interval)`,
    [sha256(token), row.id, ip || null, String(userAgent || "").slice(0, 300), String(SESSION_SECONDS)]
  );
  // Housekeeping: drop this admin's expired rows on each successful login.
  await pool.query("DELETE FROM admin_sessions WHERE expires_at <= now()");
  return { token, admin: publicAdmin(row) };
}

// Returns the admin behind a cookie token, or null (expired/unknown/revoked).
async function sessionAdmin(token, ip) {
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.role, s.expires_at
       FROM admin_sessions s JOIN admin_users u ON u.id = s.admin_id
      WHERE s.token_hash = $1`,
    [sha256(token)]
  );
  if (!rows.length) return null;
  if (new Date(rows[0].expires_at).getTime() <= Date.now()) {
    await pool.query("DELETE FROM admin_sessions WHERE token_hash = $1", [sha256(token)]);
    return null;
  }
  await pool.query("UPDATE admin_sessions SET last_seen_at = now(), ip = COALESCE($2, ip) WHERE token_hash = $1", [sha256(token), ip || null]);
  return publicAdmin(rows[0]);
}

async function logout(token) {
  if (!token) return;
  await pool.query("DELETE FROM admin_sessions WHERE token_hash = $1", [sha256(token)]);
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookieHeader(token) {
  const secure = process.env.ADMIN_COOKIE_SECURE === "1" ? "; Secure" : "";
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}${secure}`;
}

function clearCookieHeader() {
  return `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

module.exports = {
  COOKIE, SESSION_SECONDS, ROLE_RANK, can, createAdmin, validatePassword, login, sessionAdmin,
  logout, parseCookies, cookieHeader, clearCookieHeader, publicAdmin,
  // Dùng lại đúng một cách băm với tài khoản game (trang "Thiết lập GM" đổi/đặt lại mật khẩu).
  hashPassword, verifyPassword,
};
