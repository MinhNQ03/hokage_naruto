// J280 — Túi đồ GIẬT/LAG khi mở (người chơi lâu năm, hàng trăm mã đồ). Đo TRƯỚC/SAU khi sửa.
//   node work/tools/click/scenarios/j280_bag_perf.js --slot 9 --shots work/tools/reports/J280/shots/before
// Đo TRONG TRANG bằng performance.now(): bấm nút Túi (click THẬT) → khung hình vẽ xong; thời gian đổi
// tab; số node con của scrollView; FPS khi KÉO (rAF đếm trong 2 s). Sau đó bấm thử ô đầu/giữa/cuối.
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const IDS = require("./j280_ids");

// Cài phép đo: bọc MainSceneLayer.clickBag + BagMainLayer.init_data (KHÔNG đổi hành vi), rAF để biết
// khung hình vẽ xong, và các hàm đọc trạng thái phục vụ kiểm.
const HOOK = `(function(){ try {
  if (window.__j280 && window.__j280.ver === 5) return {ok:true, already:true};
  var S = window.__j280 = {hooked:true, ver:5, init:[], marks:{}, fps:null};
  // Mốc "người chơi vừa bấm chuột" (thời điểm thật, đo trong trang) — dùng để tính click→khung hình.
  document.addEventListener('mousedown', function(){ if (S.armed) S.marks.down = performance.now(); }, true);
  S.armBag = function(){ S.marks = {}; S.armed = true; S.init = []; return true; };
  var cv = document.getElementById('gameCanvas');
  S.toS = function(p){
    var r = cv.getBoundingClientRect(), vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
    var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return {x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height};
  };
  function vis(n){ for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return false; return true; }
  var MP = MainSceneLayer.prototype, BP = BagMainLayer.prototype;
  var _cb = MP.__j280_cb || MP.clickBag;
  MP.__j280_cb = _cb;
  MP.clickBag = function(){
    S.marks.click = performance.now();
    var r = _cb.apply(this, arguments);
    requestAnimationFrame(function(){ if (!S.marks.afterClickFrame) S.marks.afterClickFrame = performance.now(); });
    return r;
  };
  var _init = BP.__j280_init || BP.init_data;
  BP.__j280_init = _init;
  BP.init_data = function(){
    var t0 = performance.now(), r = _init.apply(this, arguments), t1 = performance.now();
    S.layer = this;
    var ic = this._scrollView ? this._scrollView.getInnerContainer() : null;
    S.init.push({ms: +(t1 - t0).toFixed(1), tab: this._select,
      items: this._now_all ? this._now_all.length : 0, cells: ic ? ic.getChildren().length : 0});
    if (!S.marks.initEnd) {
      if (S.marks.down) S.marks.click = S.marks.down;
      S.armed = false;
      S.marks.initEnd = t1;
      requestAnimationFrame(function(){ if (!S.marks.firstFrame) S.marks.firstFrame = performance.now(); });
    }
    return r;
  };
  S.summary = function(){
    var m = S.marks;
    return {openMs: m.initEnd ? +(m.initEnd - m.click).toFixed(1) : null,
      frameMs: m.firstFrame ? +(m.firstFrame - m.click).toFixed(1) : null,
      init: S.init.slice(), items: S.layer ? S.layer._now_all.length : 0};
  };
  S.resetInit = function(){ S.init = []; return true; };
  S.counts = function(){
    var L = S.layer; if (!L || !L._scrollView) return null;
    var ic = L._scrollView.getInnerContainer(), n = 0, btns = 0;
    (function w(x){ n++; var ch = x.getChildren(); for (var i = 0; i < ch.length; i++) { if (ch[i] instanceof ccui.Button) btns++; w(ch[i]); } })(ic);
    return {cells: btns, nodes: n, items: L._now_all.length};
  };
  // Ô đang THẤY (bấm được): mọi ccui.Button trong innerContainer, đổi sang toạ độ CSS.
  S.cells = function(){
    var L = S.layer; if (!L || !L._scrollView) return [];
    var ic = L._scrollView.getInnerContainer(), out = [];
    (function w(n){
      var ch = n.getChildren();
      for (var i = 0; i < ch.length; i++) {
        var c = ch[i];
        if (c instanceof ccui.Button && vis(c)) {
          var it = L._now_all[c.getTag()], sz = c.getContentSize();
          var p = S.toS(c.convertToWorldSpace(cc.p(sz.width / 2, sz.height / 2)));
          out.push({tag: c.getTag(), x: Math.round(p.x), y: Math.round(p.y),
            w: Math.round(sz.width), h: Math.round(sz.height),
            name: it && it.config ? String(it.config.name) : "",
            amount: it ? it.amount : 0, type: it ? it.bag_type : -1});
        }
        w(c);
      }
    })(ic);
    out.sort(function(a, b){ return a.tag - b.tag; });
    return out;
  };
  // Nhãn số GẦN ô tag nhất (dùng chung cho bản cũ: nhãn là con của scrollView, và bản mới: con của ô).
  S.labelNear = function(tag){
    var L = S.layer, ic = L._scrollView.getInnerContainer(), btn = null;
    (function w(n){ var ch = n.getChildren(); for (var i = 0; i < ch.length; i++){
      if (ch[i] instanceof ccui.Button && ch[i].getTag() === tag && vis(ch[i])) { btn = ch[i]; return; }
      w(ch[i]); if (btn) return; } })(ic);
    if (!btn) return null;
    var sz = btn.getContentSize(), b = btn.convertToWorldSpace(cc.p(sz.width / 2, sz.height / 2)), best = null, bd = 1e9;
    (function w(n){ var ch = n.getChildren(); for (var i = 0; i < ch.length; i++){
      var c = ch[i];
      if (c instanceof cc.LabelTTF) {
        var p = c.convertToWorldSpace(cc.p(0, 0));
        var d = Math.abs(p.x - b.x) + Math.abs(p.y - b.y);
        if (d < bd) { bd = d; best = c; }
      }
      w(c); } })(ic);
    if (!best || bd > 200) return {text: null, dist: Math.round(bd)};
    return {text: String(best.getString()), visible: vis(best), dist: Math.round(bd)};
  };
  S.scrollRect = function(){
    var L = S.layer, sv = L._scrollView, sz = sv.getContentSize();
    var a = S.toS(sv.convertToWorldSpace(cc.p(0, 0))), b = S.toS(sv.convertToWorldSpace(cc.p(sz.width, sz.height)));
    return {x1: Math.round(Math.min(a.x, b.x)), y1: Math.round(Math.min(a.y, b.y)),
            x2: Math.round(Math.max(a.x, b.x)), y2: Math.round(Math.max(a.y, b.y))};
  };
  S.scrollTo = function(percent){ S.layer._scrollView.jumpToPercentVertical(percent);
    if (S.layer.refreshCells) S.layer.refreshCells(true); return true; };
  S.tabNames = function(){ var o = []; for (var i = 1; i <= 6; i++) o.push(String(LANSTR['BagMainLayer_tabName0' + i])); return o; };
  S.menuState = function(){
    var m = S.main();
    return m ? {open: !!m.drop_menu.isOpen} : {open: false};
  };
  S.main = function(){
    var s = cc.director.getRunningScene(), m = null;
    (function w(n){ if (!n || !n.getChildren) return;
      if (typeof n.clickBag === 'function' && n.drop_menu) m = n;
      var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(s);
    return m;
  };
  S.fpsStart = function(){
    var o = S.fps = {n: 0, on: true};
    var tick = function(){ if (!o.on) return; o.n++; requestAnimationFrame(tick); };
    requestAnimationFrame(function(){ o.t0 = performance.now(); tick(); });
    return true;
  };
  S.fpsStop = function(){ var o = S.fps; if (!o) return null; o.on = false; o.t1 = performance.now();
    return {frames: o.n, ms: Math.round(o.t1 - o.t0), fps: o.t0 ? +(o.n * 1000 / (o.t1 - o.t0)).toFixed(1) : 0}; };
  return {ok: true};
} catch (e) { return {ok: false, why: String(e && e.stack || e)}; } })()`;

// Toạ độ CSS của nút mở menu phụ và nút TÚI (đọc từ node thật, KHÔNG đoán).
const POS_JS = `(function(){ var S = window.__j280, s = cc.director.getRunningScene(), m = null;
  (function w(n){ if (!n || !n.getChildren) return; if (typeof n.clickBag === 'function' && n.drop_menu) m = n;
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(s);
  if (!m) return {ok: false, why: 'không thấy MainSceneLayer'};
  var it = m.drop_menu.menu_normal[1], sz1 = m.drop_menu.menu_main.getContentSize(), sz2 = it.getContentSize();
  return {ok: true, open: !!m.drop_menu.isOpen,
    main: S.toS(m.drop_menu.menu_main.convertToWorldSpace(cc.p(sz1.width / 2, sz1.height / 2))),
    bag: S.toS(it.convertToWorldSpace(cc.p(sz2.width / 2, sz2.height / 2)))}; })()`;

async function peval(c, js) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 40000);
  if (r && r.error) throw new Error("eval: " + r.error);
  return r ? r.value : null;
}

async function drag(c, x1, y1, x2, y2) {
  await lib.getJson("http://127.0.0.1:" + c.player + "/drag?x1=" + x1 + "&y1=" + y1 + "&x2=" + x2 + "&y2=" + y2, 30000);
}

(async () => {
  const { opt, flag } = common.args();
  const itemsArg = IDS.ITEMS.split(",").map((id) => "item:" + id + ":3")
    .concat(IDS.EQUIPS.split(",").map((id) => "equip:" + id + ":1")).join(",");
  const tag = String(opt("tag", "before"));
  const { c, acc, shots, result } = await common.prepare({
    name: "J280 túi đồ " + tag,
    fixture: { lv: 60, items: itemsArg },
  });
  console.log("tài khoản:", (acc && acc.user) || "?", "ảnh:", shots);

  // --reload: nạp lại trang để chắc chắn chạy JS MỚI (kit phục vụ thẳng work/client/src)
  if (flag("reload")) {
    await lib.nav(c).get("/reload");
    await lib.sleep(4000);
    const again = await openMod.ensureHome(c, acc, {});
    result.check("nạp lại trang lấy JS mới", again.ok, again.why || "");
  }

  const opened = await openMod.open(c, "home", {});
  result.check("vào làng", opened.ok, opened.why || "");
  if (!opened.ok) { result.summary(); process.exit(1); }

  const hk = await peval(c, HOOK);
  result.check("cài hook đo trong trang", !!(hk && hk.ok), JSON.stringify(hk));

  const pos = await peval(c, POS_JS);
  result.check("đọc được toạ độ nút Túi", !!(pos && pos.ok), JSON.stringify(pos && pos.why));

  // ---- 1. MỞ TÚI bằng click thật (menu phụ → nút Túi) ----
  // Menu phụ phải MỞ trước (nút Túi chỉ nằm đúng chỗ khi menu mở) ⇒ đọc lại toạ độ SAU khi mở.
  const st0 = await peval(c, "window.__j280.menuState()");
  if (!st0 || !st0.open)
    await act.click(c, null, { at: [Math.round(pos.main.x), Math.round(pos.main.y)], wait: 900 });
  const pos2 = await peval(c, POS_JS);
  result.check("menu phụ đã mở", !!(pos2 && pos2.open), JSON.stringify(pos2 && pos2.open));
  await peval(c, "window.__j280.armBag()");
  const t0 = Date.now();
  await act.click(c, null, { at: [Math.round(pos2.bag.x), Math.round(pos2.bag.y)], wait: 1500,
    shot: path.join(shots, "tab1_tatca.png") });
  const wallOpen = Date.now() - t0;
  const m1 = await peval(c, "window.__j280.summary()");
  result.check("mở được túi (có ô)", !!(m1 && m1.items > 0), "items=" + (m1 && m1.items));
  const cnt = await peval(c, "window.__j280.counts()");
  console.log("MỞ TÚI: click→init xong " + m1.openMs + " ms | click→khung hình " + m1.frameMs +
    " ms | init_data " + (m1.init[0] ? m1.init[0].ms : "?") + " ms | items " + m1.items +
    " | node con scrollView " + cnt.nodes + " (con trực tiếp " + cnt.cells + ") | wall " + wallOpen + " ms");

  // ---- 2. ĐỔI TAB: đo từng tab ----
  const tabs = await peval(c, "window.__j280.tabNames()");
  await peval(c, "window.__j280.resetInit()");
  const tabMs = [];
  for (let i = 1; i < tabs.length; i++) {
    const r = await act.click(c, tabs[i], { byLabel: true, wait: 900,
      shot: i === 1 ? path.join(shots, "tab2_hon.png") : (i === 5 ? path.join(shots, "tab6_manh.png") : null) });
    tabMs.push({tab: tabs[i], ok: r.ok});
  }
  const ti = (await peval(c, "window.__j280.summary()")).init;
  const tabAvg = ti.length ? +(ti.reduce((s, x) => s + x.ms, 0) / ti.length).toFixed(1) : null;
  console.log("ĐỔI TAB: " + ti.map((x) => x.tab + "=" + x.ms + "ms").join(" ") + " | TB " + tabAvg + " ms");
  result.check("bấm được 6 nhãn tab", tabs.length === 6 && tabMs.every((x) => x.ok), JSON.stringify(tabMs));

  // ---- 2b. Claude 16/11: KÉO BẮT ĐẦU TRÊN 1 Ô phải cuộn được (lỗi web: chỉ kéo được ở nền) ----
  {
    const innerY = "(function(){var s=cc.director.getRunningScene(),v=null;(function w(n,d){if(!n||d>4||!n.getChildren)return;" +
      "var ch=n.getChildren();for(var i=0;i<ch.length;i++){if(ch[i] instanceof BagMainLayer)v=ch[i];w(ch[i],d+1);}})(s,0);" +
      "return Math.round(v._scrollView.getInnerContainer().y);})()";
    const cl = (await peval(c, "window.__j280.cells()")).filter((x) => x.tag === 4)[0];
    const y0 = await peval(c, innerY);
    if (cl) await drag(c, cl.x, cl.y, cl.x, cl.y - 220);
    await lib.sleep(600);
    const y1 = await peval(c, innerY);
    result.check("kéo bắt đầu TRÊN một ô (không phải nền) ⇒ túi cuộn", !!cl && Math.abs(y1 - y0) > 40,
      JSON.stringify({cell: cl && [cl.x, cl.y], y0, y1}));
  }

  // ---- 3. FPS khi KÉO (2 s, kéo thật bằng /drag) ----
  const sr = await peval(c, "window.__j280.scrollRect()");
  await peval(c, "window.__j280.resetInit()");
  await peval(c, "window.__j280.fpsStart()");
  const cx = Math.round((sr.x1 + sr.x2) / 2), cy = Math.round((sr.y1 + sr.y2) / 2);
  for (let k = 0; k < 3; k++) {
    await drag(c, cx, cy + 130, cx, cy - 130);
    await lib.sleep(200);
  }
  const fps = await peval(c, "window.__j280.fpsStop()");
  console.log("KÉO: " + JSON.stringify(fps));

  // ---- 4. Bấm ô: đầu / giữa / cuối danh sách (sau khi cuộn) ----
  async function clickCellAndName(tagWant, where) {
    await peval(c, "window.__j280.scrollTo(" + tagWant + ")");
    await lib.sleep(400);
    const cells = await peval(c, "window.__j280.cells()");
    const cell = cells[Math.floor(cells.length / 2)];
    if (!cell) return {where: where, ok: false, why: "không có ô thấy được"};
    const r = await act.click(c, null, { at: [cell.x, cell.y], wait: 900 });
    const labels = (await lib.labels(c)).map((t) => String(t || "").trim());
    const hit = cell.name && labels.some((t) => t === cell.name);
    return {where: where, ok: r.ok && hit, tag: cell.tag, name: cell.name, hit: hit, why: r.ok ? "" : r.why};
  }
  await peval(c, "window.__j280.scrollTo(0)");
  await lib.sleep(400);
  let cells0 = await peval(c, "window.__j280.cells()");
  const first = cells0[0];
  const r1 = await act.click(c, null, { at: [first.x, first.y], wait: 900 });
  let labels = (await lib.labels(c)).map((t) => String(t || "").trim());
  result.check("ô ĐẦU → popup đúng tên (" + first.name + ")", r1.ok && labels.some((t) => t === first.name), JSON.stringify(labels.slice(0, 6)));
  await peval(c, "window.__j280.scrollTo(50)");
  await lib.sleep(500);
  cells0 = await peval(c, "window.__j280.cells()");
  const mid = cells0[Math.floor(cells0.length / 2)];
  const r2 = await act.click(c, null, { at: [mid.x, mid.y], wait: 900 });
  labels = (await lib.labels(c)).map((t) => String(t || "").trim());
  result.check("ô GIỮA → popup đúng tên (" + mid.name + ")", r2.ok && labels.some((t) => t === mid.name), JSON.stringify(labels.slice(0, 6)));
  await peval(c, "window.__j280.scrollTo(100)");
  await lib.sleep(500);
  cells0 = await peval(c, "window.__j280.cells()");
  const last = cells0[cells0.length - 1];
  const r3 = await act.click(c, null, { at: [last.x, last.y], wait: 900,
    shot: path.join(shots, "o_cuoi_popup.png") });
  labels = (await lib.labels(c)).map((t) => String(t || "").trim());
  result.check("ô CUỐI → popup đúng tên (" + last.name + ")", r3.ok && labels.some((t) => t === last.name), JSON.stringify(labels.slice(0, 6)));

  // ---- 5. Ẩn số khi amount <= 1 + số lượng đúng ----
  const cellsAll = await peval(c, "window.__j280.cells()");
  const one = cellsAll.filter((x) => x.amount === 1)[0];
  if (one) {
    const lab = await peval(c, "window.__j280.labelNear(" + one.tag + ")");
    result.check("amount 1 → KHÔNG hiện số", !lab || !lab.text || lab.visible === false, JSON.stringify(lab));
  }
  const three = cellsAll.filter((x) => x.amount > 1)[0];
  if (three) {
    const lab = await peval(c, "window.__j280.labelNear(" + three.tag + ")");
    result.check("amount > 1 → hiện đúng số (" + three.amount + ")",
      !!(lab && String(lab.text) === String(three.amount) && lab.visible !== false), JSON.stringify(lab));
  }

  // ---- 6. DÙNG 1 vật phẩm: ô cập nhật đúng số ----
  // Về tab "Tất cả" + cuộn lên đầu: nơi chắc chắn có vật phẩm tiêu hao (bảng dữ liệu đổi ⇒ kiểm cả đổi tab)
  await act.click(c, tabs[0], { byLabel: true, wait: 1200 });
  await peval(c, "window.__j280.scrollTo(0)");
  await lib.sleep(400);
  const useAll = await peval(c, "window.__j280.cells()");
  const useCell = useAll.filter((x) => (x.type === 1 || x.type === 4 || x.type === 9) && x.amount > 1)[0];
  result.check("tìm được vật phẩm tiêu hao để dùng", !!useCell, JSON.stringify(useAll.slice(0, 2)));
  if (useCell) {
    // Claude: "Sử dụng" món tiêu hao chỉ mở popup phụ (vd SpInfo) — kiểm ĐÚNG đường client cập nhật ô khi
    // server đẩy gói Item (số lượng mới), là đường mà danh sách ảo phải giữ.
    const ur = {ok: true};
    await peval(c, "(function(){var s=cc.director.getRunningScene(),v=null;(function w(n,d){if(!n||d>4||!n.getChildren)return;" +
      "var ch=n.getChildren();for(var i=0;i<ch.length;i++){if(ch[i] instanceof BagMainLayer)v=ch[i];w(ch[i],d+1);}})(s,0);" +
      "var it=v._now_all[" + useCell.tag + "];EventDispatcher.shared().dispatchEvent(SVRCMD.Item,{data:{item:{item_id:it.id,amount:it.amount-1}}});return it.id;})()");
    await lib.sleep(500);
    const after = (await peval(c, "window.__j280.cells()")).filter((x) => x.tag === useCell.tag)[0];
    const lab = after ? await peval(c, "window.__j280.labelNear(" + useCell.tag + ")") : null;
    result.check("dùng 1 vật phẩm → số trên ô giảm đúng",
      !!(ur.ok && after && after.amount === useCell.amount - 1),
      JSON.stringify({before: useCell.amount, after: after && after.amount, label: lab && lab.text, ok: ur.ok, r: ur}));
  }

  const s = result.summary();
  console.log(JSON.stringify({tag: tag, openMs: m1.openMs, frameMs: m1.frameMs, initMs: m1.init[0] && m1.init[0].ms,
    items: m1.items, nodes: cnt.nodes, cells: cnt.cells, tabAvgMs: tabAvg, tabMs: ti.map((x) => x.ms),
    fps: fps && fps.fps}, null, 1));
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
