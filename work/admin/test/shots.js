// Chụp ảnh từng trang của GM console bằng Chrome headless (CDP qua remote-debugging-pipe, giống
// work/tools/player.js) để Claude so với ảnh mẫu work/tools/reference/admin_ui_ref.png.
//   PGDATABASE=ninja_test node work/admin/test/shots.js
// Script tự tạo dữ liệu mẫu (1 tài khoản, 2 nhân vật ở S1/S2, tướng/túi/tiến độ ải, vài dòng
// ledger/audit/error_log) rồi xoá đúng những dòng đó khi chạy xong.
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const OUT = path.join(__dirname, "../../tools/reports/T7a");
const SHOT_PORT = Number(process.env.SHOT_PORT || 8894);
// _util reads ADMIN_PORT when it is required, so point it at the shot port before loading it.
process.env.ADMIN_PORT = String(SHOT_PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
const u = require("./_util");
const BASE = "http://127.0.0.1:" + SHOT_PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- CDP ----------
function launchChrome() {
  const chrome = spawn("/usr/bin/google-chrome", [
    "--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox",
    "--disable-dev-shm-usage", "--disable-crash-reporter", "--mute-audio",
    "--user-data-dir=/tmp/admin-shot-chrome-" + process.pid, "--remote-debugging-pipe",
    // Giao diện là tiếng Việt: đặt locale trình duyệt để ô ngày giờ không hiện "mm/dd/yyyy".
    "--lang=vi-VN", "--window-size=1440,900", "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], env: Object.assign({}, process.env, { LANG: "vi_VN.UTF-8", LANGUAGE: "vi" }) });

  const inP = chrome.stdio[3];
  const outP = chrome.stdio[4];
  let buf = Buffer.alloc(0);
  let id = 1;
  let sessionId = null;
  const pending = new Map();

  const send = (method, params, session) => {
    const msg = { id: id++, method, params: params || {} };
    if (session || sessionId) msg.sessionId = session || sessionId;
    inP.write(Buffer.concat([Buffer.from(JSON.stringify(msg)), Buffer.from([0])]));
    return new Promise((resolve, reject) => {
      pending.set(msg.id, { resolve, reject });
      setTimeout(() => {
        if (pending.has(msg.id)) { pending.delete(msg.id); reject(new Error("CDP timeout: " + method)); }
      }, 20000);
    });
  };

  outP.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const raw = buf.slice(0, i).toString("utf8");
      buf = buf.slice(i + 1);
      let o;
      try { o = JSON.parse(raw); } catch (e) { continue; }
      const p = o.id && pending.get(o.id);
      if (!p) continue;
      pending.delete(o.id);
      if (o.error) p.reject(new Error(o.error.message));
      else p.resolve(o.result);
    }
  });

  const attach = async () => {
    const t = await send("Target.createTarget", { url: "about:blank" }, null);
    const s = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }, null);
    sessionId = s.sessionId;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  };

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error("JS lỗi: " + (r.exceptionDetails.exception || {}).description);
    return r.result ? r.result.value : undefined;
  };

  const goto = async (url) => {
    await send("Page.navigate", { url });
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      const ready = await evaluate("document.readyState === 'complete'").catch(() => false);
      if (ready) return;
    }
    throw new Error("Trang không tải xong: " + url);
  };

  const waitFor = async (expression, label) => {
    for (let i = 0; i < 100; i += 1) {
      await sleep(120);
      const ok = await evaluate(expression).catch(() => false);
      if (ok) return;
    }
    throw new Error("Chờ mãi không thấy: " + label);
  };

  const shot = async (file) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    console.log("ảnh: " + path.relative(process.cwd(), file) + " (" + Math.round(fs.statSync(file).size / 1024) + " kB)");
  };

  return { chrome, attach, goto, evaluate, waitFor, shot, close: () => chrome.kill("SIGKILL") };
}

// ---------- dữ liệu mẫu ----------
async function seed() {
  const admin = await u.makeAdmin("t7a_shot", "owner");
  await u.pool.query("UPDATE admin_users SET username = $2 WHERE id = $1", [admin.id, "gm_hoachi"]);
  admin.username = "gm_hoachi";
  const acc = await u.makeAccount("ninja_lá");
  await u.pool.query("UPDATE accounts SET last_login_at = now() - interval '20 minutes', last_ip = '127.0.0.1' WHERE id = $1", [acc.id]);
  const s1 = await u.makeCharacter(acc.id, 1, {
    name: "Nhẫn Giả", gold: 1000000, stone: 10000, sp: 60, level: 1, vip: 8,
    data: { guide: 12, misc: { fightProgress: { 1: { 40001: 3, 40002: 2, 40003: 1 } } } },
  });
  const s2 = await u.makeCharacter(acc.id, 2, {
    name: "Bóng Đêm", gold: 250000, stone: 4200, sp: 45, level: 12, vip: 3,
    data: { guide: 12, misc: { fightProgress: { 1: { 40001: 3, 40002: 2 } } } },
  });
  // Tướng/túi giống nhân vật mới của game (hero 10020 Naruto, 10070 Rock Lee, 10250 Tenten).
  for (const [hero, lv, q] of [[10020, 1, 1], [10070, 1, 1], [10250, 1, 1]]) await u.addHero(s1.id, hero, { lv, quality: q, exp: 0 });
  await u.addHero(s2.id, 10020, { lv: 15, quality: 3, exp: 120 });
  await u.addItem(s1.id, 10, 2);      // Khung VIP
  await u.addItem(s1.id, 140, 5);     // Thẻ Tháng
  // Bỏ hậu tố duy nhất khỏi tên nhân vật để ảnh chụp giống dữ liệu thật.
  await u.pool.query("UPDATE characters SET name = $2 WHERE id = $1", [s1.id, "Nhẫn Giả"]);
  await u.pool.query("UPDATE characters SET name = $2 WHERE id = $1", [s2.id, "Bóng Đêm"]);
  s1.name = "Nhẫn Giả";
  s2.name = "Bóng Đêm";
  await u.pool.query(
    `INSERT INTO ledger (character_id, cmd, kind, delta, before, after, source, params) VALUES
       ($1, 'BuyBox', 'gold', 50000, 1000000, 1050000, 'player', '{"box_id":1}'),
       ($1, 'AfterFight', 'team_exp', 120, 0, 120, 'player', '{"chapter_id":40001}')`,
    [s1.id]
  );
  await u.addErrorLog(s1.id, "GroupFightStart", "Lỗi máy chủ test: GroupFightStart");
  return { admin, acc, s1, s2 };
}

// ---------- chụp ----------
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const svc = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
    env: Object.assign({}, process.env, { ADMIN_PORT: String(SHOT_PORT), PGDATABASE: process.env.PGDATABASE || "ninja_test" }),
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

    // Ảnh chụp dùng tài khoản mẫu với mật khẩu cố định để đăng nhập qua form.
    const pw = "matkhau-shot-1234";
    const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
    const h = hashPassword(pw);
    await u.pool.query("UPDATE admin_users SET pass_hash = $2 WHERE id = $1", [data.admin.id, h.salt + ":" + h.hash]);

    // Thao tác GM thật (qua API, cùng transaction audit + ledger) để các trang có dữ liệu thật:
    // cộng tiền (ledger + audit) và khoá tài khoản (audit) trước khi chụp; mở khoá + đặt lại mật
    // khẩu sau ảnh Tài khoản để trang Nhật ký GM đủ 4 loại hành động.
    const owner = new u.Client();
    await owner.login(data.admin.username, pw);
    const adjust = await owner.post("/api/characters/" + data.s1.id + "/adjust",
      { gold: 1000, vip: 1, reason: "Đền bù lỗi mất vật phẩm ngày 12/11" });
    if (adjust.status !== 200) throw new Error("không tạo được dòng lịch sử mẫu: " + JSON.stringify(adjust.body));
    const ban = await owner.post("/api/accounts/" + data.acc.id + "/ban",
      { reason: "Gian lận nạp thẻ", days: 3 });
    if (ban.status !== 200) throw new Error("không khoá được tài khoản mẫu: " + JSON.stringify(ban.body));

    chrome = launchChrome();
    await chrome.attach();
    await chrome.goto(BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.shot(path.join(OUT, "01_dang-nhap.png"));

    await chrome.evaluate(
      "document.getElementById('loginUser').value=" + JSON.stringify(data.admin.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(pw) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));"
    );
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");
    await chrome.waitFor("!!document.querySelector('.stat strong')", "thẻ số trang Tổng quan");
    await sleep(400);
    await chrome.shot(path.join(OUT, "02_tong-quan.png"));

    await chrome.evaluate("location.hash='#/accounts'");
    await chrome.waitFor("!!document.querySelector('#accQ')", "trang Tài khoản");
    await chrome.evaluate(
      "document.getElementById('accQ').value=" + JSON.stringify(data.acc.username) + ";" +
      "document.getElementById('accSearch').click();"
    );
    await chrome.waitFor("!!document.querySelector('#accList tbody tr')", "danh sách tài khoản");
    await chrome.evaluate("document.querySelector('#accList tbody tr').click()");
    await chrome.waitFor("!!document.querySelector('.server-card')", "chi tiết theo server");
    await sleep(400);
    await chrome.shot(path.join(OUT, "03_tai-khoan.png"));

    // Hai thao tác GM nữa để trang Nhật ký GM có đủ loại hành động (mở khoá + đặt lại mật khẩu).
    const unban = await owner.post("/api/accounts/" + data.acc.id + "/unban", { reason: "Đã xác minh lại, khoá nhầm" });
    if (unban.status !== 200) throw new Error("không mở khoá được tài khoản mẫu: " + JSON.stringify(unban.body));
    const resetPw = await owner.post("/api/accounts/" + data.acc.id + "/password",
      { password: "matkhaumoi-shot-1", reason: "Người chơi quên mật khẩu" });
    if (resetPw.status !== 200) throw new Error("không đặt lại được mật khẩu mẫu: " + JSON.stringify(resetPw.body));

    await chrome.evaluate("location.hash='#/wallet'");
    await chrome.waitFor("!!document.querySelector('#walQ')", "trang Tiền & Thể lực");
    await chrome.evaluate(
      "document.getElementById('walQ').value=" + JSON.stringify(data.acc.username) + ";" +
      "document.getElementById('walSearch').click();"
    );
    await chrome.waitFor("!!document.querySelector('#walList tbody tr')", "danh sách nhân vật");
    await chrome.evaluate("document.querySelector('#walList tbody tr').click()");
    await chrome.waitFor("!!document.getElementById('dReason')", "form cộng/trừ");
    // Điền sẵn một ví dụ để ảnh thể hiện đúng luồng: +1.000 vàng, +1 VIP, lý do.
    await chrome.evaluate(
      "document.getElementById('dGold').value='1000';" +
      "document.getElementById('dVip').value='1';" +
      "document.getElementById('dReason').value='Đền bù lỗi mất vật phẩm ngày 12/11';"
    );
    await sleep(300);
    await chrome.shot(path.join(OUT, "04_tien-va-the-luc.png"));

    await chrome.evaluate("location.hash='#/history'");
    await chrome.waitFor("!!document.querySelector('#histRows tbody tr')", "bảng lịch sử");
    await sleep(300);
    await chrome.shot(path.join(OUT, "05_lich-su-ledger.png"));

    await chrome.evaluate("document.querySelector('.tab[data-tab=\"audit\"]').click()");
    await chrome.waitFor("!!document.querySelector('#aAdmin')", "tab nhật ký GM");
    await chrome.evaluate("document.getElementById('fApply').click()");
    await chrome.waitFor("!!document.querySelector('#histRows tbody tr')", "bảng nhật ký GM");
    await sleep(300);
    await chrome.shot(path.join(OUT, "06_lich-su-nhat-ky-gm.png"));

    await chrome.evaluate("document.querySelector('.tab[data-tab=\"errors\"]').click()");
    await chrome.waitFor("!!document.querySelector('#eQ')", "tab lỗi");
    await chrome.evaluate("document.getElementById('fApply').click()");
    await chrome.waitFor("!!document.querySelector('#histRows tbody tr')", "bảng lỗi");
    await sleep(300);
    await chrome.shot(path.join(OUT, "07_lich-su-loi.png"));
  } catch (e) {
    console.error("LỖI chụp ảnh: " + e.message);
    console.error(logs.join("").slice(-1500));
    process.exitCode = 1;
  } finally {
    if (chrome) chrome.close();
    await u.cleanup();
    await u.pool.end();
    svc.kill("SIGTERM");
  }
})();
