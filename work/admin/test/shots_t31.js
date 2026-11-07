// T31 (#176) — ảnh bằng chứng cho hai phần mới của GM console:
//   1. trang Tài khoản: ô tick từng dòng + "chọn tất cả trang này" + form buff HÀNG LOẠT (preset đã áp);
//   2. trang Thông số server: bảng khoá/giá trị/mặc định/khoảng/nguồn + nút đặt lại mặc định.
// Cùng cách chụp với T7a/T7b (work/admin/test/_chrome.js — Chrome headless), ảnh vào
// work/tools/reports/T31/.
//   PGDATABASE=ninja_test node work/admin/test/shots_t31.js
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const OUT = path.join(__dirname, "../../tools/reports/T31");
const PORTS = require("../../tools/ports");
const SHOT_PORT = Number(process.env.SHOT_PORT || PORTS.adminPort(8));
const SHOT_SCHEMA = PORTS.schema("t31_shots", process.env.SHOT_SCHEMA);
process.env.ADMIN_PORT = String(SHOT_PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = process.env.PGOPTIONS || "-c search_path=" + SHOT_SCHEMA + ",public";
const u = require("./_util");
const BASE = "http://127.0.0.1:" + SHOT_PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { launch } = require("./_chrome");

async function seed() {
  const admin = await u.makeAdmin("t31_shot", "owner");
  const acc = await u.makeAccount("t31_taikhoan");
  const c1 = await u.makeCharacter(acc.id, 1, { name: "Ninja Một", gold: 500000, stone: 8000, sp: 60, level: 20, vip: 4 });
  const c2 = await u.makeCharacter(acc.id, 2, { name: "Ninja Hai", gold: 320000, stone: 4200, sp: 45, level: 14, vip: 2 });
  await u.addItem(c1.id, 10020, 3);
  return { admin, acc, c1, c2 };
}

function resetSchema() {
  const { execFileSync } = require("child_process");
  const { Client } = require(path.join(__dirname, "../../server/node_modules/pg"));
  const dbcfg = require(path.join(__dirname, "../../server/db/config"));
  const run = async (text) => {
    const c = new Client({
      host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
      database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    });
    await c.connect();
    try { await c.query(text); } finally { await c.end(); }
  };
  return (async () => {
    await run("DROP SCHEMA IF EXISTS " + SHOT_SCHEMA + " CASCADE");
    await run("CREATE SCHEMA " + SHOT_SCHEMA);
    execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")],
      { env: process.env, encoding: "utf8", timeout: 180000 });
  })();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await resetSchema();
  let pw = "";
  const svc = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
    env: Object.assign({}, process.env, { ADMIN_PORT: String(SHOT_PORT) }), stdio: ["ignore", "pipe", "pipe"],
  });
  const logs = [];
  svc.stdout.on("data", (c) => logs.push(String(c)));
  svc.stderr.on("data", (c) => logs.push(String(c)));
  let chrome = null;
  try {
    for (let i = 0; i < 200; i += 1) {
      await sleep(100);
      try { if ((await fetch(BASE + "/api/me")).status === 401) break; } catch (e) { /* chưa lên */ }
    }
    const data = await seed();
    // u.makeAdmin trả mật khẩu ngẫu nhiên của chính tài khoản đó.
    pw = data.admin.password;

    chrome = launch({ width: 1440, height: 1000, profile: "/tmp/admin-shot-t31-" + process.pid });
    await chrome.attach();
    await chrome.goto(BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate(
      "document.getElementById('loginUser').value=" + JSON.stringify(data.admin.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(pw) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));"
    );
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");

    // ---- 1. Tài khoản: ô tick + form buff hàng loạt (đã áp preset) ----
    await chrome.evaluate("location.hash='#/accounts'");
    await chrome.waitFor("!!document.querySelector('#accList tbody tr')", "danh sách tài khoản");
    await chrome.waitFor("!!document.getElementById('bulkPickAll')", "form buff hàng loạt");
    // J108: bấm ĐÚNG một lần ô tick đầu bảng (bản cũ tích bằng tay rồi bấm thêm "Chọn tất cả trang
    // này" ⇒ hai lần đảo trạng thái, ảnh ra "ô đầu bảng tích mà 0 tài khoản đã chọn").
    await chrome.evaluate("document.getElementById('accPickAll').click()");
    await sleep(300);
    // "Gói test đầy đủ" — chờ đủ 5 món có TÊN theo catalog (J108: preset tra tên qua /api/catalog).
    await chrome.evaluate("document.querySelector('[data-preset=\\'test-full\\']').click()");
    await chrome.waitFor("document.querySelectorAll('#biList .chip').length === 5", "5 món của preset");
    await sleep(400);
    await chrome.shot(path.join(OUT, "31_tai-khoan-buff-hang-loat.png"));

    // ---- 2. Thông số server: đặt thử một khoá rồi chụp (thấy nhãn "Đã đổi") ----
    const login = await fetch(BASE + "/api/login", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: data.admin.username, password: pw }),
    });
    const raw = login.headers.getSetCookie ? login.headers.getSetCookie() : [login.headers.get("set-cookie")];
    const cookie = String((raw || []).filter(Boolean).join("; ")).split(";")[0];
    await fetch(BASE + "/api/tunables", {
      method: "POST", headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ key: "stamina.regen_seconds", value: 15, reason: "Ảnh T31: ví dụ đổi giờ hồi thể lực" }),
    });
    await chrome.evaluate("location.hash='#/tunables'");
    await chrome.waitFor("!!document.querySelector('#tnList tbody tr')", "bảng thông số server");
    await chrome.evaluate("document.getElementById('tnReason').value='Giảm giờ hồi thể lực cho đợt test'");
    await sleep(500);
    await chrome.shot(path.join(OUT, "32_thong-so-server.png"));
    console.log("Đã chụp 2 ảnh vào " + OUT);
  } catch (e) {
    console.error("LỖI chụp ảnh: " + e.message);
    console.error(logs.join("").slice(-1500));
    process.exitCode = 1;
  } finally {
    if (chrome) chrome.close();
    await u.cleanup();
    await u.pool.end();
    svc.kill("SIGTERM");
    try {
      const { Client } = require(path.join(__dirname, "../../server/node_modules/pg"));
      const dbcfg = require(path.join(__dirname, "../../server/db/config"));
      const c = new Client({
        host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
        database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
      });
      await c.connect();
      await c.query("DROP SCHEMA IF EXISTS " + SHOT_SCHEMA + " CASCADE");
      await c.end();
    } catch (e) { console.error("không dọn được schema " + SHOT_SCHEMA + ": " + e.message); }
  }
})();
