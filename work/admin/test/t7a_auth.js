// T7a — đăng nhập quản trị: mật khẩu băm scrypt, cookie HttpOnly, phân vai viewer/gm/owner.
// Chạy riêng: ADMIN_PORT=8893 PGDATABASE=ninja_test node test/t7a_auth.js
const u = require("./_util");

module.exports = {
  name: "t7a_auth",
  async run() {
    const owner = await u.makeAdmin("t7a_owner", "owner");
    const viewer = await u.makeAdmin("t7a_viewer", "viewer");
    const gm = await u.makeAdmin("t7a_gm", "gm");

    const anon = new u.Client();
    let r = await anon.get("/api/me");
    u.check("chưa có cookie -> /api/me 401", r.status === 401, "status=" + r.status);

    r = await anon.login(owner.username, "sai-mat-khau");
    u.check("sai mật khẩu -> 401", r.status === 401 && /Sai tên đăng nhập/.test(r.body.error || ""), "status=" + r.status);

    r = await anon.post("/api/login", {});
    u.check("thiếu tên/mật khẩu -> 400", r.status === 400, "status=" + r.status);

    // ---- đăng nhập đúng + thuộc tính cookie ----
    const ownerClient = new u.Client();
    r = await ownerClient.login(owner.username, owner.password);
    u.check("đăng nhập đúng -> 200, vai trò owner", r.status === 200 && r.body.admin.role === "owner", JSON.stringify(r.body.admin));
    const cookie = (r.setCookie || []).find((c) => c.startsWith("ninja_admin_session=")) || "";
    u.check("cookie có HttpOnly", /HttpOnly/i.test(cookie), cookie.replace(/=[0-9a-f]{64}/, "=<token>").split(";").join(";"));
    u.check("cookie có SameSite=Strict và Path=/", /SameSite=Strict/i.test(cookie) && /Path=\//.test(cookie));
    u.check("cookie không chứa mật khẩu", cookie.indexOf(owner.password) < 0);
    u.check("DB chỉ lưu sha256 của token", cookie !== "" && (await u.pool.query("SELECT 1 FROM admin_sessions WHERE token_hash = $1", [cookie.split("=")[1]])).rowCount === 0, "không tìm thấy token thô trong admin_sessions");

    r = await ownerClient.get("/api/me");
    u.check("/api/me trả đúng admin và can_write", r.status === 200 && r.body.admin.username === owner.username && r.body.can_write === true, JSON.stringify(r.body));

    // ---- vai trò viewer: đọc được, ghi bị chặn ----
    const viewerClient = new u.Client();
    r = await viewerClient.login(viewer.username, viewer.password);
    u.check("viewer đăng nhập được", r.status === 200 && r.body.admin.role === "viewer");
    r = await viewerClient.get("/api/accounts?limit=1");
    u.check("viewer đọc /api/accounts -> 200", r.status === 200, "status=" + r.status);
    r = await viewerClient.get("/api/overview");
    u.check("viewer đọc /api/overview -> 200", r.status === 200 && !r.body.error);
    r = await viewerClient.post("/api/accounts/1/ban", { reason: "thu quyen", days: 1 });
    u.check("viewer gọi ban -> 403", r.status === 403, "status=" + r.status + " " + (r.body && r.body.error));
    r = await viewerClient.post("/api/characters/1/adjust", { gold: 10, reason: "thu quyen" });
    u.check("viewer cộng tiền -> 403", r.status === 403, "status=" + r.status);
    r = await viewerClient.get("/api/me");
    u.check("viewer can_write=false", r.body && r.body.can_write === false, JSON.stringify(r.body));

    // ---- gm: đọc + ghi ----
    const gmClient = new u.Client();
    r = await gmClient.login(gm.username, gm.password);
    u.check("gm can_write=true", r.status === 200 && r.body.admin.role === "gm");
    r = await gmClient.get("/api/me");
    u.check("gm được quyền ghi", r.body && r.body.can_write === true);

    // ---- token rác bị từ chối ----
    const forged = new u.Client();
    forged.cookie = "ninja_admin_session=" + "a".repeat(64);
    r = await forged.get("/api/me");
    u.check("cookie rác -> 401", r.status === 401, "status=" + r.status);

    // ---- đăng xuất ----
    r = await ownerClient.post("/api/logout");
    const cleared = (r.setCookie || []).find((c) => c.startsWith("ninja_admin_session=")) || "";
    u.check("đăng xuất xoá cookie (Max-Age=0)", r.status === 200 && /Max-Age=0/.test(cleared), cleared);
    r = await ownerClient.get("/api/me");
    u.check("sau khi đăng xuất -> 401", r.status === 401, "status=" + r.status);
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
