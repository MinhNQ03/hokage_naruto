// T47: kiểm giao diện thật trang Chu kỳ (Chrome headless): cây 5 thẻ, bảng dòng đổi Scroll Exchange, thêm dòng,
// Lưu, tải lại thấy 2 dòng, chụp ảnh. Chạy với một slot click kit đã `env.sh up 70` có GAME_EVENTS_FILE trỏ bản sao
// lịch (Scroll Exchange = types 15):
//   ADMIN_BASE=http://127.0.0.1:37003 node work/admin/test/t47_ui.js
const path = require("path");
const { launch, sleep } = require("./_chrome");
const BASE = process.env.ADMIN_BASE || "http://127.0.0.1:37003";
const OUT = path.join(__dirname, "../../tools/reports/T47");
const USER = process.env.ADMIN_USER || "click_owner", PASS = process.env.ADMIN_PASS || "click-owner-pass";

(async () => {
  const c = launch({ width: 1440, height: 1000, profile: "/tmp/admin-t47-" + process.pid });
  let ok = true;
  const must = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) ok = false; };
  try {
    await c.attach();
    await c.goto(BASE + "/");
    await c.waitFor("!!document.getElementById('loginForm')", "form đăng nhập");
    await c.evaluate("document.getElementById('loginUser').value=" + JSON.stringify(USER) + ";document.getElementById('loginPass').value=" + JSON.stringify(PASS) +
      ";document.getElementById('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));");
    await c.waitFor("!document.getElementById('appView').classList.contains('hidden')", "vào console");
    await c.evaluate("try{localStorage.removeItem('cycOpen')}catch(e){};location.hash='#/cycle'");
    await c.waitFor("document.querySelectorAll('#cycRows .cyc-l1').length>=5", "5 thẻ");
    await sleep(500);
    must((await c.evaluate("document.querySelectorAll('#cycRows .cyc-l1').length")) === 5, "luôn đủ 5 thẻ");
    must(await c.evaluate("document.querySelectorAll('#cycRows [data-add-card]').length===5"), "mỗi thẻ có nút + Thêm nhóm");
    await c.evaluate("document.querySelectorAll('#cycRows .cyc-l1').forEach(function(d){d.open=false});document.getElementById('cycRows').scrollIntoView()");
    await sleep(300);
    await c.shot(path.join(OUT, "tree.png"));

    // Mở Đổi Thưởng > Scroll Exchange (click thật vào summary)
    await c.evaluate(`(function(){var ds=[].slice.call(document.querySelectorAll('#cycRows .cyc-l1'));
      var card=ds.filter(function(d){return d.querySelector('.cyc-sum1 b').textContent==='Đổi Thưởng'})[0];card.querySelector('summary').click();
      var g=[].slice.call(card.querySelectorAll('.cyc-grp')).filter(function(x){return x.querySelector('.cyc-sum2 b').textContent==='Scroll Exchange'})[0];
      g.querySelector('summary').click();g.scrollIntoView();})()`);
    await sleep(800);
    const n0 = await c.evaluate("document.querySelectorAll('#cycRows .cyc-grp[open] .xl[data-ev]').length");
    must(n0 === 1, "Scroll Exchange hiện bảng dòng đổi (1 dòng) (" + n0 + ")");
    // + Thêm dòng đổi
    await c.evaluate("document.querySelector('#cycRows .cyc-grp[open] [data-add-xl]').click()");
    await sleep(800);
    const n = await c.evaluate("document.querySelectorAll('#cycRows .cyc-grp[open] .xl[data-ev]').length");
    must(n === 2, "thêm dòng => 2 dòng (" + n + ")");
    // Dòng mới: Cần = 200 Chìa khóa vàng (item 10430), Nhận = SR.Âm Dương Độn (trang bị 30611)
    const setRow = (box, type, itemId, amount) => `(async function(){var box=document.querySelector('${box}');
      var ty=box.querySelector('.rw-type');ty.value='${type}';ty.dispatchEvent(new Event('change',{bubbles:true}));
      await new Promise(r=>setTimeout(r,400));
      var it=box.querySelector('.rw-item');if(it){it.dispatchEvent(new Event('focus'));await new Promise(r=>setTimeout(r,900));it.value='${itemId}';it.dispatchEvent(new Event('change',{bubbles:true}));}
      box.querySelector('.rw-amount').value='${amount}';box.querySelector('.rw-amount').dispatchEvent(new Event('input',{bubbles:true}));return box.querySelector('.rw-item')?box.querySelector('.rw-item').value:'';})()`;
    const idx = await c.evaluate("(function(){var l=document.querySelectorAll('#cycRows .cyc-grp[open] .xl[data-ev]');return l[l.length-1].dataset.ev})()");
    const lastLine = '#cycRows .cyc-grp[open] .xl[data-ev="' + idx + '"]';
    const r1 = await c.evaluate(setRow(lastLine + " #cycExch" + idx + " .reward-row", 1, 10430, 200));
    const r2 = await c.evaluate(setRow(lastLine + " #cycRewards" + idx + " .reward-row", 2, 30611, 1));
    must(String(r1) === "10430" && String(r2) === "30611", "chọn được 10430 / 30611 (" + r1 + "," + r2 + ")");
    await c.evaluate("document.querySelector('#cycRows .cyc-grp[open]').scrollIntoView()");
    await sleep(400);
    await c.shot(path.join(OUT, "exchange.png"));
    // Lưu
    await c.evaluate("document.getElementById('cycReason').value='T47 test thêm dòng đổi';document.getElementById('cycSaveBar').click()");
    await c.waitFor("/Đã ghi file/.test(document.getElementById('cycMsg').textContent)", "lưu xong");
    must(!/lỗi/i.test(await c.evaluate("document.getElementById('cycMsg').textContent")), "lưu không lỗi");
    // Tải lại trang, mở lại nhóm, đếm dòng
    await c.evaluate("location.reload()");
    await sleep(1500);
    await c.waitFor("document.querySelectorAll('#cycRows .cyc-l1').length>=5", "5 thẻ sau tải lại");
    await sleep(400);
    const after = await c.evaluate("document.querySelectorAll('#cycRows .cyc-grp[open] .xl[data-ev]').length");
    must(after === 2, "tải lại: nhóm (nhớ mở) có 2 dòng (" + after + ")");
    const saved = await c.evaluate(`JSON.stringify([].slice.call(document.querySelectorAll('#cycRows .cyc-grp[open] .xl[data-ev]')).map(function(x){return [x.querySelector('.cyc-id').value,x.querySelectorAll('[id^=cycExch] .reward-row').length]}))`);
    console.log("dòng sau tải lại: " + saved);
  } catch (e) { ok = false; console.log("FAIL ngoại lệ: " + e.message); }
  finally { c.close(); }
  console.log(ok ? "TỔNG: OK" : "TỔNG: FAIL");
  process.exit(ok ? 0 : 1);
})();
