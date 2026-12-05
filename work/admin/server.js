// GM web console for Hokage Naruto — Node, HTTP only, binds 127.0.0.1:8890 (no TLS yet, so it must
// not be reachable from outside this machine). JSON API under /api/*, one static page in public/.
//
// Every mutating route runs in one Postgres transaction that also writes admin_audit_log and the
// ledger rows (see lib/audit.js); the DB is the same one the game backend uses (lib/db.js).
// #142: cùng luật với game — mọi mốc ngày/giờ của console là GIỜ VN (đặt TZ trước mọi require).
process.env.TZ = require("../server/vn_time").VN_TZ;
const fs = require("fs");
const http = require("http");
const path = require("path");
const auth = require("./lib/auth");
const { pool, cfg } = require("./lib/db");
const { readBody, json, httpError } = require("./lib/http");

const PORT = Number(process.env.ADMIN_PORT) || 8890;
const HOST = process.env.ADMIN_HOST || "127.0.0.1";
const PUBLIC = path.join(__dirname, "public");

const session = require("./api/session");
const overview = require("./api/overview");
const accounts = require("./api/accounts");
const adjust = require("./api/adjust");
const history = require("./api/history");
// T7b: hộp thư & vật phẩm, giftcode, thông báo, đóng/mở server, chu kỳ, nạp & các gói, quà Battle Pass,
// thiết lập GM (mỗi file là một trang; mọi thao tác ghi đều qua lib/audit.js).
const mail = require("./api/mail");
const giftcodes = require("./api/giftcodes");
const announcements = require("./api/announcements");
const servers = require("./api/servers");
const cycle = require("./api/cycle");
// T31 (#178): bảo trì TOÀN BỘ server (chữ chạy → ngắt socket → chặn Login), chỉ owner.
const maintenance = require("./api/maintenance");
const recharge = require("./api/recharge");
const battlepass = require("./api/battlepass");
const settings = require("./api/settings");
// T31 (#176): buff HÀNG LOẠT nhiều nhân vật + bảng thông số server chỉnh được không cần restart.
const bulk = require("./api/bulk");
const tunables = require("./api/tunables");
// J120: Đấu Trường Giới Hạn — danh sách tướng được phép theo kỳ + độ dài kỳ (server_state 0).
const limitedarena = require("./api/limitedarena");
// J135: nạp qua ẢNH chuyển khoản — cấu hình TK nhận tiền + cộng $ vào ví người chơi.
const rechargephoto = require("./api/rechargephoto");
// J154: cấu hình giao diện màn chính (ẩn icon) + quà nạp đầu.
const uiconfig = require("./api/uiconfig");
// J159: quà xếp hạng 8 chế độ + J290 BXH Nạp (bảng `server_state` name 'rankRewards').
const rankrewards = require("./api/rankrewards");
const ranked = require("./api/ranked");   // J462: Đấu Hạng (bảng quà + nhật ký khiếu nại)
const bprewards = require("./api/bprewards"); // T178: bảng quà Battle Pass
const lucky = require("./api/lucky"); // J445: vòng quay Vàng/KC/Vật phẩm (data/lucky_wheels.json)
const guildboss = require("./api/guildboss"); // T183a: bảng quà Boss Guild

// method, path pattern, handler, minimum role (null = no login needed)
const ROUTES = [
  ["POST", /^\/api\/login$/, session.login, null],
  ["POST", /^\/api\/logout$/, session.logout, null],
  ["GET", /^\/api\/me$/, session.me, "viewer"],
  ["GET", /^\/api\/bootstrap$/, overview.bootstrap, "viewer"],
  ["GET", /^\/api\/overview$/, overview.overview, "viewer"],
  ["GET", /^\/api\/accounts$/, accounts.search, "viewer"],
  ["GET", /^\/api\/accounts\/(\d+)$/, accounts.detail, "viewer"],
  ["POST", /^\/api\/accounts\/(\d+)\/ban$/, accounts.ban, "gm"],
  ["POST", /^\/api\/accounts\/(\d+)\/unban$/, accounts.unban, "gm"],
  ["POST", /^\/api\/accounts\/(\d+)\/password$/, accounts.resetPassword, "gm"],
  // T12m: xoá tài khoản. viewer KHÔNG thấy nút và KHÔNG gọi được; gm xoá mềm/khôi phục; owner thêm
  // xoá vĩnh viễn (và chỉ với tài khoản đã xoá mềm).
  ["POST", /^\/api\/accounts\/(\d+)\/delete$/, accounts.softDelete, "gm"],
  ["POST", /^\/api\/accounts\/(\d+)\/restore$/, accounts.restore, "gm"],
  ["POST", /^\/api\/accounts\/(\d+)\/purge$/, accounts.hardDelete, "owner"],
  // T153: bật/tắt cờ TESTER (vào được server đóng/bảo trì/ẩn) — vai trò gm, có ghi nhật ký GM.
  ["POST", /^\/api\/accounts\/(\d+)\/tester$/, accounts.tester, "gm"],
  ["GET", /^\/api\/characters$/, adjust.search, "viewer"],
  ["GET", /^\/api\/characters\/(\d+)$/, adjust.detail, "viewer"],
  ["POST", /^\/api\/characters\/(\d+)\/adjust$/, adjust.adjust, "gm"],
  ["POST", /^\/api\/characters\/(\d+)\/bag$/, adjust.grantBag, "gm"],
  // T31: buff hàng loạt (một form cho nhiều nhân vật). Giới hạn gm 200 / owner không giới hạn, chạy lô
  // 50 có tiến độ — luật nằm ở api/bulk.js.
  ["GET", /^\/api\/bulk\/limits$/, bulk.limits, "viewer"],
  ["POST", /^\/api\/bulk\/run$/, bulk.run, "gm"],
  // T31 (#176B): thông số server (giây hồi thể lực, lượt/ngày, CD, hệ số rơi…) — lưu Postgres, game nạp
  // lại khi NOTIFY nên không cần restart.
  ["GET", /^\/api\/tunables$/, tunables.overview, "viewer"],
  ["POST", /^\/api\/tunables$/, tunables.set, "gm"],
  ["POST", /^\/api\/tunables\/reset$/, tunables.reset, "gm"],
  ["GET", /^\/api\/catalog$/, adjust.catalog, "viewer"],
  ["GET", /^\/api\/pending$/, adjust.pending, "viewer"],
  ["GET", /^\/api\/ledger$/, history.ledger, "viewer"],
  ["GET", /^\/api\/audit$/, history.audit, "viewer"],
  ["GET", /^\/api\/errors$/, history.errors, "viewer"],
  ["GET", /^\/api\/facets$/, history.facets, "viewer"],
  // T7b
  ["GET", /^\/api\/mail$/, mail.list, "viewer"],
  ["GET", /^\/api\/mail\/catalog$/, mail.catalog, "viewer"],
  ["POST", /^\/api\/mail\/send$/, mail.send, "gm"],
  ["GET", /^\/api\/giftcodes$/, giftcodes.list, "viewer"],
  ["POST", /^\/api\/giftcodes$/, giftcodes.create, "gm"],
  // Mã tự nhập có dấu cách / chữ có dấu ⇒ nhận mọi đoạn (đã encodeURIComponent), handler tự giải mã.
  ["POST", /^\/api\/giftcodes\/([^/]+)\/disable$/, giftcodes.disable, "gm"],
  ["POST", /^\/api\/giftcodes\/([^/]+)\/enable$/, giftcodes.enable, "gm"],
  ["POST", /^\/api\/giftcodes\/([^/]+)\/update$/, giftcodes.update, "gm"],
  ["POST", /^\/api\/giftcodes\/([^/]+)\/delete$/, giftcodes.remove, "gm"],
  ["GET", /^\/api\/giftcodes\/([^/]+)\/uses$/, giftcodes.uses, "viewer"],
  ["GET", /^\/api\/announcements$/, announcements.list, "viewer"],
  ["POST", /^\/api\/announcements$/, announcements.create, "gm"],
  ["POST", /^\/api\/announcements\/(\d+)\/update$/, announcements.update, "gm"],
  ["POST", /^\/api\/announcements\/(\d+)\/disable$/, announcements.disable, "gm"],
  ["POST", /^\/api\/announcements\/(\d+)\/enable$/, announcements.enable, "gm"],
  ["POST", /^\/api\/announcements\/(\d+)\/delete$/, announcements.remove, "gm"],
  ["GET", /^\/api\/servers$/, servers.list, "viewer"],
  ["POST", /^\/api\/servers$/, servers.create, "gm"],
  ["POST", /^\/api\/servers\/(\d+)\/status$/, servers.setStatus, "gm"],
  // J71 #146: ẩn/hiện HÀNG LOẠT server (`hidden`), vai trò như nút đóng/mở server.
  ["POST", /^\/api\/servers\/hidden$/, servers.setHidden, "gm"],
  // J146: đổi tên server (gm) và "Reset như mới mở" (chỉ owner — xoá toàn bộ dữ liệu người chơi).
  ["POST", /^\/api\/servers\/(\d+)\/name$/, servers.rename, "gm"],
  ["POST", /^\/api\/servers\/(\d+)\/reset$/, servers.reset, "owner"],
  ["GET", /^\/api\/cycle$/, cycle.overview, "viewer"],
  ["POST", /^\/api\/cycle\/events$/, cycle.writeEvents, "gm"],
  // T31 (#177): tạo NHIỀU mốc một lần + nhân bản 1 sự kiện/cả chuỗi — vẫn đi qua writeEvents.
  ["POST", /^\/api\/cycle\/chain$/, cycle.chain, "gm"],
  ["POST", /^\/api\/cycle\/duplicate$/, cycle.duplicate, "gm"],
  // J120 (#182): cấu hình Đấu Trường Giới Hạn — game đọc lại trong 1 s, không cần restart.
  ["GET", /^\/api\/limitedarena$/, limitedarena.overview, "viewer"],
  ["POST", /^\/api\/limitedarena$/, limitedarena.save, "gm"],
  // T31 (#178): bảo trì toàn bộ — chỉ owner được bấm.
  ["GET", /^\/api\/maintenance$/, maintenance.overview, "viewer"],
  ["POST", /^\/api\/maintenance\/start$/, maintenance.start, "owner"],
  ["POST", /^\/api\/maintenance\/cancel$/, maintenance.cancel, "owner"],
  ["POST", /^\/api\/maintenance\/reopen$/, maintenance.reopen, "owner"],
  ["GET", /^\/api\/recharge$/, recharge.list, "viewer"],
  ["POST", /^\/api\/recharge\/grant$/, recharge.grant, "gm"],
  // J147: sửa tên + quà của gói/thẻ (bảng goods_override; server gửi client bằng gói GoodsOverride lúc
  // Login) + bật/tắt SỰ KIỆN NẠP bằng đúng field `off` của lịch sự kiện (đi qua cycle.writeEvents).
  ["GET", /^\/api\/recharge\/events$/, cycle.rechargeEvents, "viewer"],
  ["POST", /^\/api\/recharge\/events\/off$/, cycle.setEventOff, "gm"],
  ["POST", /^\/api\/recharge\/override$/, recharge.saveOverride, "gm"],
  ["POST", /^\/api\/recharge\/override\/reset$/, recharge.resetOverride, "gm"],
  // J135: nạp qua ảnh CK.
  ["GET", /^\/api\/rechargephoto$/, rechargephoto.list, "viewer"],
  ["POST", /^\/api\/rechargephoto$/, rechargephoto.upload, "gm"],
  ["GET", /^\/api\/rechargephoto\/cfg$/, rechargephoto.getConfig, "viewer"],
  ["GET", /^\/api\/rechargephoto\/who$/, rechargephoto.who, "viewer"],
  ["POST", /^\/api\/rechargephoto\/cfg$/, rechargephoto.saveConfig, "gm"],
  // J154: xem = viewer (đọc cấu hình), ghi = gm (bắt buộc lý do ≥ 3 ký tự, có nhật ký admin).
  ["GET", /^\/api\/uiconfig$/, uiconfig.overview, "viewer"],
  ["POST", /^\/api\/uiconfig$/, uiconfig.save, "gm"],
  ["POST", /^\/api\/uiconfig\/reset$/, uiconfig.reset, "gm"],
  ["GET", /^\/api\/uiconfig\/item$/, uiconfig.item, "viewer"],
  // J159: xem = viewer, ghi = gm (lý do ≥ 3 ký tự, có nhật ký admin), bảng mốc hạng kiểm chồng/hở.
  // J462: Đấu Hạng — xem = viewer, sửa quà = gm (lý do ≥ 3 ký tự, nhật ký admin), nhật ký người chơi = viewer
  ["GET", /^\/api\/ranked$/, ranked.overview, "viewer"],
  ["POST", /^\/api\/ranked\/rewards$/, ranked.save, "gm"],
  ["POST", /^\/api\/ranked\/rewards\/reset$/, ranked.reset, "gm"],
  ["GET", /^\/api\/ranked\/log$/, ranked.log, "viewer"],
  ["GET", /^\/api\/ranked\/item$/, ranked.item, "viewer"],
  ["GET", /^\/api\/rankrewards$/, rankrewards.overview, "viewer"],
  ["POST", /^\/api\/rankrewards$/, rankrewards.save, "gm"],
  ["POST", /^\/api\/rankrewards\/reset$/, rankrewards.reset, "gm"],
  ["GET", /^\/api\/rankrewards\/item$/, rankrewards.item, "viewer"],
  ["GET", /^\/api\/lucky$/, lucky.overview, "viewer"],
  ["POST", /^\/api\/lucky$/, lucky.save, "gm"],
  ["GET", /^\/api\/bprewards$/, bprewards.overview, "viewer"],
  ["POST", /^\/api\/bprewards$/, bprewards.save, "gm"],
  ["POST", /^\/api\/bprewards\/reset$/, bprewards.reset, "gm"],
  ["GET", /^\/api\/guildboss$/, guildboss.overview, "viewer"],
  ["POST", /^\/api\/guildboss$/, guildboss.save, "gm"],
  ["POST", /^\/api\/guildboss\/reset$/, guildboss.reset, "gm"],
  ["GET", /^\/api\/battlepass$/, battlepass.list, "viewer"],
  ["POST", /^\/api\/battlepass\/grant$/, battlepass.grant, "gm"],
  ["GET", /^\/api\/settings$/, settings.overview, "viewer"],
  ["POST", /^\/api\/settings\/password$/, settings.changeOwnPassword, "gm"],
  ["POST", /^\/api\/settings\/admins$/, settings.createAdmin, "owner"],
  ["POST", /^\/api\/settings\/admins\/(\d+)\/role$/, settings.setRole, "owner"],
  ["POST", /^\/api\/settings\/admins\/(\d+)\/password$/, settings.resetAdminPassword, "owner"],
];

// Only these files are served — no directory walk, so no path traversal to worry about.
const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/t7b.js": ["t7b.js", "text/javascript; charset=utf-8"],
  "/t12m.js": ["t12m.js", "text/javascript; charset=utf-8"],
  "/rechargephoto.js": ["rechargephoto.js", "text/javascript; charset=utf-8"],
  "/t31.js": ["t31.js", "text/javascript; charset=utf-8"],
  "/j120.js": ["j120.js", "text/javascript; charset=utf-8"],   // J120: Đấu Trường Giới Hạn
  "/uiconfig.js": ["uiconfig.js", "text/javascript; charset=utf-8"], // J154: giao diện & quà nạp đầu
  "/rankrewards.js": ["rankrewards.js", "text/javascript; charset=utf-8"],
  "/ranked.js": ["ranked.js", "text/javascript; charset=utf-8"], // J462: Đấu Hạng // J159: quà xếp hạng
  "/bprewards.js": ["bprewards.js", "text/javascript; charset=utf-8"], // T178: bảng quà Battle Pass
  "/lucky.js": ["lucky.js", "text/javascript; charset=utf-8"], // J445: vòng quay
  "/guildboss.js": ["guildboss.js", "text/javascript; charset=utf-8"], // T183a: bảng quà Boss Guild
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/favicon.svg": ["favicon.svg", "image/svg+xml"],
  // T161: tách nội dung/số tiền CK từ ảnh (hàm thuần, dùng cả Node lẫn trình duyệt).
  "/ck_parse.js": ["ck_parse.js", "text/javascript; charset=utf-8"],
  // T161: tesseract.js v5 để LOCAL — OCR ảnh CK chạy trong trình duyệt, không dùng CDN.
  "/vendor/tesseract/tesseract.min.js": ["vendor/tesseract/tesseract.min.js", "text/javascript; charset=utf-8"],
  "/vendor/tesseract/worker.min.js": ["vendor/tesseract/worker.min.js", "text/javascript; charset=utf-8"],
  "/vendor/tesseract/tesseract-core-lstm.wasm.js": ["vendor/tesseract/tesseract-core-lstm.wasm.js", "text/javascript; charset=utf-8"],
  "/vendor/tesseract/eng.traineddata.gz": ["vendor/tesseract/eng.traineddata.gz", "application/gzip"],
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function clientIp(req) {
  return String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
}

function serveStatic(res, entry) {
  const [file, type] = entry;
  fs.readFile(path.join(PUBLIC, file), (err, buf) => {
    if (err) { res.writeHead(500); return res.end("Không đọc được trang"); }
    res.writeHead(200, Object.assign({ "Content-Type": type, "Cache-Control": "no-store" }, SECURITY_HEADERS));
    res.end(buf);
  });
}

async function handleApi(req, res, url, route) {
  const [, pattern, fn, minRole] = route;
  const m = url.pathname.match(pattern);
  const token = auth.parseCookies(req.headers.cookie)[auth.COOKIE];
  const admin = await auth.sessionAdmin(token, clientIp(req));
  if (minRole && !admin) throw httpError(401, "Chưa đăng nhập hoặc phiên đã hết hạn");
  if (minRole && !auth.can(admin.role, minRole)) {
    throw httpError(403, "Vai trò " + admin.role + " không có quyền thực hiện thao tác này");
  }
  const ctx = {
    req, res, url, admin, token, role: admin ? admin.role : null,
    query: url.searchParams, params: m ? m.slice(1) : [],
    ip: clientIp(req), userAgent: String(req.headers["user-agent"] || ""),
    body: req.method === "POST" ? await readBody(req) : {},
  };
  const body = await fn(ctx);
  json(res, 200, Object.assign({ ok: true }, body));
}

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url, "http://" + HOST + ":" + PORT);
  const run = async () => {
    for (const route of ROUTES) {
      if (route[0] !== req.method || !route[1].test(url.pathname)) continue;
      return handleApi(req, res, url, route);
    }
    if (req.method === "GET" && STATIC[url.pathname]) return serveStatic(res, STATIC[url.pathname]);
    res.writeHead(404, Object.assign({ "Content-Type": "text/plain; charset=utf-8" }, SECURITY_HEADERS));
    res.end("Không tìm thấy");
  };
  run().catch((e) => {
    const status = e.status || 500;
    if (status >= 500) console.log("[admin] " + req.method + " " + url.pathname + " -> " + e.stack);
    else console.log("[admin] " + req.method + " " + url.pathname + " -> " + status + " " + e.message);
    try {
      json(res, status, { ok: false, error: status >= 500 ? "Lỗi máy chủ quản trị" : e.message });
    } catch (_) { /* response already sent */ }
  });
});

function shutdown(sig) {
  console.log("[admin] " + sig + ", đóng cổng " + PORT);
  httpServer.close(() => pool.end().then(() => process.exit(0)).catch(() => process.exit(0)));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Start only when Postgres answers: without the DB the console has nothing to show or guard.
pool.query("SELECT 1")
  .then(() => {
    console.log("[admin] Postgres " + cfg.PGHOST + ":" + cfg.PGPORT + "/" + cfg.PGDATABASE);
    httpServer.listen(PORT, HOST, () => console.log("[admin] GM console http://" + HOST + ":" + PORT));
  })
  .catch((e) => {
    console.error("[admin] không kết nối được Postgres: " + e.message);
    console.error("[admin] kiểm " + require("./lib/db").envPath + " rồi chạy: node work/server/db/migrate.js");
    process.exit(1);
  });

module.exports = { httpServer, PORT, HOST };
