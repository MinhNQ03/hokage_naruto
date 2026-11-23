// J393 — nút Sửa mật mã: server đổi mật khẩu đếm sai mật khẩu cũ vào khoá 10 lần/15 phút, đổi xong huỷ phiên /auth cũ,
// mật khẩu mới đăng nhập được, mật khẩu cũ thì không; client SettingsView có nút cho tài khoản thường. Chạy: node work/tools/tests/t393_change_password.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t393", process.env.T393_SCHEMA);
const MOCK_PORT = PORTS.mockPort(16, "T393_MOCK_PORT");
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
const fs = require("fs");
const login = async (uid, key) => {
  const w = await openWs();
  w.send(JSON.stringify({ func_name: "Login", params: [Number(uid), key, 0] }));
  const lg = await waitFor(w, (p) => p.func_name === "Login", 8000);
  w.close();
  return lg;
};

(async () => {
  let child;
  try {
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
    await sql("CREATE SCHEMA " + SCHEMA);
    execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
    child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
      env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0", SEC_FORCE: "1" }), stdio: ["ignore", "ignore", "ignore"] });
    for (let i = 0; i < 150; i++) { await sleep(100); try { if ((await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" })).ok) break; } catch (e) { /* chưa lên */ } }

    const u = "t393u" + (Date.now() % 1e6), p1 = "pw_old_1234", p2 = "pw_new_5678";
    const reg = await auth("signup", [u, p1]);
    check("đăng ký OK", Array.isArray(reg.j), JSON.stringify(reg.j).slice(0, 80));
    const s1 = await auth("signin", [u, p1]);              // phiên "máy lạ" có trước khi đổi
    const bad = await auth("change_password", [u, "sai_mat_khau", p2]);
    check("mật khẩu cũ sai ⇒ từ chối code 3", bad.j && bad.j.err_code === 3, JSON.stringify(bad.j));
    const ok = await auth("change_password", [u, p1, p2]);
    check("đổi mật khẩu đúng ⇒ 1", Array.isArray(ok.j) && ok.j[0] === 1, JSON.stringify(ok.j));
    const oldIn = await auth("signin", [u, p1]);
    check("mật khẩu cũ không đăng nhập được nữa", oldIn.j && oldIn.j.err_code === 3, JSON.stringify(oldIn.j));
    const newIn = await auth("signin", [u, p2]);
    check("mật khẩu mới đăng nhập được", Array.isArray(newIn.j) && newIn.j[1], JSON.stringify(newIn.j).slice(0, 80));
    const lgOld = await login(s1.j[0], s1.j[1]);
    check("phiên cấp TRƯỚC khi đổi bị huỷ (code 6)", lgOld && lgOld.error && lgOld.error.code === 6, JSON.stringify(lgOld && lgOld.error));
    const lgNew = await login(newIn.j[0], newIn.j[1]);
    check("phiên mới vào game được", lgNew && !lgNew.error, JSON.stringify(lgNew && lgNew.error));

    // dò mật khẩu qua change_password: 10 lần sai ⇒ khoá, kể cả signin đúng mật khẩu cũng bị khoá
    let locked = -1;
    for (let i = 0; i < 12; i++) { const r = await auth("change_password", [u, "doan_" + i, "pw_x_123456"]); if (r.j && r.j.err_code === 429) { locked = i; break; } }
    check("sai mật khẩu cũ 10 lần qua change_password ⇒ khoá", locked === 10, "khoá ở lần " + locked);
    const afterLock = await auth("signin", [u, p2]);
    check("đã khoá thì signin cũng bị chặn", afterLock.j && afterLock.j.err_code === 429, JSON.stringify(afterLock.j));

    // client: nút chỉ cho tài khoản thường, gọi toChangePassword, dùng chữ có sẵn; ChangePassword làm mới phiên
    const sv = fs.readFileSync(path.join(__dirname, "../../client/src/modules/aboard/SettingsView.js"), "utf8");
    check("SettingsView: nút đổi mật khẩu chỉ khi !isguest", /if \(!isguest\) \{\s*this\._pwdBtn = NumUnit\.initButtonUI\([^)]*this\.toChangePassword/.test(sv));
    check("SettingsView: updateBtns nối _pwdBtn", /btns = btns\.concat\(\[this\._pwdBtn\]\)/.test(sv));
    const cp = fs.readFileSync(path.join(__dirname, "../../client/src/modules/aboard/ChangePassword.js"), "utf8");
    check("ChangePassword: signin lại lấy sessionKey mới", /LoginLogic\.SIGNIN[\s\S]{0,300}Cache\.accountInfo\.sessionKey = r\[1\]/.test(cp));
  } catch (e) {
    check("không lỗi", false, e && e.stack);
  } finally {
    if (child) { try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* bỏ */ } setTimeout(() => child.kill("SIGKILL"), 3000); }
    try { await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE"); } catch (e) { /* bỏ */ }
    console.log("\nt393: " + pass + " PASS, " + fail + " FAIL");
    process.exitCode = fail ? 1 : 0;
  }
})();
