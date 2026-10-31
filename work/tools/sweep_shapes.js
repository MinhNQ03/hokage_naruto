// T3q1 — quét TRÌNH DUYỆT cho lớp lỗi "văng game vì reply thiếu field/null".
//
// Ý tưởng: chơi thật (player.js giữ Chrome ở cổng 9334, static server riêng cổng 8091 trỏ mock 8907)
// tới màn chính, BẬT chế độ làm hỏng dạng reply của mock (`/__shapefuzz?on=1`: mỗi reply/push bị bỏ
// một field hoặc đặt một field = null), rồi bấm MỌI nút ở màn chính + mọi nút trong popup mở ra.
// Ghi lại: lỗi listener client tự bắt (reportListenerError), lỗi thoát ra window.onerror, toast, lệnh
// đã gửi. Chế độ `old=1` gắn lại reportListenerError để NÉM tiếp — mô phỏng client TRƯỚC khi bọc lỗi,
// chứng minh lớp lỗi có thật (uncaught > 0) và bản sửa đổi hành vi (uncaught = 0).
//
// usage: MOCK_PORT=8907 PLAYER_PORT=9334 node sweep_shapes.js out.json [old=0]
const http = require("http");
const fs = require("fs");
const path = require("path");

const outFile = process.argv[2] || path.join(__dirname, "reports/T3q17/sweep_shapes.json");
const OLD = process.argv[3] === "1";
const PLAYER = Number(process.env.PLAYER_PORT || 9334);
const MOCK = Number(process.env.MOCK_PORT || 8907);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const L = require("./listener_errors"); // T3q17 review: đọc bộ đếm lỗi listener của client.

function get(port, p, timeout) {
  return new Promise((res) => {
    const req = http.get({ host: "127.0.0.1", port, path: p, timeout: timeout || 15000 }, (r) => {
      let d = ""; r.on("data", (c) => (d += c));
      r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res({ raw: d }); } });
    });
    req.on("error", (e) => res({ error: e.message }));
    req.on("timeout", () => { req.destroy(); res({ error: "timeout" }); });
  });
}
const ui = (q) => get(PLAYER, "/ui?q=" + encodeURIComponent(q || ""));
const click = (x, y) => get(PLAYER, "/click?x=" + x + "&y=" + y);
const evalJs = (js) => get(PLAYER, "/eval?js=" + encodeURIComponent(js));
const logNew = () => get(PLAYER, "/log");
const shapeFuzz = (on) => get(MOCK, "/__shapefuzz?on=" + (on ? 1 : 0));
const labels = (nodes) => (nodes || []).map((n) => n.text || n.name).filter(Boolean).join(" | ");

const WALKER = `(function(){
  var OLD = ${OLD ? 1 : 0};
  var L = window.__sweep = { state: 'run', total: 0, done: 0, listenerErrors: [], uncaught: [], rows: [], cmds: [], toasts: [] };
  window.addEventListener('error', function(e){ L.uncaught.push('WINDOW ' + String(e.message || e)); });
  var nu = window.NumUnit;
  if (nu && !nu.__sweep) { var op = nu.prompts; nu.prompts = function(m){ L.toasts.push(String(m)); return op && op.apply(this, arguments); }; nu.__sweep = true; }
  var n = window.Netty && Netty.shared();
  if (n && !n.__sweep) { var os = n.sendPackage; n.sendPackage = function(cmd){ L.cmds.push(String(cmd)); return os.apply(this, arguments); }; n.__sweep = true; }
  var ED = window.EventDispatcher;
  if (ED && ED.reportListenerError && !ED.__sweep) {
    var orig = ED.reportListenerError;
    ED.reportListenerError = function(key, e){
      try { L.listenerErrors.push(String(key) + ': ' + String((e && (e.message || e)) || e)); } catch (x) {}
      var r = orig.apply(this, arguments);
      if (OLD) { throw e; }   // mô phỏng client TRƯỚC khi bọc lỗi: lỗi thoát ra ngoài
      return r;
    };
    ED.__sweep = true;
  }
  function label(node){
    var t = '';
    (function walk(x){ if (t || !x) return; if (x.getString) { try { var s = x.getString(); if (s) { t = s; return; } } catch(e){} } (x.getChildren ? x.getChildren() : []).forEach(walk); })(node);
    return t;
  }
  function list(){
    var res = [];
    (function walk(x){
      if (!x || !x.isVisible || !x.isVisible()) return;
      var isBtn = (x.addTouchEventListener && x.getTouchEventCallback) || x.activate;
      if (isBtn) { x.__uid = x.__uid || ('' + Math.random()); res.push({ uid: x.__uid, label: String(label(x)).slice(0,40), cls: (x.constructor && x.constructor.name) || '' }); }
      (x.getChildren ? x.getChildren() : []).forEach(walk);
    })(cc.director.getRunningScene());
    return res;
  }
  function find(uid){
    var hit = null;
    (function walk(x){ if (!x || hit) return; if (x.__uid === uid) { hit = x; return; } (x.getChildren ? x.getChildren() : []).forEach(walk); })(cc.director.getRunningScene());
    return hit;
  }
  function tap(t){
    if (!t) return;
    if (t.activate) t.activate();
    else if (t._touchEventCallback) t._touchEventCallback(t, 2);
    else if (t.addTouchEventListener && t.getTouchEventCallback) { var cb = t.getTouchEventCallback(); if (cb) cb(t, 2); }
  }
  var btns = list();
  L.total = btns.length;
  var i = 0;
  function closePopups(){
    try {
      var sc = cc.director.getRunningScene(); var kids = sc.getChildren();
      for (var k = kids.length - 1; k > 1; k--) { try { kids[k].removeFromParent(true); } catch (e) {} }
    } catch (e) {}
  }
  function step(){
    if (i >= btns.length) { L.state = 'done'; return; }
    var b = btns[i++];
    var cmdBefore = L.cmds.length, toastBefore = L.toasts.length, errBefore = L.listenerErrors.length, uncBefore = L.uncaught.length;
    try { tap(find(b.uid)); } catch (e) { L.uncaught.push('CALL ' + String(e && e.message || e)); }
    setTimeout(function(){
      var known = {}; btns.forEach(function(x){ known[x.uid] = 1; });
      var subs = list().filter(function(x){ return !known[x.uid]; }).slice(0, 10);
      subs.forEach(function(s){ try { tap(find(s.uid)); } catch (e) { L.uncaught.push('SUB ' + String(e && e.message || e)); } });
      setTimeout(function(){
        L.rows.push({
          label: b.label, cls: b.cls, subs: subs.length,
          cmds: L.cmds.slice(cmdBefore), toasts: L.toasts.slice(toastBefore),
          listenerErrors: L.listenerErrors.slice(errBefore), uncaught: L.uncaught.slice(uncBefore)
        });
        L.done = i;
        closePopups();
        step();
      }, 2400);
    }, 2400);
  }
  step();
  return 'started';
})()`;

// Nhãn có trên màn chính (Màn chính của bản này: Cốt Truyện, Đấu Trường, Bang Hội, Thư, RAID BOSS…).
const MAIN_LABELS = ["Cốt Truyện", "Đấu Trường", "Bang Hội", "Nhiệm vụ", "Túi", "Sự kiện"];
(async () => {
  // 0. trang sạch: reload rồi chờ màn đăng nhập
  await get(PLAYER, "/reload");
  await sleep(8000);
  let ready = false;
  for (let i = 0; i < 60; i++) {
    const r = await ui("Đăng nhập");
    if ((r.nodes || []).length) { ready = true; break; }
    await sleep(3000);
  }
  if (!ready) { console.log(JSON.stringify({ error: "không thấy nút đăng nhập (player.js chưa vào game?)" })); process.exit(2); }
  // 1. đăng nhập -> vào game -> bỏ qua intro -> OK (toạ độ như sweep_deep.js)
  for (const [x, y, w] of [[670, 441, 15000], [568, 575, 15000], [568, 597, 45000], [1055, 42, 18000], [568, 605, 20000]]) {
    await click(x, y);
    await sleep(w);
  }
  // 2. chờ MÀN CHÍNH thật sự (có nút nhiệm vụ/túi/đấu trường), không phải "Đang load"
  let mainReady = false;
  for (let i = 0; i < 60; i++) {
    const r = await ui("");
    const texts = (r.nodes || []).map((n) => n.text || "").join(" | ");
    const lower = texts.toLowerCase();
    if (MAIN_LABELS.some((t) => lower.indexOf(t.toLowerCase()) >= 0)) { mainReady = true; break; }
    await sleep(4000);
  }
  const sceneText = labels((await ui("")).nodes).slice(0, 300);
  console.log("main scene: " + sceneText);
  if (!mainReady) { console.log(JSON.stringify({ error: "chưa vào được màn chính để quét", scene: sceneText })); await shapeFuzz(false); process.exit(2); }
  await logNew();
  // 3. bật làm hỏng dạng reply NGAY SAU khi đã vào màn chính
  console.log("shapefuzz: " + JSON.stringify(await shapeFuzz(true)));
  // 4. bấm mọi nút, chờ xong
  console.log("walker: " + JSON.stringify(await evalJs(WALKER)));
  console.log("listener hook: " + JSON.stringify(await evalJs(L.hookExpr())));
  let st = null;
  for (let i = 0; i < 160; i++) {
    await sleep(3000);
    st = await evalJs("(window.__sweep && {state:window.__sweep.state, done:window.__sweep.done, total:window.__sweep.total, listenerErrors:window.__sweep.listenerErrors.length, uncaught:window.__sweep.uncaught.length}) || null");
    if (st && st.value && st.value.state === "done") break;
    if (i % 5 === 4) console.error("  ... " + JSON.stringify(st && st.value));
  }
  const full = await evalJs("JSON.stringify(window.__sweep)");
  let data = null;
  try { data = JSON.parse(full.value); } catch (e) { data = { raw: full }; }
  await shapeFuzz(false);
  const counted = await L.read(evalJs);                       // lỗi listener theo bộ đếm của client
  const summary = {
    listenerErrorCount: counted.count,
    mode: OLD ? "old (listener exception NOT caught)" : "fixed (EventDispatcher guards listeners)",
    mock_port: MOCK, player_port: PLAYER,
    buttons: data.total, rows: (data.rows || []).length,
    commands: [...new Set((data.cmds || []))],
    listenerErrors: data.listenerErrors || [],
    uncaught: data.uncaught || [],
    toasts: [...new Set(data.toasts || [])],
    rows: data.rows || [],
  };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(summary, null, 1));
  console.log(JSON.stringify({ mode: summary.mode, buttons: summary.buttons, commands: summary.commands.length, listenerErrors: summary.listenerErrors.length, uncaught: summary.uncaught.length }) + " " + L.line({ count: 0 }, { count: counted.count }, "sweep"));
  process.exit(summary.uncaught.length ? 1 : 0);
})().catch((e) => { console.error("sweep lỗi: " + e.stack); process.exit(2); });
