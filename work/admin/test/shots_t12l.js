// T12l — ảnh bằng chứng ô chọn vật phẩm của GM console (Chrome headless qua CDP, dùng _chrome.js).
// Chụp HAI lượt trên cùng một script: trước khi sửa (#122: ô trống chỉ 30 dòng, tìm "keo" ra 0) và
// sau khi sửa, để so cặp ảnh trong work/tools/reports/T12l/.
//   PGDATABASE=ninja_test PGOPTIONS="-c search_path=j93,public" \
//     SHOT_PORT=17790 SHOT_TAG=before node work/admin/test/shots_t12l.js
// In ra một dòng JSON tổng hợp số đo (số dòng tải được, có thấy Kẹo/Chìa… không) để ghi vào báo cáo.
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const OUT = path.join(__dirname, "../../tools/reports/T12l");
const SHOT_PORT = Number(process.env.SHOT_PORT || 17790);
const TAG = process.env.SHOT_TAG || "after";
process.env.ADMIN_PORT = String(SHOT_PORT);
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
const u = require("./_util");
const BASE = "http://127.0.0.1:" + SHOT_PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { launch } = require("./_chrome");

// ---------- dữ liệu mẫu: 1 GM owner + 1 tài khoản có 1 nhân vật ở S1 ----------
async function seed() {
  const admin = await u.makeAdmin("t12l_shot", "owner");
  const acc = await u.makeAccount("ninja_t12l");
  await u.pool.query("UPDATE accounts SET last_login_at = now() - interval '20 minutes', last_ip = '127.0.0.1' WHERE id = $1", [acc.id]);
  const ch = await u.makeCharacter(acc.id, 1, { name: "Nhẫn Giả T12l", gold: 1000000, stone: 10000, sp: 60, level: 8, vip: 3 });
  await u.addItem(ch.id, 10, 2);      // Khung VIP (item_type 10 = dòng đầu bảng item)
  await u.addItem(ch.id, 10210, 4);   // Kẹo (item_type 5 = dòng cuối bảng, bug #122 không chọn được)
  return { admin, acc, ch };
}

const pickInfo = `(function(){
  var p = document.querySelectorAll('#bgResults .pick');
  var t = Array.prototype.map.call(p, function(x){ return x.textContent.replace(/\\s+/g,' ').trim(); });
  return { n: p.length, first: t.slice(0,3), last: t.slice(-3) };
})()`;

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
  const out = { tag: TAG };
  try {
    for (let i = 0; i < 120; i += 1) {
      await sleep(100);
      try { if ((await fetch(BASE + "/api/me")).status === 401) break; } catch (e) { /* chưa lên */ }
    }
    const data = await seed();
    const pw = "matkhau-t12l-1234";
    const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
    const h = hashPassword(pw);
    await u.pool.query("UPDATE admin_users SET pass_hash = $2 WHERE id = $1", [data.admin.id, h.salt + ":" + h.hash]);

    chrome = launch({ width: 1440, height: 1000, profile: "/tmp/admin-t12l-chrome-" + process.pid });
    await chrome.attach();
    await chrome.goto(BASE + "/");
    await chrome.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await chrome.evaluate(
      "document.getElementById('loginUser').value=" + JSON.stringify(data.admin.username) + ";" +
      "document.getElementById('loginPass').value=" + JSON.stringify(pw) + ";" +
      "document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));"
    );
    await chrome.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào được console");

    // --- trang Tài khoản → chi tiết nhân vật → hộp thoại "Thêm / bớt đồ & ninja" ---
    await chrome.evaluate("location.hash='#/accounts'");
    await chrome.waitFor("!!document.querySelector('#accQ')", "trang Tài khoản");
    await chrome.evaluate(
      "document.getElementById('accQ').value=" + JSON.stringify(data.acc.username) + ";" +
      "document.getElementById('accSearch').click();"
    );
    await chrome.waitFor("!!document.querySelector('#accList tbody tr')", "danh sách tài khoản");
    await chrome.evaluate("document.querySelector('#accList tbody tr').click()");
    await chrome.waitFor("!!document.querySelector('.server-card')", "chi tiết theo server");
    await chrome.evaluate("document.querySelector('[data-act=bag]').click()");
    await chrome.waitFor("!!document.getElementById('bgKind')", "hộp thoại thêm đồ");

    // 1. Ô trống: GM lướt danh sách đầu tiên.
    await chrome.evaluate("var k=document.getElementById('bgKind'); k.value='item'; k.dispatchEvent(new Event('change'));");
    await sleep(900);
    await chrome.shot(path.join(OUT, TAG + "_01_o-trong-trang-dau.png"));
    out.empty = await chrome.evaluate(pickInfo);
    out.emptyTotalTxt = await chrome.evaluate("(function(){var m=document.getElementById('bgMore');return m?m.textContent.replace(/\\s+/g,' ').trim():null;})()");
    out.hasTypeFilter = await chrome.evaluate("!!document.getElementById('bgType')");

    // 2. Tìm "keo" (không dấu) — GM chỉ muốn ra Kẹo 10210.
    await chrome.evaluate("var q=document.getElementById('bgSearch'); q.value='keo'; q.dispatchEvent(new Event('input'));");
    await sleep(1000);
    await chrome.shot(path.join(OUT, TAG + "_02_tim-keo.png"));
    out.keo = await chrome.evaluate(pickInfo);

    // 3. Tải hết danh sách (ô trống) rồi lướt tới cuối: phải với tới Kẹo/Búp bê/Bí đỏ/Tem/Chìa.
    await chrome.evaluate("var q=document.getElementById('bgSearch'); q.value=''; q.dispatchEvent(new Event('input'));");
    await sleep(700);
    for (let i = 0; i < 40; i += 1) {
      const more = await chrome.evaluate("!!document.getElementById('bgMoreBtn')");
      if (!more) break;
      await chrome.evaluate("document.getElementById('bgMoreBtn').click()");
      await sleep(220);
    }
    await sleep(500);
    await chrome.evaluate("var b=document.getElementById('bgResults'); b.scrollTop=b.scrollHeight;");
    await sleep(300);
    await chrome.shot(path.join(OUT, TAG + "_03_tai-het-danh-sach.png"));
    out.all = await chrome.evaluate(pickInfo);
    out.allNames = await chrome.evaluate(
      "(function(){var t=Array.prototype.map.call(document.querySelectorAll('#bgResults .pick'),function(x){return x.textContent;});" +
      "return ['Kẹo','Búp bê','Bí đỏ','Tem','Chìa sắt','Chìa bạc','Chìa khóa vàng'].map(function(n){return n+':'+(t.some(function(s){return s.indexOf(n)>=0})?'có':'KHÔNG');});})()"
    );
    out.moreTxt = await chrome.evaluate("(function(){var m=document.getElementById('bgMore');return m?m.textContent.replace(/\\s+/g,' ').trim():null;})()");
    await chrome.evaluate("document.getElementById('modalCancel').click()");

    // --- trang Hộp thư & Vật phẩm: ô chọn phần thưởng (select) phải có đủ danh sách ---
    await chrome.evaluate("location.hash='#/mail'");
    await chrome.waitFor("!!document.getElementById('mailRewards_add')", "form Hộp thư");
    await chrome.evaluate("document.getElementById('mailRewards_add').click()");
    await chrome.waitFor("!!document.querySelector('#mailRewards .rw-type')", "dòng phần thưởng");
    await chrome.evaluate("var t=document.querySelector('#mailRewards .rw-type'); t.value='1'; t.dispatchEvent(new Event('change'));");
    await chrome.waitFor("!!document.querySelector('#mailRewards .rw-item')", "ô chọn phần thưởng Hộp thư");
    await sleep(900);
    // Ô chọn chỉ dựng option của món đang lưu; TRỌN danh sách dựng khi GM trỏ chuột vào ô.
    out.mailOptsBefore = await chrome.evaluate("document.querySelectorAll('#mailRewards .rw-item option').length");
    await chrome.evaluate("var s=document.querySelector('#mailRewards .rw-item'); s.dispatchEvent(new Event('pointerover'));");
    await sleep(700);
    out.mailOpts = await chrome.evaluate("document.querySelectorAll('#mailRewards .rw-item option').length");
    await chrome.evaluate(
      "(function(){var s=document.getElementById('mailRewards').querySelector('.rw-item');" +
      "var o=Array.prototype.find.call(s.options,function(x){return x.value==='10210';});" +
      "if(o){s.value='10210';}return !!o;})()"
    );
    await sleep(400);
    await chrome.shot(path.join(OUT, TAG + "_04_hop-thu-chon-keo.png"));
    out.mailKeo = await chrome.evaluate(
      "(function(){var s=document.getElementById('mailRewards').querySelector('.rw-item');" +
      "var o=s.options[s.selectedIndex];return o?o.textContent:null;})()"
    );

    // --- trang Chu kỳ: 104 sự kiện / 140 ô chọn — phải vẽ NHANH (không nhồi 588 option vào mọi ô)
    // và mỗi ô vẫn với tới được trọn danh sách khi GM trỏ chuột vào.
    const tCycle = Date.now();
    await chrome.evaluate("location.hash='#/cycle'");
    await chrome.waitFor("!!document.querySelector('#cycRows .reward-row .rw-item')", "trang Chu kỳ", 900);
    out.cycleMs = Date.now() - tCycle;
    out.cycleSelects = await chrome.evaluate("document.querySelectorAll('#cycRows .rw-item').length");
    out.cycleOpts = await chrome.evaluate("document.querySelectorAll('#cycRows .rw-item option').length");
    out.cycleSaved = await chrome.evaluate(
      "(function(){var s=document.querySelector('#cycRows .rw-item');var o=s.options[s.selectedIndex];" +
      "return {value:s.value, text:o?o.textContent:null};})()"
    );
    await chrome.evaluate("var s=document.querySelector('#cycRows .rw-item'); s.dispatchEvent(new Event('pointerover'));");
    await sleep(600);
    out.cycleOptsAfterHover = await chrome.evaluate("document.querySelectorAll('#cycRows .rw-item')[0].options.length");
    await chrome.shot(path.join(OUT, TAG + "_05_chu-ky.png"));

    // Canh đúng quyết định thiết kế: trang Chu kỳ KHÔNG được nhồi trọn bảng vào mọi ô (chậm 2,3 s) nhưng
    // MỘT ô khi GM trỏ vào phải có trọn danh sách (không còn cắt 40 dòng như trước #122).
    if (out.cycleOpts > out.cycleSelects * 3) throw new Error("trang Chu kỳ nhồi cả bảng vào mọi ô chọn: " + out.cycleOpts + " option");
    if (out.cycleOptsAfterHover < 589) throw new Error("ô chọn Chu kỳ không dựng trọn danh sách khi trỏ vào: " + out.cycleOptsAfterHover + " option");
    if (out.mailOpts < 589) throw new Error("ô chọn Hộp thư thiếu danh sách sau khi trỏ vào: " + out.mailOpts);
  } catch (e) {
    console.error("LỖI chụp ảnh: " + e.message);
    console.error(logs.join("").slice(-1500));
    process.exitCode = 1;
  } finally {
    if (chrome) chrome.close();
    await u.cleanup();
    await u.pool.end();
    svc.kill("SIGTERM");
    console.log("T12L_JSON " + JSON.stringify(out));
  }
})();
