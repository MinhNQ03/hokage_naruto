// J87 — ẢNH THẬT trang web danh sách tài khoản của GM console (thay ảnh game chụp nhầm ở T26).
// Dùng ĐÚNG cách của work/admin/test/shots.js: bật console thật (work/admin/server.js trên cổng riêng)
// rồi mở Chrome thật qua CDP (_chrome.launch) và chụp trang web, không phải cảnh game.
//   PGDATABASE=ninja_test MOCK_PORT=51000 T26_SCHEMA=j105 node work/admin/test/t26_shot.js
const fs = require("fs");
const path = require("path");
const PORTS = require("../../tools/ports");
const { Harness, sql } = require("../../tools/t7b_harness");
const { launch } = require("./_chrome");

const OUT = path.join(__dirname, "../../tools/reports/T26");
const H = new Harness({
  schema: process.env.T26_SCHEMA || PORTS.schema("t26"),
  mockPort: PORTS.mockPort(61, "T26_MOCK_PORT"),
  adminPort: PORTS.adminPort(62, "T26_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Id CỐ ĐỊNH: accounts.id của B trùng characters.id của A (cùng bẫy với t26_one_id.js) để ảnh chứng
// minh ô tìm so ID NHÂN VẬT chứ không phải ID tài khoản.
const ACC_A = 910001, CHAR_A = 910002, ACC_B = 910002, CHAR_B = 910003;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await H.prepare();
  const tag = String(Date.now()).slice(-6);
  await pg(
    "INSERT INTO accounts (id, username, pass_hash) VALUES ($1, $2, 'x:y'), ($3, $4, 'x:y')",
    [ACC_A, "t26shot_a_" + tag, ACC_B, "t26shot_b_" + tag]);
  await pg(
    "INSERT INTO characters (id, account_id, server_id, name, level) VALUES ($1, $2, 1, $3, 55), ($4, $5, 3, $6, 12)",
    [CHAR_A, ACC_A, "Nhẫn Giả " + tag, CHAR_B, ACC_B, "Bóng Đêm " + tag]);
  await H.startAdmin();

  const chrome = launch({ width: 1440, height: 900, profile: "/tmp/t26-shot-chrome-" + process.pid });
  let ok = false;
  try {
    await chrome.attach();
    await chrome.goto(H.adminBase + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate(
      "document.getElementById('loginUser').value=" + JSON.stringify(H.ownerUser) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(H.ownerPass) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));");
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");

    // (1) Trang danh sách tài khoản: chip nhân vật dạng "· ID <số>", KHÔNG có cột ID tài khoản.
    await chrome.evaluate("location.hash='#/accounts'");
    await chrome.waitFor("!!document.querySelector('#accQ')", "trang Tài khoản");
    await chrome.evaluate("document.getElementById('accSearch').click();");
    await chrome.waitFor("document.querySelectorAll('#accList tbody tr').length >= 2", "danh sách tài khoản");
    await sleep(400);
    const heads = await chrome.evaluate("Array.prototype.map.call(document.querySelectorAll('#accList thead th'),function(x){return x.textContent.trim();}).join(' | ')");
    const chips = await chrome.evaluate("Array.prototype.map.call(document.querySelectorAll('#accList tbody .chip, #accList tbody td'),function(x){return x.textContent.trim();}).join(' ~ ')");
    console.log("CỘT: " + heads);
    console.log("CHIP: " + chips.slice(0, 400));
    await chrome.shot(path.join(OUT, "admin_accounts.png"));

    // (2) Tìm theo ĐÚNG số ID nhân vật của A (= accounts.id của B) → phải ra tài khoản A, không ra B.
    await chrome.evaluate(
      "document.getElementById('accQ').value=" + JSON.stringify(String(CHAR_A)) + ";" +
      "document.getElementById('accSearch').click();");
    await chrome.waitFor("document.querySelectorAll('#accList tbody tr').length === 1", "kết quả tìm theo ID " + CHAR_A);
    await sleep(400);
    const rows = await chrome.evaluate("Array.prototype.map.call(document.querySelectorAll('#accList tbody tr'),function(x){return x.textContent.replace(/\\s+/g,' ').trim();}).join(' || ')");
    console.log("TÌM " + CHAR_A + " → " + rows.slice(0, 300));
    await chrome.shot(path.join(OUT, "admin_accounts_search_id.png"));
    if (rows.indexOf("t26shot_a_") < 0 || rows.indexOf("t26shot_b_") >= 0) throw new Error("tìm theo ID nhân vật ra sai tài khoản");
    ok = true;
  } catch (e) {
    console.error("LỖI chụp ảnh: " + e.message);
  } finally {
    chrome.close();
    console.log(ok ? "XONG: đã chụp ảnh web thật" : "KHÔNG chụp được");
    if (!ok) process.exitCode = 1;
    await H.finish();
  }
})();
