// Interactive "player" for playtesting: keeps one headless Chrome on the game and exposes a small
// HTTP control API on 127.0.0.1:<port> so an agent can look at the screen and act like a player.
//   GET /shot?path=/abs/file.png          screenshot (viewport 1136x661 CSS px)
//   GET /click?x=..&y=..                  real mouse click at CSS pixel
//   GET /drag?x1=..&y1=..&x2=..&y2=..     press, move, release (swipe/scroll)
//   GET /type?text=..                     type text into the focused input
//   GET /eval?js=..                       evaluate JS in the page, returns JSON value (read-only checks)
//   GET /log                              new console errors/exceptions/toasts since last call
//   GET /reload                           reload the page (fresh session)
//   GET /key?seq=ctrl+a,Backspace          gõ phím thật vào EditBox (xoá nội dung cũ trước khi nhập tài khoản mới)
// usage: node player.js [port=9333] [url=http://127.0.0.1:8080/index.html]
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const port = Number(process.argv[2] || 9333);
const url = process.argv[3] || "http://127.0.0.1:8080/index.html";

// Cờ Chrome thêm cho máy thiếu RAM (nhiều job chạy song song): PLAYER_CHROME_FLAGS="--js-flags=..."
const extraFlags = String(process.env.PLAYER_CHROME_FLAGS || "").split(/\s+/).filter(Boolean);
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--disable-dev-shm-usage", "--disable-crash-reporter", "--user-data-dir=/tmp/player-chrome-" + port, "--mute-audio", "--remote-debugging-pipe", "--window-size=1136,800", ...extraFlags, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid;
const pending = new Map();
const events = [];
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s; inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("data", (c) => {
  buf = Buffer.concat([buf, c]); let i;
  while ((i = buf.indexOf(0)) !== -1) {
    const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
    let o; try { o = JSON.parse(raw); } catch (e) { continue; }
    if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); continue; }
    if (o.method === "Runtime.exceptionThrown") { const d = o.params.exceptionDetails, st = (d.stackTrace && d.stackTrace.callFrames || []).slice(0, 3).map((f) => (f.functionName || "?") + "@" + f.url + ":" + f.lineNumber).join(" < "); events.push("EXCEPTION " + ((d.exception || {}).description || d.text) + " [" + (d.url || "") + ":" + d.lineNumber + (st ? " | " + st : "") + "]"); }
    else if (o.method === "Runtime.consoleAPICalled" && o.params.type === "error") events.push("CONSOLE.ERROR " + (o.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
    else if (o.method === "Network.responseReceived" && o.params.response.status >= 400 && !/favicon/.test(o.params.response.url)) events.push("HTTP " + o.params.response.status + " " + o.params.response.url);
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// T3q17 review point 1: client bọc lỗi listener nên lỗi JS không còn là exception — trang giữ bộ đếm
// `EventDispatcher._listenerErrorCount` + danh sách `window.__listenerErrors`, /log trả cả hai để mọi
// công cụ dùng player.js đọc được (không PASS giả).
const LISTENER_HOOK = require("./listener_errors").HOOK_JS;
const HOOK = `(function(){ if (window.__playerHooked) return; window.__playerHooked = true; window.__toasts = [];
  var t = setInterval(function(){ if (window.NumUnit && NumUnit.prompts && !NumUnit.__pw) { var o = NumUnit.prompts; NumUnit.prompts = function(m){ window.__toasts.push(String(m)); return o.apply(this, arguments); }; NumUnit.__pw = true; clearInterval(t); } }, 500);
  var lh = setInterval(function(){ try { if (${JSON.stringify(LISTENER_HOOK)} && eval(${JSON.stringify(LISTENER_HOOK)}) !== 'wait') clearInterval(lh); } catch (e) {} }, 700); })()`;

// /ui: read-only dump of the visible cocos UI. Traverses the running scene and returns the nodes
// actually shown (visible through the whole parent chain, opacity > 0, center inside the screen):
// type (label/button/image/editbox), text, node name, center in CSS px of the 1136x661 screenshot
// (world -> screen via cc.view, same mapping as the click/type endpoints), size, enabled/touch.
const UI_SCRIPT = (q) => `(function(){
  try {
    var scene = cc.director.getRunningScene();
    if (!scene) return [];
    var cv = document.getElementById('gameCanvas');
    var r = cv ? cv.getBoundingClientRect() : {left:0, top:0, width:1, height:1};
    var vp = cc.view.getViewPortRect();
    var sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
    function toScreen(p){
      var px = p.x * sx + vp.x, py = cv ? (cv.height - (p.y * sy + vp.y)) : 0;
      return { x: r.left + (cv ? px * r.width / cv.width : px), y: r.top + (cv ? py * r.height / cv.height : py) };
    }
    function visibleChain(n){ for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return false; return true; }
    var W = window.innerWidth, H = window.innerHeight;
    var out = [];
    function typeOf(n){
      if (typeof n.getTitleString === 'function') return 'button';
      if (typeof n.getPlaceHolder === 'function') return 'editbox';
      if (cc.EditBox && n instanceof cc.EditBox) return 'editbox';
      if (window.ccui && ccui.TextField && n instanceof ccui.TextField) return 'editbox';
      if (window.ccui && ccui.Button && n instanceof ccui.Button) return 'button';
      if (cc.Label && n instanceof cc.Label) return 'label';
      if (cc.LabelTTF && n instanceof cc.LabelTTF) return 'label';
      if (cc.Sprite && n instanceof cc.Sprite) return 'image';
      if (window.ccui && ccui.ImageView && n instanceof ccui.ImageView) return 'image';
      if (typeof n.getString === 'function') return 'label';
      return '';
    }
    (function walk(n){
      if (!n || typeof n.getChildren !== 'function') return;
      var type = typeOf(n);
      if (type) {
        var name = (typeof n.getName === 'function' && n.getName()) || '';
        var text = '';
        try {
          if (type === 'button' && typeof n.getTitleString === 'function') text = n.getTitleString();
          else if (type === 'editbox') text = (typeof n.getString === 'function') ? (n.getString() || '') : '';
          else if (type === 'label' && typeof n.getString === 'function') text = n.getString();
        } catch (e) {}
        text = String(text == null ? '' : text);
        var s = (typeof n.getContentSize === 'function') ? n.getContentSize() : {width:0, height:0};
        var c = toScreen(n.convertToWorldSpace(cc.p(s.width / 2, s.height / 2)));
        var op = (typeof n.getOpacity === 'function') ? n.getOpacity() : 255;
        var scaleW = cv ? (sx * r.width / cv.width) : sx;
        var scaleH = cv ? (sy * r.height / cv.height) : sy;
        var enabled = (typeof n.isEnabled === 'function') ? !!n.isEnabled() : true;
        var touch = (typeof n.isTouchEnabled === 'function') ? !!n.isTouchEnabled() : false;
        if (visibleChain(n) && op > 0 && c.x >= -10 && c.y >= -10 && c.x <= W + 10 && c.y <= H + 10) {
          out.push({ type: type, text: text, name: name, x: Math.round(c.x), y: Math.round(c.y), w: Math.round(s.width * scaleW), h: Math.round(s.height * scaleH), enabled: enabled, touch: touch });
        }
      }
      var kids = n.getChildren();
      for (var i = 0; i < kids.length; i++) walk(kids[i]);
    })(scene);
    var q = ${JSON.stringify(q)};
    if (q) {
      var ql = q.toLowerCase();
      out = out.filter(function(o){ return (o.text || '').toLowerCase().indexOf(ql) >= 0 || (o.name || '').toLowerCase().indexOf(ql) >= 0; });
    }
    return out;
  } catch (e) { return [{ error: 'ui scan: ' + (e && e.message) }]; }
})()`;

// J425g: /touchmode?on=1 ⇒ click() gửi CHẠM (trang giả lập điện thoại: cocos web chỉ nghe touch khi isMobile).
let TOUCH = false;
async function click(x, y) {
  if (TOUCH) {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await sleep(60);
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return;
  }
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await sleep(60);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

// Bàn phím thật cho EditBox (xoá nội dung cũ trước khi đăng ký tài khoản mới):
//   /key?seq=ctrl+a,Backspace
async function keySeq(seq) {
  const mods = { ctrl: 2, alt: 1, shift: 8, meta: 4 };
  for (const raw of seq.split(",")) {
    const parts = raw.trim().split("+");
    const k = parts.pop();
    const modifiers = parts.reduce((m, p) => m | (mods[p] || 0), 0);
    const code = /^[a-zA-Z]$/.test(k) ? "Key" + k.toUpperCase() : k;
    const key = k.length === 1 ? k : k;
    const vk = key.length === 1 ? key.toUpperCase().charCodeAt(0) : (k === "Backspace" ? 8 : 0);
    // Ctrl+A là "chọn tất cả": phải gửi kèm lệnh `selectAll` thì Chrome mới bôi đen nội dung ô nhập
    // (chỉ gửi phím thô thì DOM input không chọn gì, `type` sau đó chèn vào giữa chuỗi cũ).
    const cmds = (modifiers & 2) && /^a$/i.test(k) ? ["selectAll"] : undefined;
    const ev = { type: "rawKeyDown", modifiers, key, code, windowsVirtualKeyCode: vk };
    if (cmds) ev.commands = cmds;
    await send("Input.dispatchKeyEvent", ev);
    await send("Input.dispatchKeyEvent", { type: "keyUp", modifiers, key, code, windowsVirtualKeyCode: vk });
    await sleep(40);
  }
}

(async () => {
  const t = await send("Target.getTargets", {}, undefined);
  const page = t.result.targetInfos.find((x) => x.type === "page");
  sid = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined)).result.sessionId;
  for (const m of ["Runtime.enable", "Page.enable", "Network.enable"]) await send(m);
  // Always fetch fresh JS/assets so source edits show up after /reload.
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Page.navigate", { url });
  await send("Runtime.evaluate", { expression: HOOK });

  http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    const q = (k) => u.searchParams.get(k);
    const reply = (obj) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); };
    try {
      if (u.pathname === "/shot") {
        // ?fmt=jpeg&quality=60&scale=0.6 ⇒ ảnh nhỏ cho vòng sửa UI (ít token khi model đọc ảnh).
        const jpg = q("fmt") === "jpeg", sc = Number(q("scale")) || 1;
        const s = await send("Page.captureScreenshot", Object.assign({ format: jpg ? "jpeg" : "png" },
          jpg ? { quality: Number(q("quality")) || 60 } : {},
          sc !== 1 ? { clip: { x: 0, y: 0, width: 1136, height: 661, scale: sc } } : {}));
        fs.writeFileSync(q("path"), Buffer.from(s.result.data, "base64"));
        return reply({ ok: true, path: q("path") });
      }
      if (u.pathname === "/touchmode") { TOUCH = q("on") === "1"; return reply({ ok: true, touch: TOUCH }); }
      if (u.pathname === "/click") { await click(+q("x"), +q("y")); return reply({ ok: true }); }
      if (u.pathname === "/drag") {
        const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((k) => +q(k));
        await send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button: "left", clickCount: 1 });
        const N = +q("steps") || 10, D = q("delay") == null || q("delay") === "" ? 30 : +q("delay");
        for (let i = 1; i <= N; i++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1 + (x2 - x1) * i / N, y: y1 + (y2 - y1) * i / N, button: "left" }); await sleep(D); }
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button: "left", clickCount: 1 });
        return reply({ ok: true });
      }
      if (u.pathname === "/cdp") { // J316: lệnh CDP thô (Profiler/Tracing) để đo hiệu năng — ?method=Profiler.start&params={json}
        const r = await send(q("method"), JSON.parse(q("params") || "{}"));
        return reply({ result: r.result || null, error: r.error || null });
      }
      if (u.pathname === "/type") { await send("Input.insertText", { text: q("text") || "" }); return reply({ ok: true }); }
      if (u.pathname === "/key") { await keySeq(q("seq") || ""); return reply({ ok: true }); }
      if (u.pathname === "/eval") {
        const r = await send("Runtime.evaluate", { expression: q("js"), returnByValue: true });
        return reply({ value: r.result && r.result.result ? r.result.result.value : null, error: r.result && r.result.exceptionDetails ? r.result.exceptionDetails.text : null });
      }
      if (u.pathname === "/ui") {
        const qstr = q("q") || "";
        const r = await send("Runtime.evaluate", { expression: UI_SCRIPT(qstr), returnByValue: true });
        const value = (r.result && r.result.result) ? r.result.result.value : null;
        const err = r.result && r.result.exceptionDetails ? ((r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text) : null;
        return reply({ q: qstr, count: Array.isArray(value) ? value.length : 0, nodes: value || [], error: err });
      }
      if (u.pathname === "/log") {
        const r = await send("Runtime.evaluate", { expression: "(window.__toasts||[]).splice(0)", returnByValue: true });
        // Lỗi listener (đã bị client bắt) là nguồn "có lỗi JS" duy nhất khi game đã bọc lỗi.
        const lr = await send("Runtime.evaluate", { expression: require("./listener_errors").READ_JS, returnByValue: true });
        const lv = (lr.result && lr.result.result && lr.result.result.value) || { count: 0, items: [] };
        const listener = (lv.items || []).map((x) => "LISTENER " + x);
        return reply({ events: events.splice(0).concat(listener), toasts: (r.result && r.result.result && r.result.result.value) || [],
          listenerErrors: lv.items || [], listenerErrorCount: lv.count || 0 });
      }
      if (u.pathname === "/reload") { await send("Page.navigate", { url }); await sleep(500); await send("Runtime.evaluate", { expression: HOOK }); return reply({ ok: true }); }
      res.statusCode = 404; res.end("unknown");
    } catch (e) { res.statusCode = 500; res.end(String(e)); }
  }).listen(port, "127.0.0.1", () => console.error("player ready on " + port));
})();
