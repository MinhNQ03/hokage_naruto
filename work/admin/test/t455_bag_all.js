// T455 — hộp thoại "Thêm / bớt đồ & ninja": ô "Tất cả" áp MỘT số lượng cho MỌI mục đang lọc
// (vd loại "Mảnh nhẫn thuật" 100 mục > BAG_MAX_ITEMS 50 ⇒ client gửi theo lô). Bấm thật qua Chrome.
//   PGDATABASE=ninja_test node work/admin/test/t455_bag_all.js
const path = require("path");
const { spawn } = require("child_process");
const PORT = Number(process.env.SHOT_PORT || 17795);
process.env.ADMIN_PORT = String(PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
const u = require("./_util");
const { launch } = require("./_chrome");
const BASE = "http://127.0.0.1:" + PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const svc = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
    env: Object.assign({}, process.env, { ADMIN_PORT: String(PORT) }), stdio: ["ignore", "pipe", "pipe"] });
  const logs = [];
  svc.stdout.on("data", (c) => logs.push(String(c)));
  svc.stderr.on("data", (c) => logs.push(String(c)));
  let chrome;
  try {
    for (let i = 0; i < 120; i += 1) {
      await sleep(100);
      try { if ((await fetch(BASE + "/api/me")).status === 401) break; } catch (e) { /* chưa lên */ }
    }
    const admin = await u.makeAdmin("t455", "owner");
    const acc = await u.makeAccount("ninja_t455");
    const ch = await u.makeCharacter(acc.id, 1, { name: "Nhẫn Giả T455", level: 8 });
    await u.addItem(ch.id, 30101, 2);
    const pw = "matkhau-t455-1234";
    const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
    const h = hashPassword(pw);
    await u.pool.query("UPDATE admin_users SET pass_hash = $2 WHERE id = $1", [admin.id, h.salt + ":" + h.hash]);

    chrome = launch({ width: 1200, height: 1000, profile: "/tmp/admin-t455-chrome-" + process.pid });
    await chrome.attach();
    await chrome.goto(BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate("document.getElementById('loginUser').value=" + JSON.stringify(admin.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(pw) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));");
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào console");
    await chrome.evaluate("location.hash='#/accounts'");
    await chrome.waitFor("!!document.querySelector('#accQ')", "trang Tài khoản");
    await chrome.evaluate("document.getElementById('accQ').value=" + JSON.stringify(acc.username) + ";document.getElementById('accSearch').click();");
    await chrome.waitFor("!!document.querySelector('#accList tbody tr')", "danh sách");
    await chrome.evaluate("document.querySelector('#accList tbody tr').click()");
    await chrome.waitFor("!!document.querySelector('[data-act=bag]')", "chi tiết");
    await chrome.evaluate("document.querySelector('[data-act=bag]').click()");
    await chrome.waitFor("document.querySelectorAll('#bgType option').length > 1", "loại vật phẩm");
    // chọn loại "Mảnh nhẫn thuật"
    const typ = await chrome.evaluate("(function(){var s=document.getElementById('bgType');for(var o of s.options) if(/Mảnh nhẫn thuật/.test(o.textContent)){s.value=o.value;s.dispatchEvent(new Event('change'));return o.value;}return null;})()");
    if (!typ) throw new Error("không thấy loại Mảnh nhẫn thuật");
    await sleep(800);
    await chrome.evaluate("var a=document.getElementById('bgAll');a.checked=true;a.dispatchEvent(new Event('change'));" +
      "document.getElementById('bgAmount').value='3';document.getElementById('bgReason').value='test T455';window.confirm=function(){return true;};");
    const hint = await chrome.evaluate("document.getElementById('bgChosen').textContent");
    const expect = await chrome.evaluate("fetch('/api/catalog?kind=item&q=&type=" + typ + "&limit=1000').then(r=>r.json()).then(j=>j.rows.map(r=>r.id))");
    await chrome.evaluate("document.getElementById('modalOk').click()");
    await chrome.waitFor("document.getElementById('modal').classList.contains('hidden')", "modal đóng sau áp", 30000);
    const { rows } = await u.pool.query("SELECT item_id, amount FROM character_items WHERE character_id=$1", [ch.id]);
    const got = new Map(rows.map((r) => [Number(r.item_id), Number(r.amount)]));
    const miss = expect.filter((id) => (got.get(id) || 0) !== (id === 30101 ? 5 : 3));
    const audits = (await u.pool.query("SELECT count(*)::int n FROM admin_audit_log WHERE reason LIKE 'test T455%'").catch(() => ({ rows: [{ n: -1 }] }))).rows[0].n;
    u.check("gợi ý ghi tổng số mục", /Tất cả 100 mục/.test(hint), hint);
    u.check("loại có >50 mục (phải chia lô)", expect.length > 50, expect.length);
    u.check("mọi mục +3 (30101: 2→5)", miss.length === 0, "sai " + miss.length + ": " + miss.slice(0, 5));
    u.check("mỗi mục 1 dòng audit", audits === expect.length, audits);
  } catch (e) {
    u.check("chạy hết kịch bản", false, e.message + "\n" + logs.join("").slice(-1500));
  } finally {
    if (chrome) chrome.close();
    await u.cleanup();
    await u.pool.end();
    svc.kill("SIGTERM");
    const s = u.summary(); console.log("T455 " + s.pass + " PASS / " + s.fail + " FAIL"); if (s.fail) process.exitCode = 1;
  }
})();
