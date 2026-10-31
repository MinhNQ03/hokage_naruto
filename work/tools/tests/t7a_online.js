// T7a (review điểm d) — admin đổi tiền cho nhân vật ĐANG ONLINE phải tới tay người chơi và KHÔNG bị
// lệnh kế tiếp của người chơi ghi đè:
//   1. người chơi WS Login (MOCK_PORT=8903) -> admin thấy online=true;
//   2. admin cộng 1.000 vàng -> client nhận PlayerAttr có gold + 1.000 (không cần đăng nhập lại);
//   3. người chơi chạy lệnh khác (SetLastGuide) -> DB vẫn gold + 1.000 (không bị ghi đè), ledger có
//      dòng source='admin' + admin_id + params.audit_id, hàng đợi admin_pending = applied;
//   4. restart mock thật (/__shutdown rồi khởi động lại) -> Đăng nhập lại vẫn gold + 1.000;
//   5. admin khoá tài khoản -> socket đang mở bị ngắt với lỗi code 4.
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7a_online.js
// Cô lập: schema riêng t<MOCK_PORT>_t7a, cổng mock = MOCK_PORT+105, console = MOCK_PORT+205
// (work/tools/ports.js) — không đụng cổng của người dùng hay job khác. Script tự DROP schema khi xong.
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js), không hard-code: nhiều job chạy
// song song, mỗi job một cổng/schema.
const SCHEMA = PORTS.schema("t7a", process.env.T7A_SCHEMA);
const MOCK_PORT = PORTS.mockPort(5, "T7A_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(5, "T7A_ADMIN_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const ADMIN = "http://127.0.0.1:" + ADMIN_PORT;
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}

async function sql(text, params, schema) {
  const c = pg(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

function env(extra) {
  return Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE || "ninja_test", PGOPTIONS }, extra);
}

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET=0: test tự quản dữ liệu của mình (reset.sh của regress sẽ xoá sạch schema khi restart).
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}

async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 4000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

async function startAdmin() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(ADMIN_DIR, "server.js")], {
    env: env({ ADMIN_PORT: String(ADMIN_PORT) }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try { if ((await fetch(ADMIN + "/api/me")).status === 401) return { child, logs }; } catch (e) { /* chưa lên */ }
  }
  throw new Error("admin console không lên ở " + ADMIN_PORT + ":\n" + logs.join("").slice(-800));
}

function wsConnect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc");
    ws.messages = [];
    ws.closed = false;
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("close", () => { ws.closed = true; });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 5000);
  });
}

async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 6000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(80);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 6000) + "ms");
}

function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}

class Api {
  constructor() { this.cookie = ""; }
  async call(method, p, body) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(ADMIN + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) { const first = String(c).split(";")[0]; if (first.startsWith("ninja_admin_session=")) this.cookie = first; }
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, body: json };
  }
  get(p) { return this.call("GET", p); }
  post(p, b) { return this.call("POST", p, b || {}); }
}

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  // Migration cho schema riêng (node db/migrate.js với search_path của schema đó).
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });

  // Tài khoản quản trị cho schema này (CLI của admin, mật khẩu qua biến môi trường).
  const adminUser = "t7a_online_owner";
  const adminPass = "online-test-1234";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: adminPass }), encoding: "utf8", timeout: 60000,
  });

  let mock = await startMock();
  const adminSvc = await startAdmin();
  let ws = null;
  let accountId = 0;
  let charId = 0;
  try {
    const api = new Api();
    const loginAdmin = await api.post("/api/login", { username: adminUser, password: adminPass });
    check("đăng nhập console quản trị", loginAdmin.status === 200, "status=" + loginAdmin.status);

    // ---------- 1. người chơi vào game ----------
    const username = "t7a_online_" + Date.now();
    const password = "pw_online_1234";
    const reg = await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) });
    const regBody = await reg.json();
    accountId = Number(regBody[0]);
    check("đăng ký tài khoản game qua /auth", accountId > 0 && !!regBody[1], JSON.stringify(regBody).slice(0, 60));

    ws = await wsConnect();
    ws.send(JSON.stringify({ func_name: "Login", params: [accountId, regBody[1], 1] }));
    const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
    charId = Number(login.data && login.data.player_id);
    check("vào game được (có id nhân vật)", charId > 0, "player_id=" + charId);
    await rpc(ws, "PlayerInfo", []);      // như client thật: gửi PlayerInfo trước khi nhận push

    const online = await sql("SELECT online_at FROM characters WHERE id = $1", [charId], SCHEMA);
    check("game đánh dấu characters.online_at khi Login", !!online[0] && !!online[0].online_at, JSON.stringify(online[0]));

    let detail = await api.get("/api/characters/" + charId);
    check("admin thấy nhân vật đang online", detail.body && detail.body.character && detail.body.character.online === true,
      "online=" + (detail.body && detail.body.character && detail.body.character.online));

    // ---------- 1b. tìm kiếm của console trên schema dùng shim citext ----------
    // T4a tạo shim `citext` bằng domain COLLATE ... deterministic = false cho schema riêng (giống
    // citext của PostgreSQL 17+). Postgres TỪ CHỐI `ILIKE` trên cột như vậy, nên mọi ô tìm kiếm của
    // console phải so trên `::text` — nếu không, cả trang Tài khoản/Tiền & Thể lực/Hộp thư/Battle Pass/
    // Lịch sử trả 500 ngay khi GM gõ tìm.
    const frag = encodeURIComponent(username.slice(-8));
    for (const [path, label] of [
      ["/api/characters?q=" + frag, "Tài khoản/Tiền & Thể lực: tìm nhân vật theo tên tài khoản"],
      ["/api/accounts?q=" + frag, "Tài khoản: tìm tài khoản theo username"],
      ["/api/battlepass?q=" + frag, "Quà Battle Pass: tìm nhân vật theo tên tài khoản"],
      ["/api/mail?q=" + frag, "Hộp thư: tìm nhân vật theo tên tài khoản"],
      ["/api/audit?admin=" + encodeURIComponent(String(adminUser).slice(-6)), "Lịch sử: lọc theo tên quản trị viên"],
    ]) {
      const r = await api.get(path);
      const tail = adminSvc.logs.join("").split("\n").filter(Boolean).slice(-8).join(" | ");
      check("tìm kiếm console không lỗi trên cột citext (schema shim): " + label, r.status === 200,
        "status=" + r.status + (r.status !== 200 ? " " + JSON.stringify(r.body) + " | " + tail : ""));
    }

    // ---------- 2. admin cộng 1.000 vàng -> client nhận PlayerAttr ----------
    const goldBefore = Number((await sql("SELECT gold FROM characters WHERE id = $1", [charId], SCHEMA))[0].gold);
    ws.messages.length = 0;
    const adjust = await api.post("/api/characters/" + charId + "/adjust", { gold: 1000, reason: "Đền bù sự cố cho người chơi đang online" });
    check("admin cộng 1.000 vàng -> mode=queued (nhân vật online)", adjust.status === 200 && adjust.body.mode === "queued",
      "status=" + adjust.status + " mode=" + (adjust.body && adjust.body.mode));
    const push = await waitFor(ws, (p) => p.func_name === "PlayerAttr" && p.data && p.data.gold === goldBefore + 1000, "PlayerAttr gold+1000");
    check("client nhận PlayerAttr gold + 1.000 (HUD đổi ngay, không cần đăng nhập lại)",
      push.data.gold === goldBefore + 1000, goldBefore + " -> " + push.data.gold);

    // hàng đợi phải được đánh dấu applied và ledger có dòng source='admin'
    let appliedRow = null;
    for (let i = 0; i < 60; i += 1) {
      const rows = await sql("SELECT id, status, delta FROM admin_pending_changes WHERE character_id = $1 ORDER BY id DESC LIMIT 1", [charId], SCHEMA);
      appliedRow = rows[0] || null;
      if (appliedRow && appliedRow.status === "applied") break;
      await sleep(100);
    }
    check("hàng đợi admin_pending được đánh dấu applied", !!appliedRow && appliedRow.status === "applied", JSON.stringify(appliedRow));
    const adminLedger = await sql(
      "SELECT kind, delta, before, after, source, admin_id, params FROM ledger WHERE character_id = $1 AND cmd = 'admin_adjust' ORDER BY id DESC LIMIT 1",
      [charId], SCHEMA);
    check("ledger do game ghi: source='admin', đúng delta/before/after, có admin_id + audit_id",
      adminLedger.length === 1 && adminLedger[0].source === "admin" && Number(adminLedger[0].delta) === 1000 &&
      Number(adminLedger[0].before) === goldBefore && Number(adminLedger[0].after) === goldBefore + 1000 &&
      Number(adminLedger[0].admin_id) > 0 && Number(adminLedger[0].params.audit_id) === adjust.body.audit.id,
      JSON.stringify(adminLedger[0]));

    // ---------- 3. lệnh kế tiếp của NGƯỜI CHƠI không được ghi đè ----------
    const guideReply = await rpc(ws, "SetLastGuide", [13]);
    check("người chơi chạy lệnh khác (SetLastGuide) thành công", guideReply.data && Number(guideReply.data.lastGuideId) === 13, JSON.stringify(guideReply.data || guideReply.error));
    let afterCmd = null;
    for (let i = 0; i < 80; i += 1) {
      const rows = await sql("SELECT gold, data->>'guide' AS guide FROM characters WHERE id = $1", [charId], SCHEMA);
      afterCmd = rows[0];
      const guideRow = await sql("SELECT 1 FROM ledger WHERE character_id = $1 AND cmd = 'SetLastGuide' LIMIT 1", [charId], SCHEMA);
      if (afterCmd && Number(afterCmd.guide) === 13 && guideRow.length) break;
      await sleep(100);
    }
    check("DB giữ +1.000 vàng sau khi người chơi chạy lệnh khác (không bị ghi đè)",
      !!afterCmd && Number(afterCmd.gold) === goldBefore + 1000, JSON.stringify(afterCmd));

    // ---------- 4. restart mock thật rồi đăng nhập lại ----------
    await stopMock(mock);
    mock = await startMock();
    const afterRestart = Number((await sql("SELECT gold FROM characters WHERE id = $1", [charId], SCHEMA))[0].gold);
    check("sau restart mock: DB vẫn gold + 1.000", afterRestart === goldBefore + 1000, "gold=" + afterRestart);

    // Socket cũ chết theo tiến trình vừa restart: mở kết nối mới như người chơi mở lại game.
    try { ws.close(); } catch (e) { /* đã đóng */ }
    ws = await wsConnect();
    const signin = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) })).json();
    ws.send(JSON.stringify({ func_name: "Login", params: [Number(signin[0]), signin[1], 1] }));
    const login2 = await waitFor(ws, (p) => p.func_name === "Login", "reply Login sau restart");
    check("đăng nhập lại sau restart được", !!(login2.data && login2.data.player_id), JSON.stringify(login2.data || login2.error));
    const info = await rpc(ws, "PlayerInfo", []);
    const goldAfterLogin = Number(info.data && info.data.player_attr && info.data.player_attr.gold);
    check("state nạp lại từ DB có gold + 1.000", goldAfterLogin === goldBefore + 1000, "gold=" + goldAfterLogin);

    // ---------- 5. khoá tài khoản -> ngắt socket ----------
    const ban = await api.post("/api/accounts/" + accountId + "/ban", { reason: "Kiểm thử ngắt kết nối", days: 2 });
    check("admin khoá tài khoản -> 200", ban.status === 200, "status=" + ban.status);
    const kick = await waitFor(ws, (p) => p.func_name === "Login" && p.error && p.error.code === 4, "gói Login lỗi 4");
    check("người chơi đang online nhận lỗi code 4 khi bị khoá", /Tài khoản đã bị khóa/.test(kick.error.msg), kick.error.msg);
    for (let i = 0; i < 60 && !ws.closed; i += 1) await sleep(100);
    check("socket của tài khoản bị khoá bị đóng", ws.closed === true);
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message);
  } finally {
    if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    adminSvc.child.kill("SIGTERM");
    await new Promise((r) => {
      const t = setTimeout(() => { adminSvc.child.kill("SIGKILL"); r(); }, 3000);
      adminSvc.child.on("exit", () => { clearTimeout(t); r(); });
    });
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
