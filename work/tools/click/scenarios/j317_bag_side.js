// J317 — kiểm tác dụng phụ của "ô gắn theo số thứ tự" (BagMain.showCells/fillCell), mỗi mục lặp 3 lần, chạm THẬT (CDP):
//  A giữ-rồi-kéo trên ô (nhấn giữ 700 ms rồi kéo) ⇒ túi cuộn   B bấm ô ⇒ popup đúng vật phẩm   C dùng vật phẩm ⇒ số đúng ô
//  D đổi tab 0/1/3/5/0 sau khi cuộn ⇒ mọi ô đúng vật phẩm/số/ảnh, không trùng   E đóng-mở lại túi   F làng dùng được sau khi đóng túi
//   node work/tools/click/scenarios/j317_bag_side.js --slot 14 --n 400 [--acc acc.json] [--tag x]
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const IDS = require("./j280_ids");

const HOOK = `(function(){ try {
  var S = window.__s = {}; var cv = document.getElementById('gameCanvas');
  S.toS = function(p){ var r = cv.getBoundingClientRect(), vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
    var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y); return {x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height}; };
  S.find = function(Cls){ var v = null; (function w(n,d){ if (!n || d > 14 || !n.getChildren) return; var ch = n.getChildren();
      for (var i = 0; i < ch.length; i++) { if (ch[i] instanceof Cls) v = ch[i]; w(ch[i], d+1); } })(cc.director.getRunningScene(), 0); return v; };
  S.main = function(){ var m = null; (function w(n){ if (!n || !n.getChildren) return; if (typeof n.clickBag === 'function' && n.drop_menu) m = n;
      var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(cc.director.getRunningScene()); return m; };
  S.pos = function(){ var m = S.main(), it = m.drop_menu.menu_normal[1], a = m.drop_menu.menu_main.getContentSize(), b = it.getContentSize();
    return {open: !!m.drop_menu.isOpen, main: S.toS(m.drop_menu.menu_main.convertToWorldSpace(cc.p(a.width/2, a.height/2))), bag: S.toS(it.convertToWorldSpace(cc.p(b.width/2, b.height/2)))}; };
  S.rect = function(){ var L = S.find(BagMainLayer); if (!L) return null; var sv = L._scrollView, sz = sv.getContentSize();
    var a = S.toS(sv.convertToWorldSpace(cc.p(0,0))), b = S.toS(sv.convertToWorldSpace(cc.p(sz.width, sz.height)));
    return {x1: Math.min(a.x,b.x), y1: Math.min(a.y,b.y), x2: Math.max(a.x,b.x), y2: Math.max(a.y,b.y)}; };
  S.innerY = function(){ var L = S.find(BagMainLayer); return L ? Math.round(L._scrollView.getInnerContainerPosition().y) : null; };
  // kiểm tra toàn bộ ô đang hiện: đúng vật phẩm/vị trí/số/ẢNH/khung, không trùng idx
  S.chk = function(){ var L = S.find(BagMainLayer); if (!L) return {ok:false, why:'no bag'}; var bad = [], shown = 0, rowH = L._itemH + L._gap, seen = {}, NEW = !!(L._cells[0] && L._cells[0].shown !== undefined);
    for (var i = 0; i < L._cells.length; i++) { var k = L._cells[i]; if (!k || !(NEW ? k.shown : k.btn.isVisible())) continue; shown++; var it = L._now_all[k.btn.tag];
      if (!it || (NEW && (k.it !== it || k.idx !== k.btn.tag))) { bad.push('map' + i); continue; }
      if (seen[k.btn.tag]) bad.push('dup' + k.btn.tag); seen[k.btn.tag] = 1;
      var py = L._bag_height - L._itemH/2 - rowH*parseInt(k.btn.tag/4) + L._gap/2 - 10; if (Math.abs(k.btn.y - py) > 0.5) bad.push('pos' + i);
      var px = L._scroll_W / 8 * (2 * (k.btn.tag % 4) + 1); if (Math.abs(k.btn.x - px) > 0.5) bad.push('px' + i);
      if (k.label.isVisible() != (it.amount > 1) || (it.amount > 1 && k.label.getString() != ('' + it.amount))) bad.push('amt' + i + ':' + it.amount + '/' + (k.label.getString && k.label.getString()));
      // ảnh: nút hiển thị đúng khung của vật phẩm (item_<icon_id>/equip_<img_id>/bag_hun_iconlevel_<q>) — đọc tên khung đã nạp
      var t = it.bag_type, want = null;
      if (t == ITEMTYPE_SOUL || t == ITEMTYPE_CHIP) want = 'bag_hun_iconlevel_' + it.config.quality + '.png'; else if (t == ITEMTYPE_EQUIP) want = 'equip_' + it.config.img_id + '.jpg'; else if (it.config.icon_id != null) want = 'item_' + it.config.icon_id + '.jpg';
      var have = k.btn._normalFileName || (k.btn._buttonNormalRenderer && k.btn._buttonNormalRenderer._textureFile) || null;
      if (want && have && String(have).indexOf(want) < 0) bad.push('img' + i + ':' + want + '/' + have);
      var isClip = (t == ITEMTYPE_SOUL || t == ITEMTYPE_CHIP);
      if (NEW) { if (isClip) { var ek = (t == ITEMTYPE_SOUL ? '#head_' : '#equip_') + it.config.icon_id + '.jpg|#bag_hun_iconlevel_' + it.config.quality + '.png'; if (k.clipKey !== ek || !k.clip || !k.clip.isVisible()) bad.push('clip' + i + ':' + ek + '/' + k.clipKey); if (!k.badge.isVisible() || k.frame.isVisible()) bad.push('badge' + i); }
      else { if (k.clip && k.clip.isVisible()) bad.push('clipvis' + i); if (!k.frame.isVisible() || k.frameTex !== '#item_frame_' + it.config.quality + '.png') bad.push('frame' + i + ':' + k.frameTex); if (k.badge.isVisible()) bad.push('badgevis' + i); } }
    }
    var vis = 0, inv = L._scrollView.getInnerContainerPosition(); for (var t2 = 0; t2 < L._cells.length; t2++) { var m = L._cells[t2]; if (m && (NEW ? m.shown : m.btn.isVisible())) { var yy = m.btn.y + inv.y; if (yy > -rowH && yy < L._scroll_H + rowH) vis++; } }
    return {ok: bad.length == 0 && shown > 0, bad: bad.slice(0, 6), shown: shown, items: L._now_all.length, tab: L._select, vis: vis, noImgCheck: !(L._cells[0] && (L._cells[0].btn._normalFileName || (L._cells[0].btn._buttonNormalRenderer && L._cells[0].btn._buttonNormalRenderer._textureFile)))}; };
  // ô nhìn thấy hoàn toàn, lọc theo vị trí/loại: trả toạ độ CSS chạm
  S.pick = function(minY, maxY, skip, boxOnly){ var L = S.find(BagMainLayer), sv = L._scrollView, inv = sv.getInnerContainerPosition(), best = [];
    for (var i = 0; i < L._cells.length; i++) { var m = L._cells[i]; if (!m || !(m.shown !== undefined ? m.shown : m.btn.isVisible())) continue; var y = m.btn.y + inv.y; if (y < 70 || y > L._scroll_H - 70) continue;
      var mi = m.btn.tag, it = L._now_all[mi]; if (boxOnly && !(it.bag_type == ITEMTYPE_BOX_ALl || it.bag_type == ITEMTYPE_TREASURE || it.bag_type == ITEMTYPE_BOX_SINGLE)) continue; if (skip && skip.indexOf(mi) >= 0) continue;
      var p = S.toS(m.btn.convertToWorldSpace(cc.p(m.btn.width/2, m.btn.height/2))); best.push({x: Math.round(p.x), y: Math.round(p.y), idx: mi, id: it.id, amount: it.amount, type: it.bag_type}); }
    best.sort(function(a,b){ return a.idx - b.idx; }); return best; };
  S.popup = function(){ var L = S.find(BagMainLayer); return L && L._layer ? {id: L._layer._obj && L._layer._obj.id} : null; };
  S.scrollToIdx = function(idx){ var L = S.find(BagMainLayer), sv = L._scrollView, rowH = L._itemH + L._gap, ih = sv.getInnerContainerSize().height, vh = L._scroll_H;
    var row = Math.floor(idx / 4), y = -(ih - (L._bag_height - rowH * row) ) ; y = Math.max(Math.min(0, -(ih - vh) + rowH * row), -(ih - vh)); sv.setInnerContainerPosition(cc.p(0, y)); return y; };
  S.errs = []; window.addEventListener('error', function(e){ S.errs.push(String(e.message)); });
  return {ok: true};
} catch (e) { return {ok: false, why: String(e && e.stack || e)}; } })()`;

async function peval(c, js) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 60000);
  if (r && r.error) throw new Error("eval: " + r.error);
  return r ? r.value : null;
}
async function cdp(c, method, params) {
  return lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + method + "&params=" + encodeURIComponent(JSON.stringify(params || {})), 60000);
}
const mouse = (c, type, x, y) => cdp(c, "Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "left" : "left", clickCount: type === "mouseMoved" ? 0 : 1 });
async function holdDrag(c, x, y, dy, holdMs) { // nhấn GIỮ holdMs rồi kéo dy px (cùng một chuỗi chuột)
  await mouse(c, "mousePressed", x, y); await lib.sleep(holdMs);
  for (let i = 1; i <= 20; i++) { await mouse(c, "mouseMoved", x, y + dy * i / 20); await lib.sleep(20); }
  await mouse(c, "mouseReleased", x, y + dy);
}
async function flick(c, x1, y1, x2, y2) { await lib.getJson("http://127.0.0.1:" + c.player + "/drag?x1=" + x1 + "&y1=" + y1 + "&x2=" + x2 + "&y2=" + y2 + "&steps=24&delay=14", 60000); }

(async () => {
  const { opt } = common.args();
  const tag = String(opt("tag", "a")), nItems = Number(opt("n", 400));
  const itemsA = IDS.ITEMS.split(",").map((id) => "item:" + id + ":3"), equipsA = IDS.EQUIPS.split(",").map((id) => "equip:" + id + ":1");
  const items = itemsA.slice(0, Math.round(nItems * 0.75)).concat(equipsA.slice(0, nItems - Math.round(nItems * 0.75)));
  const { c, acc, shots, result } = await common.prepare({ name: "J317 side " + tag, fixture: { lv: 60, vip: 8, items: items.join(",") } });
  const S = (js) => peval(c, "(function(){ return " + js + "; })()");
  const shot = async (n) => { const f = path.join(shots, tag + "_" + n + ".png"); await lib.shot(c, f); return f; };
  const hk = await peval(c, HOOK); result.check("cài hook", hk && hk.ok, JSON.stringify(hk));
  const closeVip = async () => { const openMod = require("../open"); for (let t = 0; t < 5; t++) { await lib.sleep(2500); if (!(await openMod.overlayCount(c))) { await lib.sleep(1500); if (!(await openMod.overlayCount(c))) break; } await openMod.closeAll(c); } };
  const openBag = async () => {
    let pos = await S("__s.pos()");
    for (let t = 0; t < 3 && !pos.open; t++) { await act.click(c, null, { at: [Math.round(pos.main.x), Math.round(pos.main.y)], wait: 1200 }); await lib.sleep(700); pos = await S("__s.pos()"); }
    await act.click(c, null, { at: [Math.round(pos.bag.x), Math.round(pos.bag.y)], wait: 1800 });
    return !!(await S("!!__s.find(BagMainLayer)"));
  };
  await closeVip();
  result.check("mở túi lần đầu bằng chạm thật", await openBag(), "");
  const info = await S("({n: __s.find(BagMainLayer)._now_all.length, errs: __s.errs.length})");
  result.check("túi ~400 vật phẩm", info.n >= 380, JSON.stringify(info));
  const R = await S("__s.rect()"); const vx = Math.round((R.x1 + R.x2) / 2), vy = Math.round((R.y1 + R.y2) / 2);
  await shot("0_open");
  const tab = async (t) => { await S("(function(){ __s.find(BagMainLayer).onTableSelect({tag: " + t + "}); return 1; })()"); await lib.sleep(900); };
  const closePopup = async () => { await S("(function(){ var L = __s.find(BagMainLayer); if (L && L._layer) { L._layer.removeFromParent(); L._layer = null; } return 1; })()"); };

  // ---- A. giữ rồi kéo (3 lần) — kéo bắt đầu TRÊN ô, sau khi nhấn giữ; cả hướng xuống lẫn lên
  await tab(0);
  const only = String(opt("only", "")), reps = Number(opt("reps", 3)), tapMode = String(opt("tap", "wait"));
  for (let k = 0; k < (only ? 0 : 3); k++) {
    const cells = await S("__s.pick(0, 9999, [])"); const cl = cells[(k * 5 + 2) % cells.length];
    const y0 = await S("__s.innerY()");
    await holdDrag(c, cl.x, cl.y, -200, 700); await lib.sleep(900);
    const y1 = await S("__s.innerY()"); const chk1 = await S("__s.chk()"); const pop1 = await S("__s.popup()");
    result.check("A" + (k + 1) + " giữ 700 ms rồi kéo lên trên ô idx " + cl.idx + " ⇒ túi cuộn, ô đúng", Math.abs(y1 - y0) > 40 && chk1.ok, JSON.stringify({y0, y1, chk1, popup: pop1}));
    if (k === 0) await shot("A1_after_holddrag");
    const cells2 = await S("__s.pick(0, 9999, [])"); const c2 = cells2[(k * 3 + 1) % cells2.length];
    await holdDrag(c, c2.x, c2.y, 200, 500); await lib.sleep(900);
    const y2 = await S("__s.innerY()"); const chk2 = await S("__s.chk()");
    result.check("A" + (k + 1) + "b giữ rồi kéo xuống trên ô idx " + c2.idx + " ⇒ cuộn ngược, ô đúng", Math.abs(y2 - y1) > 40 && chk2.ok, JSON.stringify({y1, y2, chk2}));
    await closePopup();
  }

  // ---- B. bấm ô ⇒ popup đúng vật phẩm (3 lần, ô khác nhau, cả sau khi cuộn)
  for (let k = 0; k < reps; k++) {
    await flick(c, vx, vy + 120, vx, vy - 120);
    if (tapMode === "wait") { // chờ cuộn dừng hẳn: innerY không đổi 300 ms
      let last = await S("__s.innerY()"), since = Date.now(); const t0 = Date.now();
      while (Date.now() - since < 300 && Date.now() - t0 < 8000) { await lib.sleep(50); const y = await S("__s.innerY()"); if (y !== last) { last = y; since = Date.now(); } }
    } else await lib.sleep(30);
    const cells = await S("__s.pick(0, 9999, [])"); const cl = cells[(k * 4 + 3) % cells.length];
    await act.click(c, null, { at: [cl.x, cl.y], wait: 1100 });
    const pop = await S("__s.popup()");
    result.check("B" + (k + 1) + " bấm ô idx " + cl.idx + " ⇒ popup đúng id " + cl.id, pop && pop.id == cl.id, JSON.stringify({cl, pop}));
    if (k === 0) await shot("B1_detail");
    await closePopup();
  }
  if (only === "B") { result.summary(); return; }

  // ---- C. dùng vật phẩm (hộp) ⇒ số đúng ô, không đổi ô khác (3 lần)
  await tab(0);
  for (let k = 0; k < 3; k++) {
    // tìm hộp ITEMTYPE_BOX_ALl và cuộn tới nó
    const found = await S("(function(){ var L = __s.find(BagMainLayer), a = L._now_all, r = []; for (var i = 0; i < a.length; i++) if ((a[i].bag_type == ITEMTYPE_BOX_ALl || a[i].bag_type == ITEMTYPE_TREASURE || a[i].bag_type == ITEMTYPE_BOX_SINGLE) && a[i].amount > 1) r.push(i); return r; })()");
    if (!found || !found.length) { result.check("C" + (k + 1) + " có hộp để dùng", false, "không có hộp"); continue; }
    const idx = found[k % found.length];
    await S("__s.scrollToIdx(" + idx + ")"); await lib.sleep(1200);
    const cells = await S("__s.pick(0, 9999, [], true)"); const cl = cells.find((x) => x.idx === idx) || cells[0];
    if (!cl) { result.check("C" + (k + 1) + " thấy ô hộp", false, JSON.stringify({idx})); continue; }
    const before = await S("(function(){ var L = __s.find(BagMainLayer), o = {}; L._cells.forEach(function(m){ if (m && (m.shown !== undefined ? m.shown : m.btn.isVisible())) o[m.btn.tag] = m.label.isVisible() ? m.label.getString() : '1'; }); return o; })()");
    await act.click(c, null, { at: [cl.x, cl.y], wait: 1000 });
    const popOk = await S("__s.popup()");
    const u = await act.click(c, "Sử dụng", { byLabel: true, wait: 1800 });
    await lib.sleep(1200);
    const after = await S("(function(){ var L = __s.find(BagMainLayer), o = {}; L._cells.forEach(function(m){ if (m && (m.shown !== undefined ? m.shown : m.btn.isVisible())) o[m.btn.tag] = m.label.isVisible() ? m.label.getString() : '1'; }); return o; })()");
    const amtNow = await S("(function(){ var L = __s.find(BagMainLayer); for (var i = 0; i < L._now_all.length; i++) if (L._now_all[i].id == " + cl.id + ") return {i: i, a: L._now_all[i].amount}; return null; })()");
    const chk = await S("__s.chk()");
    // chỉ ô của hộp được dùng đổi số; các ô khác giữ nguyên (nếu hộp hết thì danh sách dịch ⇒ kiểm bằng chk)
    let othersSame = true; for (const key in before) if (Number(key) !== idx && before[key] !== after[key] && amtNow && amtNow.a > 0) othersSame = false;
    result.check("C" + (k + 1) + " dùng hộp id " + cl.id + " (ô " + idx + "): " + cl.amount + " → " + (amtNow ? amtNow.a : "hết") + ", nhãn ô khớp, ô khác giữ nguyên",
      popOk && u.ok && chk.ok && (!amtNow || (amtNow.a === cl.amount - 1 && String(after[amtNow.i] == null ? "" : after[amtNow.i]) === String(amtNow.a > 1 ? amtNow.a : "1"))) && othersSame,
      JSON.stringify({popOk, use: u.ok, amtNow, chk, labelAfter: amtNow && after[amtNow.i], othersSame}));
    if (k === 0) await shot("C1_after_use");
    await closePopup();
  }

  // ---- D. đổi tab 0/1/3/5/0 sau khi cuộn: mọi ô đúng, không trùng (3 vòng)
  for (let k = 0; k < 3; k++) {
    for (const t of [0, 1, 3, 5, 0]) {
      await flick(c, vx, vy + 130, vx, vy - 130); await lib.sleep(700);
      await tab(t); await lib.sleep(500);
      const ck = await S("__s.chk()");
      result.check("D" + (k + 1) + " tab " + t + " sau cuộn: ô đúng vật phẩm/số/ảnh, không trùng", ck.ok, JSON.stringify(ck));
      if (k === 0 && (t === 1 || t === 5)) await shot("D1_tab" + t);
      await flick(c, vx, vy - 130, vx, vy + 130); await lib.sleep(600);
      const ck2 = await S("__s.chk()");
      result.check("D" + (k + 1) + " tab " + t + " cuộn ngược: ô đúng", ck2.ok, JSON.stringify(ck2));
    }
  }

  // ---- E. đóng + mở lại túi (3 lần), F. làng dùng được
  for (let k = 0; k < 3; k++) {
    await S("(function(){ var L = __s.find(BagMainLayer); L.onClose(); return 1; })()"); await lib.sleep(1200);
    const gone = await S("!__s.find(BagMainLayer)");
    result.check("E" + (k + 1) + " đóng túi ⇒ biến mất", gone, "");
    if (k === 0) await shot("F1_village_after_close");
    // F: làng còn bấm được — mở "Thư" (hộp thư) bằng chạm thật rồi đóng
    const bef = await lib.labels(c);
    const mail = await act.click(c, "Thư", { byLabel: true, wait: 1500 });
    const aft = await lib.labels(c);
    result.check("F" + (k + 1) + " làng sau khi đóng túi: bấm 'Thư' mở được màn", mail.ok && JSON.stringify(aft) !== JSON.stringify(bef), JSON.stringify({ok: mail.ok, n0: bef.length, n1: aft.length}));
    await lib.getJson("http://127.0.0.1:" + c.player + "/key?seq=Escape").catch(() => {});
    await S("(function(){ var o = []; (function w(n){ if (!n || !n.getChildren) return; if (n._bgLayer && n.onClose && !(n instanceof BagMainLayer)) o.push(n); n.getChildren().forEach(w); })(cc.director.getRunningScene()); o.forEach(function(x){ try { x.onClose(); } catch(e){} }); return o.length; })()"); await lib.sleep(800);
    const ok = await openBag(); const ck = await S("__s.chk()");
    result.check("E" + (k + 1) + " mở lại túi ⇒ ô đúng", ok && ck.ok, JSON.stringify(ck));
    if (k === 2) await shot("E3_reopen");
  }
  const errs = await S("__s.errs");
  result.check("không có lỗi JS trong cả phiên", !errs.length, JSON.stringify(errs.slice(0, 3)));
  result.summary();
})().catch((e) => { console.error("LỖI kịch bản:", e && e.stack || e); process.exit(1); });
