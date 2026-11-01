// T7a — CLI tạo owner đầu tiên: `node work/admin/create_admin.js <user> [role]`.
// Kiểm: tạo được owner/gm, mật khẩu băm scrypt, đăng nhập được qua API, trùng tên bị từ chối,
// mật khẩu quá ngắn bị từ chối, mật khẩu không bị echo ra stdout/stderr.
// Chạy riêng: PGDATABASE=ninja_test node test/t7a_create_admin.js
const path = require("path");
const { execFileSync } = require("child_process");
const u = require("./_util");

const CLI = path.join(__dirname, "../create_admin.js");

function runCli(args, env) {
  try {
    const out = execFileSync(process.execPath, [CLI].concat(args), {
      env: Object.assign({}, process.env, env || {}),
      encoding: "utf8",
      timeout: 30000,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status === undefined ? -1 : e.status, out: String(e.stdout || "") + String(e.stderr || "") };
  }
}

module.exports = {
  name: "t7a_create_admin",
  async run() {
    const username = "t7a_cli_" + Date.now();
    const password = "ClaveSegura123";
    const made = [];

    try {
      // ---------- tạo owner ----------
      let r = runCli([username, "owner"], { ADMIN_PASSWORD: password });
      u.check("CLI tạo owner -> exit 0", r.code === 0, "exit=" + r.code + " " + r.out.trim().slice(0, 120));
      u.check("CLI in ra tên + vai trò, KHÔNG in mật khẩu", r.out.indexOf(username) >= 0 && r.out.indexOf("owner") >= 0 && r.out.indexOf(password) < 0, r.out.trim().slice(0, 120));

      const row = (await u.pool.query("SELECT id, username, role, pass_hash FROM admin_users WHERE username = $1", [username])).rows[0];
      made.push(Number(row && row.id));
      u.check("DB có tài khoản quản trị với vai trò owner", !!row && row.role === "owner", row ? JSON.stringify({ id: Number(row.id), role: row.role }) : "không có");
      u.check("mật khẩu lưu dạng 'salt:hash' scrypt (không rõ)", !!row && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(row.pass_hash) && row.pass_hash.indexOf(password) < 0, row ? row.pass_hash.slice(0, 12) + "…" : "");

      // ---------- đăng nhập bằng mật khẩu vừa đặt ----------
      const c = new u.Client();
      r = await c.login(username, password);
      u.check("đăng nhập console bằng tài khoản CLI tạo -> 200", r.status === 200 && r.body.admin.role === "owner", "status=" + r.status);

      // ---------- trùng tên ----------
      r = runCli([username, "gm"], { ADMIN_PASSWORD: password });
      u.check("CLI trùng tên -> exit 1 + báo đã tồn tại", r.code === 1 && /đã tồn tại/.test(r.out), "exit=" + r.code + " " + r.out.trim().slice(0, 100));

      // ---------- mật khẩu quá ngắn ----------
      const shortName = username + "_s";
      r = runCli([shortName, "owner"], { ADMIN_PASSWORD: "ab" });
      u.check("CLI mật khẩu quá ngắn -> exit 1", r.code === 1 && /ít nhất 4/.test(r.out), "exit=" + r.code);
      const none = await u.pool.query("SELECT 1 FROM admin_users WHERE username = $1", [shortName]);
      u.check("CLI mật khẩu quá ngắn: không tạo tài khoản", none.rowCount === 0, "rowCount=" + none.rowCount);

      // ---------- vai trò không hợp lệ ----------
      r = runCli([username + "_r", "sieu-admin"], { ADMIN_PASSWORD: password });
      u.check("CLI vai trò lạ -> exit 1", r.code === 1, "exit=" + r.code + " " + r.out.trim().slice(0, 90));
    } finally {
      for (const id of made) if (id) await u.pool.query("DELETE FROM admin_users WHERE id = $1", [id]);
      // Dọn theo mẫu tên: `::text COLLATE "default"` vì trong SCHEMA CÔ LẬP (PGOPTIONS search_path=j…)
      // `citext` là shim domain trên collation ICU không tất định, mà Postgres không hỗ trợ LIKE trên
      // collation đó ("nondeterministic collations are not supported for LIKE"). Trên public thì hai dạng
      // như nhau — cùng cách các câu tìm kiếm khác trong work/admin đang dùng.
      await u.pool.query("DELETE FROM admin_users WHERE username::text COLLATE \"default\" LIKE $1", ["t7a_cli_%"]);
    }
  },
};

if (require.main === module) {
  (async () => {
    const svc = await u.startService();
    try { await module.exports.run(); } finally { await u.stopService(svc); await u.cleanup(); await u.pool.end(); }
    const s = u.summary();
    console.log("\n" + module.exports.name + ": " + s.pass + " PASS / " + s.fail + " FAIL");
    process.exit(s.fail ? 1 : 0);
  })();
}
