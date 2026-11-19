// J316 — cuộn Túi đồ / danh sách Hoạt động giật trên WEB. Đo TRƯỚC/SAU: khung hình (rAF), thời gian JS mỗi khung
// (bọc cc.director.drawScene), Chrome Profiler (hàm tốn nhất) khi MỞ và khi CUỘN bằng kéo chuột thật.
//   node work/tools/click/scenarios/j316_web_scroll.js --slot 14 --only bag|activity [--tag before|after] [--acc acc.json] [--shots dir]
// Ghi chú: Chrome headless dùng swiftshader (GL phần mềm) nên rAF tuyệt đối chậm hơn máy thật; số "js ms/khung"
// (drawScene) là phần CPU JS thật của game, dùng để so cũ/mới.
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const IDS = require("./j280_ids");

const HOOK = `(function(){ try {
  var O = window.__j316_orig;
  if (!O) { var G0 = cc._renderContext; O = window.__j316_orig = {ds: cc.director.drawScene, gl: {}};
    ['drawElements','drawArrays','bindTexture','stencilFunc','scissor','bufferData'].forEach(function(k){ O.gl[k] = G0[k]; }); }
  cc.director.drawScene = O.ds; for (var k0 in O.gl) cc._renderContext[k0] = O.gl[k0];
  var S = window.__j316 = {};
  var cv = document.getElementById('gameCanvas');
  S.toS = function(p){
    var r = cv.getBoundingClientRect(), vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
    var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return {x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height};
  };
  var D = cc.director, _ds = D.drawScene;
  S.rec = null;
  // đếm lệnh vẽ GL mỗi khung (độc lập với swiftshader): drawElements + bindTexture + stencil/scissor
  var G = cc._renderContext, cnt = S.gl = {draw: 0, tex: 0, st: 0, sc: 0, buf: 0};
  if (G && G.drawElements) {
    var wrap = function(name, key){ var f = G[name]; if (!f) return; G[name] = function(){ cnt[key]++; return f.apply(G, arguments); }; };
    wrap('drawElements','draw'); wrap('drawArrays','draw'); wrap('bindTexture','tex'); wrap('stencilFunc','st'); wrap('scissor','sc'); wrap('bufferData','buf');
  }
  D.drawScene = function(){
    var t0 = performance.now(), r = _ds.apply(this, arguments);
    if (S.rec) S.rec.js.push(performance.now() - t0);
    return r;
  };
  var R = cc.renderer, _rr = R.rendering, _O = window.__j316_orig; if (!_O.rr) _O.rr = _rr; R.rendering = _O.rr;
  R.rendering = function(){ var t0 = performance.now(), r = _O.rr.apply(this, arguments); if (S.rec) S.rec.rend.push(performance.now() - t0); return r; };
  S.cellMs = [];
  if (typeof BagMainLayer !== 'undefined') { var BP = BagMainLayer.prototype, _sc = _O.sc || (_O.sc = BP.showCells); BP.showCells = function(){ var t0 = performance.now(), r = _sc.apply(this, arguments); S.cellMs.push(performance.now() - t0); return r; }; }
  S.start = function(){ S.cellMs = [];
    var g = S.gl; g.draw = g.tex = g.st = g.sc = g.buf = 0;
    var o = S.rec = {js: [], rend: [], raf: [], on: true, last: 0};
    var tick = function(t){ if (!o.on) return; if (o.last) o.raf.push(t - o.last); o.last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick); return true;
  };
  function st(a){
    if (!a.length) return null;
    var s = a.slice().sort(function(x,y){return x-y;}), n = s.length, q = function(p){ return +s[Math.min(n-1, Math.floor(n*p))].toFixed(1); };
    var sum = 0; for (var i = 0; i < n; i++) sum += s[i];
    return {n: n, avg: +(sum/n).toFixed(1), p50: q(0.5), p95: q(0.95), max: +s[n-1].toFixed(1), over33: s.filter(function(x){return x > 33.4;}).length};
  }
  S.stop = function(){ var o = S.rec; o.on = false; S.rec = null; var g = S.gl, n = Math.max(1, o.js.length);
    return {raf: st(o.raf), js: st(o.js), rend: st(o.rend), showCells: st(S.cellMs), glPerFrame: {draw: +(g.draw/n).toFixed(1), tex: +(g.tex/n).toFixed(1), stencil: +(g.st/n).toFixed(1), scissor: +(g.sc/n).toFixed(1), buf: +(g.buf/n).toFixed(1)}}; };
  S.nodeCount = function(){ var n = 0; (function w(x){ n++; var c = x.getChildren(); for (var i = 0; i < c.length; i++) w(c[i]); })(cc.director.getRunningScene()); return n; };
  S.main = function(){ var s = cc.director.getRunningScene(), m = null;
    (function w(n){ if (!n || !n.getChildren) return; if (typeof n.clickBag === 'function' && n.drop_menu) m = n;
      var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(s); return m; };
  S.find = function(Cls){ var v = null; (function w(n,d){ if (!n || d > 14 || !n.getChildren) return; var ch = n.getChildren();
      for (var i = 0; i < ch.length; i++) { if (ch[i] instanceof Cls) v = ch[i]; w(ch[i], d+1); } })(cc.director.getRunningScene(), 0); return v; };
  S.rectOf = function(sv){ var sz = sv.getContentSize();
    var a = S.toS(sv.convertToWorldSpace(cc.p(0,0))), b = S.toS(sv.convertToWorldSpace(cc.p(sz.width, sz.height)));
    return {x1: Math.round(Math.min(a.x,b.x)), y1: Math.round(Math.min(a.y,b.y)), x2: Math.round(Math.max(a.x,b.x)), y2: Math.round(Math.max(a.y,b.y))}; };
  S.bagRect = function(){ var L = S.find(BagMainLayer); return L ? S.rectOf(L._scrollView) : null; };
  S.bagInfo = function(){ var L = S.find(BagMainLayer); return L ? {items: L._now_all.length, nodes: S.nodeCount()} : null; };
  S.menuState = function(){ var m = S.main(); return m ? {open: !!m.drop_menu.isOpen} : {open:false}; };
  S.pos = function(){ var m = S.main(), it = m.drop_menu.menu_normal[1], a = m.drop_menu.menu_main.getContentSize(), b = it.getContentSize();
    return {open: !!m.drop_menu.isOpen, main: S.toS(m.drop_menu.menu_main.convertToWorldSpace(cc.p(a.width/2, a.height/2))),
      bag: S.toS(it.convertToWorldSpace(cc.p(b.width/2, b.height/2)))}; };
  // Hoạt động: nhóm server có nhiều dòng nhất → chọn nó
  S.actGroups = function(){ var V = S.find(ActiveView); if (!V) return null; var o = [];
    for (var i = 0; i < V._activitys.length; i++) o.push({i: i, n: V._activitys[i].length, types: V._activitys[i][0] && V._activitys[i][0].types, kind: V._activitys[i][0] && V._activitys[i][0].kind});
    return o; };
  S.actSelect = function(gi){ var V = S.find(ActiveView); var btn = V._findBtnByTag(gi);
    if (!btn) { for (var k in V._expandState) V._expandState[k] = true; V.initScroll(); btn = V._findBtnByTag(gi); }
    if (!btn) return {ok:false, why:'no btn'};
    V.onSelect(btn); return {ok:true}; };
  // Dòng đang THẤY (cờ visible + nằm trong khung) và nút "chi tiết" của dòng ở giữa khung → toạ độ CSS
  S.actVisible = function(){ var V = S.find(ActiveView), sv = V._activity_scroll, ic = sv.getInnerContainer(), vh = sv.getContentSize().height, out = [];
    ic.getChildren().forEach(function(r, i){ if (!(r instanceof ActivityItemRender)) return;
      var ry = r.y + ic.y; var inView = ry > 0 && ry < vh;
      out.push({i: i, vis: r.isVisible(), inView: inView}); });
    return out; };
  S.actPickDetails = function(){ var V = S.find(ActiveView), sv = V._activity_scroll, ic = sv.getInnerContainer(), vh = sv.getContentSize().height, best = null;
    ic.getChildren().forEach(function(r){ if (!(r instanceof ActivityItemRender) || !r.isVisible()) return;
      var ry = r.y + ic.y; if (ry < 60 || ry > vh - 60) return;
      if (!best || Math.abs(ry - vh/2) < Math.abs(best.ry - vh/2)) best = {r: r, ry: ry}; });
    if (!best) return null; var b = null;
    best.r.getChildren().forEach(function(ch){ if (ch instanceof ccui.Button && ch.isVisible() && (!b || ch.x < b.x)) b = ch; });
    if (!b) return null; var sz = b.getContentSize(); var p = S.toS(b.convertToWorldSpace(cc.p(sz.width/2, sz.height/2)));
    return {x: Math.round(p.x), y: Math.round(p.y), intro: String(best.r._data.intro).slice(0, 30)}; };
  S.hasDetails = function(){ var f = false; (function w(n,d){ if (f || !n || d > 20 || !n.getChildren) return; if (n instanceof RewardDetailsView) { f = true; return; }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i], d+1); })(cc.director.getRunningScene(), 0); return f; };
  S.actInfo = function(){ var V = S.find(ActiveView); if (!V || !V._activity_scroll) return null;
    var sv = V._activity_scroll; return {inner: sv.getInnerContainerSize().height, rows: sv.getInnerContainer().getChildren().length, nodes: S.nodeCount(), rect: S.rectOf(sv)}; };
  return {ok: true};
} catch (e) { return {ok:false, why: String(e && e.stack || e)}; } })()`;

async function peval(c, js) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 60000);
  if (r && r.error) throw new Error("eval: " + r.error);
  return r ? r.value : null;
}
async function cdp(c, method, params) {
  return lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + method + "&params=" + encodeURIComponent(JSON.stringify(params || {})), 120000);
}
async function drag(c, x1, y1, x2, y2, steps, delay) {
  await lib.getJson("http://127.0.0.1:" + c.player + "/drag?x1=" + x1 + "&y1=" + y1 + "&x2=" + x2 + "&y2=" + y2 +
    "&steps=" + (steps || 40) + "&delay=" + (delay == null ? 16 : delay), 60000);
}

// Profiler: tự thời gian (self) theo hàm
function topSelf(profile, n) {
  const nodes = new Map(); profile.nodes.forEach((x) => nodes.set(x.id, x));
  const self = new Map();
  const dts = profile.timeDeltas || [];
  (profile.samples || []).forEach((id, i) => { self.set(id, (self.get(id) || 0) + (dts[i] || 0)); });
  const agg = new Map(); let total = 0;
  self.forEach((us, id) => {
    const cf = nodes.get(id).callFrame;
    const key = (cf.functionName || "(anon)") + " " + String(cf.url || "").split("/").slice(-2).join("/") + ":" + cf.lineNumber;
    agg.set(key, (agg.get(key) || 0) + us); total += us;
  });
  return Array.from(agg.entries()).sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([k, us]) => (us / 1000).toFixed(0).padStart(6) + " ms " + (100 * us / total).toFixed(1).padStart(5) + "%  " + k);
}

async function measure(c, label, fn, shots) {
  await cdp(c, "Profiler.enable");
  await cdp(c, "Profiler.setSamplingInterval", { interval: 200 });
  await cdp(c, "Profiler.start");
  await peval(c, "window.__j316.start()");
  await fn();
  const st = await peval(c, "window.__j316.stop()");
  const pr = await cdp(c, "Profiler.stop");
  const prof = pr && pr.result && pr.result.profile;
  console.log("## " + label + " rAF=" + JSON.stringify(st.raf) + " jsPerFrame=" + JSON.stringify(st.js) + " rend(GL batch)=" + JSON.stringify(st.rend) + " showCells=" + JSON.stringify(st.showCells) + " gl/khung=" + JSON.stringify(st.glPerFrame));
  if (prof) {
    fs.writeFileSync(path.join(shots, label.replace(/\W+/g, "_") + ".cpuprofile"), JSON.stringify(prof));
    const lines = topSelf(prof, 12);
    console.log(lines.join("\n"));
    fs.writeFileSync(path.join(shots, label.replace(/\W+/g, "_") + ".top.txt"), lines.join("\n"));
  }
  return st;
}

(async () => {
  const { opt } = common.args();
  const only = String(opt("only", "bag")), tag = String(opt("tag", "before"));
  const itemsA = IDS.ITEMS.split(",").map((id) => "item:" + id + ":3"), equipsA = IDS.EQUIPS.split(",").map((id) => "equip:" + id + ":1");
  const nItems = Number(opt("n", 0)); // J317: --n 40 / --n 400 = số loại vật phẩm trong túi (3/4 vật phẩm + 1/4 nhẫn thuật)
  const itemsList = nItems > 0 ? itemsA.slice(0, Math.round(nItems * 0.75)).concat(equipsA.slice(0, nItems - Math.round(nItems * 0.75))) : itemsA.concat(equipsA);
  const { c, acc, shots, result } = await common.prepare({ name: "J316 " + only + " " + tag, fixture: { lv: 60, vip: 8, items: itemsList.join(",") } });
  if (opt("reload", false)) { await lib.nav(c).get("/reload"); await lib.sleep(4000); await openMod.ensureHome(c, acc, {}); await lib.sleep(4000); }
  const hk = await peval(c, HOOK);
  result.check("cài hook đo", !!(hk && hk.ok), JSON.stringify(hk));
  const REP = 3;
  const cpu = Number(opt("cpu", 1));
  if (cpu > 1) await cdp(c, "Emulation.setCPUThrottlingRate", { rate: cpu });
  console.log("CPU throttle x" + cpu);

  if (only === "bag") {
    let pos = await peval(c, "window.__j316.pos()");
    for (let t = 0; t < 3 && !pos.open; t++) {
      await act.click(c, null, { at: [Math.round(pos.main.x), Math.round(pos.main.y)], wait: 1200 });
      await lib.sleep(800); pos = await peval(c, "window.__j316.pos()");
    }
    result.check("menu phụ mở", pos.open, JSON.stringify(pos));
    if (opt("nojug", false)) await peval(c, "(function(){ juggler.update = function(){}; departJuggler.update = function(){}; return 1; })()");
    await measure(c, "base_village_idle", async () => { await lib.sleep(2500); }, shots);
    await measure(c, "bag_open", async () => {
      await act.click(c, null, { at: [Math.round(pos.bag.x), Math.round(pos.bag.y)], wait: 1500, shot: path.join(shots, "bag_" + tag + ".png") });
    }, shots);
    const info = await peval(c, "window.__j316.bagInfo()");
    console.log("túi:", JSON.stringify(info));
    result.check("túi có ô", info && info.items >= Math.min(nItems || 100, 100) - 0, JSON.stringify(info));
    if (opt("tab", 0)) { await peval(c, "(function(){ var L = window.__j316.find(BagMainLayer); L.onTableSelect({tag: " + Number(opt("tab", 0)) + "}); return 1; })()"); await lib.sleep(1200); console.log("tab", opt("tab", 0), JSON.stringify(await peval(c, "window.__j316.bagInfo()"))); }
    if (opt("verify", false)) {
      // J317: ô gắn theo số thứ tự — sau mỗi lần kéo THẬT, mọi ô đang thấy phải đúng vật phẩm/vị trí/số lượng; bấm ô; đổi tab; đóng/mở lại
      const CHK = "(function(){ var L = window.__j316.find(BagMainLayer); if (!L) return {ok:false, why:'no bag'}; var bad = [], shown = 0, errs = window.__errs || [];" +
        "var sv = L._scrollView, inner = sv.getInnerContainer(), rowH = L._itemH + L._gap;" +
        "for (var i = 0; i < L._cells.length; i++) { var k = L._cells[i]; if (!k || !k.btn.isVisible() && !k.shown) continue; if (!k.shown) continue; shown++; var it = L._now_all[k.btn.tag];" +
        " if (!it || k.it !== it || k.idx !== k.btn.tag) bad.push('map' + i); else { var py = L._bag_height - L._itemH/2 - rowH*parseInt(k.btn.tag/4) + L._gap/2 - 10; if (Math.abs(k.btn.y - py) > 0.5) bad.push('pos' + i);" +
        " if (k.label.isVisible() != (it.amount > 1) || (it.amount > 1 && k.label.getString() != ('' + it.amount))) bad.push('amt' + i); } }" +
        "var seen = {}; for (var j = 0; j < L._cells.length; j++) { var q = L._cells[j]; if (q && q.shown) { if (seen[q.idx]) bad.push('dup' + q.idx); seen[q.idx] = 1; } }" +
        "var inv = sv.getInnerContainerPosition(), vis = 0; for (var t = 0; t < L._cells.length; t++) { var m = L._cells[t]; if (m && m.shown) { var yy = m.btn.y + inv.y; if (yy > -rowH && yy < L._scroll_H + rowH) vis++; } }" +
        "return {ok: bad.length == 0, bad: bad.slice(0, 5), shown: shown, items: L._now_all.length, tab: L._select, inView: vis}; })()";
      for (const tab of [0, 1, 3, 5, 0]) {
        await peval(c, "(function(){ var L = window.__j316.find(BagMainLayer); L.onTableSelect({tag: " + tab + "}); return 1; })()"); await lib.sleep(800);
        const rr = await peval(c, "window.__j316.bagRect()"), vx = Math.round((rr.x1 + rr.x2) / 2), vy = Math.round((rr.y1 + rr.y2) / 2);
        for (let k = 0; k < 4; k++) {
          await drag(c, vx, vy + 130, vx, vy - 130, 24, 14); await lib.sleep(1200);
          const a = await peval(c, CHK); result.check("tab " + tab + " kéo xuống #" + (k + 1) + ": ô đúng vật phẩm/vị trí/số lượng", a && a.ok, JSON.stringify(a));
        }
        for (let k = 0; k < 3; k++) {
          await drag(c, vx, vy - 130, vx, vy + 130, 24, 14); await lib.sleep(1200);
          const a = await peval(c, CHK); result.check("tab " + tab + " kéo lên #" + (k + 1), a && a.ok, JSON.stringify(a));
        }
      }
      // bấm ô thật (3 lần) → có popup chi tiết; số lượng đổi khi dùng/nhận thêm
      for (let k = 0; k < 3; k++) {
        const tp = await peval(c, "(function(){ var L = window.__j316.find(BagMainLayer), sv = L._scrollView, inv = sv.getInnerContainerPosition(); for (var i = 0; i < L._cells.length; i++) { var m = L._cells[i]; if (m && m.shown) { var y = m.btn.y + inv.y; if (y > 80 && y < L._scroll_H - 80) { var p = window.__j316.toS(m.btn.convertToWorldSpace(cc.p(m.btn.width/2, m.btn.height/2))); return {x: Math.round(p.x), y: Math.round(p.y), idx: m.idx}; } } } return null; })()");
        result.check("tìm ô để bấm #" + (k + 1), !!tp, JSON.stringify(tp));
        if (!tp) continue;
        const before = await peval(c, "(function(){ var n = 0; (function w(x,d){ if (d>6||!x.getChildren) return; n += x instanceof BagMainLayer ? 0 : 0; x.getChildren().forEach(function(y){ w(y,d+1); }); })(cc.director.getRunningScene(),0); return window.__j316.nodeCount(); })()");
        await act.click(c, null, { at: [tp.x, tp.y], wait: 1000, shot: path.join(shots, "tap" + k + ".png") });
        const after = await peval(c, "window.__j316.nodeCount()");
        result.check("bấm ô #" + (k + 1) + " → có popup mới (số node " + before + "→" + after + ")", after > before + 3, "");
        await lib.getJson("http://127.0.0.1:" + c.player + "/key?seq=Escape").catch(() => {}); await lib.sleep(600);
      }
      const am = await peval(c, "(function(){ var L = window.__j316.find(BagMainLayer); var it = L._now_all[0]; var old = it.amount; var d = {item: {item_id: it.id, amount: old + 7}, equip: {equip_id: it.id, amount: old + 7}}; if (it.bag_type == ITEMTYPE_EQUIP) L.updateBagEquip(d); else L.updateBagItem(d); var k = null; L._cells.forEach(function(m){ if (m && m.shown && m.idx === 0) k = m; }); return {old: old, now: L._now_all[0].amount, label: k && k.label.getString()}; })()");
      result.check("đổi số lượng → nhãn ô cập nhật", am && String(am.label) == String(am.now) && am.now == am.old + 7, JSON.stringify(am));
      await lib.getJson("http://127.0.0.1:" + c.player + "/key?seq=Escape").catch(() => {}); await lib.sleep(800);
      const cl = await peval(c, "(function(){ return !window.__j316.find(BagMainLayer); })()");
      result.check("đóng túi (Esc) → BagMainLayer biến mất", cl, "");
    }
    const r = await peval(c, "window.__j316.bagRect()");
    const cx = Math.round((r.x1 + r.x2) / 2), cy = Math.round((r.y1 + r.y2) / 2);
    await measure(c, "bag_scroll", async () => {
      for (let k = 0; k < REP; k++) {
        await drag(c, cx, cy + 120, cx, cy - 120, 40, 16); await lib.sleep(250);
        await drag(c, cx, cy + 120, cx, cy - 120, 40, 16); await lib.sleep(250);
        await drag(c, cx, cy - 120, cx, cy + 120, 40, 16); await lib.sleep(250);
        await drag(c, cx, cy - 120, cx, cy + 120, 40, 16); await lib.sleep(250);
      }
    }, shots);
  } else {
    await peval(c, "window.__j316.main().goActivity()");
    await lib.sleep(2500);
    const groups = await peval(c, "window.__j316.actGroups()");
    console.log("nhóm hoạt động:", JSON.stringify(groups));
    result.check("mở được Hoạt động", !!(groups && groups.length), "");
    const top = groups.slice().sort((a, b) => b.n - a.n)[0];
    const sel = await peval(c, "window.__j316.actSelect(" + top.i + ")");
    await lib.sleep(1200);
    const info = await peval(c, "window.__j316.actInfo()");
    console.log("nhóm chọn:", JSON.stringify(top), JSON.stringify(sel), "info:", JSON.stringify(info));
    result.check("danh sách dòng hiện", !!(info && info.rows > 5), JSON.stringify(info));
    await act.shot ? 0 : 0;
    const r = info.rect, cx = Math.round((r.x1 + r.x2) / 2), cy = Math.round((r.y1 + r.y2) / 2);
    await measure(c, "act_open", async () => {
      await peval(c, "window.__j316.actSelect(" + top.i + ")"); await lib.sleep(800);
    }, shots);
    await measure(c, "act_scroll", async () => {
      for (let k = 0; k < REP; k++) {
        await drag(c, cx, cy + 120, cx, cy - 120, 40, 16); await lib.sleep(250);
        await drag(c, cx, cy + 120, cx, cy - 120, 40, 16); await lib.sleep(250);
        await drag(c, cx, cy - 120, cx, cy + 120, 40, 16); await lib.sleep(250);
        await drag(c, cx, cy - 120, cx, cy + 120, 40, 16); await lib.sleep(250);
      }
    }, shots);
  }
  if (cpu > 1) await cdp(c, "Emulation.setCPUThrottlingRate", { rate: 1 });
  if (only === "activity") {
    // Sau khi cuộn thật: (1) đúng dòng thấy được có visible, dòng xa bị ẩn; (2) bấm nút trong dòng đã cuộn tới vẫn hoạt động
    const info = await peval(c, "window.__j316.actInfo()"), r = info.rect;
    const cx = Math.round((r.x1 + r.x2) / 2), cy = Math.round((r.y1 + r.y2) / 2);
    for (const where of ["cuối", "đầu", "giữa"]) {
      if (where === "cuối") for (let k = 0; k < 4; k++) { await drag(c, cx, cy + 140, cx, cy - 140, 30, 12); await lib.sleep(200); }
      else if (where === "đầu") for (let k = 0; k < 4; k++) { await drag(c, cx, cy - 140, cx, cy + 140, 30, 12); await lib.sleep(200); }
      else for (let k = 0; k < 2; k++) { await drag(c, cx, cy + 140, cx, cy - 140, 30, 12); await lib.sleep(200); }
      await lib.sleep(700);
      const rows = await peval(c, "window.__j316.actVisible()");
      const bad = rows.filter((x) => x.inView && !x.vis).length, shown = rows.filter((x) => x.vis).length;
      result.check("cuộn tới " + where + ": mọi dòng trong khung đều hiện (" + shown + "/" + rows.length + " dòng bật)", bad === 0 && shown < rows.length, JSON.stringify({bad, shown, total: rows.length}));
      const pk = await peval(c, "window.__j316.actPickDetails()");
      if (!pk) { result.check("tìm nút Chi tiết ở " + where, false, ""); continue; }
      await act.click(c, null, { at: [pk.x, pk.y], wait: 1200, shot: path.join(shots, "act_" + tag + "_" + where + ".png") });
      const ok = await peval(c, "window.__j316.hasDetails()");
      result.check("bấm Chi tiết ở dòng đã cuộn tới (" + where + ") → mở RewardDetailsView", ok, JSON.stringify(pk));
      if (ok) { await act.click(c, null, { at: [pk.x, pk.y], wait: 300 }).catch(() => {}); await lib.getJson("http://127.0.0.1:" + c.player + "/key?seq=Escape").catch(() => {}); }
      await peval(c, "(function(){ var f = null; (function w(n,d){ if (f||!n||d>20||!n.getChildren) return; if (n instanceof RewardDetailsView) { f = n; return; } n.getChildren().forEach(function(x){ w(x,d+1); }); })(cc.director.getRunningScene(),0); if (f) f.removeFromParent(true); return !!f; })()");
      await lib.sleep(300);
    }
  }
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
