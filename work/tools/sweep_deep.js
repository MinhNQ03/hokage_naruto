// Automated tab sweep: login -> main scene -> call each visible button's callback, record
// sent commands, error toasts and JS errors per button. usage: node sweep.js <outJson>
const { spawn } = require("child_process");
const fs = require("fs");
const L = require("./listener_errors"); // T3q17 review: lỗi listener client bị bọc -> phải đọc bộ đếm, không PASS giả.

const out = process.argv[2] || "sweep.json";
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid;
const pending = new Map();
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s; inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("data", (c) => { buf = Buffer.concat([buf, c]); let i; while ((i = buf.indexOf(0)) !== -1) { const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1); let o; try { o = JSON.parse(raw); } catch (e) { continue; } if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr, awaitPromise = false) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise }); return r.result && r.result.result ? r.result.result.value : (r.result && r.result.exceptionDetails ? { jsError: r.result.exceptionDetails.text } : null); };

const HOOKS = `(function(){
  window.__log = { cmds: [], toasts: [], errors: [] };
  window.addEventListener('error', function(e){ window.__log.errors.push(String(e.message)); });
  var nu = window.NumUnit; if (nu && !nu.__wrapped) { var op = nu.prompts; nu.prompts = function(m){ window.__log.toasts.push(String(m)); return op && op.apply(this, arguments); }; nu.__wrapped = true; }
  var n = window.Netty && Netty.shared(); if (n && !n.__wrapped) { var os = n.sendPackage; n.sendPackage = function(cmd){ window.__log.cmds.push(String(cmd)); return os.apply(this, arguments); }; n.__wrapped = true; }
  return 'hooked';
})()`;

const LIST = `(function(){
  var res = []; var seen = {};
  function label(node){ var t = ''; (function walk(n){ if (t) return; if (n.getString && n.getString) { try { var s = n.getString(); if (s) { t = s; return; } } catch(e){} } (n.getChildren ? n.getChildren() : []).forEach(walk); })(node); return t; }
  function walk(n){
    if (!n || !n.isVisible || !n.isVisible()) return;
    var isBtn = (n.addTouchEventListener && n.getTouchEventCallback) || n.activate;
    if (isBtn && !seen[n.__uid || (n.__uid = Math.random())]) { seen[n.__uid] = 1; res.push({ uid: n.__uid, label: label(n).slice(0,40), cls: n.constructor && n.constructor.name }); }
    (n.getChildren ? n.getChildren() : []).forEach(walk);
  }
  walk(cc.director.getRunningScene());
  window.__btns = {}; res.forEach(function(r){ /* placeholder */ });
  return res;
})()`;

(async () => {
  const t = await send("Target.getTargets", {}, undefined);
  const page = t.result.targetInfos.find((x) => x.type === "page");
  sid = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined)).result.sessionId;
  for (const m of ["Runtime.enable", "Log.enable", "Page.enable"]) await send(m);
  await send("Page.navigate", { url: "http://127.0.0.1:8080/index.html" });
  await sleep(100000);
  // login -> start -> enter -> skip intro -> OK
  const clicks = [[670, 441, 15000], [568, 575, 15000], [568, 597, 50000], [1055, 42, 20000], [568, 605, 25000]];
  for (const [x, y, w] of clicks) { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); await sleep(w); }
  console.error("hook:", await ev(HOOKS), await ev(L.hookExpr()));
  const btns = await ev(LIST);
  await ev(`window.__level1 = (function(){ var u=[]; (function w(n){ if(!n) return; if (n.__uid) u.push(n.__uid); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene()); return u; })(); 'ok'`);
  console.error("buttons found:", Array.isArray(btns) ? btns.length : btns);
  const results = [];
  for (const b of (Array.isArray(btns) ? btns : [])) {
    const r = await ev(`(function(){
      var log = window.__log; var before = {c: log.cmds.length, t: log.toasts.length, e: log.errors.length};
      var target = null;
      (function find(n){ if (!n || target) return; if (n.__uid === ${b.uid}) { target = n; return; } (n.getChildren ? n.getChildren() : []).forEach(find); })(cc.director.getRunningScene());
      if (!target) return {missing: true};
      try { if (target.activate) target.activate(); else if (target._touchEventCallback) target._touchEventCallback(target, 2); else target.addTouchEventListener && target.getTouchEventCallback && target.getTouchEventCallback()(target, 2); } catch(err) { log.errors.push('CALL ' + err); }
      return {ok: true, before: before};
    })()`);
    await sleep(2500);
    // Level 2: call buttons that appeared after the click (new popup), skipping ones seen at level 1.
    const sub = await ev(`(function(){
      var known = {}; (window.__level1 || []).forEach(function(u){ known[u] = 1; });
      var out = [];
      (function walk(n){ if (!n || !n.isVisible || !n.isVisible()) return;
        var isBtn = (n.addTouchEventListener && n.getTouchEventCallback) || n.activate;
        if (isBtn && !known[n.__uid]) { n.__uid = n.__uid || Math.random(); out.push(n); }
        (n.getChildren ? n.getChildren() : []).forEach(walk); })(cc.director.getRunningScene());
      var called = 0;
      out.slice(0, 12).forEach(function(t){ try { if (t.activate) t.activate(); else if (t._touchEventCallback) t._touchEventCallback(t, 2); called++; } catch(err) { window.__log.errors.push('SUB ' + err); } });
      return called;
    })()`);
    await sleep(2500);
    // Close whatever popups are open so the next main button starts from the main scene.
    await ev(`(function(){ var sc = cc.director.getRunningScene(); var kids = sc.getChildren(); for (var i = kids.length - 1; i > 1; i--) { try { kids[i].removeFromParent(true); } catch(e){} } return kids.length; })()`);
    const listener = await L.read(ev);
    const delta = await ev(`(function(){ var l = window.__log; var d = {cmds: l.cmds.splice(0), toasts: l.toasts.splice(0), errors: l.errors.splice(0)}; return d; })()`);
    results.push({ label: b.label, cls: b.cls, sub, ...(delta || {}) });
    console.error("tab:", b.label, "cmds:", (delta && delta.cmds || []).length, "toasts:", (delta && delta.toasts || []).join("|"), "errors:", (delta && delta.errors || []).length);
  }
  fs.writeFileSync(out, JSON.stringify(results, null, 1));
  console.error("SWEEP DONE", results.length);
  const total = (await L.read(ev)).count;
  console.error("LISTENER_ERRORS total=" + total + (total ? "  <-- lỗi listener (client bọc lỗi, đừng coi là PASS)" : ""));
  fs.writeFileSync(out, JSON.stringify({ listenerErrorCount: total, steps: results }, null, 1));
  process.exit(total > 0 ? 1 : 0);
})();
