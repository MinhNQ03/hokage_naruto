// J108 — kiểm DOM cho 3 lỗi giao diện trang "Buff hàng loạt" (T31 #176), chạy trên Chrome headless
// (cùng bộ điều khiển work/admin/test/_chrome.js mà ảnh shots_t31.js dùng) + console thật + ninja_test.
//   1. thẻ vật phẩm đã chọn hiện TÊN theo catalog admin ("Động Lực ×50"), tooltip id; preset
//      "Gói test đầy đủ" cũng hiện tên;
//   2. ô tick đầu bảng = chọn/bỏ chọn mọi dòng đang hiện; dòng đổi thì ô đầu bảng tích/không/nửa;
//      bộ đếm "N tài khoản · M nhân vật" luôn khớp; nút Buff hàng loạt khoá khi 0 nhân vật
//      (trừ chế độ TẤT CẢ server);
//   3. ô "Tìm theo tên/id" và "Lý do" dùng đúng theme input tối (không nền trắng).
// Chạy riêng (tự dựng schema + console riêng nên KHÔNG nằm trong run.js):
//   PGDATABASE=ninja_test node work/admin/test/t31_bulk_ui.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../../tools/ports");

const PORT = Number(process.env.ADMIN_PORT || PORTS.adminPort(8));
const SCHEMA = PORTS.schema("t31_dom", process.env.SCHEMA);
process.env.ADMIN_PORT = String(PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = process.env.PGOPTIONS || "-c search_path=" + SCHEMA + ",public";
const u = require("./_util");
const BASE = "http://127.0.0.1:" + PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { launch } = require("./_chrome");

function resetSchema() {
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
    await run("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
    await run("CREATE SCHEMA " + SCHEMA);
    execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")],
      { env: process.env, encoding: "utf8", timeout: 180000 });
  })();
}

// Ảnh chụp DOM của phần chọn: ô đầu bảng, từng dòng, bộ đếm, nút chạy.
const SNAP = `(() => {
  const all = document.getElementById('accPickAll');
  const rows = Array.prototype.slice.call(document.querySelectorAll('#accList input.accPick'));
  const btn = document.getElementById('bulkRun');
  const cnt = document.getElementById('bulkCount');
  return {
    all: !!(all && all.checked), indet: !!(all && all.indeterminate),
    rows: rows.map(function (b) { return b.checked; }),
    count: cnt ? cnt.textContent : '', disabled: !!(btn && btn.disabled)
  };
})()`;

(async () => {
  await resetSchema();
  let chrome = null;
  let svc = null;
  const logs = [];
  try {
    svc = await u.startService();
    const admin = await u.makeAdmin("t31_dom", "owner");
    const a1 = await u.makeAccount("t31_dom1");
    const a2 = await u.makeAccount("t31_dom2");
    const c1 = await u.makeCharacter(a1.id, 1, { name: "Ninja DOM Một", gold: 1000, stone: 10, sp: 10, level: 5 });
    const c2 = await u.makeCharacter(a2.id, 1, { name: "Ninja DOM Hai", gold: 1000, stone: 10, sp: 10, level: 5 });
    await u.addItem(c1.id, 10020, 3);
    void c2;

    chrome = launch({ width: 1440, height: 1000, profile: "/tmp/admin-dom-t31-" + process.pid });
    await chrome.attach();
    await chrome.goto(BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate(
      "document.getElementById('loginUser').value=" + JSON.stringify(admin.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(admin.password) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));"
    );
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");
    await chrome.evaluate("location.hash='#/accounts'");
    await chrome.waitFor("document.querySelectorAll('#accList input.accPick').length === 2", "2 dòng tài khoản");
    await chrome.waitFor("!!document.getElementById('bulkRun')", "form buff hàng loạt");

    // ---------- 2a. ban đầu: chưa chọn gì, nút khoá ----------
    let s = await chrome.evaluate(SNAP);
    u.check("DOM chưa chọn: ô đầu bảng không tích, không nửa", s.all === false && s.indet === false, JSON.stringify(s));
    u.check('DOM chưa chọn: đếm "0 tài khoản · 0 nhân vật"', s.count === "0 tài khoản · 0 nhân vật", JSON.stringify(s.count));
    u.check("DOM chưa chọn: nút Buff hàng loạt bị khoá", s.disabled === true, JSON.stringify(s.disabled));

    // ---------- 2b. bấm ô đầu bảng = chọn MỌI dòng đang hiện ----------
    await chrome.evaluate("document.getElementById('accPickAll').click()");
    await sleep(150);
    s = await chrome.evaluate(SNAP);
    u.check("DOM tích ô đầu bảng: mọi dòng được tích", s.rows.length === 2 && s.rows.every(Boolean), JSON.stringify(s));
    u.check("DOM tích ô đầu bảng: ô đầu bảng tích, không nửa", s.all === true && s.indet === false, JSON.stringify(s));
    u.check('DOM tích ô đầu bảng: đếm "2 tài khoản · 2 nhân vật"', s.count === "2 tài khoản · 2 nhân vật", JSON.stringify(s.count));
    u.check("DOM tích ô đầu bảng: nút Buff hàng loạt mở", s.disabled === false, JSON.stringify(s.disabled));

    // ---------- 2c. bỏ tick MỘT dòng ⇒ ô đầu bảng nửa, đếm khớp ----------
    await chrome.evaluate("document.querySelectorAll('#accList input.accPick')[0].click()");
    await sleep(150);
    s = await chrome.evaluate(SNAP);
    u.check("DOM bỏ tick 1 dòng: ô đầu bảng KHÔNG tích + indeterminate", s.all === false && s.indet === true, JSON.stringify(s));
    u.check('DOM bỏ tick 1 dòng: đếm "1 tài khoản · 1 nhân vật"', s.count === "1 tài khoản · 1 nhân vật", JSON.stringify(s.count));
    u.check("DOM bỏ tick 1 dòng: nút vẫn mở (còn 1 nhân vật)", s.disabled === false, JSON.stringify(s.disabled));

    // ---------- 2d. bấm ô đầu bảng khi đang nửa ⇒ chọn hết ----------
    await chrome.evaluate("document.getElementById('accPickAll').click()");
    await sleep(150);
    s = await chrome.evaluate(SNAP);
    u.check("DOM ô đầu bảng khi nửa: bấm ⇒ tích hết", s.all === true && s.indet === false && s.rows.every(Boolean), JSON.stringify(s));
    u.check('DOM ô đầu bảng khi nửa: đếm "2 tài khoản · 2 nhân vật"', s.count === "2 tài khoản · 2 nhân vật", JSON.stringify(s.count));

    // ---------- 2e. bấm lần nữa ⇒ bỏ hết, nút khoá; chế độ TẤT CẢ server thì mở ----------
    await chrome.evaluate("document.getElementById('accPickAll').click()");
    await sleep(150);
    s = await chrome.evaluate(SNAP);
    u.check("DOM bấm ô đầu bảng lần nữa: bỏ hết + nút khoá", s.rows.every((x) => !x) && s.all === false && s.disabled === true, JSON.stringify(s));
    await chrome.evaluate("(() => { const r=document.querySelector('input[name=\"bulkMode\"][value=\"server\"]'); r.checked=true; r.dispatchEvent(new Event('change',{bubbles:true})); })()");
    await sleep(150);
    s = await chrome.evaluate(SNAP);
    u.check("DOM chế độ TẤT CẢ server: nút mở dù 0 nhân vật đã chọn", s.disabled === false, JSON.stringify(s.disabled));
    await chrome.evaluate("(() => { const r=document.querySelector('input[name=\"bulkMode\"][value=\"ids\"]'); r.checked=true; r.dispatchEvent(new Event('change',{bubbles:true})); })()");
    await sleep(100);

    // ---------- 1. preset "Gói test đầy đủ" hiện TÊN, tooltip id ----------
    // Tên kỳ vọng lấy từ CHÍNH catalog admin, qua phiên đăng nhập của trang (fetch ngoài thiếu cookie).
    const name10020 = await chrome.evaluate(
      "fetch('/api/catalog?kind=item&q=10020&limit=5').then(function (r) { return r.json(); })" +
      ".then(function (d) { var x = (d.rows || []).filter(function (r) { return Number(r.id) === 10020; })[0];" +
      " return x ? x.name : null; })");
    await chrome.evaluate("document.querySelector('[data-preset=\"test-full\"]').click()");
    await chrome.waitFor("document.querySelectorAll('#biList .chip').length === 5", "5 món của preset");
    await sleep(200);
    const chips = await chrome.evaluate(
      "Array.prototype.slice.call(document.querySelectorAll('#biList .chip')).map(function (c) {" +
      "  return { text: String((c.childNodes[0] || {}).nodeValue || '').trim(), title: c.title || '' };" +
      "})");
    u.check("DOM preset: 5 món đều có tên (không còn 'item #')",
      chips.length === 5 && chips.every((c) => c.text && c.text.indexOf("item #") < 0 && c.text[0] !== "#"),
      JSON.stringify(chips));
    u.check("DOM preset: món 10020 hiện \"" + name10020 + ' ×50"',
      !!name10020 && chips.some((c) => c.title.indexOf("#10020") > 0 && c.text === name10020 + " ×50"), JSON.stringify(chips));
    u.check("DOM preset: mọi chip có tooltip id",
      chips.every((c) => /#[0-9]+$/.test(c.title)), JSON.stringify(chips.map((c) => c.title)));

    // ---------- 3. ô "Tìm theo tên/id" + "Lý do" dùng theme input tối ----------
    const theme = await chrome.evaluate(`(() => {
      const n = document.querySelector('.kv-grid input');
      const g = (el) => getComputedStyle(el);
      return {
        q: g(document.getElementById('biQ')).backgroundColor,
        reason: g(document.getElementById('bulkReason')).backgroundColor,
        base: g(n).backgroundColor,
        qType: document.getElementById('biQ').getAttribute('type'),
        reasonType: document.getElementById('bulkReason').getAttribute('type')
      };
    })()`);
    u.check("DOM theme: ô Tìm theo tên/id + Lý do cùng nền với ô số khác",
      theme.q === theme.base && theme.reason === theme.base && theme.base !== "rgb(255, 255, 255)", JSON.stringify(theme));
    u.check("DOM theme: hai ô khai type=\"text\" (để CSS input[type=text] áp)",
      theme.qType === "text" && theme.reasonType === "text", JSON.stringify(theme));
  } catch (e) {
    u.check("J108 DOM chạy hết (không throw)", false, e.message);
  } finally {
    if (chrome) chrome.close();
    if (svc) await u.stopService(svc);
    await u.cleanup();
    await u.pool.end();
    try {
      const { Client } = require(path.join(__dirname, "../../server/node_modules/pg"));
      const dbcfg = require(path.join(__dirname, "../../server/db/config"));
      const c = new Client({
        host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
        database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
      });
      await c.connect();
      await c.query("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
      await c.end();
    } catch (e) { console.error("không dọn được schema " + SCHEMA + ": " + e.message); }
    const s = u.summary();
    console.log("\nJ108 DOM UI: " + s.pass + " PASS / " + s.fail + " FAIL");
    if (s.fail) { for (const f of s.failures) console.log("FAIL: " + f); process.exitCode = 1; }
  }
})();
