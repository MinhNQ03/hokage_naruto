// T300: click kiểm giao diện Giftcode — nút Sửa (mở hộp, điền sẵn, lưu) + nút Xoá (xác nhận, mất khỏi danh sách).
//   GAME_EVENTS_FILE=<bản sao events.json> PGDATABASE=ninja_test node work/admin/test/t300_giftcode_ui.js [ảnh_ra_thư_mục]
const path = require("path");
const u = require("./_util");
const { launch, sleep } = require("./_chrome");

const CODE = "QUÀ UI T300";
const OUT = process.argv[2] || "/tmp";

(async () => {
  const svc = await u.startService();
  let chrome;
  try {
    await u.pool.query("DELETE FROM gift_codes WHERE code = $1", [CODE]);
    const gm = await u.makeAdmin("t300ui", "gm");
    const c = new u.Client();
    await c.login(gm.username, gm.password);
    let r = await c.post("/api/giftcodes", { codes: CODE, max_uses: 10, reason: "tạo mã UI T300", rewards: [{ type: 3, item_id: 0, amount: 5 }] });
    u.check("tạo mã", r.status === 200, JSON.stringify(r.body));

    chrome = launch({ width: 1440, height: 900, profile: "/tmp/admin-t300-" + process.pid });
    await chrome.attach();
    await chrome.goto(u.BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate("document.getElementById('loginUser').value=" + JSON.stringify(gm.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(gm.password) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));");
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào console");
    await chrome.evaluate("location.hash='#/giftcode'");
    const sel = (a) => "document.querySelector('#gcList [" + a + "=\"" + CODE + "\"]')";
    await chrome.waitFor("!!" + sel("data-edit"), "nút Sửa");

    // ---- Sửa ----
    await chrome.evaluate(sel("data-edit") + ".click()");
    await chrome.waitFor("!document.getElementById('modal').classList.contains('hidden') && !!document.querySelector('#geRewards input, #geRewards select')", "hộp Sửa");
    const pre = await chrome.evaluate("document.getElementById('geMax').value");
    u.check("hộp Sửa điền sẵn tổng lượt = 10", pre === "10", "geMax=" + pre);
    await chrome.evaluate("document.getElementById('geMax').value='77';document.getElementById('geNote').value='ghi chú UI';" +
      "document.getElementById('geReason').value='sửa qua giao diện';");
    await chrome.shot(path.join(OUT, "t300_edit.png"));
    await chrome.evaluate("document.getElementById('modalOk').click()");
    await chrome.waitFor("document.getElementById('modal').classList.contains('hidden')", "đóng hộp Sửa");
    await chrome.waitFor("(document.querySelector('#gcList') || {}).textContent.indexOf('ghi chú UI') >= 0", "danh sách cập nhật");
    const g = (await u.pool.query("SELECT max_uses, note, rewards FROM gift_codes WHERE code = $1", [CODE])).rows[0];
    u.check("Sửa qua UI lưu DB (77, ghi chú, quà giữ nguyên)", g && g.max_uses === 77 && g.note === "ghi chú UI" && g.rewards.length === 1 && g.rewards[0].amount === 5, JSON.stringify(g));

    // ---- Xoá ----
    await chrome.evaluate(sel("data-del") + ".click()");
    await chrome.waitFor("!document.getElementById('modal').classList.contains('hidden') && !!document.getElementById('delReason')", "hộp Xoá");
    await chrome.evaluate("document.getElementById('modalOk').click()");
    await sleep(400);
    const err = await chrome.evaluate("document.getElementById('modalError').textContent");
    u.check("Xoá không lý do bị chặn", /lý do/i.test(err) && !!(await u.pool.query("SELECT 1 FROM gift_codes WHERE code=$1", [CODE])).rows.length, err);
    await chrome.evaluate("document.getElementById('delReason').value='tạo nhầm';document.getElementById('modalOk').click()");
    await chrome.waitFor("document.getElementById('modal').classList.contains('hidden')", "đóng hộp Xoá");
    await chrome.waitFor("!" + sel("data-del"), "mã biến khỏi danh sách");
    const left = (await u.pool.query("SELECT 1 FROM gift_codes WHERE code=$1", [CODE])).rows.length;
    u.check("Xoá qua UI: mất khỏi DB + danh sách", left === 0);
    await chrome.shot(path.join(OUT, "t300_after_delete.png"));
  } catch (e) {
    u.check("chạy hết (không throw)", false, e.message);
  } finally {
    if (chrome) chrome.close();
    await u.pool.query("DELETE FROM gift_codes WHERE code = $1", [CODE]).catch(() => {});
    await u.cleanup();
    await u.stopService(svc);
    const s = u.summary();
    await u.pool.end();
    process.exit(s && s.fail ? 1 : 0);
  }
})();
