// T12m — ẢNH TRƯỚC/SAU của trang "Tài khoản" khi XOÁ TÀI KHOẢN (web admin), bằng Chrome headless.
//   PGDATABASE=ninja_test node work/admin/test/shots_t12m.js
// Ảnh vào work/tools/reports/T12m/. Script tự tạo dữ liệu mẫu (1 tài khoản + nhân vật + lịch sử) rồi
// xoá đúng những dòng đó khi chạy xong.
//
// Ảnh:
//   01_truoc-xoa_gm.png        — trước khi xoá: nút "Xoá tài khoản" (vai trò owner/gm)
//   02_hop-thoai-xoa.png       — hộp thoại: lý do + gõ lại đúng tên đăng nhập
//   03_sau-xoa_gm.png          — sau khi xoá: băng "Đã xoá" (lý do, hạn khôi phục) + nút Khôi phục/Xoá vĩnh viễn
//   04_hop-thoai-xoa-vinh-vien.png — hộp thoại xoá vĩnh viễn (chỉ owner)
//   05_sau-khoi-phuc.png       — sau khi khôi phục: tài khoản bình thường trở lại
//   06_viewer-khong-co-nut.png — vai trò viewer: KHÔNG có nút xoá/khôi phục nào
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const OUT = path.join(__dirname, "../../tools/reports/T12m");
const SHOT_PORT = Number(process.env.SHOT_PORT || require("../../tools/ports").adminPort(12));
// _util đọc ADMIN_PORT lúc require, nên đặt cổng chụp trước khi nạp nó (không đụng 8890 của người dùng).
process.env.ADMIN_PORT = String(SHOT_PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
const u = require("./_util");
const BASE = "http://127.0.0.1:" + SHOT_PORT;
const { launch } = require("./_chrome");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PW = "matkhau-t12m-1234";

async function seed() {
  const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
  const h = hashPassword(PW);
  const owner = await u.makeAdmin("t12m_shot_owner", "owner");
  await u.pool.query("UPDATE admin_users SET username = $2, pass_hash = $3 WHERE id = $1",
    [owner.id, "gm_quan_tri", h.salt + ":" + h.hash]);
  owner.username = "gm_quan_tri";
  const viewer = await u.makeAdmin("t12m_shot_viewer", "viewer");
  await u.pool.query("UPDATE admin_users SET username = $2, pass_hash = $3 WHERE id = $1",
    [viewer.id, "nv_chi_xem", h.salt + ":" + h.hash]);
  viewer.username = "nv_chi_xem";

  const acc = await u.makeAccount("tai_khoan_bi_xoa");
  await u.pool.query("UPDATE accounts SET last_login_at = now() - interval '35 minutes', last_ip = '127.0.0.1' WHERE id = $1", [acc.id]);
  const ch = await u.makeCharacter(acc.id, 1, {
    name: "Naruto Làng Lá", gold: 1250000, stone: 8300, sp: 72, level: 46, vip: 6,
    data: { guide: 12, misc: { fightProgress: { 1: { 40001: 3, 40002: 3, 40003: 2 } } } },
  });
  await u.pool.query("UPDATE characters SET name = $2 WHERE id = $1", [ch.id, "Naruto Làng Lá"]);
  ch.name = "Naruto Làng Lá";
  for (const [hero, lv, q] of [[10020, 46, 5], [10070, 40, 3], [10250, 38, 2]]) await u.addHero(ch.id, hero, { lv, quality: q, exp: 0 });
  await u.addItem(ch.id, 140, 5);
  await u.pool.query(`INSERT INTO ledger (character_id, cmd, kind, delta, before, after, source, params)
                      VALUES ($1, 'BuyBox', 'gold', 50000, 1200000, 1250000, 'player', '{"box_id":1}')`, [ch.id]);
  return { owner, viewer, acc, ch };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const svc = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
    env: Object.assign({}, process.env, { ADMIN_PORT: String(SHOT_PORT), PGDATABASE: process.env.PGDATABASE }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logs = [];
  svc.stdout.on("data", (c) => logs.push(String(c)));
  svc.stderr.on("data", (c) => logs.push(String(c)));
  let chrome;
  const taken = [];
  try {
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      try { if ((await fetch(BASE + "/api/me")).status === 401) break; } catch (e) { /* chưa lên */ }
    }
    const data = await seed();
    const owner = new u.Client();
    await owner.login(data.owner.username, PW);
    const search = await owner.get("/api/accounts?q=" + encodeURIComponent(data.acc.username));
    if (search.status !== 200 || !(search.body.accounts || []).length) throw new Error("không tạo được dữ liệu mẫu");
    const accId = data.acc.id;

    chrome = launch({ width: 1440, height: 900, profile: "/tmp/t12m-shot-" + process.pid });

    async function loginAs(username) {
      await chrome.attach();
      await chrome.goto(BASE + "/");
      await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
      await chrome.evaluate(
        "document.getElementById('loginUser').value=" + JSON.stringify(username) + ";" +
        "document.getElementById('loginPass').value=" + JSON.stringify(PW) + ";" +
        "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));"
      );
      await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");
    }
    async function openAccount(id) {
      await chrome.evaluate("location.hash='#/accounts'");
      await chrome.waitFor("!!document.querySelector('#accQ')", "trang Tài khoản");
      await chrome.evaluate("document.getElementById('accQ').value=" + JSON.stringify(data.acc.username) + ";" +
        "document.getElementById('accSearch').click();");
      await chrome.waitFor("!!document.querySelector('#accList tbody tr')", "danh sách tài khoản");
      await chrome.evaluate("document.querySelector('#accList tbody tr').click()");
      await chrome.waitFor("!!document.querySelector('.server-card')", "chi tiết tài khoản");
      await sleep(400);
    }

    // ---------- 1. trước khi xoá (owner) ----------
    await loginAs(data.owner.username);
    await openAccount(accId);
    await chrome.waitFor("!!document.getElementById('btnDelete')", "nút Xoá tài khoản");
    await chrome.shot(path.join(OUT, "01_truoc-xoa_gm.png"));

    // ---------- 2. hộp thoại xoá ----------
    await chrome.evaluate("document.getElementById('btnDelete').click()");
    await chrome.waitFor("!!document.getElementById('t12mConfirm')", "hộp thoại xoá");
    await chrome.evaluate("document.getElementById('t12mReason').value='Người chơi yêu cầu xoá tài khoản (hỗ trợ qua fanpage)';" +
      "document.getElementById('t12mConfirm').value=" + JSON.stringify(data.acc.username) + ";");
    await sleep(300);
    await chrome.shot(path.join(OUT, "02_hop-thoai-xoa.png"));

    // ---------- 3. sau khi xoá ----------
    await chrome.evaluate("document.getElementById('modalOk').click()");
    await chrome.waitFor("!!document.querySelector('.t12m-deleted') && !!document.getElementById('btnRestore')", "trạng thái đã xoá");
    await sleep(500);
    await chrome.shot(path.join(OUT, "03_sau-xoa_gm.png"));
    const deletedState = await chrome.evaluate(
      "(function(){var t=document.querySelector('tbody tr td:last-child');var b=document.querySelector('.t12m-deleted');" +
      "return {badge:t?t.textContent:'',banner:b?b.textContent:'',btnPurge:!!document.getElementById('btnPurge')};})()"
    );
    const ds = deletedState && deletedState.result ? deletedState.result.value : deletedState;
    if (!ds || !/Đã xoá/.test(String(ds.badge)) || !/Khôi phục/.test(String(ds.banner)) || !ds.btnPurge) {
      throw new Error("trang sau khi xoá chưa đúng: " + JSON.stringify(ds));
    }

    // ---------- 4. hộp thoại xoá vĩnh viễn ----------
    await chrome.evaluate("document.getElementById('btnPurge').click()");
    await chrome.waitFor("!!document.getElementById('t12mConfirm')", "hộp thoại xoá vĩnh viễn");
    await chrome.evaluate("document.getElementById('t12mReason').value='Đã quá 30 ngày, người chơi không quay lại';" +
      "document.getElementById('t12mConfirm').value=" + JSON.stringify(data.acc.username) + ";");
    await sleep(300);
    await chrome.shot(path.join(OUT, "04_hop-thoai-xoa-vinh-vien.png"));
    await chrome.evaluate("document.getElementById('modalCancel').click()");

    // ---------- 5. sau khi khôi phục (khôi phục bằng API như GM bấm nút) ----------
    const res = await owner.post("/api/accounts/" + accId + "/restore", { reason: "Người chơi đổi ý, khôi phục tài khoản" });
    if (res.status !== 200) throw new Error("không khôi phục được: " + JSON.stringify(res.body));
    await chrome.evaluate("location.hash='#/overview'");
    await sleep(300);
    await openAccount(accId);
    await chrome.waitFor("!document.querySelector('.t12m-deleted') && !!document.getElementById('btnDelete')", "tài khoản đã khôi phục");
    await sleep(400);
    await chrome.shot(path.join(OUT, "05_sau-khoi-phuc.png"));

    // ---------- 6. viewer: không có nút nào ----------
    await chrome.evaluate("(async function(){ await fetch('/api/logout',{method:'POST'}); location.reload(); })()");
    await sleep(500);
    await loginAs(data.viewer.username);
    await openAccount(accId);
    const noButtons = await chrome.evaluate(
      "({del:!!document.getElementById('btnDelete'),restore:!!document.getElementById('btnRestore'),purge:!!document.getElementById('btnPurge')})"
    );
    const nb = noButtons && noButtons.result ? noButtons.result.value : noButtons;
    if (!nb || nb.del || nb.restore || nb.purge) throw new Error("viewer vẫn thấy nút xoá: " + JSON.stringify(nb));
    await sleep(300);
    await chrome.shot(path.join(OUT, "06_viewer-khong-co-nut.png"));

    console.log("PASS  ảnh T12m: 6 tệp trong " + OUT);
    taken.push("01_truoc-xoa_gm.png", "02_hop-thoai-xoa.png", "03_sau-xoa_gm.png",
      "04_hop-thoai-xoa-vinh-vien.png", "05_sau-khoi-phuc.png", "06_viewer-khong-co-nut.png");
    for (const f of taken) if (!fs.existsSync(path.join(OUT, f))) throw new Error("thiếu ảnh " + f);
  } catch (e) {
    console.error("LỖI chụp ảnh: " + e.message);
    console.error(logs.join("").slice(-1200));
    process.exitCode = 1;
  } finally {
    if (chrome) chrome.close();
    await u.cleanup();
    await u.pool.end();
    svc.kill("SIGTERM");
  }
})();
