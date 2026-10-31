// Chụp ảnh các trang T7b của GM console (Chrome headless qua _chrome.js, cùng cách chụp của T7a) để
// người review so với ảnh mẫu work/tools/reference/admin_ui_ref.png.
//   PGDATABASE=ninja_test node work/admin/test/shots_t7b.js
// Ảnh vào work/tools/reports/T7b/. Script tự tạo dữ liệu mẫu rồi xoá đúng những dòng đó khi xong.
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const OUT = path.join(__dirname, "../../tools/reports/T7b");
// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js) — không hard-code.
const PORTS = require("../../tools/ports");
const SHOT_PORT = Number(process.env.SHOT_PORT || PORTS.adminPort(7));
// Schema riêng (mặc định j9b_shots) để ảnh chỉ có dữ liệu mẫu, không lẫn nhân vật test của job khác.
const SHOT_SCHEMA = PORTS.schema("t7b_shots", process.env.SHOT_SCHEMA);
process.env.ADMIN_PORT = String(SHOT_PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = process.env.PGOPTIONS || "-c search_path=" + SHOT_SCHEMA + ",public";
const u = require("./_util");
const BASE = "http://127.0.0.1:" + SHOT_PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { launch } = require("./_chrome");

// ---------- dữ liệu mẫu (giống dữ liệu thật của một server đang chạy) ----------
async function seed() {
  const admin = await u.makeAdmin("t7b_shot", "owner");
  await u.pool.query("UPDATE admin_users SET username = $2 WHERE id = $1", [admin.id, "gm_hoachi"]);
  admin.username = "gm_hoachi";
  const acc = await u.makeAccount("ninja_la");
  const s1 = await u.makeCharacter(acc.id, 1, {
    name: "Nhẫn Giả", gold: 1000000, stone: 10000, sp: 60, level: 12, vip: 8,
    data: { guide: 12, misc: { fightProgress: { 1: { 40001: 3 } }, battlepass: { xp: 450, premium: 1, claims: [{ tier: 1, track: "free" }], xp_uses: 4, premium_uses: 1 } } },
  });
  const s2 = await u.makeCharacter(acc.id, 2, {
    name: "Bóng Đêm", gold: 250000, stone: 4200, sp: 45, level: 30, vip: 5, online: true,
    data: { guide: 12, misc: { battlepass: { xp: 0, premium: 0, claims: [], xp_uses: 5, premium_uses: 1 } } },
  });
  await u.pool.query("UPDATE characters SET name = $2 WHERE id = $1", [s1.id, "Nhẫn Giả"]);
  await u.pool.query("UPDATE characters SET name = $2 WHERE id = $1", [s2.id, "Bóng Đêm"]);
  s1.name = "Nhẫn Giả";
  s2.name = "Bóng Đêm";
  await u.addHero(s1.id, 10020, { lv: 12, quality: 2, exp: 30 });
  await u.addItem(s1.id, 10, 2);
  return { admin, acc, s1, s2 };
}

// Schema sạch + migration (dùng đúng PGOPTIONS ở trên) để ảnh không lẫn dữ liệu job khác.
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
  const eventsFile = path.join(OUT, "cycle_events_demo.json");
  const svc = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
    env: Object.assign({}, process.env, {
      ADMIN_PORT: String(SHOT_PORT), PGDATABASE: process.env.PGDATABASE || "ninja_test",
      // Trang Chu kỳ đọc lịch sự kiện từ file của game; ảnh chụp dùng file demo trong reports/T7b.
      GAME_EVENTS_FILE: eventsFile,
    }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logs = [];
  svc.stdout.on("data", (c) => logs.push(String(c)));
  svc.stderr.on("data", (c) => logs.push(String(c)));
  let chrome;
  let data;
  try {
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      try { if ((await fetch(BASE + "/api/me")).status === 401) break; } catch (e) { /* chưa lên */ }
    }
    data = await seed();
    const pw = "matkhau-shot-1234";
    const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
    const h = hashPassword(pw);
    await u.pool.query("UPDATE admin_users SET pass_hash = $2 WHERE id = $1", [data.admin.id, h.salt + ":" + h.hash]);

    // Dữ liệu thật cho từng trang: một thư GM đã gửi (1 nhận + 1 chưa), mã quà tặng, thông báo,
    // đơn nạp cấp tay, quà Battle Pass đã cấp.
    const owner = new u.Client();
    await owner.login(data.admin.username, pw);
    const call = async (method, p, body, ok) => {
      const r = await owner.call(method, p, body);
      if (r.status !== (ok || 200)) throw new Error(p + " -> " + r.status + " " + JSON.stringify(r.body).slice(0, 200));
      return r.body;
    };
    const mail = await call("POST", "/api/mail/send", {
      server_id: 1, title: "Quà đền bù sự cố tối 30/10",
      body: "Xin lỗi các ninja vì sự cố mất kết nối. Quà đền bù gửi trong thư này.", days: 30,
      reason: "Đền bù sự cố mất kết nối tối 30/10",
      rewards: [{ type: 3, amount: 50000 }, { type: 4, amount: 500 }, { type: 1, item_id: 10, amount: 2 }],
    });
    await call("POST", "/api/mail/send", {
      character_id: data.s2.id, title: "Thưởng nóng cuối tuần", body: "Chúc mừng bạn đạt top đấu trường tuần này.",
      days: 7, reason: "Thưởng nóng cuối tuần theo yêu cầu GM", rewards: [{ type: 4, amount: 1000 }],
    });
    await call("POST", "/api/giftcodes", {
      count: 4, prefix: "SAGA", length: 6, max_uses: 200, per_account: 1, note: "Mã sự kiện Tết 2026",
      reason: "Phát mã theo kế hoạch sự kiện Tết",
      rewards: [{ type: 4, amount: 1000 }, { type: 1, item_id: 10, amount: 1 }],
    });
    await call("POST", "/api/giftcodes", {
      count: 1, prefix: "BOSU", length: 4, max_uses: 1000, per_account: 1, note: "Mã đền bù bảo trì",
      reason: "Mã đền bù bảo trì 31/10", rewards: [{ type: 4, amount: 300 }],
    });
    await call("POST", "/api/announcements", {
      kind: "marquee", text: "Sự kiện Tết: x2 vàng toàn server từ 20:00 hôm nay", interval_sec: 30,
      reason: "Thông báo sự kiện Tết",
    });
    await call("POST", "/api/announcements", {
      kind: "notice", title: "Bảo trì định kỳ", text: "Máy chủ sẽ bảo trì lúc 22:00 hôm nay, mong các ninja thoát game trước 21:50.",
      reason: "Thông báo bảo trì định kỳ",
    });
    await call("POST", "/api/recharge/grant", {
      package_id: 3001, character_id: data.s1.id, reason: "Khách báo đã chuyển khoản, cấp tay",
    });
    await call("POST", "/api/battlepass/grant", {
      character_id: data.s2.id, premium: true, xp: 600, reason: "Đền bù mùa trước bị lỗi",
    });
    await call("POST", "/api/settings/admins", {
      username: "ctv_chamsoc", password: "ctv-pass-1234", role: "viewer", reason: "Tạo tài khoản cho CTV chăm sóc",
    });
    // Lịch sự kiện: ảnh chụp dùng BẢN SAO của lịch thật (work/server/data/events.json) để trang Chu kỳ
    // hiện đúng dữ liệu người chơi đang chạy — không sửa file của game.
    fs.copyFileSync(path.join(__dirname, "../../server/data/events.json"), eventsFile);

    chrome = launch({ width: 1440, height: 900, profile: "/tmp/admin-shot-t7b-" + process.pid });
    await chrome.attach();
    await chrome.goto(BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate(
      "document.getElementById('loginUser').value=" + JSON.stringify(data.admin.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(pw) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));"
    );
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");

    // ---- 1. Tổng quan (menu đã bỏ nhãn T7b) ----
    await chrome.waitFor("!!document.querySelector('.stat strong')", "thẻ số trang Tổng quan");
    await sleep(400);
    await chrome.shot(path.join(OUT, "10_tong-quan.png"));

    // ---- 2. Hộp thư & Vật phẩm ----
    await chrome.evaluate("location.hash='#/mail'");
    await chrome.waitFor("!!document.querySelector('#mailList tbody tr')", "danh sách thư đã gửi");
    await chrome.evaluate(
      "document.getElementById('mailTitle').value='Quà đền bù sự cố tối 30/10';" +
      "document.getElementById('mailBody').value='Xin lỗi các ninja vì sự cố mất kết nối. Quà đền bù gửi trong thư này.';" +
      "document.getElementById('mailReason').value='Đền bù sự cố mất kết nối tối 30/10';" +
      "document.getElementById('mailPickQ').value=" + JSON.stringify(data.acc.username) + ";" +
      "document.getElementById('mailPickSearch').click();"
    );
    await chrome.waitFor("!!document.querySelector('#mailPickList [data-cid]')", "kết quả chọn nhân vật");
    await chrome.evaluate("document.querySelector('#mailPickList [data-cid]').click()");
    await sleep(500);
    await chrome.shot(path.join(OUT, "11_hop-thu.png"));

    // ---- 3. Giftcode ----
    await chrome.evaluate("location.hash='#/giftcode'");
    await chrome.waitFor("!!document.querySelector('#gcList tbody tr')", "danh sách mã");
    await chrome.evaluate(
      "document.getElementById('gcNote').value='Mã sự kiện Tết 2026';" +
      "document.getElementById('gcReason').value='Phát mã theo kế hoạch sự kiện Tết';"
    );
    await sleep(400);
    await chrome.shot(path.join(OUT, "12_giftcode.png"));

    // ---- 4. Thông báo ----
    await chrome.evaluate("location.hash='#/announce'");
    await chrome.waitFor("!!document.querySelector('#anList tbody tr')", "danh sách thông báo");
    await chrome.evaluate(
      "document.getElementById('anText').value='Sự kiện Tết: x2 vàng toàn server từ 20:00 hôm nay';" +
      "document.getElementById('anReason').value='Thông báo sự kiện Tết';"
    );
    await sleep(400);
    await chrome.shot(path.join(OUT, "13_thong-bao.png"));

    // ---- 5. Đóng / mở server ----
    await chrome.evaluate("location.hash='#/servers'");
    await chrome.waitFor("!!document.querySelector('#srvList tbody tr')", "bảng server");
    await sleep(400);
    await chrome.shot(path.join(OUT, "14_dong-mo-server.png"));

    // ---- 6. Chu kỳ (lịch thật của game: bản sao data/events.json) ----
    await chrome.evaluate("location.hash='#/cycle'");
    await chrome.waitFor("!!document.querySelector('#cycBox .card')", "trang Chu kỳ");
    await sleep(600);
    // Không đọc được ảnh trong lượt chạy này → kiểm bằng DOM: đủ 10 sự kiện + ô nhập không tràn thẻ.
    const cycUi = await chrome.evaluate(`(function(){
      var cards = document.querySelectorAll('#cycRows [data-ev]');
      var over = 0, boxes = 0;
      document.querySelectorAll('#cycRows [data-ev] input, #cycRows [data-ev] select').forEach(function(el){
        boxes += 1;
        var r = el.getBoundingClientRect(), pr = el.closest('[data-ev]').getBoundingClientRect();
        if (r.width < 40 || r.right > pr.right + 1 || r.left < pr.left - 1) over += 1;
      });
      return JSON.stringify({ events: cards.length, boxes: boxes, overflow: over,
        kinds: (document.querySelectorAll('#cycRows .cyc-kind')[0]||{}).options ? document.querySelectorAll('#cycRows .cyc-kind')[0].options.length : 0,
        types: (document.querySelectorAll('#cycRows .cyc-types')[0]||{}).options ? document.querySelectorAll('#cycRows .cyc-types')[0].options.length : 0 });
    })()`);
    const ui = JSON.parse(cycUi || "{}");
    console.log("Chu kỳ (DOM): " + cycUi);
    if (ui.events !== 10 || ui.overflow !== 0 || !ui.kinds || !ui.types) {
      throw new Error("trang Chu kỳ hiển thị sai: " + cycUi);
    }
    await chrome.evaluate("document.getElementById('cycRows').scrollIntoView();");
    await sleep(200);
    await chrome.shot(path.join(OUT, "15_chu-ky.png"));

    // ---- 7. Nạp & các gói ----
    await chrome.evaluate("location.hash='#/recharge'");
    await chrome.waitFor("!!document.querySelector('#rcBox tbody tr')", "bảng gói nạp");
    await sleep(400);
    await chrome.shot(path.join(OUT, "16_nap-va-cac-goi.png"));

    // ---- 8. Quà Battle Pass ----
    await chrome.evaluate("location.hash='#/battlepass'");
    await chrome.waitFor("!!document.querySelector('#bpList tbody tr')", "bảng Battle Pass");
    await sleep(400);
    await chrome.shot(path.join(OUT, "17_qua-battle-pass.png"));

    // ---- 9. Thiết lập GM ----
    await chrome.evaluate("location.hash='#/setting'");
    await chrome.waitFor("!!document.querySelector('#pwSave')", "trang Thiết lập GM");
    await sleep(400);
    await chrome.shot(path.join(OUT, "18_thiet-lap-gm.png"));

    // ---- 10. Hộp thư: hộp thoại chọn vật phẩm (để thấy ô chọn id từ config) ----
    await chrome.evaluate("location.hash='#/mail'");
    await chrome.waitFor("!!document.querySelector('#mailRewards_add')", "bộ sửa phần thưởng");
    await chrome.evaluate("document.getElementById('mailRewards_add').click();" +
      "var t=document.querySelectorAll('#mailRewards .rw-type');" +
      "t[t.length-1].value='1'; t[t.length-1].dispatchEvent(new Event('change'));");
    await sleep(700);
    await chrome.shot(path.join(OUT, "19_hop-thu-vat-pham.png"));

    console.log("Đã chụp 10 ảnh vào " + OUT);
  } catch (e) {
    console.error("LỖI chụp ảnh: " + e.message);
    console.error(logs.join("").slice(-1500));
    process.exitCode = 1;
  } finally {
    if (chrome) chrome.close();
    if (fs.existsSync(eventsFile)) fs.unlinkSync(eventsFile);
    await u.cleanup();
    await u.pool.end();
    svc.kill("SIGTERM");
    // Dọn schema ảnh (không để lại bảng rác trong ninja_test).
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
