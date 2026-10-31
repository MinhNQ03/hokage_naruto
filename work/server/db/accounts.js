// Account signup/signin against the accounts table. Passwords are hashed with crypto.scrypt + a
// per-account random salt; the stored form is "salt:hash". The plaintext password is never logged.
const crypto = require("crypto");
const { pool } = require("./config");

const SCRYPT_KEYLEN = 64;

function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  if (!salt || !hash) return false;
  const computed = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hash, "hex");
  return expected.length === computed.length && crypto.timingSafeEqual(expected, computed);
}

const INVALID_CREDENTIALS = { error: { code: 3, msg: "Sai tên đăng nhập hoặc mật khẩu" } };

function validate(username, password) {
  if (!username || !password) return { error: { code: 1, msg: "Tên đăng nhập hoặc mật khẩu không được trống" } };
  if (String(username).length < 4) return { error: { code: 1, msg: "Tên đăng nhập phải có ít nhất 4 ký tự" } };
  if (String(password).length < 4) return { error: { code: 1, msg: "Mật khẩu phải có ít nhất 4 ký tự" } };
  return null;
}

async function signup(username, password) {
  const bad = validate(username, password);
  if (bad) return bad;
  const { salt, hash } = hashPassword(password);
  try {
    const { rows } = await pool.query(
      "INSERT INTO accounts (username, pass_hash) VALUES ($1, $2) RETURNING id",
      [username, salt + ":" + hash]
    );
    return { id: Number(rows[0].id) };
  } catch (e) {
    if (e.code === "23505") return { error: { code: 2, msg: "Tên đăng nhập đã tồn tại" } };
    throw e;
  }
}

async function signin(username, password) {
  const { rows } = await pool.query("SELECT id, pass_hash, banned_until FROM accounts WHERE username = $1", [username]);
  if (!rows.length) return INVALID_CREDENTIALS;
  const a = rows[0];
  if (a.banned_until && new Date(a.banned_until).getTime() > Date.now()) {
    return { error: { code: 4, msg: "Tài khoản đã bị khóa" } };
  }
  const [salt, hash] = String(a.pass_hash).split(":");
  if (!verifyPassword(password, salt, hash)) return INVALID_CREDENTIALS;
  await pool.query("UPDATE accounts SET last_login_at = now() WHERE id = $1", [a.id]);
  return { id: Number(a.id) };
}

async function changePassword(username, oldPassword, newPassword) {
  const bad = validate(username, newPassword);
  if (bad) return bad;
  const { rows } = await pool.query("SELECT id, pass_hash FROM accounts WHERE username = $1", [username]);
  if (!rows.length) return INVALID_CREDENTIALS;
  const [salt, hash] = String(rows[0].pass_hash).split(":");
  if (!verifyPassword(oldPassword, salt, hash)) return INVALID_CREDENTIALS;
  const next = hashPassword(newPassword);
  await pool.query("UPDATE accounts SET pass_hash = $1 WHERE id = $2", [next.salt + ":" + next.hash, rows[0].id]);
  return { id: Number(rows[0].id) };
}

async function changeUsername(username, password, newUsername) {
  if (!newUsername || String(newUsername).length < 4) return { error: { code: 1, msg: "Tên đăng nhập mới phải có ít nhất 4 ký tự" } };
  const { rows } = await pool.query("SELECT id, pass_hash FROM accounts WHERE username = $1", [username]);
  if (!rows.length) return INVALID_CREDENTIALS;
  const [salt, hash] = String(rows[0].pass_hash).split(":");
  if (!verifyPassword(password, salt, hash)) return INVALID_CREDENTIALS;
  try {
    await pool.query("UPDATE accounts SET username = $1 WHERE id = $2", [newUsername, rows[0].id]);
  } catch (e) {
    if (e.code === "23505") return { error: { code: 2, msg: "Tên đăng nhập đã tồn tại" } };
    throw e;
  }
  return { id: Number(rows[0].id) };
}

module.exports = { signup, signin, changePassword, changeUsername, hashPassword, verifyPassword };
