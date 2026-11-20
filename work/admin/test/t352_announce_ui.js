// T352: click kiểm giao diện Thông báo — nút Sửa (mở hộp, điền sẵn, lưu, danh sách cập nhật).
//   GAME_EVENTS_FILE=<bản sao events.json> PGDATABASE=ninja_test node work/admin/test/t352_announce_ui.js [ảnh_ra_thư_mục]
const path = require("path");
const u = require("./_util");
const { launch } = require("./_chrome");

const OUT = process.argv[2] || "/tmp";

(async () => {
  const svc = await u.startService();
  let chrome, id = 0;
  try {
    const gm = await u.makeAdmin("t352ui", "gm");
    const c = new u.Client();
    await c.login(gm.username, gm.password);
    const r = await c.post("/api/announcements", { kind: "marquee", text: "Bảo trì lúc 22h gõ sai T352", interval_sec: 30, reason: "tạo UI T352" });
    u.check("tạo thông báo", r.status === 200, JSON.stringify(r.body));
    id = Number(r.body.announcement.id);

    chrome = launch({ width: 1440, height: 900, profile: "/tmp/admin-t352-" + process.pid });
    await chrome.attach();
    await chrome.goto(u.BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate("document.getElementById('loginUser').value=" + JSON.stringify(gm.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(gm.password) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));");
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào console");
    await chrome.evaluate("location.hash='#/announce'");
    const btn = "document.querySelector('#anList [data-anedit=\"" + id + "\"]')";
    await chrome.waitFor("!!" + btn, "nút Sửa");

    await chrome.evaluate(btn + ".click()");
    await chrome.waitFor("!document.getElementById('modal').classList.contains('hidden') && !!document.getElementById('aeText')", "hộp Sửa");
    const pre = await chrome.evaluate("document.getElementById('aeText').value + '|' + document.getElementById('aeKind').value + '|' + document.getElementById('aeInterval').value");
    u.check("hộp Sửa điền sẵn nội dung/loại/chu kỳ", pre === "Bảo trì lúc 22h gõ sai T352|marquee|30", pre);
    await chrome.evaluate("document.getElementById('aeText').value='Bảo trì lúc 23:00 hôm nay T352';document.getElementById('aeInterval').value='45';");
    await chrome.evaluate("document.getElementById('modalOk').click()");
    const err = await chrome.evaluate("new Promise(r=>setTimeout(()=>r(document.getElementById('modalError').textContent),400))");
    u.check("Lưu không lý do bị chặn", /lý do/i.test(err), err);
    await chrome.evaluate("document.getElementById('aeReason').value='sửa giờ bảo trì';");
    await chrome.shot(path.join(OUT, "t352_edit.png"));
    await chrome.evaluate("document.getElementById('modalOk').click()");
    await chrome.waitFor("document.getElementById('modal').classList.contains('hidden')", "đóng hộp Sửa");
    await chrome.waitFor("(document.querySelector('#anList') || {}).textContent.indexOf('Bảo trì lúc 23:00 hôm nay T352') >= 0", "danh sách cập nhật");
    const a = (await u.pool.query("SELECT text, interval_sec, enabled FROM announcements WHERE id = $1", [id])).rows[0];
    u.check("Sửa qua UI lưu DB (nội dung, chu kỳ 45, vẫn bật)", a && a.text === "Bảo trì lúc 23:00 hôm nay T352" && Number(a.interval_sec) === 45 && a.enabled === true, JSON.stringify(a));
    await chrome.shot(path.join(OUT, "t352_after.png"));
  } catch (e) {
    u.check("chạy hết (không throw)", false, e.message);
  } finally {
    if (chrome) chrome.close();
    if (id) await u.pool.query("DELETE FROM announcements WHERE id = $1", [id]).catch(() => {});
    await u.cleanup();
    await u.stopService(svc);
    const s = u.summary();
    await u.pool.end();
    process.exit(s && s.fail ? 1 : 0);
  }
})();
