// T7a — kiểm lớp "trang tĩnh + bảo vệ API": mọi route trong server.js đều phải đòi đăng nhập (trừ
// login/logout), route ghi phải chặn vai trò viewer, file tĩnh phục vụ được, không lẫn chữ
// Trung/Anh, không gọi CDN bên ngoài, có header bảo mật.
// Danh sách route được ĐỌC TỪ server.js để route mới thêm sau này cũng bị kiểm (không phải danh sách tự chọn).
// Chạy riêng: ADMIN_PORT=8893 PGDATABASE=ninja_test node test/t7a_pages.js
const fs = require("fs");
const path = require("path");
const u = require("./_util");

const PUBLIC = path.join(__dirname, "../public");

// "\/api\/accounts\/(\d+)" -> "/api/accounts/1"
function concretise(pattern) {
  return pattern.replace(/\\\//g, "/").replace(/\(\?:[^)]*\)/g, "1").replace(/\(([^)]*)\)/g, "1").replace(/\$$/, "");
}

function routesFromServer() {
  const src = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
  const re = /\["(GET|POST)",\s*\/\^(.+?)\$\/,\s*[\w.]+,\s*(null|"viewer"|"gm"|"owner")\]/g;
  const out = [];
  let m;
  while ((m = re.exec(src))) out.push({ method: m[1], pattern: m[2], role: m[3] === "null" ? null : m[3].replace(/"/g, ""), path: concretise(m[2]) });
  return out;
}

module.exports = {
  name: "t7a_pages",
  async run() {
    const anon = new u.Client();

    // ---------- file tĩnh ----------
    let r = await fetch(u.BASE + "/");
    const html = await r.text();
    u.check("GET / -> 200 text/html", r.status === 200 && /text\/html/.test(r.headers.get("content-type") || ""), "status=" + r.status);
    u.check("trang có tên game + phụ đề GM", html.indexOf("Hỏa Chí Shinobi") >= 0 && html.indexOf("Trang quản lý GM - Hỗ trợ tài khoản") >= 0);
    u.check("có header CSP + chặn khung", /default-src 'self'/.test(r.headers.get("content-security-policy") || "") && r.headers.get("x-frame-options") === "DENY");

    for (const [file, type] of [["/style.css", "text/css"], ["/app.js", "javascript"], ["/favicon.svg", "image/svg+xml"]]) {
      const res = await fetch(u.BASE + file);
      u.check("phục vụ " + file, res.status === 200 && (res.headers.get("content-type") || "").indexOf(type) >= 0, "status=" + res.status + " " + res.headers.get("content-type"));
    }
    for (const bad of ["/khong-co-trang-nay", "/../server.js", "/library/db.js", "/api/"]) {
      const res = await fetch(u.BASE + bad);
      u.check("404 cho " + bad, res.status === 404, "status=" + res.status);
    }

    // ---------- không lẫn tiếng Trung / tiếng Anh, không phụ thuộc CDN ----------
    const files = fs.readdirSync(PUBLIC);
    let cjk = [];
    let cdn = [];
    for (const f of files) {
      const text = fs.readFileSync(path.join(PUBLIC, f), "utf8");
      if (/[\u3000-\u9fff\uff00-\uffef]/.test(text)) cjk.push(f);
      const urls = text.match(/https?:\/\/[^\s"'<>]+/g) || [];
      for (const url of urls) if (url.indexOf("www.w3.org") < 0) cdn.push(f + ": " + url);
    }
    u.check("giao diện không có chữ Trung/Nhật", cjk.length === 0, cjk.join(", "));
    u.check("không gọi CDN/tài nguyên ngoài (chạy offline được)", cdn.length === 0, cdn.join(", "));
    const appJs = fs.readFileSync(path.join(PUBLIC, "app.js"), "utf8");
    const uiText = appJs + html;
    u.check("nhãn giao diện là tiếng Việt có dấu", ["Tổng quan", "Tài khoản", "Tiền & Thể lực", "Lịch sử", "Đăng xuất", "Đồng ý"].every((s) => uiText.indexOf(s) >= 0));
    u.check("không lộ mật khẩu/DSN trong file tĩnh", !/PGPASSWORD|postgres:\/\//.test(uiText) && !/ninja_game|db\.env/.test(uiText));

    // ---------- mọi route đều có kiểm đăng nhập ----------
    const routes = routesFromServer();
    u.check("đọc được danh sách route từ server.js", routes.length >= 15, "n=" + routes.length);
    const publicRoutes = routes.filter((x) => x.role === null).map((x) => x.method + " " + x.path);
    u.check("chỉ login/logout không cần đăng nhập", publicRoutes.length === 2 && publicRoutes.every((p) => /login|logout/.test(p)), publicRoutes.join(" | "));

    const guardFails = [];
    for (const route of routes) {
      if (!route.role) continue;
      const res = route.method === "GET" ? await anon.get(route.path) : await anon.post(route.path, {});
      if (res.status !== 401) guardFails.push(route.method + " " + route.path + " -> " + res.status);
    }
    u.check("mọi route cần đăng nhập đều trả 401 khi không có cookie", guardFails.length === 0, "n=" + routes.filter((x) => x.role).length + (guardFails.length ? " lỗi: " + guardFails.join(", ") : ""));

    // ---------- vai trò viewer không được ghi ở BẤT KỲ route ghi nào ----------
    const viewer = await u.makeAdmin("t7a_pgviewer", "viewer");
    const viewerClient = new u.Client();
    await viewerClient.login(viewer.username, viewer.password);
    const writeRoutes = routes.filter((x) => x.method === "POST" && x.role !== null);
    const viewerFails = [];
    for (const route of writeRoutes) {
      const res = await viewerClient.post(route.path, { reason: "thử quyền", days: 1, gold: 1, password: "abcd" });
      if (res.status !== 403) viewerFails.push(route.path + " -> " + res.status);
    }
    u.check("viewer bị chặn 403 ở mọi route ghi", viewerFails.length === 0, "n=" + writeRoutes.length + (viewerFails.length ? " lỗi: " + viewerFails.join(", ") : ""));

    // ---------- /api/me trả đúng sau đăng nhập ----------
    r = await viewerClient.get("/api/me");
    u.check("/api/me sau đăng nhập -> 200, can_write=false", r.status === 200 && r.body.can_write === false, JSON.stringify(r.body));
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
