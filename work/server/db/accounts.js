// Account signup/signin against the accounts table. Passwords are hashed with crypto.scrypt + a
// per-account random salt; the stored form is "salt:hash". The plaintext password is never logged.
const crypto = require("crypto");
const { pool } = require("./config");
// T12m: câu từ chối tài khoản đã bị xoá nằm ở MỘT chỗ (server/errors.js), dùng chung với bước Login.
const { E } = require("../errors");

const SCRYPT_KEYLEN = 64;

// Băm mật khẩu tốn ~14 ms CPU cho mỗi lượt. Bản ĐỒNG BỘ (scryptSync) chặn cả event loop: đo ở T5c
// (bench_auth.js, 100 lượt /auth dồn cùng lúc) RTT lệnh trong game của người khác nhảy từ p50 0,7 ms
// lên p50 15 ms / p95 25 ms. Đường đăng nhập của GAME dùng bản BẤT ĐỒNG BỘ (libuv threadpool) để
// event loop vẫn trả lời lệnh khác trong lúc băm; bản đồng bộ giữ lại cho chỗ cần giá trị ngay
// (work/admin: hằng số lúc khởi động, đăng nhập admin thưa).
function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(password), salt, SCRYPT_KEYLEN, (e, buf) => (e ? reject(e) : resolve(buf)));
  });
}

async function hashPasswordAsync(password, salt) {
  const useSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = (await scryptAsync(password, useSalt)).toString("hex");
  return { salt: useSalt, hash };
}

async function verifyPasswordAsync(password, salt, hash) {
  if (!salt || !hash) return false;
  const computed = await scryptAsync(password, salt);
  const expected = Buffer.from(hash, "hex");
  return expected.length === computed.length && crypto.timingSafeEqual(expected, computed);
}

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

// Tên đăng nhập luôn được cắt khoảng trắng 2 đầu (Enter/Tab dán vào ô nhập trên điện thoại từng lưu thành
// "abc\n"), và không được chứa khoảng trắng / ký tự điều khiển ở giữa.
// J50/#130: `String.prototype.trim()` cắt đúng bộ WhiteSpace + LineTerminator của JS (space, \t, \n, \r,
// \v, \f, NBSP, U+1680, U+2000-200A, LS, PS, U+202F, U+205F, U+3000, BOM). Migration
// `011_t14b_username_trim.sql` dọn các bản ghi CŨ bằng CÙNG bộ ký tự đó — sửa một bên là phải sửa bên
// kia (test `t14b_username_trim.js` kiểm hai bộ khớp nhau).
function normUsername(u) { return String(u === undefined || u === null ? "" : u).trim(); }

// MỌI đường TRA tài khoản theo tên người chơi GÕ (đăng nhập, đổi mật khẩu, đổi tên) dùng đúng MỘT câu:
// khớp tên đã cắt khoảng trắng ($1) hoặc khớp nguyên văn ($2), ưu tiên tên đã cắt. Bản ghi cũ dính
// khoảng trắng phần lớn đã được migration 011 dọn; bản ghi KHÔNG dọn được (tên sạch đã thuộc tài khoản
// khác — không gộp, không xoá) vẫn phải đăng nhập được bằng đúng tên thô của nó ⇒ giữ nhánh $2.
function accountByUsernameSql(cols) {
  return "SELECT " + cols + " FROM accounts WHERE username = $1 OR username = $2" +
    " ORDER BY (username = $1) DESC LIMIT 1";
}
function usernameArgs(u) {
  const raw = String(u === undefined || u === null ? "" : u);
  return [normUsername(raw), raw];
}

function validate(username, password) {
  if (!username || !password) return { error: { code: 1, msg: "Tên đăng nhập hoặc mật khẩu không được trống" } };
  if (/[\s\u0000-\u001f\u007f]/.test(String(username))) return { error: { code: 1, msg: "Tên đăng nhập không được chứa khoảng trắng" } };
  if (String(username).length < 4) return { error: { code: 1, msg: "Tên đăng nhập phải có ít nhất 4 ký tự" } };
  if (String(password).length < 4) return { error: { code: 1, msg: "Mật khẩu phải có ít nhất 4 ký tự" } };
  return null;
}

async function signup(username, password) {
  username = normUsername(username);
  const bad = validate(username, password);
  if (bad) return bad;
  const { salt, hash } = await hashPasswordAsync(password);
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
  const { rows } = await pool.query(
    accountByUsernameSql("id, pass_hash, banned_until, deleted_at"), usernameArgs(username));
  if (!rows.length) return INVALID_CREDENTIALS;
  const a = rows[0];
  // T12m: tài khoản đã bị xoá (xoá mềm ở web admin) thì KHÔNG đăng nhập được. Kiểm TRƯỚC khi so mật
  // khẩu: người chơi gõ đúng mật khẩu vẫn phải nhận đúng lý do, không phải "Sai tên đăng nhập".
  if (a.deleted_at) return E.accountDeleted();
  if (a.banned_until && new Date(a.banned_until).getTime() > Date.now()) {
    return { error: { code: 4, msg: "Tài khoản đã bị khóa" } };
  }
  const [salt, hash] = String(a.pass_hash).split(":");
  if (!(await verifyPasswordAsync(password, salt, hash))) return INVALID_CREDENTIALS;
  await pool.query("UPDATE accounts SET last_login_at = now() WHERE id = $1", [a.id]);
  return { id: Number(a.id) };
}

async function changePassword(username, oldPassword, newPassword) {
  const bad = validate(username, newPassword);
  if (bad) return bad;
  const { rows } = await pool.query(
    accountByUsernameSql("id, pass_hash, deleted_at"), usernameArgs(username));
  if (!rows.length) return INVALID_CREDENTIALS;
  // T12m: cùng loại với Login — tài khoản đã bị xoá thì không thao tác được gì trên tài khoản nữa.
  if (rows[0].deleted_at) return E.accountDeleted();
  const [salt, hash] = String(rows[0].pass_hash).split(":");
  if (!(await verifyPasswordAsync(oldPassword, salt, hash))) return INVALID_CREDENTIALS;
  const next = await hashPasswordAsync(newPassword);
  await pool.query("UPDATE accounts SET pass_hash = $1 WHERE id = $2", [next.salt + ":" + next.hash, rows[0].id]);
  return { id: Number(rows[0].id) };
}

async function changeUsername(username, password, newUsername) {
  newUsername = normUsername(newUsername);
  if (!newUsername || String(newUsername).length < 4) return { error: { code: 1, msg: "Tên đăng nhập mới phải có ít nhất 4 ký tự" } };
  if (/[\s\u0000-\u001f\u007f]/.test(newUsername)) return { error: { code: 1, msg: "Tên đăng nhập không được chứa khoảng trắng" } };
  const { rows } = await pool.query(
    accountByUsernameSql("id, pass_hash, deleted_at"), usernameArgs(username));
  if (!rows.length) return INVALID_CREDENTIALS;
  if (rows[0].deleted_at) return E.accountDeleted();
  const [salt, hash] = String(rows[0].pass_hash).split(":");
  if (!(await verifyPasswordAsync(password, salt, hash))) return INVALID_CREDENTIALS;
  try {
    await pool.query("UPDATE accounts SET username = $1 WHERE id = $2", [newUsername, rows[0].id]);
  } catch (e) {
    if (e.code === "23505") return { error: { code: 2, msg: "Tên đăng nhập đã tồn tại" } };
    throw e;
  }
  return { id: Number(rows[0].id) };
}

module.exports = { signup, signin, changePassword, changeUsername, normUsername, hashPassword, verifyPassword, hashPasswordAsync, verifyPasswordAsync };
