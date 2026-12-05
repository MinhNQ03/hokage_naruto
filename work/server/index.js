// Game server for Hokage Naruto (client gốc: Ninja Rebirth / Shinobi Saga) browser testing.
// HTTP /auth for signin/signup; WebSocket /rpc-style JSON protocol {func_name, params} -> {func_name, data}.
// Since T5a accounts are real (Postgres accounts table) and each connection plays its own character
// (account × server), loaded/created from Postgres on Login. In-session state changes are still kept
// in RAM (see state.js); persisting after every command + the ledger is T5b.
// #142 — DÒNG ĐẦU TIÊN: pin đồng hồ tiến trình về giờ VN TRƯỚC mọi require (xem vn_time.js). VPS chạy
// UTC nên mọi getHours/setHours của server (khung thể lực, reset 05:00, thư hạng 21:00, tháp, bang
// chiến, "hôm nay") từng lệch 7 tiếng so với client (client tính theo `offset` 25200 server trả).
process.env.TZ = require("./vn_time").VN_TZ;
const crypto = require("crypto");
const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.MOCK_PORT) || 8899;
// Bind address of the game port. Default loopback: local dev, regress and the user's 8899 stay
// private. On the VPS the systemd unit sets MOCK_HOST=0.0.0.0 (only that port + SSH pass ufw).
const HOST = process.env.MOCK_HOST || "127.0.0.1";
const NOW = () => Math.floor(Date.now() / 1000);

const S = require("./state");
const db = require("./db/config");
const TOWER_RANK = require("./tower_rank");
const accounts = require("./db/accounts");
const characters = require("./db/characters");
const persist = require("./db/persist");
const dbReset = require("./db/reset");
// T7b: hòm thư đọc từ bảng `mail` (admin gửi), giftcode đọc từ `gift_codes`, marquee/thông báo đọc
// từ `announcements` — nạp vào state lúc Login, làm mới khi web admin NOTIFY.
const mailStore = require("./mail_store");
const GOODS = require("./goods_override"); // J147: ghi đè tên/quà gói + thẻ (bảng goods_override)
// J159: quà xếp hạng (server_state 'rankRewards') + các trường của 8 chế độ.
const RANKR = require("./rank_rewards");
const BPR = require("./bp_rewards"); // T178
const GBR = require("./gb_rewards"); // T183a
// J135: kho dự trữ điểm kỹ năng (cùng luật với thể lực) — cộng vào pts().left lúc Login.
const SKILL = require("./skill_points");
// T11d: kho bang hội là state CHUNG của server (server_store) + lưu Postgres (guild_store.js).
const GUILD = require("./guild_store");
const ARENA = require("./arena_ladder");
// #117: biên bản replay trận Đấu trường (client chạy trận + ghi) — state CHUNG của server, lưu Postgres.
const REPLAY = require("./arena_replay");
// T12d: kênh chat (Thế giới/Bang/Riêng/Liên SV) cũng là state của server + lưu Postgres (chat_store.js).
const CHAT = require("./chat_store");
const giftStore = require("./giftcode_store");
const announceStore = require("./announce_store");
// T7a: thay đổi do web admin ghi (pg_notify 'ninja_admin') — áp vào state RAM, đẩy PlayerAttr,
// ngắt socket khi tài khoản bị khoá. Xem admin_notify.js.
const adminNotify = require("./admin_notify");
// T31 #176: bảng thông số server (giây hồi thể lực, lượt/ngày, CD, hệ số rơi…) — đổi ở console, không restart.
const TUNE = require("./tunables");
// Fight sessions belong to the battle scene the client is showing; a closed socket means that
// scene is gone, so its sign can never be settled and must not linger.
const FIGHT_SESSION = require("./fight_session");
// T3q3: MỘT bảng cho mọi cờ trạng thái sống giữa hai lệnh (phiên trận, phòng raid, mỏ, CD đấu trường).
// clearFor() chạy ở MỌI đường thoát (đóng socket, đăng nhập lại) và sweep() bắt hạn tự huỷ, nên một cờ
// không thể tồn tại mãi để chặn việc vào chế độ khác — xem live_state.js.
const LIVE = require("./live_state");
const LOG_CMDS = process.env.MOCK_LOG_CMDS !== "0";
// T54: dấu giờ lệnh sau Login ([trace]) để tìm chỗ app chậm. TRACE_LOGIN_MS=0 tắt hẳn; mặc định 60s đầu.
const TRACE_MS = (process.env.TRACE_LOGIN_MS === undefined || process.env.TRACE_LOGIN_MS === "" || isNaN(Number(process.env.TRACE_LOGIN_MS)))
  ? 60000 : Number(process.env.TRACE_LOGIN_MS);
// Lệnh được ghi [trace] kèm số gói push kể cả sau 60s đầu (bí kíp, đổi thưởng sự kiện).
// T45b: lệnh trận PK do server mô phỏng — luôn có [trace] kèm sim=<ms chờ mô phỏng> bytes=<cỡ gói trả lời> để đo trên VPS.
const BG = require("./battle/bg_settle");
const SIM_CMDS = new Set(["ArenaFight", "DarkArenaFight", "CrossArenaFight", "CrossDarkArenaFight"]);
const TRACE_CMDS = new Set(["UpgradeSecret", "WearSecret", "SwapSecrets", "ExchangeItem", "ActiveExchange", ...SIM_CMDS]);
// T5c: per-command timing + RAM for the load test (GET /__metrics, test builds only).
const METRICS = require("./metrics");
// J465 (1/12: ninja-game sập "heap out of memory" 5 lần/tối — trần heap 384 MB do systemd MemoryHigh=768M ⇒ Node tự lấy ½):
// ghi heap mỗi 5 phút + lệnh nào làm heap vọt >15 MB, để tìm ra thủ phạm thay vì đoán.
const V8MEM = require("v8");
const heapMb = () => V8MEM.getHeapStatistics().used_heap_size / 1048576;
console.log("[mem] trần heap " + Math.round(V8MEM.getHeapStatistics().heap_size_limit / 1048576) + " MB");
setInterval(() => { const m = process.memoryUsage(); console.log("[mem] heap " + Math.round(m.heapUsed / 1048576) + " MB, rss " + Math.round(m.rss / 1048576) + " MB, ext " + Math.round(m.external / 1048576) + " MB"); }, 300e3).unref();
// T3q4: MỘT chỗ cho mọi hiệu ứng phụ (nhiệm vụ ngày, Hoạt động, thư thưởng hạng, chấm đỏ, điểm danh).
// index.js gọi advance() đúng một lần cho mỗi lệnh thành công — xem side_effects.js (bảng TABLE).
const SIDE = require("./side_effects");
// J100: Liên server 1v1/7v7 — bảng hạng CHUNG mọi server (server/cross_arena.js) + thư hạng 20:00.
const CROSS = require("./cross_arena");
const { E } = require("./errors");
// T14: phát cập nhật nóng (Manifest + tệp đã đổi) từ HOTFIX_DIR — xem hotfix_store.js.
const HOTFIX = require("./hotfix_store");

// J146b: tiến trình game KHÔNG được chết vì một promise lỗi. Đường đổi tên/ngắt/reset server có thể để lại
// một lần ghi cuối của phiên vừa bị ngắt (nhân vật đã bị xoá ⇒ khoá ngoại) hoặc một socket đã đóng; trước
// đây lỗi đó làm cả mock thoát và MỌI test/người chơi sau đó mất kết nối. Ghi log rồi tiếp tục phục vụ.
process.on("unhandledRejection", (e) => {
  console.log("[fatal-guard] promise lỗi (vẫn chạy): " + (e && e.stack ? e.stack : String(e)));
});
// 18/11: stdout/stderr bị đóng (mock mồ côi của test, journald khởi động lại) ⇒ console.log ném EPIPE ⇒
// bộ bắt lỗi dưới lại console.log ⇒ vòng lặp 100% CPU vô hạn (2 mock t294/t295 quay 2 giờ). Đường log
// chết thì TẮT log, vẫn phục vụ người chơi.
let logDead = false;
const muteLog = () => { if (logDead) return; logDead = true; console.log = console.error = console.warn = console.info = () => {}; };
for (const s of [process.stdout, process.stderr]) s.on("error", (e) => { if (e && e.code === "EPIPE") muteLog(); });
process.on("uncaughtException", (e) => {
  if (e && e.code === "EPIPE") { muteLog(); return; }
  console.log("[fatal-guard] lỗi không bắt (vẫn chạy): " + (e && e.stack ? e.stack : String(e)));
});

// Shared currency view for handler modules (ShopPriceType ids from the client config).
global.__currency = S.currency;
// __player must point at the character of the command currently running; set per connection below.
global.__player = S.attr;
global.__server_id = 0; // per-connection server id, used by per-server stores (chat/guild/raid)

// Handler table (core commands, then handlers_ext.js, then handlers/*.js in file order) lives in
// rpc_handlers.js so the audits load exactly the same commands the server serves.
const handlers = require("./rpc_handlers").loadHandlers();

// Sessions issued by /auth (signin/signup/guest): sessionKey -> { accountId, username }.
const sessions = new Map();
const SEC = require("./security"); // J379: chặn lạm dụng (tần suất, sai mật khẩu, hạn phiên, cỡ gói)
function newSession(accountId, username) {
  const key = crypto.randomBytes(24).toString("hex");
  sessions.set(key, { accountId, username, t: Date.now() });
  return key;
}
// J379: phiên /auth hết hạn sau SEC.LIMITS.sessionTtlMs (trước sống mãi trong RAM, lộ key = vào được mãi).
const sessionSweep = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of sessions) if (now - (v.t || 0) > SEC.LIMITS.sessionTtlMs) sessions.delete(k);
}, 3600 * 1000);
if (sessionSweep.unref) sessionSweep.unref();

// servers.status ('open'|'maintenance'|'closed') -> the numeric code the client list renders:
// 5 = closed ("Server này đã đóng"), 7 = maintenance ("Server đang bảo trì"), else a normal badge.
function clientStatus(s) { return s === "maintenance" ? 7 : s === "closed" ? 5 : 1; }

function fail(api, msg) { console.log("[HTTP] " + api + " error: " + msg); }

// Địa chỉ WebSocket gửi cho client: PUBLIC_HOST (vd "1.2.3.4:8899" hoặc tên miền) nếu đặt, không thì đúng
// Host client vừa dùng để gọi /auth. Trước đây cứng 127.0.0.1 ⇒ app trên điện thoại nối vào chính nó
// ("Không thể kết nối"); web chạy cùng máy và tunnel_gateway (viết lại) nên không lộ.
function publicHost(req) {
  const h = String(process.env.PUBLIC_HOST || (req && req.headers.host) || "").trim();
  const m = /^\[?([A-Za-z0-9.:-]+?)\]?(?::(\d+))?$/.exec(h);
  if (!m || !m[1]) return { host: "127.0.0.1", port: PORT };
  return { host: m[1], port: Number(m[2]) || PORT };
}

// T153: danh sách server chỉ biết NGƯỜI GỌI là ai nếu có sessionKey do /auth cấp. Client hiện gọi
// get_server_list với body RỖNG (Netty.js:281-284, ServerListView.js:67) nên params[0] thường không có;
// thiếu/không hợp lệ ⇒ coi như không biết tài khoản, giữ nguyên hành vi cũ. Không chế giao thức mới.
async function testerOf(params) {
  const key = String((params && params[0]) || "");
  if (!key) return null;
  const session = sessions.get(key);
  if (!session) return null;
  const { rows } = await db.pool.query("SELECT is_tester FROM accounts WHERE id = $1", [session.accountId]);
  return rows[0] && rows[0].is_tester ? session : null;
}

// Tên hiện cho tester: server đóng/bảo trì/ẩn vẫn status 1 (mở) nhưng tên mang hậu tố để họ biết mình
// đang kiểm cái gì. Ẩn mạnh hơn đóng/bảo trì nên ưu tiên hậu tố của hidden.
function testerSuffix(r) {
  if (r.hidden) return " [Ẩn]";
  if (r.status === "closed") return " [Đóng]";
  if (r.status === "maintenance") return " [Bảo trì]";
  return "";
}

async function serverList(req, params) {
  const tester = await testerOf(params).catch(() => null);
  if (tester) {
    // T153: tester thấy MỌI server (kể cả hidden) và luôn status 1 để client cho bấm vào.
    const { rows } = await db.pool.query(
      "SELECT id, name, status, hidden, open_at FROM servers ORDER BY id");
    const pub = publicHost(req);
    return {
      servers: rows.map((r) => ({
        id: r.id, name: r.name + testerSuffix(r), status: 1,
        host: pub.host, port: pub.port, serverip: pub.host + ":" + pub.port,
        newer: 1, hot: 1, remark: "local",
      })),
    };
  }
  // J71 #146: server `hidden` KHÔNG tồn tại với người chơi — không trả về cho BẤT KỲ ai, kể cả người
  // đã có nhân vật ở đó (client chỉ còn danh sách này để chọn, xem ServerListView.js).
  const { rows } = await db.pool.query(
    "SELECT id, name, status, open_at FROM servers WHERE hidden = false ORDER BY id");
  const pub = publicHost(req);
  return {
    servers: rows.map((r) => ({
      id: r.id, name: r.name, status: clientStatus(r.status),
      host: pub.host, port: pub.port, serverip: pub.host + ":" + pub.port,
      newer: 1, hot: 1, remark: "local",
    })),
  };
}

// Thông báo ở màn đăng nhập (T7b): web admin ghi bảng `announcements` kind='notice'. Client đọc
// data.common[].{title,create_time,content} khi data.length > 0, nên trả mảng rỗng khi không có.
async function notificationsResponse() {
  if (!announceStore.ready()) await announceStore.reload().catch(() => 0);
  const { rows } = await db.pool.query("SELECT id, name FROM servers");
  const names = {};
  for (const r of rows) names[r.id] = r.name;
  const common = announceStore.notifications(0, Date.now(), names);
  return common.length ? { common, special: [] } : [];
}

// J379: sai mật khẩu quá SEC.LIMITS.failPerUser lần / 15 phút ⇒ khoá tạm tài khoản đó (chống dò mật khẩu).
const LOCKED = { err_code: 429, err_msg: "Sai mật khẩu quá nhiều lần, vui lòng thử lại sau 15 phút" };
async function authSignin(params) {
  const uname = String(params[0] || "").toLowerCase();
  if (SEC.over("fail:" + uname, SEC.LIMITS.failPerUser)) return LOCKED;
  const r = await accounts.signin(String(params[0] || ""), String(params[1] || ""));
  if (r.error) { SEC.hit("fail:" + uname, SEC.LIMITS.failPerUser, SEC.LIMITS.failWindowMs); return { err_code: r.error.code, err_msg: r.error.msg }; }
  SEC.clear("fail:" + uname);
  return [r.id, newSession(r.id, String(params[0]))];
}

async function authSignup(params) {
  const r = await accounts.signup(String(params[0] || ""), String(params[1] || ""));
  if (r.error) return { err_code: r.error.code, err_msg: r.error.msg };
  return [r.id, newSession(r.id, String(params[0]))];
}

async function authGuest(params) {
  const gid = String(params[0] || "");
  const gpwd = String(params[1] || "");
  if (gid) {
    if (SEC.over("fail:" + gid.toLowerCase(), SEC.LIMITS.failPerUser)) return LOCKED;
    const r = await accounts.signin(gid, gpwd);
    if (!r.error) return [gid, gpwd, r.id, newSession(r.id, gid)];
    SEC.hit("fail:" + gid.toLowerCase(), SEC.LIMITS.failPerUser, SEC.LIMITS.failWindowMs);
  }
  const name = "guest_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
  const pwd = crypto.randomBytes(8).toString("hex");
  const r = await accounts.signup(name, pwd);
  if (r.error) return { err_code: r.error.code, err_msg: r.error.msg };
  return [name, pwd, r.id, newSession(r.id, name)];
}

async function authChangePassword(params) {
  const uname = String(params[0] || "").toLowerCase();
  if (SEC.over("fail:" + uname, SEC.LIMITS.failPerUser)) return LOCKED;
  const r = await accounts.changePassword(String(params[0] || ""), String(params[1] || ""), String(params[2] || ""));
  if (r.error) {
    // J393: sai mật khẩu cũ cũng tính vào khoá 10 lần/15 phút (trước chỉ kiểm, không đếm ⇒ dò mật khẩu qua đây được)
    if (r.error.code === 3) SEC.hit("fail:" + uname, SEC.LIMITS.failPerUser, SEC.LIMITS.failWindowMs);
    return { err_code: r.error.code, err_msg: r.error.msg };
  }
  SEC.clear("fail:" + uname);
  // J393: đổi mật khẩu ⇒ huỷ mọi phiên /auth cũ của tài khoản (máy lạ đã đăng nhập không dùng lại phiên được).
  // Máy đang chơi không bị ảnh hưởng: client lưu mật khẩu mới, lần nối lại tự signin lấy phiên mới.
  for (const [k, v] of sessions) if (Number(v.accountId) === Number(r.id)) sessions.delete(k);
  // J393: [1] chứ không phải 1 — Netty.sendHttpRequest từ chối phản hồi không phải object/mảng ('invalid-response');
  // client kiểm `result == 1` ⇒ [1] == 1 vẫn đúng.
  return [1];
}

async function authChangeUsername(params) {
  const r = await accounts.changeUsername(String(params[0] || ""), String(params[1] || ""), String(params[2] || ""));
  if (r.error) return { err_code: r.error.code, err_msg: r.error.msg };
  return [1]; // J393: xem authChangePassword
}

function logError(cmd, params, e, characterId) {
  try {
    db.pool.query(
      "INSERT INTO error_log (cmd, params, message, stack, character_id) VALUES ($1, $2, $3, $4, $5)",
      [cmd, persist.paramsJson(params, 2000), String(e.message || e).slice(0, 1000), String(e.stack || "").slice(0, 4000), characterId || null]
    ).catch(() => {});
  } catch (_) { /* never let error logging break the request */ }
}

// ---------- T3q1: chế độ LÀM HỎNG DẠNG REPLY (chỉ để quét client, không dùng khi chơi) ----------
// Bật bằng MOCK_SHAPE_FUZZ=1 lúc khởi động hoặc GET /__shapefuzz?on=1|0 trong build test. Mỗi reply
// (và push) bị bỏ đúng MỘT field hoặc đặt một field thành null, xoay vòng theo tên lệnh — đúng lớp lỗi
// "client văng vì reply thiếu field/null". Nhờ vậy tools/sweep_shapes.js mở mọi màn với reply hỏng mà
// vẫn soi được listener nào chết. Ghi log mọi lần sửa để còn đối chiếu bằng chứng.
const SHAPE_FUZZ = { on: process.env.MOCK_SHAPE_FUZZ === "1", n: 0 };
function fuzzShape(out, name) {
  if (!SHAPE_FUZZ.on) return out;
  if (!out || typeof out !== "object") return out;
  const data = out.data;
  if (!data || typeof data !== "object") return out;
  const keys = Object.keys(data).filter((k) => k !== "func_name");
  if (!keys.length) return out;
  SHAPE_FUZZ.n += 1;
  const key = keys[SHAPE_FUZZ.n % keys.length];
  const how = SHAPE_FUZZ.n % 3 === 0 ? "null" : "drop";
  if (how === "drop") delete data[key];
  else data[key] = null;
  console.log("[fuzz] " + name + " " + how + " data." + key);
  return out;
}

const httpServer = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  const u = new URL(req.url, "http://localhost");
  if (req.method === "POST" && u.pathname === "/auth") {
    let body = "", tooBig = false;
    req.on("data", (c) => {
      if (tooBig) return;
      body += c;
      if (body.length > SEC.LIMITS.authMaxBody) { tooBig = true; res.statusCode = 413; res.end("{}"); req.destroy(); }
    });
    req.on("end", () => {
      if (tooBig) return;
      const api = u.searchParams.get("api");
      // J379: giới hạn tần suất theo IP (sau Caddy: X-Forwarded-For). Tạo tài khoản (đăng ký / khách mới) chặt hơn.
      const ip = SEC.clientIp(req);
      if (!SEC.isLoopback(ip)) {
        const isCreate = api === "signup" || (api === "check_guest_user" && !(() => { try { return (JSON.parse(body || "[]") || [])[0]; } catch (e) { return ""; } })());
        if (!SEC.hit("auth:" + ip, SEC.LIMITS.authIpPerMin, 60 * 1000) ||
            (isCreate && !SEC.hit("signup:" + ip, SEC.LIMITS.signupIpPerHour, 3600 * 1000))) {
          console.log("[sec] chặn /auth api=" + api + " ip=" + ip);
          res.setHeader("Content-Type", "application/json");
          return res.end(JSON.stringify({ err_code: 429, err_msg: "Thao tác quá nhanh, vui lòng thử lại sau ít phút" }));
        }
      }
      res.setHeader("Content-Type", "application/json");
      console.log("[HTTP] api=" + api);
      let params = [];
      try { params = JSON.parse(body || "[]"); } catch (e) { params = []; }
      (async () => {
        try {
          switch (api) {
            case "signin": return res.end(JSON.stringify(await authSignin(params)));
            case "signup": return res.end(JSON.stringify(await authSignup(params)));
            case "check_guest_user": return res.end(JSON.stringify(await authGuest(params)));
            case "get_server_list": return res.end(JSON.stringify(await serverList(req, params)));
            case "get_notifications": return res.end(JSON.stringify(await notificationsResponse()));
            case "change_password": return res.end(JSON.stringify(await authChangePassword(params)));
            case "change_username": return res.end(JSON.stringify(await authChangeUsername(params)));
            default: return res.end(JSON.stringify({ err_code: 1, err_msg: "Không hỗ trợ chức năng này" }));
          }
        } catch (e) {
          fail(api, e.message);
          return res.end(JSON.stringify({ err_code: 1, err_msg: "Máy chủ đang gặp sự cố, vui lòng thử lại" }));
        }
      })();
    });
    return;
  }
  if (req.method === "GET" && u.pathname === "/static/clientConfigData.json") {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ hotfix: [] }));
  }
  // T14 (J49): cập nhật nóng của bản native — phát tệp THẬT từ thư mục dữ liệu ngoài git
  // (HOTFIX_DIR, đổi symlink `current` khi phát hành). Version phát đi lấy từ manifest đã phát hành,
  // không phải hằng số; chưa phát hành ⇒ 404 và client vào game bằng code trong gói.
  if (req.method === "GET" || req.method === "HEAD") {
    if (HOTFIX.serve(req, res, u.pathname)) return;
  }
  // T3q1: bật/tắt chế độ làm hỏng dạng reply cho tools/sweep_shapes.js (chỉ build test, chỉ loopback).
  if (req.method === "GET" && u.pathname === "/__shapefuzz") {
    if (process.env.MOCK_TEST !== "1") { res.statusCode = 404; return res.end("not found"); }
    const addr = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (addr !== "127.0.0.1" && addr !== "::1") { res.statusCode = 403; return res.end("forbidden"); }
    SHAPE_FUZZ.on = u.searchParams.get("on") === "1";
    SHAPE_FUZZ.n = 0;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ on: SHAPE_FUZZ.on }));
  }
  // Test-only clock hook: chạy vòng "đến hạn" (reset bộ đếm ngày + phát thư thưởng hạng Đấu trường) ở
  // một mốc thời gian cho trước, để test kiểm mốc 21:00 / 05:00 mà không phải chờ. Bật cùng điều kiện
  // với /__shutdown (MOCK_TEST=1) và chỉ nhận từ loopback.
  if (req.method === "GET" && u.pathname === "/__tick") {
    if (process.env.MOCK_TEST !== "1") { res.statusCode = 404; return res.end("not found"); }
    const addr = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (addr !== "127.0.0.1" && addr !== "::1") { res.statusCode = 403; return res.end("forbidden"); }
    const when = Number(u.searchParams.get("now")) || Math.floor(Date.now() / 1000);
    // Thêm Huyết Nguyệt Thảo Phạt (T279a): chốt BXH tuần + mốc autostart/phòng rảnh ở mốc giờ cho trước.
    Promise.all([SIDE.dueAll(when), CROSS.dueAll(when), require("./coboss").dueAll(when)]).then(([side, cross, cb]) => {
      const sent = (side || []).concat(cross || []).concat(cb || []);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ now: when, mail: sent }));
    }).catch((e) => {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: e.message }));
    });
    return;
  }
  // Test-only (MOCK_TEST=1, loopback): đặt hạng Lôi Đài CHUNG của một nhân vật (hạng đích phải trống) — thay cho
  // việc sửa `misc.darkArena.rank` trong DB (từ T63 nguồn hạng là bảng chung, bản sao trong state bị ghi đè).
  if (req.method === "GET" && u.pathname === "/__dark_rank") {
    if (process.env.MOCK_TEST !== "1") { res.statusCode = 404; return res.end("not found"); }
    const addr = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (addr !== "127.0.0.1" && addr !== "::1") { res.statusCode = 403; return res.end("forbidden"); }
    const L = require("./arena_ladder").dark;
    const sid = Number(u.searchParams.get("sid")) || 1;
    const r = L.setRank(Number(u.searchParams.get("pid")), Number(u.searchParams.get("rank")), sid);
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ rank: r }));
  }
  // Local-only shutdown hook so regress.sh can restart the mock without walking /proc (readlink is
  // blocked in the sandbox). Only enabled in test builds (MOCK_TEST=1) and only for the loopback.
  if (req.method === "GET" && u.pathname === "/__shutdown") {
    if (process.env.MOCK_TEST !== "1") { res.statusCode = 404; return res.end("not found"); }
    const addr = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (addr === "127.0.0.1" || addr === "::1") {
      res.end("ok");
      // Every reply already sent is durable before the process goes away (regress restarts the mock):
      // the same stop path as SIGTERM (persist.flush, not one idle()).
      shutdown("HTTP /__shutdown");
    } else {
      res.statusCode = 403;
      res.end("forbidden");
    }
    return;
  }
  // T5c load test: what the mock costs and where its time goes. Same rules as /__shutdown: test
  // builds only, loopback only. RAM, persist queue latency and per-command capture/handler time.
  if (req.method === "GET" && u.pathname === "/__metrics") {
    if (process.env.MOCK_TEST !== "1") { res.statusCode = 404; return res.end("not found"); }
    const addr = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (addr !== "127.0.0.1" && addr !== "::1") { res.statusCode = 403; return res.end("forbidden"); }
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({
      ts: Date.now(), pid: process.pid, uptime_s: Math.round(process.uptime()),
      online: S.onlineCount(), ws_open: wss.clients.size,
      mem: METRICS.memory(), persist: persist.metrics(), cmds: METRICS.commands(),
      // Kết nối Postgres đang dùng/đang chờ: chứng minh "không rò kết nối" (bằng 0 khi rảnh).
      pg: { total: db.pool.totalCount, idle: db.pool.idleCount, waiting: db.pool.waitingCount },
      invariants: METRICS.invariants(),
    }));
  }
  res.statusCode = 404;
  res.end("not found");
});

// T45b: trận PK do server tính trả biên bản ~0,8–1,3 MB/ván 5v5 (Lôi Đài 3 ván, 7v7 tới 7 ván ⇒ 2–6 MB) — JSON lặp nên nén ~30×
// (1,0 MB → 34 KB, ~2 ms CPU). NHƯNG chưa chứng minh client native (cocos libwebsockets iOS/Android) bắt tay đúng với
// permessage-deflate ⇒ MẶC ĐỊNH TẮT (như trước T45); bật bằng env WS_DEFLATE=1 sau khi log `[ws] mở … ext=` cho thấy
// client thật có xin nén. Khi bật: chỉ nén khi CLIENT xin, ngưỡng 8 KB.
const wss = new WebSocketServer({
  server: httpServer,
  maxPayload: SEC.LIMITS.wsMaxPayload, // J379: gói lớn hơn ⇒ ws tự đóng socket (trước 100 MB/gói)
  perMessageDeflate: process.env.WS_DEFLATE === "1" ? {
    threshold: 8192, concurrencyLimit: 2, serverNoContextTakeover: true, clientNoContextTakeover: true,
    zlibDeflateOptions: { level: 3 },
  } : false,
});
// Kết thúc phiên của một nhân vật khi socket CUỐI rời đi (hoặc job nền cuối cùng của nó xong — T45d, bg_settle.js,
// `rel` = S.releaseHold). Giữ nguyên thứ tự cũ: lưu thẻ đội thủ, dọn cờ tạm, ghi lần cuối, rồi nhả sổ online + persist.
const PEND = require("./pending_edits");
const cardsAndMines = require("./player_sync").cardsAndMines;
persist.onChange(cardsAndMines);
function sessionEnd(st, rel) {
    // J98 (#168 phần offline): người chơi nâng ninja (trang bị/đá/bí kíp/nhẫn cụ/cấp/sao…) rồi THOÁT mà
    // không mở lại Đấu trường thì thẻ đội thủ trong bảng xếp hạng vẫn là bản CŨ ⇒ người khác khiêu chiến
    // lúc mình offline gặp chiến lực cũ (hero_snapshot.team đọc thẻ LADDER.cardOf khi offline). Ghi lại
    // thẻ từ state CUỐI, TRƯỚC khi state rời S.onlineState. Lỗi ở đây KHÔNG được chặn đường thoát.
    try { require("./handlers/zz_arena").saveMyCard(st); }
    catch (e) { console.log("[arena] không lưu được thẻ đội thủ khi thoát: " + e.message); }
    try { require("./dark_arena").saveMyCard(st); }
    catch (e) { console.log("[dark-arena] không lưu được thẻ đội thủ khi thoát: " + e.message); }
    // J100: thẻ đội thủ Liên server (1v1 + 7v7) cũng phải là ảnh chụp MỚI nhất lúc thoát.
    try { CROSS.saveAllCards(st); }
    catch (e) { console.log("[cross-arena] không lưu được thẻ đội thủ khi thoát: " + e.message); }
    // Bảng hạng tháp vô hạn/mở rộng: giữ tầng mới nhất của người vừa thoát (tower_rank.js).
    try { TOWER_RANK.note(st); }
    catch (e) { console.log("[tower_rank] không ghi được khi thoát: " + e.message); }
    // T58: bang hội thấy cấp/tên/avatar + giờ hoạt động cuối ngay lúc người chơi thoát.
    GUILD.touchMember(st, st.server_id);
    // Rớt mạng / đóng tab = cả cảnh chiến đấu, phòng raid và mỏ dở của nhân vật này đều mất. Phải GHI
    // lại ngay: cờ nằm trong characters.data, không ghi thì lần đăng nhập sau nó "mọc" lại và khoá
    // phòng raid/màn khác (đúng lỗi T3q3 mà script state_probe tìm ra).
    const capBefore = persist.capture(st);
    LIVE.clearFor(st);
    persist.after(st, "Disconnect", [], capBefore);
    // the last socket of a character drops it from the online registry (and its persist snapshot)
    if (rel(st)) {
      // T12u: chỉ xoá `online_at` SAU khi lần ghi cuối của phiên đã xuống DB. Trong lúc còn lần ghi
      // đang chờ, admin phải tiếp tục thấy "đang online" để xếp hàng — nếu không nó ghi thẳng và lần
      // ghi đang chờ của game sẽ ghi đè mất thay đổi của admin (#128).
      persist.untrackAfter(st).then(() => adminNotify.onLastSocketGone(st));
    }
}
BG.setEnd((st) => sessionEnd(st, S.releaseHold));
wss.on("connection", (ws, req) => {
  // Server người chơi chọn: client gắn vào URL WebSocket (ServerInfo.js: "/rpc?sid=<id>") vì Login chỉ
  // gửi [userId, sessionKey, playerId]. Không có sid (tool/test cũ) thì Login dùng params[2] như trước.
  try {
    const q = new URL((req && req.url) || "/", "http://x").searchParams.get("sid");
    ws._sid = q !== null && /^\d+$/.test(q) ? Number(q) : 0;
  } catch (e) { ws._sid = 0; }
  // T52: log mở kết nối (IP thật qua proxy nếu có) để đối chiếu với log [login]/[slow].
  console.log("[ws] mở sid=" + ws._sid + " ip=" + ((req && req.headers && req.headers["x-forwarded-for"]) || (req && req.socket && req.socket.remoteAddress) || "?") +
    " ext=" + (String((req && req.headers && req.headers["sec-websocket-extensions"]) || "-").slice(0, 80)));
  // Per-connection character (T5a): set on Login, used for every command of this socket.
  ws._state = null;
  ws._lastAttr = null;
  ws._ready = false;
  // A closed socket means that player's battle scene is gone, so its fight sign can never be
  // settled and must not linger (other players' sessions are untouched). A socket that never logged
  // in (WS test scripts, tools) plays the default state, i.e. player id 0.
  ws._openAt = Date.now();
  ws.on("close", (code, reason) => {
    adminNotify.untrack(ws);
    // J466: mỗi lần đứt kết nối của người chơi thật ⇒ 1 dòng (ai, mã đóng, sống bao lâu, lệnh cuối) để tra "lỗi mạng".
    try {
      const pid0 = ws._state && ws._state.player && ws._state.player.id;
      if (pid0 && (req && req.headers && req.headers["x-forwarded-for"])) {
        console.log("[ws] đóng pid=" + pid0 + " code=" + code + (reason && reason.length ? " lý do=" + String(reason).slice(0, 60) : "") +
          " ip=" + req.headers["x-forwarded-for"] + " sống=" + Math.round((Date.now() - ws._openAt) / 1000) + "s lệnh cuối=" + (ws._lastCmd || "-") + " cách " + (ws._lastCmdAt ? Math.round((Date.now() - ws._lastCmdAt) / 1000) + "s" : "-"));
      }
    } catch (_) {}
    if (!ws._state) return LIVE.clearFor(null);
    const st = ws._state;
    sessionEnd(st, S.releaseOnline);
    BG.socketClosed(st); // T61: job nền chưa có báo cáo client ⇒ chốt theo server (người đánh đã thoát)
    // T279a: quà Hợp Kích đã chốt mà chưa bấm nhận ⇒ gửi vào thư (rớt mạng giữa lúc xem kết quả).
    try { require("./coboss").socketClosed(st); } catch (e) { console.log("[coboss] gui thu khi thoat loi: " + (e && e.message)); }
  });
  // J461: lệnh trả `{__async, barrier:true}` (chốt trận ArenaFightReport/Quit giữ reply tới khi mô phỏng nền xong)
  // ⇒ GIỮ các lệnh sau của socket này, chạy theo đúng thứ tự khi lệnh đó trả lời. Trước đây lệnh kế
  // (CrossDarkArenaAllRankInfo khi quay về màn) chạy ngay và trả hạng CŨ (thắng lên top 2 vẫn hiện top 5).
  ws._held = null;
  ws.on("message", (raw) => {
    if (ws._held) {
      if (ws._held.length >= 200) { try { ws.close(1008, "held"); } catch (e) { /* bỏ */ } return; }
      ws._held.push(raw);
      return;
    }
    onMsg(raw);
  });
  const releaseHeld = () => {
    const q = ws._held || [];
    ws._held = null;
    while (q.length) {
      if (ws._held) { ws._held.push(...q); return; } // lệnh vừa chạy lại dựng barrier ⇒ phần còn lại chờ tiếp
      onMsg(q.shift());
    }
  };
  const onMsg = (raw) => {
    let pkg;
    try { pkg = JSON.parse(raw.toString()); } catch (e) { return; }
    const name = pkg && typeof pkg.func_name === "string" ? pkg.func_name : "";
    // J379: một socket gửi dồn dập ⇒ đóng (chống spam/DoS); ngưỡng rộng hơn nhiều so với client thật.
    if (SEC.ON) {
      const now = Date.now();
      if (!ws._rate || now - ws._rate.t >= 10000) ws._rate = { t: now, n: 0 };
      if (++ws._rate.n > SEC.LIMITS.wsMsgsPer10s) {
        console.log("[sec] đóng socket gửi dồn dập pid=" + (ws._state && ws._state.player && ws._state.player.id) + " n=" + ws._rate.n);
        try { ws.close(1008, "rate"); } catch (e) { /* bỏ */ }
        return;
      }
    }
    // Client luôn gửi params là MẢNG. Gói lạ (params là object/chuỗi/số) từng làm handler ném
    // ("params.slice is not a function", destructure object -> "not iterable") rồi người chơi nhận lỗi
    // nội bộ. Chuẩn hoá ở MỘT chỗ, trước mọi handler (T3q1 "lệnh có params lạ").
    const rawParams = pkg.params;
    const params = Array.isArray(rawParams) ? rawParams
      : (rawParams === undefined || rawParams === null ? [] : [rawParams]);
    // Log từng lệnh để debug, nhưng ở tải thật đây là chi phí trên đường nóng: MOCK_LOG_CMDS=0 tắt.
    if (LOG_CMDS) console.log("[WS] <- " + name + " " + JSON.stringify(params));

    if (name === "Login") { handleLogin(ws, params); return; }
    // J468: kẹt đăng nhập = đã GetHeros nhưng không BeastInfo (bước kế) và không RuleVars (code gốc không có lệnh này).
    // RuleVars đơn lẻ KHÔNG đủ: prod 29/11–3/12 có 15/577 lượt khoẻ gửi nó SAU GetHeros ⇒ phải chờ.
    if (name === "RuleVars" || name === "BeastInfo") { ws._j468ok = true; clearTimeout(ws._j468t); }
    else if (name === "GetHeros" && !ws._j468ok && !ws._j468t && ws._state && !ws._state.is_bot) {
      const st468 = ws._state, ip468 = (req && req.headers && req.headers["x-forwarded-for"]) || (req && req.socket && req.socket.remoteAddress);
      ws._j468t = setTimeout(() => {
        if (ws._j468ok || require("./bots").isBot(st468)) return;
        console.log("[stuck] pid=" + (st468.player && st468.player.id) + " kẹt sau GetHeros (code gốc) ⇒ mở khoá bản nóng n=" + HOTFIX.unlock(ip468) + " ip=" + ip468);
      }, Number(process.env.STUCK_MS) || 8000);
      if (ws._j468t.unref) ws._j468t.unref();
    }
    // J379: chưa Login thì chỉ được hỏi giờ server; trước đây socket lạ chạy MỌI lệnh trên state mặc định
    // dùng chung (chat/bang/BXH dưới tên người chơi 0).
    if (SEC.ON && !ws._state && name !== "Time") {
      ws.send(JSON.stringify({ func_name: name, error: { code: 6, msg: "Phiên đăng nhập không hợp lệ" }, data: {} }));
      return;
    }

    // J379: chỉ lệnh có thật trong bảng (không gọi nhầm Object.prototype: constructor, toString, __proto__…).
    const fn = Object.prototype.hasOwnProperty.call(handlers, name) && typeof handlers[name] === "function" ? handlers[name] : null;
    if (!fn) console.log("[WS] unhandled command: " + name);

    // Run the handler against this connection's character; restore the previous current afterwards.
    const prev = S.getState();
    const prevPlayer = global.__player, prevServer = global.__server_id;
    const connState = ws._state || prev;
    S.setState(connState);
    global.__player = connState.attr;
    global.__server_id = connState.server_id || 0;
    // Snapshot for the ledger/persist layer taken before the handler runs (T5b).
    const tCap = process.hrtime.bigint();
    const cap = persist.capture(connState);
    const tCapEnd = process.hrtime.bigint();
    // After*Fight chỉ gửi sign + thắng + sao (không có ải), nên chụp phiên trận TRƯỚC khi handler tiêu
    // nó: side_effects cần độ khó/ải để cộng đúng nhiệm vụ ngày (ải thường/tinh anh/anh hùng/Thí luyện/
    // Săn bắt/Chinh phục).
    const fightBefore = /^After/.test(name) ? FIGHT_SESSION.peek(connState.player.id, ["chapter", "special"]) : null;
    // Vàng/kim cương trước lệnh: chênh lệch sau lệnh là số ĐÃ TIÊU, để activity_store cộng tiến độ
    // Hoạt động types 5/6 (một chỗ duy nhất, không phải sửa từng handler).
    const moneyBefore = { gold: Number(connState.attr.gold) || 0, stone: Number(connState.attr.stone) || 0 };
    // Thể lực trước lệnh: chênh lệch = số ĐÃ TIÊU, cộng thành tài nguyên bang khi người chơi ở trong
    // bang (DeclareWarRuleView_03: "tiêu hao 1 thể lực làm tăng 1 tài nguyên Guild") — bug #85.
    const spBefore = Number(connState.attr.sp) || 0;
    let result;
    // T52: đo lệnh chậm (đồng bộ) quanh lời gọi handler; chỉ đọc đồng hồ.
    const tCmd = Date.now();
    ws._lastCmd = name; ws._lastCmdAt = tCmd;
    const heap0 = heapMb();
    const traceOn = TRACE_MS > 0 && !!ws._traceT0 && (tCmd - ws._traceT0 <= TRACE_MS || TRACE_CMDS.has(name));
    try {
      result = fn ? fn(params) : {};
      METRICS.command(name, Number(tCapEnd - tCap) / 1e6, Number(process.hrtime.bigint() - tCapEnd) / 1e6);
    } catch (e) {
      // A broken handler must fail its own request, not take the whole mock server down.
      // code -1 = handler NÉM exception: câu gửi người chơi là câu tiếng Việt bình thường (không lộ
      // tên lệnh/stack); công cụ (tools/fuzz_audit.js) nhận ra qua code -1 để bắt lỗi này.
      console.log("[WS] handler error in " + name + ": " + e.stack);
      logError(name, params, e, connState.player.id || null);
      METRICS.command(name, Number(tCapEnd - tCap) / 1e6, Number(process.hrtime.bigint() - tCapEnd) / 1e6);
      // Chi tiết (tên lệnh + stack) đã vào error_log; người chơi không đọc được thuật ngữ đó (T3q5).
      result = E.server();
    }
    { const dh = heapMb() - heap0; if (dh > 15) console.log("[mem] lệnh " + name + " pid=" + (connState.player.id || "-") + " heap +" + Math.round(dh) + " MB (" + Math.round(heap0 + dh) + " MB)"); }
    // T45: handler có thể trả `{ __async: Promise, done(simResult, err) }` (ArenaFight chờ worker mô phỏng
    // trận). Phần ĐỒNG BỘ của handler đã chạy (đã tiêu lượt…); ở đây trả quyền cho vòng lặp, khi Promise xong
    // thì VÀO LẠI đúng state của người chơi, gọi `done` để chốt kết quả rồi chạy đúng đường hậu xử lý như mọi
    // lệnh khác. Handler khác không bị ảnh hưởng (kết quả không có `__async` đi thẳng `finish` như cũ).
    const finish = (result, prev, prevPlayer, prevServer, cap, asyncDone, simMs) => {
      const tSlow = Date.now() - tCmd;
      if (tSlow > 300) console.log("[slow] " + name + " " + tSlow + "ms pid=" + (connState.player && connState.player.id));
      let nPush = 0;
      // ONE place that turns a real action into Hoạt động progress (types 5/6/12/16/17/19/20/21):
      // a command that failed must not advance anything, so this runs only for a successful reply.
      const failed = !!(result && typeof result === "object" && (result.error || result.err_code));
      // Bất biến của T5b, nay được ĐO chứ không chỉ tin: reply lỗi thì state không được đổi (nếu đổi,
      // lệnh đó không được ghi nên ledger/DB lệch âm thầm). Chỉ snapshot trên đường lỗi nên rất hiếm.
      if (failed && !asyncDone && METRICS.enabled && connState.player.id) {
        const moved = persist.diff(cap.led, persist.ledgerSnap(connState));
        if (moved.length) METRICS.changedOnError(name, moved);
      }
      if (!failed) {
        // Một lỗi trong tầng hiệu ứng phụ không được làm sập server (nó chạy sau handler, ngoài try/catch
        // của handler) — ghi log rồi trả lời bình thường.
        try {
          SIDE.advance({
            cmd: name, params,
            fight: fightBefore ? fightBefore.data : null,
            goldSpent: Math.max(0, moneyBefore.gold - (Number(connState.attr.gold) || 0)),
            stoneSpent: Math.max(0, moneyBefore.stone - (Number(connState.attr.stone) || 0)),
            spSpent: Math.max(0, spBefore - (Number(connState.attr.sp) || 0)),
          });
        } catch (e) {
          console.log("[side_effects] lỗi advance(" + name + "): " + e.stack);
          logError(name, params, e, connState.player.id || null);
        }
        // Thư hệ thống còn thiếu (thưởng hạng Đấu trường): ghi bảng `mail` SAU khi đã trả lời, giống T5b.
        SIDE.due(connState).catch((e) => console.log("[side_effects] thư hệ thống: " + e.message));
        CROSS.due(connState).catch((e) => console.log("[cross-arena] thư hạng: " + e.message));
        // #163: bộ duyên (Sưu tập) đổi ⇒ cộng lại chỉ số + đẩy Hero của MỌI ninja. MỘT chỗ chung cho
        // mọi lệnh (thêm ninja, lên bậc, có/mất khung, đổi VIP); chỉ đẩy khi chữ ký 5 chỉ số đổi.
        try { S.syncFriendship(connState); } catch (e) { console.log("[friendship] sync: " + e.message); }
      }
      const out = { func_name: name, data: result };
      // The client reads failures from pkg.error.{code,msg} (Macro.js getPkgError), not from data.
      if (result && typeof result === "object" && (result.error || result.err_code)) {
        const { error, err_code, err_msg, ...rest } = result;
        out.error = error || { code: err_code, msg: err_msg || "" };
        out.msg = out.error.msg; // custom screens (Raid) read packet.msg
        out.data = rest;
        METRICS.commandError(name);
      }
      // Like the real server, push what changed: Item/Equip/Hero/Hero2Soul before the reply (BuyBox
      // reads Hero2Soul before showing its popup), PlayerAttr after it.
      for (const p of connState.takePushes()) { nPush++; ws.send(JSON.stringify(fuzzShape(p, p.func_name))); }
      const outStr = JSON.stringify(fuzzShape(out, name));
      ws.send(outStr);
      if (name === "PlayerInfo") ws._ready = true;
      // T141: client Player.rander (bản cũ) không chép avatar_frame_ids từ PlayerInfo ⇒ màn Đổi khung ẩn 801..811
      // ở lần mở ĐẦU (J139). Sau PlayerInfo ĐẦU của mỗi lần đăng nhập, đẩy một PlayerAttr đủ trường (kể cả
      // avatar_frame_ids) để mọi bản client đều khớp. Đẩy SAU reply nên không ghi đè PlayerInfo; một lần/đăng nhập.
      if (name === "PlayerInfo" && !ws._infoAttrSent && connState.attr) {
        ws._infoAttrSent = true;
        // Chỉ avatar_frame_ids: gửi cả attr sẽ ghi đè vàng/sp bằng số cũ (t1c_player_attr FAIL).
        ws.send(JSON.stringify({ func_name: "PlayerAttr", data: { avatar_frame_ids: connState.attr.avatar_frame_ids || [], lb_owned: connState.attr.lb_owned || { frames: [], heads: [] }, lb_cycle: connState.attr.lb_cycle || 7 } }));
        nPush++;
      }
      const attrNow = JSON.stringify(connState.attr);
      // First snapshot (ws._lastAttr === null) is recorded without a push, matching the old mock:
      // the client reads its starting values from PlayerInfo itself, so nothing is pushed yet.
      // #107: KHÔNG chặn theo ws._ready nữa. Socket nối lại chưa từng gửi PlayerInfo nên cờ đó mãi
      // false, và mọi thay đổi tiền/cấp sau khi nối lại bị nuốt (HUD đứng im tới khi đăng nhập lại).
      // Lần đăng nhập đầu vẫn im lặng vì _lastAttr === null (client lấy số từ PlayerInfo).
      if (ws._lastAttr !== null && attrNow !== ws._lastAttr) {
        ws.send(JSON.stringify({ func_name: "PlayerAttr", data: connState.attr }));
        nPush++;
      }
      ws._lastAttr = attrNow;
      if (traceOn) console.log("[trace] pid=" + (connState.player && connState.player.id) + " +" + (tCmd - ws._traceT0) + "ms " + name +
        " (" + tSlow + "ms)" + (TRACE_CMDS.has(name) ? " push=" + nPush : "") +
        (SIM_CMDS.has(name) ? " sim=" + (simMs === undefined ? 0 : simMs) + " bytes=" + outStr.length : ""));
      // Persist after the reply is on the wire: a failing write must not fail a command the player
      // already saw succeed, and a slow Postgres must not slow the game down. A command that answered
      // with an error writes nothing (the handler is not supposed to have changed state either).
      // T7b: một lệnh của người chơi có thể trao phần thưởng do GM phát (nhận thư GM, đổi mã quà tặng).
      // Handler đặt connState.ledgerOpts = {source:'admin', adminId} để T5b ghi đúng nguồn trong ledger;
      // đọc xong xoá ngay để không dính sang lệnh sau.
      const ledgerOpts = connState.ledgerOpts;
      delete connState.ledgerOpts;
      // T45b: lệnh async (trận server mô phỏng) trả LỖI nhưng đã đổi state (hoàn lượt + CD sau khi phần đồng bộ
      // đã ghi việc trừ lượt) ⇒ VẪN phải ghi, nếu không DB giữ lượt đã trừ (mất lượt + không lịch sử).
      if (!out.error || asyncDone) persist.after(connState, name, params, cap, ledgerOpts);


      S.setState(prev);
      global.__player = prevPlayer;
      global.__server_id = prevServer;
    };
    if (result && typeof result === "object" && result.__async) {
      const pend = result;
      // Phần ĐỒNG BỘ (tiêu lượt…) ghi NGAY với cap lúc đầu; phần chốt sau khi chờ dùng cap CHỤP LẠI trước
      // `done` — nếu không, lệnh khác của cùng người chơi chạy trong lúc chờ sẽ bị ghi ledger trùng.
      persist.after(connState, name, params, cap);
      S.setState(prev);
      global.__player = prevPlayer;
      global.__server_id = prevServer;
      const tAsync = Date.now();
      pend.__async.then((v) => ({ v }), (err) => ({ err })).then((o) => {
        const prev2 = S.getState(), prevPlayer2 = global.__player, prevServer2 = global.__server_id;
        S.setState(connState);
        global.__player = connState.attr;
        global.__server_id = connState.server_id || 0;
        let r2;
        const cap2 = persist.capture(connState);
        try {
          r2 = pend.done(o.v, o.err);
        } catch (e) {
          console.log("[WS] handler error in " + name + " (async): " + e.stack);
          logError(name, params, e, connState.player.id || null);
          r2 = E.server();
        }
        try {
          finish(r2, prev2, prevPlayer2, prevServer2, cap2, true, Date.now() - tAsync);
        } finally {
          if (pend.barrier) releaseHeld();
        }
      });
      if (pend.barrier) ws._held = ws._held || [];
      return;
    }
    finish(result, prev, prevPlayer, prevServer, cap);
  };
});

// Đẩy lại TOÀN BỘ state của nhân vật cho socket vừa Login (nối lại). Dùng đúng dạng gói mà client
// đọc ở lần đăng nhập đầu (Player.updatePlayer cho PlayerAttr, updateItem/updateEquip/updateNinjaTool
// cho Item/Equip/NinjaTool, updateHero cho Hero), nên model client khớp lại mà không cần màn hình nào.
function sendFullState(ws, st) {
  ws.send(JSON.stringify({ func_name: "PlayerAttr", data: st.attr }));
  for (const id of Object.keys(st.items)) ws.send(JSON.stringify({ func_name: "Item", data: { item: { item_id: Number(id), amount: st.items[id] } } }));
  for (const id of Object.keys(st.equips)) ws.send(JSON.stringify({ func_name: "Equip", data: { equip: { equip_id: Number(id), amount: st.equips[id] } } }));
  for (const id of Object.keys(st.tools)) ws.send(JSON.stringify({ func_name: "NinjaTool", data: { ninja_tool: { ninja_tool_id: Number(id), amount: st.tools[id] } } }));
  for (const id of Object.keys(st.heroes)) ws.send(JSON.stringify({ func_name: "Hero", data: { hero: S.withFriendship(S.refreshStats(st.heroes[id]), st) } }));
  // #163: chữ ký duyên của bộ đang có ⇒ lệnh kế tiếp chỉ đẩy lại khi bộ duyên THẬT SỰ đổi.
  st._friendSig = S.friendshipSignature(st);
  // Snapshot sau khi đẩy: từ đây chỉ đẩy phần THAY ĐỔI (như lúc đang chơi bình thường).
  ws._lastAttr = JSON.stringify(st.attr);
  ws._ready = true;
}

async function handleLogin(ws, params) {
  const userId = Number(params && params[0]);
  const sessionKey = String((params && params[1]) || "");
  // The browser sends 0 here (currentPlayerId); WS tests send 1/2/3 to pick the server. A single
  // mock process hosts all three servers, so the default is server 1.
  // Ưu tiên server trong URL WebSocket (client thật); params[2] của client thật là id NHÂN VẬT, chỉ tool/test
  // cũ gửi id server ở đó.
  const serverId = ws._sid ? ws._sid : Number(params && params[2]);
  const sid = serverId >= 1 && serverId <= 3 ? serverId : 1;
  // T52: đo thời gian từng bước của Login (chỉ đọc đồng hồ). Một dòng [login] in ở cuối (hoặc khi lỗi/từ chối).
  const t0 = Date.now();
  let tLast = t0;
  const LT = {};
  let loginLogged = false;
  const lap = (k) => { const n = Date.now(); LT[k] = n - tLast; tLast = n; };
  const loginLog = (pid) => {
    if (loginLogged) return;
    loginLogged = true;
    const g = (k) => (LT[k] === undefined ? "-" : LT[k]);
    console.log("[login] sid=" + sid + " pid=" + (pid === undefined ? "-" : pid) + " total=" + (Date.now() - t0) + "ms auth=" + g("auth") +
      " guild=" + g("guild") + " arena=" + g("arena") + " replay=" + g("replay") + " chat=" + g("chat") + " cross=" + g("cross") +
      " tower=" + g("tower") + " char=" + g("char") + " send=" + g("send"));
  };
  const session = sessions.get(sessionKey);
  if (session && Date.now() - (session.t || 0) > SEC.LIMITS.sessionTtlMs) sessions.delete(sessionKey);
  if (!session || session.accountId !== userId || !sessions.has(sessionKey)) {
    ws.send(JSON.stringify({ func_name: "Login", error: { code: 6, msg: "Phiên đăng nhập không hợp lệ" }, data: {} }));
    loginLog();
    return;
  }
  try {
    // T12m: tài khoản đã bị xoá (web admin xoá mềm) thì KHÔNG cấp phiên chơi, kể cả khi phiên /auth
    // cũ còn hạn và đang nằm trong `sessions` — đây là chốt chặn CUỐI, sớm nhất có thể, trước khi đọc
    // hay tạo nhân vật. Câu lỗi lấy từ server/errors.js (một chỗ giữ câu từ chối tài khoản).
    const acc = await db.pool.query("SELECT deleted_at, is_tester, is_bot FROM accounts WHERE id = $1", [session.accountId]);
    if (acc.rows[0] && acc.rows[0].deleted_at) {
      const denied = E.accountDeleted();
      ws.send(JSON.stringify({ func_name: "Login", error: denied.error, data: {} }));
      loginLog();
      return;
    }
    // T153: tài khoản TESTER được vào server đóng/bảo trì/ẩn để kiểm trước khi mở cho người chơi.
    // Giữ nguyên chặn deleted_at (trên) và banned (bên dưới nếu có) — chỉ miễn chặn trạng thái server.
    const isTester = !!(acc.rows[0] && acc.rows[0].is_tester);
    // Người chơi vừa rớt mạng rồi vào lại: lệnh cuối của phiên trước có thể còn đang ghi. Đọc DB
    // trước khi ghi xong sẽ trả lại state CŨ (mất đồ vừa dùng) — chờ hàng đợi của đúng nhân vật này.
    const online = await characters.findId(session.accountId, sid);
    if (online) await persist.idleFor(online);
    // T7b: server đang bảo trì/đóng thì KHÔNG cho vào (web admin đổi servers.status). Mã lỗi trùng
    // đúng mã trạng thái mà danh sách server dùng (ServerListView: 5 = đóng, 7 = bảo trì), nên client
    // và test đọc cùng một nghĩa; `servers.notice` là lý do GM ghi, hiện kèm mã lỗi.
    const sv = await db.pool.query("SELECT status, notice, hidden FROM servers WHERE id = $1", [sid]);
    const srow = sv.rows[0];
    // J71 #146: server `hidden` từ chối ĐÚNG mã/câu của server đóng (5) — người chơi đã có nhân vật ở đó
    // cũng không vào được, nhưng người ĐANG online không bị ngắt (chỉ chặn ở đây, lúc Login).
    if (srow && !isTester && (srow.status !== "open" || srow.hidden)) {
      const closed = srow.hidden || srow.status === "closed";
      const msg = (closed ? "Máy chủ đã đóng" : "Máy chủ đang bảo trì") + (srow.notice ? " — " + srow.notice : "");
      ws.send(JSON.stringify({ func_name: "Login", error: { code: closed ? 5 : 7, msg }, data: {} }));
      loginLog();
      return;
    }
    lap("auth");
    // Bang hội là state CHUNG của server: nạp kho của server này MỘT lần trước khi người chơi gửi
    // lệnh đầu tiên (PlayerGroupInfo trong handleLogin/klient), để handler đồng bộ đọc được dữ liệu
    // đã lưu ở lần chạy trước (restart mock vẫn còn bang).
    await GUILD.ensureLoaded(sid);
    lap("guild");
    await ARENA.ensureLoaded(sid);
    await require("./dark_arena").loadLadder(sid);   // T63: bảng hạng Lôi Đài chung + chuyển dữ liệu cũ (một lần)
    lap("arena");
    // Biên bản replay trận Đấu trường (#117, arena_replay.js): cùng kho server_state — nạp MỘT lần trước
    // lệnh đầu tiên để "Lịch sử → xem lại" mở được cả trận đánh từ trước khi restart.
    await REPLAY.ensureLoaded(sid);
    await PEND.ensureLoaded();   // T64: hàng đợi ghi vào nhân vật khác + sổ mỏ chung (server_state 0)
    lap("replay");
    // Chat (T12d): cùng lý do — tab Thế giới/Bang/Riêng của server này và kênh Liên SV (dòng
    // server_id = 0) phải có tin đã lưu từ lần chạy trước ngay từ tin ChatMessage đầu tiên.
    await CHAT.ensureLoaded(sid);
    await require("./coboss").ensureLoaded(sid);   // J318: BXH Hợp Kích + hoàn chìa trận dở dang
    lap("chat");
    // Bảng hạng Liên server là MỘT dòng server_state dùng chung mọi server (server_id = 0).
    await CROSS.ensureLoaded();
    lap("cross");
    // Bảng hạng Tháp vô hạn/mở rộng gồm cả người đã thoát (tower_rank.js): nạp misc.noEnd của server.
    await TOWER_RANK.ensureLoaded(sid);
    lap("tower");
    const { state } = await characters.getOrCreate(session.accountId, sid, session.username);
    const id = state.player.id;
    lap("char");
    // Second socket of the same character shares the live state object (state.js registry); the
    // first login also records what Postgres currently holds, the "before" of the ledger.
    ws._state = S.registerOnline(state);
    // T153: admin_notify đọc cờ này để KHÔNG ngắt socket của tester khi bảo trì toàn bộ.
    ws._isTester = isTester;
    // J448: phiên của dịch vụ bot (accounts.is_bot) — cờ chỉ trong RAM, mở lệnh BotWalletTopUp.
    if (acc.rows[0] && acc.rows[0].is_bot) require("./bots").mark(ws._state);
    GUILD.touchMember(ws._state, sid); // T58: bang thấy cấp mới + "vừa online" ngay lúc đăng nhập
    persist.track(ws._state);
    // Đăng nhập lại sau khi rớt mạng / crash: dọn cờ tạm đã quá hạn (phiên trận cũ, phòng raid bỏ đi,
    // mỏ quá hạn) trước khi người chơi kịp bấm vào màn nào — nếu không họ gặp lại "đang ở trong phòng".
    // Ảnh chụp TRƯỚC khi dọn để cờ vừa xoá cũng được ghi xuống Postgres, không "mọc" lại lần sau.
    const flagCap = persist.capture(ws._state);
    const swept = LIVE.sweep(ws._state);
    // #169: dòng lịch sử "BỊ ĐÁNH" của trận xảy ra lúc nhân vật OFFLINE — giao vào lịch sử của họ NGAY
    // lần đăng nhập này. Đặt SAU `persist.capture` để dòng mới nằm trong lần ghi của chính họ (Login).
    let merged = require("./arena_match").mergeDefNotes(ws._state);   // chỉ xả kho CŨ (trước T64)
    merged += PEND.applyAll(ws._state);   // T64: MỘT hàng đợi cho biên bản bị đánh / hạng / mỏ bị cướp
    // J100: dòng lịch sử "BỊ ĐÁNH" của Liên server chờ trong kho CHUNG (người bị đánh có thể ở server khác).
    merged += CROSS.mergeDefNotes(ws._state);   // chỉ xả kho CŨ (trước T64)
    cardsAndMines(ws._state);
    // T7b: hòm thư GM nằm ở bảng `mail` — nạp vào state để MessageInfo/ReadMessage trả lời đồng bộ.
    // #26: thư tân thủ do GAME phát, ghi MỘT lần/1 nhân vật vào bảng `mail` (unique index
    // mail_kind_uniq) nên đăng nhập lại không gửi trùng; phải ghi TRƯỚC refresh để thư có ngay lần đầu.
    await mailStore.sendNewbie(id).catch((e) => console.log("[mail] không gửi được thư tân thủ: " + e.message));
    await mailStore.refresh(ws._state).catch((e) => console.log("[mail] không nạp được thư: " + e.message));
    // J471: đăng nhập máy mới ⇒ đá phiên cũ của cùng tài khoản (bot được nhiều socket).
    if (TUNE.get("login.kick_dup") && !(acc.rows[0] && acc.rows[0].is_bot)) {
      const k = adminNotify.kickDup(ws);
      if (k) console.log("[login] kickdup pid=" + id + " acc=" + session.accountId + " ngắt=" + k);
    }
    // T7a: báo web admin là nhân vật đang online + áp hàng đợi admin_pending còn sót (nếu có).
    adminNotify.onLogin(ws);
    // T4a: Đăng nhập tích luỹ (Hoạt động types 7) — đếm mỗi ngày một lần cho đúng nhân vật vừa vào.
    {
      const prevState = S.getState();
      const prevPlayer = global.__player;
      S.setState(ws._state);
      global.__player = ws._state.attr;
      // J121: tài khoản đã kẹt cấp VIP (exp đủ mốc nhưng lên cấp theo quy ước cũ lệch 1 hàng) tự lên
      // cấp ngay lúc Login, không cần nạp thêm — dùng CHUNG hàm kiểm với addVipExp (state.js).
      S.checkVipLevelUp();
      // J462: làm mới đội thủ Đấu Hạng trên bảng liên server (đồng bộ, trước mọi await — state đang đúng người).
      try { require("./ranked").onLogin(); } catch (e) { console.log("[ranked] làm mới đội thủ lúc Login: " + e.message); }
      const loginCap = (swept || merged) ? flagCap : persist.capture(ws._state);
      // J135: KHO DỰ TRỮ (thể lực + điểm kỹ năng) — cộng TOÀN BỘ kho đã tích (kể cả lúc offline) ngay
      // khi đăng nhập, được vượt trần. Đặt SAU `loginCap` để phần vừa cộng nằm trong lần ghi của Login,
      // và mốc thời gian đã dời nên đăng nhập lại / restart không cộng hai lần. Thư chỉ báo số đã cộng,
      // KHÔNG đính kèm (không tích trữ vô hạn qua thư) — nguồn: docs/design/meta_classic_premium.md §7.3.
      const bankSp = S.staminaBankClaim();
      const bankSkill = SKILL.bankClaim();
      // 13/11 (người dùng chốt): Quyển Trục 10130 → Bí Kíp Ninja 30105, một lần; sau loginCap như kho dự trữ để lần ghi Login mang thay đổi.
      const scrollConv = S.convertScrollToSecret();
      if (scrollConv) console.log("[login] đổi " + scrollConv + " Quyển Trục → Bí Kíp Ninja");
      const wheelConv = S.convertWheelEquipsToShards();
      if (wheelConv) console.log("[login] đổi " + wheelConv + " Nhẫn thuật vòng quay → mảnh");
      // J421b: bù rương rỗng Tháp Mở Rộng tầng 201+ (một lần/nhân vật, qua thư hệ thống).
      await require("./handlers/zz_modes").compensateTowerEx()
        .catch((e) => console.log("[j421b] không bù được: " + e.message));
      // T142: dọn hộp thư tồn đọng — xoá thư KHÔNG quà ĐÃ đọc (ReadMessage cũ chỉ đặt read_at).
      await mailStore.purgeReadNoReward(id)
        .catch((e) => console.log("[mail] không dọn được thư đã đọc: " + e.message));
      // T142: CHỈ MỘT thư kho dự trữ — thư kho cũ CHƯA đọc thì cộng dồn số vào thư đó, không tạo thư mới
      // (bản cũ dùng kind "sp_bank_"+Date.now() nên mỗi lần đăng nhập thêm một thư trùng).
      // Claude review 11/11: tránh spam thư khi đăng nhập lại ngắn
      await mailStore.bankMailAdd(id, bankSp >= 45 ? bankSp : 0, bankSkill >= 15 ? bankSkill : 0)
        .catch((e) => console.log("[bank] không ghi được thư kho dự trữ: " + e.message));
      await mailStore.refresh(ws._state).catch((e) => console.log("[bank] không nạp lại thư: " + e.message));
      SIDE.advance({ cmd: "Login" });
      // Thư thưởng hạng còn thiếu của kỳ đã qua + reset bộ đếm ngày: chờ xong để hòm thư vừa đăng nhập
      // đã có thư (người chơi offline vẫn nhận được).
      // T282: nạp quà hạng/Boss Guild/Battle Pass do admin sửa TRƯỚC khi gửi thư đến hạn — trước đây nạp SAU
      // (đoạn J159 bên dưới) nên người đăng nhập ĐẦU TIÊN sau mỗi lần khởi động nhận quà mặc định ConfigData
      // (vd ĐT Giới hạn hạng 10 có Rương nhẫn cụ dù admin đặt Táo + Kim cương). load() có cache 5 s.
      await RANKR.load().catch((e) => console.log("[rank_rewards] nạp lỗi: " + e.message));
      await BPR.load().catch((e) => console.log("[bp_rewards] nạp lỗi: " + e.message));
      await GBR.load().catch((e) => console.log("[gb_rewards] nạp lỗi: " + e.message));
      await SIDE.due(ws._state);
      await CROSS.due(ws._state);
      persist.after(ws._state, "Login", params, loginCap);
      S.setState(prevState);
      global.__player = prevPlayer;
    }
    const returning = S.hasPlayed(id);
    S.markPlayed(id);
    ws.send(JSON.stringify({ func_name: "Login", data: { player_id: id } }));
    // J147: ghi đè tên + quà của gói/thẻ do admin sửa (bảng `goods_override`) — nạp lại MỖI lần Login nên
    // người chơi đăng nhập lại là thấy ngay, không cần gói cập nhật mới. Chỉ gửi gói CÓ ghi đè; client cũ
    // không có listener "GoodsOverride" thì EventDispatcher bỏ qua (client/src/utils/EventDispatcher.js:171).
    await GOODS.load(true).catch((e) => console.log("[goods_override] nạp lỗi: " + e.message));
    {
      const ov = GOODS.forClient();
      if (ov.goods.length) ws.send(JSON.stringify({ func_name: "GoodsOverride", data: ov }));
    }
    // J159: quà xếp hạng 8 chế độ do admin sửa (bảng `server_state` name 'rankRewards') — nạp lại mỗi
    // lần Login và đẩy cho client, để màn thưởng hạng vẽ ĐÚNG quà sẽ nhận. Không có ghi đè thì KHÔNG
    // gửi gói, client giữ nguyên ConfigData như cũ.
    await RANKR.load(true).catch((e) => console.log("[rank_rewards] nạp lỗi: " + e.message));
    await BPR.load(true).catch((e) => console.log("[bp_rewards] nạp lỗi: " + e.message)); // T178: bảng quà Battle Pass
    await GBR.load(true).catch((e) => console.log("[gb_rewards] nạp lỗi: " + e.message)); // T183a: bảng quà Boss Guild
    {
      const ov = RANKR.forClient();
      if (Object.keys(ov.modes).length) ws.send(JSON.stringify({ func_name: "RankRewardOverride", data: ov }));
    }
    ws._infoAttrSent = false; // T141: mỗi lần đăng nhập được đẩy PlayerAttr sau PlayerInfo đầu tiên một lần
    lap("send");
    // #107: "Thử lại" của client chỉ gửi lại Login (LoginLogic.reLogin), không lặp chuỗi
    // PlayerInfo → BagInfo → ... Lần đầu client tự lấy state, nên một Login THỨ HAI phải nhận đủ
    // state y như lần đầu: PlayerAttr + toàn bộ túi/trang bị/nhẫn thuật + hero. Không có bước này thì
    // HUD (vàng/kim cương) và túi đứng ở số cũ tới khi đăng nhập lại từ đầu.
    // T55: CHỈ đường NỐI LẠI mới đẩy. Client gửi Login [userId, sessionKey, id nhân vật > 0] khi nối lại
    // (mainCtrl/Game.js, LoginLogic.js:34); ĐĂNG NHẬP MỚI (mở app, vào lại game) gửi 0 (LoginLogic.js:238)
    // và tự gọi PlayerInfo/BagInfo/GetHeros. Trước đây đăng nhập mới cũng bị đẩy cả túi (~700 gói, mỗi món
    // 1 gói) ⇒ điện thoại xử lý chậm ~20s. Lý do giữ `returning`: chỉ nối lại mới cần state sẵn.
    if (returning && Number(params && params[2]) > 0) sendFullState(ws, ws._state);
    ws._traceT0 = Date.now(); // T54: mốc để [trace] đo "+ms từ Login"
    loginLog(id);
  } catch (e) {
    console.log("[WS] login error: " + e.message);
    if (!loginLogged) { loginLogged = true; console.log("[login] lỗi sau " + (Date.now() - t0) + "ms: " + e.message); }
    logError("Login", params, e, null);
    // T12u: nhân vật đã được nạp (và online_at đã đặt trong transaction) mà Login hỏng giữa đường thì
    // phải trả lại "không có phiên nào" — bỏ qua thì admin coi nhân vật online mãi và mọi thay đổi của
    // GM chỉ nằm chờ tới lần Login sau.
    if (ws._state) {
      adminNotify.untrack(ws);
      if (S.releaseOnline(ws._state)) {
        persist.untrackAfter(ws._state).then(() => adminNotify.onLastSocketGone(ws._state));
      }
    }
    ws.send(JSON.stringify({ func_name: "Login", error: { code: 7, msg: "Không tải được nhân vật" }, data: {} }));
  }
}

// T9: the one stop path for this process (systemd sends SIGTERM on every deploy/restart, Ctrl-C sends
// SIGINT, regress uses /__shutdown). A reply the player already saw must be durable before the process
// goes away, and closing the sockets queues MORE writes ("Disconnect" drops the temporary flags), so:
// stop accepting connections, close the sockets, wait until the persist queue stops producing work,
// then close Postgres. Relying on the default signal behaviour loses the last command of every session
// on every deploy.
let stopping = false;
async function shutdown(reason) {
  if (stopping) return;
  stopping = true;
  const grace = Number(process.env.STOP_GRACE_MS) || 15000;
  console.log("[stop] " + reason + " — ngừng nhận kết nối, chờ ghi xong (tối đa " + grace + "ms)");
  // Safety net: a hung write must not keep the process alive until systemd SIGKILLs it.
  setTimeout(() => { console.log("[stop] quá hạn, buộc thoát"); process.exit(1); }, grace + 3000).unref();
  httpServer.close();
  // KHÔNG tự đóng từng socket: mỗi socket đóng sẽ sinh thêm một lần ghi "Disconnect" (xoá cờ tạm) cho
  // từng người chơi, tức là dừng server lại ĐỔI dữ liệu người chơi. Việc dọn cờ đó đã có sẵn ở lần
  // Login kế tiếp (LIVE.sweep + persist.after("Login") trong handleLogin), nên ở đây chỉ cần chờ những
  // lần ghi của các lệnh ĐÃ TRẢ LỜI xong là đủ (đó mới là thứ người chơi thấy thành công).
  // Kho bang hội theo server (T11d) cũng là thứ người chơi đã thấy thành công: chờ nó ghi xong.
  // Kênh chat (T12d) và biên bản replay Đấu trường (#117) như vậy: thứ người chơi vừa thấy phải còn sau restart.
  // J462: BXH Đấu Hạng (gộp ghi 1,5 s) + hàng đợi ghi sang nhân vật khác (dòng bị đánh/RP thủ) cũng phải ghi xong.
  const ok = (await persist.flush(grace)) && (await Promise.all([GUILD.idle(), ARENA.idle(), CROSS.idle(), CHAT.idle(), REPLAY.idle(), require("./ranked").stop(), PEND.idle()]).then(() => true, () => false));
  console.log("[stop] " + (ok ? "đã ghi xong, thoát" : "còn lần ghi chưa xong, thoát"));
  // The LISTEN connection of admin_notify owns one pool client forever; pool.end() waits for it, so
  // release it first and never let the pool close block the exit.
  await adminNotify.stop().catch(() => {});
  require("./battle/pool").shutdown().catch(() => {});
  // T31: kết nối LISTEN của thông số server cũng giữ một client của pool — nhả trước khi đóng pool.
  TUNE.close();
  await Promise.race([db.pool.end().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
  process.exit(ok ? 0 : 1);
}
process.on("SIGTERM", () => { shutdown("SIGTERM"); });
process.on("SIGINT", () => { shutdown("SIGINT"); });

// Start only after Postgres answers; a missing DB is a hard stop (see work/server/db/).
db.pool.query("SELECT 1").then(async () => {
  console.log("Postgres connected: " + db.cfg.PGHOST + ":" + db.cfg.PGPORT + "/" + db.cfg.PGDATABASE);
  // T12u: tiến trình trước chết (SIGKILL/mất điện) để lại `characters.online_at` mà không kịp xoá.
  // Quét TRƯỚC khi mở cổng — lúc này chưa ai Login nên mọi dòng còn online_at đều là mồ côi — để admin
  // không xếp hàng vô ích cho một phiên không còn tồn tại. Hàng đợi admin_pending vẫn áp lúc Login.
  await adminNotify.sweepOrphans();
  adminNotify.start();
  // T7b: mã quà tặng + thông báo do web admin ghi trong Postgres -> nạp snapshot (và làm mới khi
  // admin NOTIFY; vòng làm mới 60 s chỉ là lưới an toàn cho dòng bị sửa trực tiếp trong DB).
  // T31 #176: nạp thông số server (bảng server_tunables) + LISTEN kênh của schema này để đổi ở console
  // áp ngay không cần restart. Bảng chưa có (DB cũ chưa migrate) thì giữ mặc định trong tunables.js.
  await TUNE.init(db.pool).then((t) => console.log("[tunables] nạp " + Object.keys(t).length + " khoá"))
    .catch((e) => console.log("[tunables] không nạp được, dùng mặc định: " + e.message));
  await Promise.all([
    giftStore.reload().then((n) => console.log("[giftcode] nạp " + n + " mã quà tặng")).catch((e) => console.log("[giftcode] không nạp được mã: " + e.message)),
    announceStore.reload().then((n) => console.log("[announce] nạp " + n + " thông báo")).catch((e) => console.log("[announce] không nạp được thông báo: " + e.message)),
  ]);
  setInterval(() => {
    giftStore.reload().catch(() => {});
    announceStore.reload().catch(() => {});
    // Nhịp phút cho "đến hạn" của người chơi đang online: server chạy dài ngày vẫn phát thư thưởng hạng
    // đúng 21:00 và reset bộ đếm ngày đúng 05:00 mà không cần ai đăng nhập lại.
    SIDE.dueAll().catch(() => {});
    CROSS.dueAll().catch(() => {});
    // J462 Đấu Hạng: sang mùa + phát quà mùa (bảng chung server 0, không cần ai online).
    require("./ranked").tick().catch((e) => console.log("[ranked] nhịp phút: " + e.message));
    // Hạn tự huỷ của cờ trạng thái tạm (T3q3): người chơi online không phải đăng nhập lại mới được dọn.
    LIVE.sweepAll();
  }, 60000).unref();
  if (process.env.MOCK_RESET === "1") await dbReset.reset();
  try { await require("./ranked").tick(); } catch (e) { console.log("[ranked] nạp bảng lỗi: " + e.message); }
  // T65: người giữ hạng chưa có thẻ đội thủ (dữ liệu trước T64) ⇒ dựng thẻ từ DB MỘT lần trước khi mở cổng.
  try { await require("./cross_clean").sweepOrphans(require("./db/config").pool); } catch (e) { console.log("[cross-clean] lỗi: " + e.message); }
  try { await require("./card_backfill").run(); } catch (e) { console.log("[cards] backfill lỗi: " + e.message); }
  // T282: nạp sẵn quà admin trước khi mở cổng + chạy mốc chốt (thư chốt hạng chạy theo hẹn giờ cũng đọc cache này).
  await RANKR.load(true).catch((e) => console.log("[rank_rewards] nạp lỗi: " + e.message));
  await BPR.load(true).catch((e) => console.log("[bp_rewards] nạp lỗi: " + e.message));
  await GBR.load(true).catch((e) => console.log("[gb_rewards] nạp lỗi: " + e.message));
  await require("./coboss").initAll().catch((e) => console.log("[coboss] initAll: " + e.message));   // J318: hoàn lượt trận dở dang ngay khi khởi động
  // T9: trên VPS the game port must be reachable from outside (ufw only lets SSH + that port in).
  // Local dev/regress keeps the loopback default; the systemd unit sets MOCK_HOST=0.0.0.0.
  httpServer.listen(PORT, HOST, () => {
    require("./leaderboard").startBackfill(); // J165: tính bù power_top5 cho nhân vật cũ (sau khi đã migrate + mở cổng)
    console.log("Mock backend on http://" + HOST + ":" + PORT);
    // T45: worker mô phỏng trận Đấu trường — nạp sẵn lúc mở cổng (VPS). Chạy thử/regress (MOCK_TEST=1) nạp
    // lười ở trận đầu để nhiều slot song song không tốn ~60 MB mỗi slot khi không ai đánh.
    if (process.env.MOCK_TEST !== "1" || process.env.BATTLE_PRESTART === "1") require("./battle/pool").start();
    HOTFIX.logStatus();
  });
}).catch((e) => {
  console.error("DB connection failed: " + e.message);
  console.error("Check " + db.envPath + " and run: node db/migrate.js");
  process.exit(1);
});
