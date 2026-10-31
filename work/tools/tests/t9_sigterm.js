// T9 regression: stopping the game process must NOT lose a command the player already saw succeed.
//
// Loại lỗi: "tiến trình game dừng (systemd gửi SIGTERM mỗi lần deploy/restart) trong khi tầng lưu còn
// lần ghi chưa xong → lần đăng nhập sau người chơi thấy dữ liệu CŨ (mất đồ/vàng/bước tutorial vừa nhận)".
// Trước T9 index.js không có handler SIGTERM: Node thoát ngay, mọi lần ghi đang chờ mất sạch.
//
// Cách kiểm (không cần VPS):
//  1. schema cô lập tự tạo trong PGDATABASE (mặc định ninja_test), mock chạy ở cổng riêng suy từ
//     MOCK_PORT (work/tools/ports.js) — không đụng 8899/8890/8080 của người dùng.
//  2. người chơi đăng ký + Login, gửi một lệnh đổi state bền (SetLastGuide) rồi nhận reply → SIGTERM
//     NGAY (không chờ tầng lưu). Phải thoát trong hạn, exit 0, và sau khi khởi động lại dữ liệu còn.
//  3. ca khó hơn: gửi lệnh rồi SIGTERM trong CÙNG một tick (lệnh có thể chưa kịp chạy). Sau khi khởi
//     động lại state phải là "đã áp dụng" hoặc "chưa áp dụng" — KHÔNG được nửa vời; nếu đã áp dụng thì
//     ledger phải có đúng dòng của lệnh đó (một transaction, không ghi dở).
//
// Chạy: MOCK_PORT=8912 PGDATABASE=ninja_test node work/tools/tests/t9_sigterm.js
const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORTS = require("../ports");

const SERVER_DIR = path.join(__dirname, "../../server");
const REPORT_DIR = path.join(__dirname, "../reports/T9");
const MOCK_LOG = path.join(REPORT_DIR, "t9_sigterm_mock.log");
const PORT = Number(process.env.T9_MOCK_PORT || 0) || PORTS.mockPort(60, "T9_MOCK_PORT");
const SCHEMA = PORTS.schema("sigterm", process.env.T9_SCHEMA);
// Hạn chờ tầng lưu (index.js: STOP_GRACE_MS). Test hạ xuống để một lần treo không giữ job 15 s.
const GRACE = Number(process.env.STOP_GRACE_MS || 15000);

const { Client } = require(path.join(SERVER_DIR, "node_modules/pg"));
const cfg = require(path.join(SERVER_DIR, "db/config")).cfg;

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- schema riêng (cô lập với job khác trên cùng máy) ----------
const PGOptions = "-c search_path=" + SCHEMA + ",public";
async function freshSchema() {
  const c = new Client({
    host: cfg.PGHOST || "127.0.0.1", port: Number(cfg.PGPORT) || 5432,
    database: cfg.PGDATABASE, user: cfg.PGUSER, password: cfg.PGPASSWORD,
  });
  await c.connect();
  try {
    if (!/_test$/.test(String(cfg.PGDATABASE || ""))) throw new Error("chỉ dùng DB *_test (PGDATABASE=" + cfg.PGDATABASE + ")");
    await c.query('DROP SCHEMA IF EXISTS "' + SCHEMA + '" CASCADE');
    await c.query('CREATE SCHEMA "' + SCHEMA + '"');
  } finally { await c.end(); }
}

// ---------- tiến trình mock ----------
function httpCall(method, urlPath) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: urlPath, method }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res({ code: r.statusCode, body: d }));
    });
    req.on("error", () => res({ code: 0, body: "" }));
    req.end();
  });
}

async function waitReady(timeoutMs = 25000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if ((await httpCall("GET", "/static/clientConfigData.json")).code === 200) return true;
    await sleep(150);
  }
  return false;
}

function startMock() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const env = Object.assign({}, process.env, {
    MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "0",
    PGDATABASE: cfg.PGDATABASE, PGOPTIONS: PGOptions, STOP_GRACE_MS: String(GRACE),
  });
  const out = fs.openSync(MOCK_LOG, "a");
  fs.writeSync(out, "\n=== " + new Date().toISOString() + " start :" + PORT + " schema " + SCHEMA + " ===\n");
  const child = spawn(process.execPath, ["index.js"], { cwd: SERVER_DIR, env, stdio: ["ignore", out, out] });
  const gone = new Promise((r) => child.on("exit", (code, sig) => r({ code, sig, at: Date.now() })));
  current = child;
  return { child, gone };
}

// Không để tiến trình mồ côi chiếm cổng nếu test chết giữa chừng.
let current = null;
process.on("exit", () => {
  try { if (current && current.exitCode === null) current.kill("SIGTERM"); } catch (_) { /* đã thoát */ }
});

// SIGTERM tới lúc tiến trình thoát: đo bằng chứng "chờ ghi xong rồi thoát" chứ không bị SIGKILL.
async function sigtermAndWait(mock, timeoutMs) {
  const t0 = Date.now();
  mock.child.kill("SIGTERM");
  const done = await Promise.race([mock.gone, sleep(timeoutMs).then(() => null)]);
  return { done, ms: Date.now() - t0 };
}

// ---------- /auth + WS ----------
async function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

const PUSHES = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  let pending = null;
  let onReply = null;   // hook: chạy NGAY khi frame trả lời của lệnh tới (trước mọi xử lý khác)
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSHES.indexOf(pkg.func_name) >= 0) return;
    const hook = onReply; onReply = null;
    if (hook) hook(pkg);
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ask = (fn, params) => new Promise((res) => {
    const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 8000);
    pending = (pkg) => { clearTimeout(timer); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  return new Promise((r) => ws.on("open", () => r({ ws, ask, nextReply: (fn) => { onReply = fn; } })));
}

// ---------- Postgres reads (schema riêng) ----------
async function dbQuery(sql, params) {
  const c = new Client({
    host: cfg.PGHOST || "127.0.0.1", port: Number(cfg.PGPORT) || 5432,
    database: cfg.PGDATABASE, user: cfg.PGUSER, password: cfg.PGPASSWORD, options: PGOptions,
  });
  await c.connect();
  try { return (await c.query(sql, params)).rows; } finally { await c.end(); }
}

async function guideInDb(id) {
  const rows = await dbQuery("SELECT data->>'guide' AS g FROM characters WHERE id = $1", [id]);
  return rows.length ? Number(rows[0].g) : null;
}

async function ledgerCount(id, cmd) {
  const rows = await dbQuery("SELECT count(*)::int AS n FROM ledger WHERE character_id = $1 AND cmd = $2", [id, cmd]);
  return rows[0].n;
}

(async () => {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  console.log("# T9 SIGTERM — cổng " + PORT + ", DB " + cfg.PGDATABASE + ", schema " + SCHEMA + ", grace " + GRACE + "ms");

  await freshSchema();
  check(true, "tạo schema cô lập " + SCHEMA + " trong " + cfg.PGDATABASE);
  // Migration vào đúng schema đó (bảng + ledger + schema_migrations) — như `node db/migrate.js` trên VPS.
  const mig = execFileSync(process.execPath, [path.join(SERVER_DIR, "db/migrate.js")], {
    env: Object.assign({}, process.env, { PGDATABASE: cfg.PGDATABASE, PGOPTIONS: PGOptions }),
    encoding: "utf8",
  });
  fs.writeFileSync(path.join(REPORT_DIR, "t9_sigterm_migrate.log"), mig);
  check(/migrations up to date/.test(mig), "migrate chạy trên schema mới (" + (mig.trim().split("\n").pop() || "") + ")");

  let mock = startMock();
  check(await waitReady(), "mock khởi động ở cổng " + PORT + " (" + SCHEMA + ")");

  const stamp = Date.now();
  const user = "t9sig_" + stamp, pw = "pw" + stamp;
  const sg = await auth("signup", [user, pw]);
  check(sg && sg.length === 2, "tạo tài khoản mới");
  const sock = await connect();
  const login = await sock.ask("Login", [sg[0], sg[1], 1]);
  const id = login.data && login.data.player_id;
  check(id > 0, "đăng nhập, có id nhân vật " + id);
  const g0 = (await sock.ask("GetLastGuide", [])).data;
  check(Number(g0.lastGuideId) === 0, "bước tutorial ban đầu = 0");

  // ---------- 1. nhận reply rồi SIGTERM ngay ----------
  sock.nextReply(() => sock.ws.terminate());   // người chơi thấy trả lời xong là mất kết nối (deploy)
  const replied = await sock.ask("SetLastGuide", [7]);
  check(replied.data && Number(replied.data.lastGuideId) === 7, "lệnh SetLastGuide[7] đã trả lời thành công");
  const stop1 = await sigtermAndWait(mock, GRACE + 8000);
  check(!!stop1.done, "tiến trình thoát sau SIGTERM (" + stop1.ms + "ms)");
  check(stop1.done && stop1.done.code === 0,
    "thoát êm (exit " + (stop1.done && stop1.done.code) + "), không bị SIGKILL — tầng lưu đã ghi xong");
  const log1 = fs.readFileSync(MOCK_LOG, "utf8");
  check(log1.indexOf("[stop] SIGTERM") >= 0 && log1.indexOf("đã ghi xong, thoát") >= 0,
    "log có \"[stop] SIGTERM … đã ghi xong, thoát\"");
  check(await guideInDb(id) === 7, "DB đã có guide = 7 ngay sau khi tiến trình thoát");

  // ---------- 2. khởi động lại: dữ liệu còn ----------
  mock = startMock();
  check(await waitReady(), "mock khởi động lại (tiến trình mới, không reset DB)");
  const again = await auth("signin", [user, pw]);
  check(again && again.length === 2, "đăng nhập lại qua /auth (signin)");
  const sock2 = await connect();
  const l2 = await sock2.ask("Login", [again[0], again[1], 1]);
  check(l2.data && l2.data.player_id === id, "Login trả lại đúng nhân vật cũ");
  const g1 = (await sock2.ask("GetLastGuide", [])).data;
  check(Number(g1.lastGuideId) === 7, "bước tutorial = 7 sau restart → lệnh cuối trước SIGTERM KHÔNG mất");
  check(await ledgerCount(id, "SetLastGuide") === 1, "ledger có đúng 1 dòng SetLastGuide (không ghi trùng)");

  // ---------- 3. SIGTERM trong cùng tick với lệnh đang gửi ----------
  sock2.ws.send(JSON.stringify({ func_name: "SetLastGuide", params: [9] }));
  const stop2 = await sigtermAndWait(mock, GRACE + 8000);   // chưa chờ reply
  check(!!stop2.done && stop2.done.code === 0,
    "SIGTERM giữa lúc lệnh đang chạy: vẫn thoát êm (exit " + (stop2.done && stop2.done.code) + ", " + stop2.ms + "ms)");

  mock = startMock();
  check(await waitReady(), "mock khởi động lại lần 2");
  const again2 = await auth("signin", [user, pw]);
  const sock3 = await connect();
  const l3 = await sock3.ask("Login", [again2[0], again2[1], 1]);
  check(l3.data && l3.data.player_id === id, "đăng nhập lại lần 3");
  const g2 = Number((await sock3.ask("GetLastGuide", [])).data.lastGuideId);
  const rows9 = await ledgerCount(id, "SetLastGuide");
  check(g2 === 7 || g2 === 9,
    "state KHÔNG nửa vời sau SIGTERM giữa lệnh: guide = " + g2 + " (7 = lệnh chưa chạy, 9 = đã áp dụng)");
  check((g2 === 9) === (rows9 === 2),
    "guide và ledger khớp nhau (guide " + g2 + ", " + rows9 + " dòng SetLastGuide) → không ghi dở");
  if (g2 === 9) check(await guideInDb(id) === 9, "lệnh chạy trước SIGTERM cũng đã xuống DB");

  // ---------- 4. dọn: đóng socket + dừng tiến trình ----------
  sock2.ws.terminate();
  sock3.ws.terminate();
  const stop3 = await sigtermAndWait(mock, GRACE + 8000);
  check(!!stop3.done, "lần dừng cuối bằng SIGTERM vẫn thoát (" + stop3.ms + "ms)");

  console.log("\n" + (fails ? "FAIL " + fails + " mục" : "PASS tất cả") + " — log mock: " + MOCK_LOG);
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.error("FAIL ngoại lệ: " + (e && e.stack || e));
  process.exit(1);
});
