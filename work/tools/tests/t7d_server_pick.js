// T7d — người chơi CHỌN server như client thật: client gắn id server vào URL WebSocket (ServerInfo.js
// "/rpc?sid=<id>") còn Login gửi [userId, sessionKey, playerId] (params[2] = id NHÂN VẬT, 0 khi mới).
// Trước đây server đọc params[2] làm id server ⇒ chọn S2/S3 vẫn vào S1, và đóng S2/S3 trên admin không
// chặn được ai. Kiểm: ?sid=2 tạo nhân vật ở S2; ?sid=3 khi S3 đóng -> Login lỗi 5; S1 vẫn vào; tool cũ
// (không sid, params[2] = id server) vẫn chạy; danh sách server trả serverip KHÔNG kèm sid (client tự gắn).
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7d_server_pick.js
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js), không hard-code: nhiều job chạy
// song song, mỗi job một cổng/schema.
const SCHEMA = PORTS.schema("t7d", process.env.T7D_SCHEMA);
const MOCK_PORT = PORTS.mockPort(12, "T7D_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(12, "T7D_ADMIN_PORT");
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
    // Cửa sổ "vừa Login" của lib/online.js mặc định 60 s: rút còn 1 s để test đi đúng nhánh offline.
    env: env({ ADMIN_PORT: String(ADMIN_PORT), ADMIN_LOGIN_RACE_SEC: "1" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try { if ((await fetch(ADMIN + "/api/me")).status === 401) return { child, logs }; } catch (e) { /* chưa lên */ }
  }
  throw new Error("admin console không lên ở " + ADMIN_PORT + ":\n" + logs.join("").slice(-800));
}

function wsConnect(sid) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc" + (sid ? "?sid=" + sid : ""));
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


async function signupLogin(sid, third) {
  const u = "t7d_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw_t7d_1234"]) })).json();
  const ws = await wsConnect(sid);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(reg[0]), reg[1], third] }));
  const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  return { ws, login, accountId: Number(reg[0]) };
}

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
  const mock = await startMock();
  const open = [];
  try {
    const list = await (await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" })).json();
    check("danh sách server có 3 server", list.servers && list.servers.length === 3);

    // client thật: ?sid=2, params[2] = 0 (chưa có nhân vật)
    let r = await signupLogin(2, 0); open.push(r.ws);
    let rows = await sql("SELECT server_id FROM characters WHERE account_id = $1", [r.accountId], SCHEMA);
    check("chọn S2 (?sid=2, params[2]=0) -> nhân vật nằm ở S2", !r.login.error && rows.length === 1 && Number(rows[0].server_id) === 2,
      JSON.stringify({ err: r.login.error, rows }));

    const pid = Number(r.login.data && r.login.data.player_id);

    // đóng S3 -> Login vào S3 bị chặn mã 5
    await sql("UPDATE servers SET status = 'closed' WHERE id = 3", [], SCHEMA);
    r = await signupLogin(3, 0); open.push(r.ws);
    check("S3 đã đóng (?sid=3) -> Login lỗi mã 5 'Máy chủ đã đóng'", r.login.error && r.login.error.code === 5 && /đóng/.test(r.login.error.msg), JSON.stringify(r.login.error));
    rows = await sql("SELECT 1 FROM characters WHERE account_id = $1", [r.accountId], SCHEMA);
    check("S3 đóng -> không tạo nhân vật nào", rows.length === 0);

    // params[2] = 3 (id nhân vật trùng số server) nhưng ?sid=1 -> vào S1, không bị coi là S3
    r = await signupLogin(1, 3); open.push(r.ws);
    rows = await sql("SELECT server_id FROM characters WHERE account_id = $1", [r.accountId], SCHEMA);
    check("?sid=1 + params[2]=3 -> vào S1 (sid trong URL thắng)", !r.login.error && rows.length === 1 && Number(rows[0].server_id) === 1, JSON.stringify({ err: r.login.error, rows }));

    // tool/test cũ: không sid, params[2] = id server
    r = await signupLogin(0, 2); open.push(r.ws);
    rows = await sql("SELECT server_id FROM characters WHERE account_id = $1", [r.accountId], SCHEMA);
    check("tool cũ (không sid, params[2]=2) -> vẫn vào S2", !r.login.error && rows.length === 1 && Number(rows[0].server_id) === 2);
    check("có player_id ở lần vào S2 đầu", pid > 0, "player_id=" + pid);
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message);
  } finally {
    for (const w of open) { try { w.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
