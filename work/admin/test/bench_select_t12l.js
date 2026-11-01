// T12l — đo chi phí DOM của ô chọn khi mỗi <select> phần thưởng chứa TRỌN bảng item (588 dòng).
// Trang Chu kỳ vẽ 104 sự kiện; mỗi dòng phần thưởng loại 1/2/12 là một <select>. Câu hỏi: nhồi 588
// option vào 140 select (≈82k node) có làm trang chậm tới mức GM thấy không?
//   node work/admin/test/bench_select_t12l.js
// (không DB, không cổng — chỉ Chrome headless dựng DOM và đo)
const path = require("path");
const { launch, sleep } = require("./_chrome");

(async () => {
  const chrome = launch({ width: 1440, height: 900, profile: "/tmp/admin-t12l-bench-" + process.pid });
  try {
    await chrome.attach();
    await chrome.goto("data:text/html,<body><div id=box></div></body>");
    const out = await chrome.evaluate(`(async function(){
      var N = 588, ROWS = 140;
      function options(n, all) {
        var html = '<option value="0">— chọn —</option>';
        for (var k = 0; k < n; k++) html += '<option value="' + (10000 + k) + '">Vật phẩm thử ' + k + ' · #' + (10000 + k) + ' · Đồ bán lấy tiền</option>';
        return html;
      }
      async function run(nPer) {
        var box = document.getElementById('box'); box.innerHTML = '';
        var t0 = performance.now();
        for (var i = 0; i < ROWS; i++) {
          var s = document.createElement('select');
          s.innerHTML = options(nPer, false);
          box.appendChild(s);
        }
        box.offsetHeight;                       // buộc layout
        await new Promise(function(r){ requestAnimationFrame(function(){ requestAnimationFrame(r); }); });
        return Math.round(performance.now() - t0);
      }
      var oldMs = await run(40);                 // trước #122: 40 option/select
      var naiveMs = await run(N);                // nhồi trọn 588 vào MỌI ô (đã bỏ — quá chậm)
      var lazyMs = await run(1);                 // nay: mỗi ô 1-2 option (món đang lưu), dựng trọn khi GM trỏ vào
      var box = document.getElementById('box');
      var t1 = performance.now();
      box.querySelectorAll('select')[0].innerHTML = options(N, true);   // một ô được mở
      box.offsetHeight;
      var oneMs = Math.round(performance.now() - t1);
      return { rows: ROWS, oldMs: oldMs, naiveFullMs: naiveMs, lazyMs: lazyMs, fillOneMs: oneMs,
               oldOptions: ROWS * 41, naiveOptions: ROWS * 589, lazyOptions: ROWS * 2 };
    })()`);
    console.log(JSON.stringify(out));
    console.log("140 ô chọn: trước (40 option/ô) " + out.oldMs + " ms · nhồi trọn (" + out.naiveOptions +
      " option) " + out.naiveFullMs + " ms · nay (" + out.lazyOptions + " option, dựng trọn khi trỏ vào) " +
      out.lazyMs + " ms + " + out.fillOneMs + " ms cho ô được mở");
  } catch (e) {
    console.error("LỖI đo: " + e.message);
    process.exitCode = 1;
  } finally {
    chrome.close();
    await sleep(100);
  }
})();
