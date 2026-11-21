// Shared harness for the T7b end-to-end tests (mail, gift code, server status): one Postgres schema,
// one game mock and one admin console per test file, plus WS/RPC and admin-HTTP helpers.
//
// Mỗi test tự tạo + DROP schema riêng (mặc định j9b, đổi bằng T7B_SCHEMA) và dùng cổng riêng
// (T7B_MOCK_PORT 8906 / T7B_ADMIN_PORT 8896) để không đụng 8899/8890/8080 của người dùng hay
// 8902/8903 của job khác.
//
// File này KHÔNG phải một test: nó nằm ngoài work/tools/tests/ để regress không chạy nó trực tiếp.
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../server/db/config"));
const PORTS = require("./ports");

const SERVER = path.join(__dirname, "../server");
const ADMIN_DIR = path.join(__dirname, "../admin");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pg(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}

async function sql(text, params, schema) {
  const c = pg(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

class Harness {
  constructor(opts) {
    const o = opts || {};
    // Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js): nhiều job chạy song song, mỗi
    // job một cổng/schema. Không hard-code cổng nào ở đây.
    this.schema = o.schema || PORTS.schema("t7b", process.env.T7B_SCHEMA);
    this.mockPort = Number(o.mockPort || PORTS.mockPort(0, "T7B_MOCK_PORT"));
    this.adminPort = Number(o.adminPort || PORTS.adminPort(0, "T7B_ADMIN_PORT"));
    this.mock = "http://127.0.0.1:" + this.mockPort;
    this.adminBase = "http://127.0.0.1:" + this.adminPort;
    this.pgoptions = "-c search_path=" + this.schema + ",public";
    this.pass = 0;
    this.fail = 0;
    this.failures = [];
    this.mockSvc = null;
    this.adminSvc = null;
    this.ws = null;
  }

  sleep(ms) { return sleep(ms); }

  check(name, cond, detail) {
    if (cond) { this.pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
    else { this.fail += 1; this.failures.push(name); console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
    return !!cond;
  }

  env(extra) {
    // T45d: test cũ kiểm ngữ nghĩa chốt bằng reply đồng bộ có biên bản (BATTLE_SYNC_REPLY=1, chỉ MOCK_TEST); t45g/click dùng hybrid thật.
    return Object.assign({ BATTLE_SYNC_REPLY: "1", BATTLE_CLIENT_WAIT_MS: "1500" }, process.env, {
      PGDATABASE: PORTS.testDatabase(), PGOPTIONS: this.pgoptions,
    }, extra);
  }

  // Schema sạch + migration + một tài khoản owner cho console.
  async prepare(password) {
    await sql("DROP SCHEMA IF EXISTS " + this.schema + " CASCADE");
    await sql("CREATE SCHEMA " + this.schema);
    const { execFileSync } = require("child_process");
    execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: this.env({}), encoding: "utf8", timeout: 180000 });
    this.ownerUser = "t7b_owner";
    this.ownerPass = password || "t7b-test-1234";
    execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), this.ownerUser, "owner"], {
      env: this.env({ ADMIN_PASSWORD: this.ownerPass }), encoding: "utf8", timeout: 60000,
    });
    this.api = new Api(this.adminBase);
  }

  // Đăng nhập console (sau khi startAdmin() đã lên).
  async loginAdmin() {
    const login = await this.api.post("/api/login", { username: this.ownerUser, password: this.ownerPass });
    if (login.status !== 200) throw new Error("đăng nhập console thất bại: " + JSON.stringify(login.body));
    return login.body;
  }

  async startMock(extraEnv) {
    const logs = [];
    const child = spawn(process.execPath, [path.join(this.serverDir || SERVER, "index.js")], {
      cwd: this.serverDir || undefined,
      env: this.env(Object.assign({ MOCK_PORT: String(this.mockPort), MOCK_TEST: "1", MOCK_RESET: "0" }, extraEnv || {})),
      stdio: ["ignore", "pipe", "pipe"],
    });
    // MOCK_LOG=<file>: chép log mock ra file (soi dòng [coboss] tran/tu_choi… khi test qua mà vẫn muốn xem log).
    const mlog = process.env.MOCK_LOG ? require("fs").createWriteStream(process.env.MOCK_LOG, { flags: "a" }) : null;
    child.stdout.on("data", (c) => { logs.push(String(c)); if (mlog) mlog.write(c); });
    child.stderr.on("data", (c) => { logs.push(String(c)); if (mlog) mlog.write(c); });
    process.on("exit", () => { try { child.kill("SIGKILL"); } catch (e) { /* đã thoát */ } });   // J308b: test thoát (kể cả process.exit/lỗi) KHÔNG để mock mồ côi 100% CPU
    for (let i = 0; i < 200; i += 1) {
      await sleep(100);
      try {
        const r = await fetch(this.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" });
        if (r.ok) { this.mockSvc = { child, logs }; return this.mockSvc; }
      } catch (e) { /* chưa lên */ }
    }
    throw new Error("mock không lên ở " + this.mockPort + ":\n" + logs.join("").slice(-1200));
  }

  async stopMock() {
    if (!this.mockSvc) return;
    try { await fetch(this.mock + "/__shutdown"); } catch (e) { /* không cần */ }
    const svc = this.mockSvc;
    this.mockSvc = null;
    await new Promise((r) => {
      const t = setTimeout(() => { svc.child.kill("SIGKILL"); r(); }, 4000);
      svc.child.on("exit", () => { clearTimeout(t); r(); });
    });
  }

  async startAdmin(extraEnv) {
    const logs = [];
    const child = spawn(process.execPath, [path.join(ADMIN_DIR, "server.js")], {
      env: this.env(Object.assign({ ADMIN_PORT: String(this.adminPort) }, extraEnv || {})),
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (c) => logs.push(String(c)));
    child.stderr.on("data", (c) => logs.push(String(c)));
    process.on("exit", () => { try { child.kill("SIGKILL"); } catch (e) { /* đã thoát */ } });   // J308b: test thoát (kể cả process.exit/lỗi) KHÔNG để mock mồ côi 100% CPU
    for (let i = 0; i < 200; i += 1) {
      await sleep(100);
      try { if ((await fetch(this.adminBase + "/api/me")).status === 401) { this.adminSvc = { child, logs }; return this.adminSvc; } } catch (e) { /* chưa lên */ }
    }
    throw new Error("console không lên ở " + this.adminPort + ":\n" + logs.join("").slice(-1200));
  }

  async stopAdmin() {
    if (!this.adminSvc) return;
    const svc = this.adminSvc;
    this.adminSvc = null;
    svc.child.kill("SIGTERM");
    await new Promise((r) => {
      const t = setTimeout(() => { svc.child.kill("SIGKILL"); r(); }, 3000);
      svc.child.on("exit", () => { clearTimeout(t); r(); });
    });
  }

  // ---------- game side ----------
  async connect() {
    const ws = await new Promise((resolve, reject) => {
      const s = new WebSocket("ws://127.0.0.1:" + this.mockPort + "/rpc");
      s.messages = [];
      s.closed = false;
      s.on("message", (raw) => { try { s.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
      s.on("close", () => { s.closed = true; });
      s.on("open", () => resolve(s));
      s.on("error", reject);
      setTimeout(() => reject(new Error("ws timeout")), 5000);
    });
    this.ws = ws;
    return ws;
  }

  async waitFor(pred, label, ms, ws) {
    const sock = ws || this.ws;
    const end = Date.now() + (ms || 8000);
    while (Date.now() < end) {
      const i = sock.messages.findIndex(pred);
      if (i >= 0) return sock.messages.splice(i, 1)[0];
      await sleep(70);
    }
    throw new Error("không nhận được " + label + " trong " + (ms || 8000) + "ms");
  }

  async rpc(func_name, params, ws) {
    const sock = ws || this.ws;
    sock.send(JSON.stringify({ func_name, params: params || [] }));
    return this.waitFor((p) => p.func_name === func_name, "reply " + func_name, 8000, sock);
  }

  // Đăng ký + vào game; trả {accountId, sessionKey, username, password, characterId}.
  async playAs(serverId, prefix) {
    const username = (prefix || "t7b") + "_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    const password = "pw_" + Math.random().toString(36).slice(2, 10);
    const reg = await (await fetch(this.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
    if (!reg || !reg[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(reg));
    const ws = await this.connect();
    ws.send(JSON.stringify({ func_name: "Login", params: [Number(reg[0]), reg[1], serverId || 1] }));
    const login = await this.waitFor((p) => p.func_name === "Login", "reply Login", 8000, ws);
    if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
    await this.rpc("PlayerInfo", [], ws);
    return {
      accountId: Number(reg[0]), sessionKey: reg[1], username, password,
      characterId: Number(login.data.player_id), ws,
    };
  }

  async finish() {
    if (this.ws) { try { this.ws.close(); } catch (e) { /* đã đóng */ } }
    await this.stopMock();
    await this.stopAdmin();
    await sql("DROP SCHEMA IF EXISTS " + this.schema + " CASCADE");
    console.log("\nTỔNG: " + this.pass + " PASS / " + this.fail + " FAIL");
    if (this.fail) console.log("Chi tiết lỗi:\n - " + this.failures.join("\n - "));
    process.exit(this.fail ? 1 : 0);
  }
}

// Admin HTTP client giữ cookie phiên (HttpOnly) như trình duyệt.
class Api {
  constructor(base) { this.base = base; this.cookie = ""; }
  async call(method, p, body) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(this.base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) {
      const first = String(c).split(";")[0];
      if (first.startsWith("ninja_admin_session=")) this.cookie = first;
    }
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, body: json };
  }
  get(p) { return this.call("GET", p); }
  post(p, b) { return this.call("POST", p, b || {}); }
}

module.exports = { Harness, Api, sql, pg, sleep, SERVER, ADMIN_DIR };
