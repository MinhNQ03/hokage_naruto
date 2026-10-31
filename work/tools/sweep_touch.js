// Real-touch sweep: log in, then click each visible button with a REAL mouse event at its
// on-screen center and report DEAD clicks (no command, no toast, no scene/popup change).
// Catches touch-blocking overlays (tutorial MaskLayer, invisible modal layers, wrong hit areas)
// that sweep.js / sweep_deep.js miss because they call button callbacks directly.
// usage: node sweep_touch.js <outJson>
const { spawn } = require("child_process");
const fs = require("fs");
const L = require("./listener_errors"); // T3q17 review: lỗi listener bị client bọc -> đọc bộ đếm, không PASS giả.
const out = process.argv[2] || "sweep_touch.json";
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid;
const pending = new Map();
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s; inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("data", (c) => { buf = Buffer.concat([buf, c]); let i; while ((i = buf.indexOf(0)) !== -1) { const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1); let o; try { o = JSON.parse(raw); } catch (e) { continue; } if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };
// Mỗi cú click đọc bộ đếm lỗi listener trước/sau (T3q17 review 1): lỗi JS của listener đã bị client
// bọc nên phải đo bằng bộ đếm, nếu không sweep sẽ PASS giả.
const listenerSteps = [];
const click = async (x, y) => {
  const before = await L.read(ev);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  await sleep(600);
  const after = await L.read(ev);
  listenerSteps.push({ x, y, listenerErrorCount: after.count, delta: after.count - before.count, items: after.items });
};

// Page-side helpers: hooks, button listing with screen coordinates, scene fingerprint, overlay probe.
const SETUP = `(function(){
  window.__log = window.__log || { cmds: [], toasts: [], errors: [] };
  if (!window.__errHooked) { window.__errHooked = 1; window.addEventListener('error', function(e){ window.__log.errors.push(String(e.message)); }); }
  if (window.NumUnit && !NumUnit.__wrapped) { var op = NumUnit.prompts; NumUnit.prompts = function(m){ window.__log.toasts.push(String(m)); return op && op.apply(this, arguments); }; NumUnit.__wrapped = 1; }
  var n = window.Netty && Netty.shared(); if (n && !n.__wrapped) { var os = n.sendPackage; n.sendPackage = function(cmd){ window.__log.cmds.push(String(cmd)); return os.apply(this, arguments); }; n.__wrapped = 1; }
  window.__toScreen = function(p){
    var cv = document.getElementById('gameCanvas'); var r = cv.getBoundingClientRect();
    var vp = cc.view.getViewPortRect(); var sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
    var px = p.x * sx + vp.x, py = cv.height - (p.y * sy + vp.y);
    return { x: r.left + px * r.width / cv.width, y: r.top + py * r.height / cv.height };
  };
  window.__visibleChain = function(n){ for (var c = n; c; c = c.getParent()) if (!c.isVisible()) return false; return true; };
  window.__label = function(node){ var t = ''; (function walk(n){ if (t) return; if (n.getString) { try { var s = n.getString(); if (s) { t = String(s); return; } } catch(e){} } (n.getChildren ? n.getChildren() : []).forEach(walk); })(node); return t.slice(0, 40); };
  window.__buttons = function(){
    var res = [];
    (function walk(n){
      if (!n || !n.isVisible || !n.isVisible()) return;
      var isBtn = (n.addTouchEventListener && n.getTouchEventCallback) || n.activate;
      if (isBtn && (!n.isEnabled || n.isEnabled())) {
        var p = window.__toScreen(n.convertToWorldSpaceAR(cc.p(0, 0)));
        var s = n.getContentSize ? n.getContentSize() : {width: 0, height: 0};
        var a = n.getAnchorPoint ? n.getAnchorPoint() : {x: .5, y: .5};
        var c = window.__toScreen(n.convertToWorldSpace(cc.p(s.width / 2, s.height / 2)));
        n.__uid = n.__uid || Math.random();
        if (c.x >= 0 && c.y >= 0 && c.x <= innerWidth && c.y <= innerHeight && s.width > 4 && s.height > 4)
          res.push({ uid: n.__uid, label: window.__label(n), x: Math.round(c.x), y: Math.round(c.y), w: Math.round(s.width), h: Math.round(s.height) });
      }
      (n.getChildren ? n.getChildren() : []).forEach(walk);
    })(cc.director.getRunningScene());
    return res;
  };
  window.__fingerprint = function(){
    var sc = cc.director.getRunningScene(); var count = 0;
    (function walk(n){ count++; (n.getChildren ? n.getChildren() : []).forEach(walk); })(sc);
    var kids = sc.getChildren(); var top = kids[kids.length - 1];
    return { scene: sc.__id || (sc.__id = Math.random()), count: count, top: top ? (top.__id || (top.__id = Math.random())) : 0, kids: kids.length };
  };
  window.__overlays = function(){
    var found = [];
    (function walk(n){
      if (!n || !n.isVisible || !n.isVisible()) return;
      var isMask = (typeof MaskLayer !== 'undefined' && n instanceof MaskLayer);
      var name = (n.constructor && n.constructor.name) || '';
      var guide = (typeof GameGuide !== 'undefined' && n instanceof GameGuide);
      if (isMask || guide || /Mask|Guide/i.test(name)) {
        var info = { type: isMask ? 'MaskLayer' : (guide ? 'GameGuide' : name) };
        // MaskLayer keeps its hole rect; report it in screen pixels to compare with the hand pointer.
        ['_x','_y','_w','_h','x_','rectX'].forEach(function(k){ if (n[k] !== undefined) info[k] = n[k]; });
        found.push(info);
      }
      (n.getChildren ? n.getChildren() : []).forEach(walk);
    })(cc.director.getRunningScene());
    return { overlays: found, guideStep: (typeof GameGuideStep !== 'undefined') ? GameGuideStep : null };
  };
  return 'ok';
})()`;

const TAKE = `(function(){ var l = window.__log; return { cmds: l.cmds.splice(0), toasts: l.toasts.splice(0), errors: l.errors.splice(0) }; })()`;
const CLOSE_POPUPS = `(function(){ var sc = cc.director.getRunningScene(); var kids = sc.getChildren(); for (var i = kids.length - 1; i > 1; i--) { try { kids[i].removeFromParent(true); } catch(e){} } return kids.length; })()`;

async function testScreen(screen, results, opts = {}) {
  await ev(SETUP);
  console.error("listener hook:", await ev(L.hookExpr()));
  const base = await ev("JSON.stringify(window.__fingerprint())");
  const btns = (await ev("window.__buttons()")) || [];
  console.error(`[${screen}] buttons: ${btns.length}`);
  for (const b of btns) {
    const before = await ev("JSON.stringify(window.__fingerprint())");
    await ev(TAKE);
    await click(b.x, b.y);
    await sleep(2000);
    const after = await ev("JSON.stringify(window.__fingerprint())");
    const d = (await ev(TAKE)) || { cmds: [], toasts: [], errors: [] };
    const ov = await ev("window.__overlays()");
    const changed = before !== after;
    const landed = d.cmds.length > 0 || d.toasts.length > 0 || changed;
    const reason = landed
      ? [d.cmds.length && "cmd:" + d.cmds.join("|"), d.toasts.length && "toast:" + d.toasts.join("|"), changed && "ui-changed"].filter(Boolean).join(" ")
      : (ov && ov.overlays.length ? "blocked? overlay on top: " + ov.overlays.map((o) => o.type).join(",") : "no effect");
    const row = { screen, label: b.label, x: b.x, y: b.y, landed, reason, errors: d.errors, overlays: ov };
    results.push(row);
    console.error(`${screen} | ${b.label || "(no label)"} @${b.x},${b.y} | ${landed ? "landed" : "DEAD"} | ${reason}${d.errors.length ? " | JS:" + d.errors.join(";") : ""}`);
    if (landed && opts.closeAfter !== false) {
      await ev(CLOSE_POPUPS);
      await sleep(500);
    }
    // If a click navigated away, stop testing this screen's stale button list.
    const now = JSON.parse(await ev("JSON.stringify(window.__fingerprint())"));
    if (now.scene !== JSON.parse(base).scene) { console.error(`[${screen}] scene changed, stopping this screen`); return "scene-changed"; }
  }
  return "done";
}

// User scenario (real clicks, screenshot per step): main -> map (auto map 2) -> first stage ->
// stage info panel (FightGoView) -> start arrow -> embattle (FightEmbattleView) -> start ->
// FightScene runs -> FightResult -> back to map. Stops at the first failing step.
const SHOT_DIR = __dirname;
const has = (cls) => ev(`(function(){ if (typeof ${cls} === 'undefined') return false; var f = false;
  (function w(n){ if (!n || f) return; if (n instanceof ${cls} && window.__visibleChain(n)) { f = true; return; } (n.getChildren ? n.getChildren() : []).forEach(w); })(cc.director.getRunningScene());
  return f || (cc.director.getRunningScene() instanceof ${cls}); })()`);
const buttonsUnder = (cls) => ev(`(function(){ var res = []; if (typeof ${cls} === 'undefined') return res;
  function under(n){ for (var c = n; c; c = c.getParent()) if (c instanceof ${cls}) return true; return false; }
  return window.__buttons().filter(function(b){ var node = null;
    (function w(n){ if (!n || node) return; if (n.__uid === b.uid) { node = n; return; } (n.getChildren ? n.getChildren() : []).forEach(w); })(cc.director.getRunningScene());
    return node && under(node); }); })()`);
async function shot(name) {
  const s = await send("Page.captureScreenshot", { format: "png" });
  const p = SHOT_DIR + "/scn_" + name + ".png";
  fs.writeFileSync(p, Buffer.from(s.result.data, "base64"));
  return p;
}
async function waitFor(fn, ms) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(1000); } return false; }

// Map buildings are images with a separate text label below them: find the button by label, else
// locate the label text and click the building just above it.
async function findStory(mainBtns) {
  const btn = mainBtns.find((b) => /Cốt Truyện/i.test(b.label));
  if (btn) return btn;
  return ev(`(function(){ var hit = null;
    (function w(n){ if (!n || hit || !n.isVisible()) return;
      if (n.getString) { try { if (/Cốt Truyện/i.test(n.getString())) hit = n; } catch(e){} }
      (n.getChildren ? n.getChildren() : []).forEach(w); })(cc.director.getRunningScene());
    if (!hit) return null;
    var p = window.__toScreen(hit.convertToWorldSpaceAR(cc.p(0, 40)));
    return { label: 'Cốt Truyện (text)', x: p.x, y: p.y }; })()`);
}

async function runStageScenario() {
  await ev(SETUP);
  const steps = [];
  const step = async (name, ok, detail) => {
    const png = await shot(name);
    const d = (await ev(TAKE)) || {};
    const ov = await ev("window.__overlays()");
    steps.push({ step: name, pass: !!ok, detail, screenshot: png, cmds: d.cmds, toasts: d.toasts, errors: d.errors, overlays: ov });
    console.error(`SCENARIO ${name}: ${ok ? "PASS" : "FAIL"} ${detail || ""} cmds=${(d.cmds || []).join("|")} toasts=${(d.toasts || []).join("|")} errors=${(d.errors || []).join(";")} -> ${png}`);
    return !!ok;
  };

  // 1. Open the map from the main scene.
  const mainBtns = (await ev("window.__buttons()")) || [];
  const story = await findStory(mainBtns);
  if (!story) return (await step("1_open_map", false, "no 'Cốt Truyện' button or text; labels: " + mainBtns.map((b) => b.label).join(","))), steps;
  await click(story.x, story.y);
  const mapOpen = await waitFor(() => has("MapMainLayer"), 15000);
  if (!(await step("1_open_map", mapOpen, mapOpen ? "MapMainLayer shown" : "map did not open"))) return steps;

  // 2. Map auto-opens map 2 (map 1 seeded as cleared).
  await sleep(2000);
  await step("2_map_auto_opened", true, "screenshot only");

  // 3. Click the current stage. Stage widgets are ccui images with touch listeners; the map marks the
  // stage to play with MapMain.arrows (the bouncing pointer), so click just below that pointer first.
  const pointer = await ev(`(function(){ var hit = null;
    (function w(n){ if (!n || hit) return; if (n.arrows && n.arrows.getParent) hit = n.arrows; (n.getChildren ? n.getChildren() : []).forEach(w); })(cc.director.getRunningScene());
    if (!hit) return null; var p = window.__toScreen(hit.convertToWorldSpaceAR(cc.p(0, -20))); return { label: 'stage pointer', x: p.x, y: p.y }; })()`);
  let cands = pointer ? [pointer] : [];
  cands = cands.concat((await buttonsUnder("MapContent")) || []);
  if (!cands.length) cands = ((await buttonsUnder("MapMainLayer")) || []).filter((b) => b.y > 100);
  cands.sort((a, b) => a.x - b.x || b.y - a.y);
  if (pointer) cands = [pointer].concat(cands.filter((c) => c !== pointer));
  let opened = false, tried = [];
  for (const b of cands.slice(0, 8)) {
    tried.push(`${b.label || "?"}@${b.x},${b.y}`);
    await click(b.x, b.y);
    if (await waitFor(() => has("FightGoView"), 4000)) { opened = true; break; }
  }
  if (!(await step("3_open_stage_info", opened, "tried " + tried.join(" ")))) return steps;

  // 4. Click the start arrow (bottom-right button of the stage info panel).
  const goBtns = ((await buttonsUnder("FightGoView")) || []).sort((a, b) => (b.x + b.y) - (a.x + a.y));
  const arrow = goBtns[0];
  if (!arrow) return (await step("4_start_arrow", false, "no buttons in FightGoView")), steps;
  await click(arrow.x, arrow.y);
  const embattle = await waitFor(async () => (await has("FightEmbattleView")) || (await has("FightScene")), 15000);
  if (!(await step("4_start_arrow", embattle, `clicked ${arrow.label || "?"}@${arrow.x},${arrow.y}; embattle ${embattle ? "shown" : "not shown"}`))) return steps;

  // 5. Embattle -> start: a button labelled like start, else the bottom-right one.
  if (!(await has("FightScene"))) {
    const eb = (await buttonsUnder("FightEmbattleView")) || [];
    const start = eb.find((b) => /chiến|bắt đầu|xuất|start/i.test(b.label)) || eb.sort((a, b) => (b.x + b.y) - (a.x + a.y))[0];
    if (!start) return (await step("5_embattle_start", false, "no buttons in FightEmbattleView")), steps;
    await click(start.x, start.y);
    const fight = await waitFor(() => has("FightScene"), 20000);
    if (!(await step("5_embattle_start", fight, `clicked ${start.label || "?"}@${start.x},${start.y}; FightScene ${fight ? "running" : "not running"}`))) return steps;
  } else {
    await step("5_embattle_start", true, "fight started directly");
  }

  // 6. Fight runs until the result screen appears.
  const result = await waitFor(() => has("FightResult"), 120000);
  if (!(await step("6_fight_result", result, result ? "FightResult shown" : "no result within 120s"))) return steps;

  // 7. Leave the result screen and get back to the map.
  const rb = ((await buttonsUnder("FightResult")) || []).sort((a, b) => (b.x + b.y) - (a.x + a.y));
  if (rb[0]) await click(rb[0].x, rb[0].y);
  const back = await waitFor(async () => !(await has("FightScene")) && (await has("MapMainLayer")), 20000);
  await step("7_back_to_map", back, rb[0] ? `clicked ${rb[0].label || "?"}@${rb[0].x},${rb[0].y}` : "no result button");
  return steps;
}

(async () => {
  const t = await send("Target.getTargets", {}, undefined);
  const page = t.result.targetInfos.find((x) => x.type === "page");
  sid = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined)).result.sessionId;
  for (const m of ["Runtime.enable", "Page.enable"]) await send(m);
  await send("Page.navigate", { url: "http://127.0.0.1:8080/index.html" });
  await sleep(100000);
  await ev(SETUP);
  // Sanity check of the coordinate mapping on the login screen.
  const loginBtns = await ev("window.__buttons()");
  console.error("login buttons:", JSON.stringify(loginBtns));
  const results = [];
  // Same login path as sweep_deep.js, but with real clicks.
  for (const [x, y, w] of [[670, 441, 15000], [568, 575, 15000], [568, 597, 50000], [1055, 42, 20000], [568, 605, 25000]]) { await click(x, y); await sleep(w); }
  console.error("guide after login:", JSON.stringify(await ev("window.__overlays ? window.__overlays() : null")));

  const scenario = await runStageScenario();
  fs.writeFileSync(out.replace(/\.json$/, "") + "_scenario.json", JSON.stringify(scenario, null, 1));
  // Return to a clean main scene before the generic sweep.
  await send("Page.navigate", { url: "about:blank" });

  await send("Page.navigate", { url: "http://127.0.0.1:8080/index.html" });
  await sleep(100000);
  for (const [x, y, w] of [[670, 441, 15000], [568, 575, 15000], [568, 597, 50000], [1055, 42, 20000], [568, 605, 25000]]) { await click(x, y); await sleep(w); }
  await testScreen("main", results);

  // Level 2: open the story/map screen ("Cốt Truyện") with a real click, then test its buttons.
  await ev(SETUP);
  const mainBtns = (await ev("window.__buttons()")) || [];
  const story = await findStory(mainBtns);
  if (story) {
    await ev(TAKE);
    await click(story.x, story.y);
    await sleep(6000);
    console.error("opened story:", JSON.stringify(await ev(TAKE)), "overlays:", JSON.stringify(await ev("window.__overlays()")));
    await testScreen("story", results, { closeAfter: false });
  } else {
    console.error("story button not found; main labels:", mainBtns.map((b) => b.label).join(","));
  }
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out.replace(/\.json$/, "") + ".png", Buffer.from(s.result.data, "base64"));
  const ltotal = (await L.read(ev)).count;
  console.error("LISTENER_ERRORS total=" + ltotal + (ltotal ? "  <-- lỗi listener (client bọc lỗi, đừng coi là PASS)" : ""));
  fs.writeFileSync(out, JSON.stringify({ listenerErrorCount: ltotal, listenerSteps, steps: results }, null, 1));
  console.error("TOUCH SWEEP DONE", results.length, "dead:", results.filter((r) => !r.landed).length);
  process.exit(ltotal > 0 ? 1 : 0);
})();
