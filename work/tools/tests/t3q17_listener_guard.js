// T3q17 review point 1 — ĐỐI CHỨNG ÂM: sau khi client bọc lỗi listener (T3q1), lỗi JS của listener
// không còn là exception/console.error, nên công cụ trình duyệt cũ sẽ PASS GIẢ. Test này kiểm hai điều:
//   1. TĨNH: mọi công cụ trình duyệt (player.js, cdp_run.js, sweep*.js) có đọc bộ đếm
//      `EventDispatcher._listenerErrorCount` qua `work/tools/listener_errors.js`;
//   2. ĐỘNG (đối chứng âm): một trang có `EventDispatcher.reportListenerError` bị ném khi listener
//      chạy -> bộ đếm TĂNG và bộ đọc phải trả count>0 (tức `L.failed()` = true); trang không lỗi thì
//      count=0 (không báo động giả). Chạy Chrome thật, KHÔNG cần tải cả game nên nhanh.
// Chạy: node tests/t3q17_listener_guard.js  (regress gọi; exit != 0 khi FAIL)
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const L = require(path.join(__dirname, "../listener_errors"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

// ---- 1. kiểm tĩnh: công cụ nào cũng phải có guard ----
const TOOLS = ["player.js", "cdp_run.js", "sweep.js", "sweep_deep.js", "sweep_touch.js", "sweep_shapes.js"];
for (const t of TOOLS) {
  const p = path.join(__dirname, "..", t);
  const src = fs.readFileSync(p, "utf8");
  const uses = /listener_errors|_listenerErrorCount|listenerErrorCount/.test(src);
  check(uses, t + " đọc bộ đếm lỗi listener (không mù khi client bọc lỗi)");
}

// ---- 2. đối chứng âm với Chrome thật trên trang tối giản ----
const PAGE_OK = `<!doctype html><html><body><script>
  window.EventDispatcher = { _listenerErrorCount: 0, shared: function(){ return this; },
    dispatchEvent: function(k){ try { var cb = function(){ return 1; }; cb(); } catch (e) { this.reportListenerError(k, e); } },
    reportListenerError: function(k,e){ this._listenerErrorCount++; } };
</script></body></html>`;
const PAGE_BAD = `<!doctype html><html><body><script>
  window.EventDispatcher = { _listenerErrorCount: 0, shared: function(){ return this; },
    dispatchEvent: function(k){ try { var cb = function(){ return (undefined).length; }; cb(); } catch (e) { this.reportListenerError(k, e); } },
    reportListenerError: function(k,e){ this._listenerErrorCount++; } };
  window.__fire = function(){ EventDispatcher.dispatchEvent('FakeReply'); };
</script></body></html>`;

const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
  "--disable-crash-reporter", "--remote-debugging-pipe", "--user-data-dir=/tmp/t3q17-guard-" + process.pid, "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid;
const pending = new Map();
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s; inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("error", () => {});
outP.on("data", (c) => {
  buf = Buffer.concat([buf, c]); let i;
  while ((i = buf.indexOf(0)) !== -1) {
    const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
    let o; try { o = JSON.parse(raw); } catch (e) { continue; }
    if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); }
  }
});
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const openPage = async (html) => {
  await send("Page.navigate", { url: "data:text/html," + encodeURIComponent(html) });
  await sleep(400);
  await ev(L.hookExpr());
};

(async () => {
  const t = await send("Target.getTargets", {}, undefined);
  const page = t.result.targetInfos.find((x) => x.type === "page");
  sid = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined)).result.sessionId;
  await send("Runtime.enable");
  await send("Page.enable");

  // 2a. trang KHÔNG lỗi: bộ đếm phải đứng yên (không báo động giả)
  await openPage(PAGE_OK);
  const ok0 = await L.read(ev);
  await ev("EventDispatcher.dispatchEvent('FakeReply')");
  const ok1 = await L.read(ev);
  check(ok1.count === ok0.count, "trang không lỗi: bộ đếm không tăng (before " + ok0.count + " -> " + ok1.count + ")");
  check(!L.failed(ok0, ok1), "trang không lỗi: bộ đọc KHÔNG báo lỗi (không false positive)");

  // 2b. ĐỐI CHỨNG ÂM: reply cố ý thiếu field -> listener ném -> bộ đếm TĂNG -> công cụ phải FAIL
  await openPage(PAGE_BAD);
  const bad0 = await L.read(ev);
  await ev("window.__fire()");
  const bad1 = await L.read(ev);
  check(bad1.count === bad0.count + 1, "reply thiếu field: bộ đếm tăng đúng 1 (before " + bad0.count + " -> " + bad1.count + ")");
  check(L.failed(bad0, bad1), "reply thiếu field: bộ đọc trả FAIL (công cụ không PASS giả)");
  check(/LISTENER_ERRORS .*delta=1/.test(L.line(bad0, bad1, "step")), "dòng tổng kết có delta=1 để ghi vào log/JSON: " + L.line(bad0, bad1, "step"));

  chrome.kill();
  console.log("TỔNG: " + (fails ? fails + " FAIL" : "PASS (0 FAIL)"));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  lỗi test: " + e.stack); chrome.kill(); process.exit(1); });
