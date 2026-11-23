// J379 — lớp chặn lạm dụng của server game (server/security.js + index.js), chạy mock thật với SEC_FORCE=1:
// lệnh trước Login bị từ chối (trừ Time), tên lệnh Object.prototype không chạy, gói rác không sập server,
// sai mật khẩu 10 lần ⇒ khoá tạm, tạo tài khoản / IP bị giới hạn, body /auth quá lớn ⇒ 413,
// gửi dồn dập / gói quá cỡ ⇒ đóng socket.
// Cách chạy: node work/tools/tests/t379_security.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t379", process.env.T379_SCHEMA);
const MOCK_PORT = PORTS.mockPort(37, "T379_MOCK_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const SERVER = path.join(__dirname, "../../server");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, cond, detail) => { if (cond) pass++; else fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : "")); };
async function sql(text) {
  const c = new PgClient({ host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD });
  await c.connect(); try { await c.query(text); } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);
const auth = async (api, body, ip) => {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
    headers: ip ? { "X-Forwarded-For": ip } : {} });
  const t = await r.text();
  try { return { status: r.status, j: JSON.parse(t) }; } catch (e) { return { status: r.status, j: t }; }
};
function openWs() {
  return new Promise((ok, no) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT);
    ws.msgs = []; ws.closed = false;
    ws.on("message", (m) => { try { ws.msgs.push(JSON.parse(String(m))); } catch (e) { /* bỏ */ } });
    ws.on("close", () => { ws.closed = true; });
    ws.on("open", () => ok(ws)); ws.on("error", no);
  });
}
async function waitFor(ws, pred, ms = 4000) {
  for (let i = 0; i < ms / 50; i++) { const m = ws.msgs.find(pred); if (m) return m; await sleep(50); }
  return null;
}

(async () => {
  let child;
  try {
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
    await sql("CREATE SCHEMA " + SCHEMA);
    execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
    child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
      env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0", SEC_FORCE: "1" }), stdio: ["ignore", "ignore", "ignore"] });
    for (let i = 0; i < 150; i++) { await sleep(100); try { if ((await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" })).ok) break; } catch (e) { /* chưa lên */ } }

    // 1. trước Login
    const w1 = await openWs();
    w1.send(JSON.stringify({ func_name: "PlayerInfo", params: [] }));
    w1.send(JSON.stringify({ func_name: "Time", params: [] }));
    const pi = await waitFor(w1, (p) => p.func_name === "PlayerInfo");
    const tm = await waitFor(w1, (p) => p.func_name === "Time");
    check("lệnh trước Login bị từ chối (code 6)", pi && pi.error && pi.error.code === 6, JSON.stringify(pi).slice(0, 80));
    check("Time trước Login vẫn trả lời", tm && !tm.error);
    // 2. gói rác + tên lệnh Object.prototype không làm sập
    for (const raw of ["null", "123", "[1,2]", "{\"func_name\":{}}", "{\"func_name\":\"constructor\"}"]) w1.send(raw);
    w1.close();
    const u = "t379_" + Date.now() % 1e6;
    const reg = await auth("signup", [u, "pw_t379_1234"]);
    const w2 = await openWs();
    w2.send(JSON.stringify({ func_name: "Login", params: [Number(reg.j[0]), reg.j[1], 0] }));
    const lg = await waitFor(w2, (p) => p.func_name === "Login", 8000);
    check("đăng nhập bình thường OK", lg && !lg.error, JSON.stringify(lg && lg.error));
    for (const n of ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"]) w2.send(JSON.stringify({ func_name: n, params: [] }));
    w2.send(JSON.stringify({ func_name: "Time", params: [] }));
    await sleep(500);
    check("tên lệnh Object.prototype không sập server", child.exitCode === null && !w2.closed);
    // 3. dồn dập ⇒ đóng socket
    for (let i = 0; i < 400; i++) w2.send(JSON.stringify({ func_name: "Time", params: [] }));
    await sleep(800);
    check("gửi 400 gói / 10s ⇒ đóng socket", w2.closed);
    // 4. gói quá cỡ ⇒ đóng
    const w3 = await openWs();
    const LIM = require("../../server/security.js").LIMITS.wsMaxPayload; // J382: 8 MB (biên bản trận tới 4 MB)
    w3.send(JSON.stringify({ func_name: "Time", params: ["x".repeat(LIM + 1024)] }));
    await sleep(1500);
    check("gói > " + (LIM >> 20) + " MB ⇒ đóng socket", w3.closed);
    // 4b. J382: gói 3 MB (cỡ biên bản ArenaFightReport p99 trên prod) KHÔNG bị cắt socket
    const w3b = await openWs();
    w3b.send(JSON.stringify({ func_name: "Time", params: ["x".repeat(3 * 1024 * 1024)] }));
    await sleep(1500);
    check("gói 3 MB (biên bản trận) ⇒ socket còn mở", !w3b.closed);
    try { w3b.close(); } catch (e) {}
    // 5. sai mật khẩu 10 lần ⇒ khoá tạm (kể cả mật khẩu đúng)
    for (let i = 0; i < 10; i++) await auth("signin", [u, "sai_" + i], "10.0.0." + (i + 1));
    const locked = await auth("signin", [u, "pw_t379_1234"], "10.0.1.1");
    check("sai 10 lần ⇒ đăng nhập đúng cũng bị khoá 15 phút", locked.j && locked.j.err_code === 429, JSON.stringify(locked.j).slice(0, 90));
    const other = await auth("signin", [u + "x", "a"], "10.0.1.2");
    check("tài khoản khác không bị khoá theo", !(other.j && other.j.err_code === 429));
    // 6. tạo tài khoản / IP
    let blocked = null;
    for (let i = 0; i < 22; i++) { const r = await auth("signup", ["t379s" + i + "_" + (Date.now() % 1e5), "pw_123456"], "10.9.9.9"); if (r.j && r.j.err_code === 429) { blocked = i; break; } }
    check("đăng ký > 20 tài khoản / IP / giờ ⇒ chặn", blocked === 20, "chặn ở lần " + blocked);
    const fresh = await auth("signup", ["t379z_" + (Date.now() % 1e5), "pw_123456"], "10.9.9.10");
    check("IP khác vẫn đăng ký được", Array.isArray(fresh.j));
    // 7. body quá lớn
    const big = await auth("signin", JSON.stringify(["a", "x".repeat(32 * 1024)]), "10.8.8.8").catch(() => ({ status: 413 }));
    check("body /auth 32 KB ⇒ 413", big.status === 413, "status " + big.status);
    check("server vẫn sống sau mọi phép thử", child.exitCode === null);
  } catch (e) {
    fail++; console.log("FAIL  lỗi chạy test: " + (e && e.stack));
  } finally {
    if (child) { try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* bỏ */ } setTimeout(() => child.kill("SIGKILL"), 3000); }
    try { await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE"); } catch (e) { /* bỏ */ }
    console.log(fail ? "FAIL " + fail + " / PASS " + pass : "ALL PASS " + pass);
    setTimeout(() => process.exit(fail ? 1 : 0), 3200);
  }
})();
