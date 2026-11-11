// Dùng chung cho T3q8 (nút chết) và T3q9 (chữ/phông/màu): điều khiển MỘT Chrome qua player.js
// (HTTP: /ui, /click, /eval, /log, /shot), liệt kê MỌI node bấm được của màn đang hiện, và đi/đóng màn.
//
// Nguyên tắc: hành động của công cụ là CLICK THẬT (/click). /eval chỉ dùng để ĐỌC (liệt kê node, đo
// toạ độ, chụp chữ ký màn hình) và để cài bộ đếm ghi lại (bọc sendPackage/prompts — chỉ ghi, không đổi
// hành vi), đúng như sweep_touch.js đã làm.
const fs = require("fs");
const path = require("path");
const L = require("./listener_errors");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client(port, shotsDir) {
  const BASE = `http://127.0.0.1:${port}`;
  const get = async (p) => {
    const r = await fetch(BASE + p);
    const t = await r.text();
    try { return JSON.parse(t); } catch (e) { return { error: t }; }
  };
  const ev = async (js) => {
    const r = await get("/eval?js=" + encodeURIComponent(js));
    return r ? r.value : null;
  };
  const ui = async (q) => ((await get("/ui" + (q ? "?q=" + encodeURIComponent(q) : ""))).nodes || []);
  const click = async (x, y) => { await get(`/click?x=${Math.round(x)}&y=${Math.round(y)}`); };
  const key = async (seq) => { await get("/key?seq=" + encodeURIComponent(seq)); };
  const shot = async (name) => {
    if (!shotsDir) return null;
    fs.mkdirSync(shotsDir, { recursive: true });
    const p = path.join(shotsDir, name + ".png");
    await get("/shot?path=" + encodeURIComponent(p));
    return p;
  };
  return { get, ev, ui, click, key, shot };
}

// Cài bộ đếm lệnh WS + toast + bộ đếm lỗi listener. Chỉ GHI lại rồi gọi hàm gốc.
const HOOK = `(function(){
  window.__q = window.__q || { cmds: [], toasts: [] };
  var n = window.Netty && Netty.shared && Netty.shared();
  if (n && n.sendPackage && !n.__qHooked) {
    var o = n.sendPackage;
    n.sendPackage = function (c) { try { window.__q.cmds.push(String(c)); } catch (e) {} return o.apply(this, arguments); };
    n.__qHooked = 1;
  }
  if (window.NumUnit && NumUnit.prompts && !NumUnit.__qHooked) {
    var p = NumUnit.prompts;
    NumUnit.prompts = function (m) { try { window.__q.toasts.push(String(m)); } catch (e) {} return p.apply(this, arguments); };
    NumUnit.__qHooked = 1;
  }
  return { netty: !!(n && n.__qHooked), toasts: !!NumUnit.__qHooked };
})()`;

const TAKE = `(function(){ var q = window.__q || { cmds: [], toasts: [] }; return { cmds: q.cmds.splice(0), toasts: q.toasts.splice(0) }; })()`;

// Chữ ký màn hình: id scene + danh sách con cấp 1 (vị trí/kích thước) + băm chữ các label đang hiện.
// Đóng popup thì chữ ký trở lại như cũ (đủ để biết "bấm xong có gì đổi không"), khác với đếm node
// (animation làm đếm node nhảy loạn).
const SIG = `(function(){
  var sc = cc.director.getRunningScene(); if (!sc) return "none";
  sc.__qid = sc.__qid || Math.random();
  var kids = sc.getChildren(), parts = [];
  for (var i = 0; i < kids.length; i++) { var k = kids[i];
    if (k.isVisible && !k.isVisible()) continue;
    parts.push(Math.round(k.x) + "," + Math.round(k.y) + "," + Math.round(k.width) + "," + Math.round(k.height)); }
  var texts = [], n = 0;
  (function w(x){ if (!x || n > 3000) return; n++;
    for (var c = x; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return;
    if (typeof x.getString === 'function') { try { var s = x.getString(); if (s) texts.push(String(s)); } catch (e) {} }
    var ch = x.getChildren ? x.getChildren() : []; for (var i = 0; i < ch.length; i++) w(ch[i]); })(sc);
  var h = 0, all = texts.sort().join("\\u0001");
  for (var i = 0; i < all.length; i++) { h = ((h << 5) - h + all.charCodeAt(i)) | 0; }
  return sc.__qid + "|" + parts.join(";") + "|" + texts.length + "|" + h;
})()`;

// Liệt kê node BẤM ĐƯỢC (ccui.Button / cc.MenuItem* / node có touch listener) đang hiện, kèm toạ độ
// CSS, nhãn chữ gần nhất và node THẬT SỰ nằm trên cùng tại điểm bấm (để phát hiện bị node trong suốt che).
const LIST = `(function(){
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height }; }
  function chain(n){ for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return false; return true; }
  function touchable(n){
    if (typeof n.activate === 'function') return 'menuitem';            // cc.MenuItemImage/Sprite/Label/Font
    if (n.addTouchEventListener && n.getTouchEventCallback) return 'ccui'; // ccui.Button/Widget
    if (n._touchListener) return 'listener';                            // eventManager.addListener(..., node)
    return '';
  }
  // nhãn của nút = label CON gần tâm nút nhất (không lấy nhãn của cả màn hình)
  function labelOf(node, cx, cy){
    var best = null, bestD = 1e9;
    (function w(n){
      if (!n || typeof n.getChildren !== 'function') return;
      if (typeof n.getString === 'function') { try { var t = String(n.getString() || '');
        if (t) { var s2 = n.getContentSize(), c2 = toS(n.convertToWorldSpace(cc.p(s2.width / 2, s2.height / 2)));
          var d = Math.abs(c2.x - cx) + Math.abs(c2.y - cy);
          if (d < bestD) { bestD = d; best = t.slice(0, 40); } } } catch (e) {} }
      var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(node);
    return best || '';
  }
  var out = [], all = [], screenArea = 1136 * 661;
  (function walk(n){
    if (!n || typeof n.getChildren !== 'function') return;
    if (chain(n)) {
      var t = touchable(n);
      if (t) {
        var s = n.getContentSize(), c = toS(n.convertToWorldSpace(cc.p(s.width / 2, s.height / 2)));
        var wp = n.convertToWorldSpace(cc.p(0, 0)), e = toS(n.convertToWorldSpace(cc.p(s.width, s.height)));
        var bw = Math.abs(e.x - wp.x), bh = Math.abs(e.y - wp.y);
        var box = [Math.min(wp.x, e.x), Math.min(wp.y, e.y), Math.max(wp.x, e.x), Math.max(wp.y, e.y)];
        all.push({ uid: (n.__quid = n.__quid || Math.random()), kind: t, box: box });
        // Bỏ qua vùng chạm phủ gần kín màn (lớp "bấm ra ngoài để đóng", ScrollView): bấm tâm nó không
        // phải hành động của người chơi và toạ độ tâm trùng nhiều nút khác. Đếm riêng.
        var coversScreen = bw * bh > 0.45 * screenArea;
        if (!coversScreen && bw > 2 && bh > 2 && c.x >= 0 && c.y >= 0 && c.x <= 1136 && c.y <= 661 && bw <= 1200 && bh <= 700) {
          out.push({ uid: n.__quid, kind: t, label: labelOf(n, c.x, c.y), x: Math.round(c.x), y: Math.round(c.y),
            w: Math.round(s.width * sx), h: Math.round(s.height * sy),
            enabled: (typeof n.isEnabled === 'function') ? !!n.isEnabled() : true, box: box.map(Math.round) });
        }
      }
    }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) walk(ch[i]);
  })(cc.director.getRunningScene());
  // node trên cùng tại điểm bấm = phần tử CUỐI (thứ tự vẽ) chứa điểm đó
  out.forEach(function(b){ var top = null;
    for (var i = 0; i < all.length; i++) { var a = all[i];
      if (b.x >= a.box[0] && b.x <= a.box[2] && b.y >= a.box[1] && b.y <= a.box[3]) top = a; }
    b.top = top ? { kind: top.kind, same: top.uid === b.uid } : null; });
  return out;
})()`;

// Node đang hiện (mọi loại) trong vùng 1 điểm — dùng để chỉ ra "ai che nút" khi nút chết.
const UNDER = (px, py) => `(function(){
  var px = ${Math.round(px)}, py = ${Math.round(py)};
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height }; }
  var hits = [];
  (function w(n){ if (!n || typeof n.getChildren !== 'function') return;
    var vis = true; for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) vis = false;
    if (vis) { var s = n.getContentSize ? n.getContentSize() : { width: 0, height: 0 };
      var a = toS(n.convertToWorldSpace(cc.p(0, 0))), b = toS(n.convertToWorldSpace(cc.p(s.width, s.height)));
      var x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      if (px >= x1 && px <= x2 && py >= y1 && py <= y2) {
        var op = (typeof n.getOpacity === 'function') ? n.getOpacity() : 255;
        hits.push({ cls: (n.constructor && n.constructor.name) || '', name: (n.getName && n.getName()) || '',
          op: op, touch: !!(n.activate || (n.addTouchEventListener && n.getTouchEventCallback) || n._touchListener),
          box: [Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2)] }); } }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(cc.director.getRunningScene());
  return hits.slice(-8);
})()`;

// Màn hiện tại: tên lớp scene (bản build nén chỉ còn "Class") nên nhận diện bằng DẤU HIỆU:
// MainScene có `_lanternSys` (chữ chạy trong làng) + vài nhãn đặc trưng đang hiện.
const WHERE = `(function(){ var s = cc.director.getRunningScene(); if (!s) return 'none';
  var marks = [];
  if (s._lanternSys) marks.push('MainScene');
  else { (function w2(n){ if (!n || typeof n.getChildren !== 'function') return; if (n._lanternSys) marks.push('MainScene');
    var c2 = n.getChildren(); for (var i = 0; i < c2.length; i++) w2(c2[i]); })(s); }
  if (typeof FightScene !== 'undefined' && s instanceof FightScene) marks.push('FightScene');
  var txt = [];
  (function w(n){ if (!n || typeof n.getChildren !== 'function') return;
    var vis = true; for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) vis = false;
    if (vis && typeof n.getString === 'function') { try { var t = String(n.getString() || ''); if (t) txt.push(t); } catch (e) {} }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(s);
  marks.push('kids' + s.getChildren().length);
  return marks.join('+') + ' :: ' + txt.slice(0, 6).join(' / '); })()`;

// MaskLayer của hướng dẫn (nó NUỐT mọi cú bấm): nếu màn đang có mask thì mọi nút sẽ "chết" giả.
// Trả {mask:true, text, x, y} để công cụ bỏ qua màn (hoặc bấm đúng chỗ mask chỉ) thay vì báo DEAD oan.
const MASK_JS = `(function(){
  if (typeof MaskLayer === 'undefined') return { mask: false };
  var hit = null;
  (function w(n){ if (!n || hit || typeof n.getChildren !== 'function') return;
    if (n instanceof MaskLayer && (!n.isVisible || n.isVisible())) {
      var t = n._text || n.text || '';
      hit = { mask: true, text: String(t).slice(0, 60) };
      return; }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(cc.director.getRunningScene());
  return hit || { mask: false };
})()`;

const CLOSE_WORDS = ["Đóng", "Quay lại", "Trở về", "Trở lại", "Thoát", "Hủy", "Huỷ", "Xong", "Đóng lại", "Back", "OK"];

function makeNav(port, shotsDir) {
  const C = client(port, shotsDir);
  const nav = {
    ...C,
    sleep,
    async hook() {
      await C.ev(L.hookExpr());
      return await C.ev(HOOK);
    },
    async take() {
      const d = (await C.ev(TAKE)) || { cmds: [], toasts: [] };
      const le = (await C.ev(L.READ_JS)) || { count: 0, items: [] };
      return { cmds: d.cmds || [], toasts: d.toasts || [], listener: le };
    },
    async sig() { return await C.ev(SIG); },
    async where() { return await C.ev(WHERE); },
    async buttons() { return (await C.ev(LIST)) || []; },
    async mask() { return (await C.ev(MASK_JS)) || { mask: false }; },
    async under(x, y) { return (await C.ev(UNDER(x, y))) || []; },
    // Bấm 1 nút thật và phân loại phản ứng. Trả {reaction, cmds, toasts, uiChanged, listener...}
    async press(b, opts) {
      const wait = (opts && opts.wait) || 1200;
      const before = { sig: await C.ev(SIG), lc: (await C.ev(L.READ_JS)) || { count: 0 } };
      await C.ev(TAKE);
      await C.click(b.x, b.y);
      await sleep(wait);
      const after = { sig: await C.ev(SIG) };
      const d = await nav.take();
      const uiChanged = before.sig !== after.sig;
      const dL = (d.listener.count || 0) - (before.lc.count || 0);
      const res = { cmds: d.cmds, toasts: d.toasts, uiChanged, listenerDelta: dL, listenerItems: d.listener.items || [],
        sigBefore: before.sig, sigAfter: after.sig };
      if (dL > 0) res.reaction = "listener-error";
      else if (d.cmds.length) res.reaction = "cmd";
      else if (d.toasts.length) res.reaction = "toast";
      else if (uiChanged) res.reaction = "ui";
      else res.reaction = "dead";
      return res;
    },
    // Đóng mọi thứ đang mở cho tới khi chữ ký màn hình trở lại `target`. Trả true nếu về được.
    // Thứ tự: nút có chữ đóng/quay lại -> phím Escape -> nút X góc phải trên / mũi tên góc trái trên
    // (nhiều màn của game chỉ có nút ảnh, không có chữ nên /ui không đọc được).
    async backTo(target, opts) {
      const max = (opts && opts.max) || 5;
      const spots = [[1023, 37], [1088, 37], [48, 40], [1064, 36]];
      let spot = 0;
      for (let i = 0; i < max; i++) {
        if ((await C.ev(SIG)) === target) return true;
        const btns = (await C.ev(LIST)) || [];
        const close = btns.find((b) => b.enabled && CLOSE_WORDS.some((w) => b.label === w)) ||
          btns.find((b) => b.enabled && CLOSE_WORDS.some((w) => (b.label || "").indexOf(w) === 0));
        if (close) { await C.click(close.x, close.y); await sleep(900); continue; }
        if (spot < spots.length) { await C.click(spots[spot][0], spots[spot][1]); spot++; await sleep(900); continue; }
        await C.key("Escape"); await sleep(700);
      }
      return (await C.ev(SIG)) === target;
    },
    // Về màn làng: bấm nút đóng/quay lại vài lần.
    async backHome(opts) {
      const max = (opts && opts.max) || 5;
      for (let i = 0; i < max; i++) {
        if (await nav.atHome()) return true;
        const btns = await C.ev(LIST) || [];
        const close = btns.find((b) => b.enabled && CLOSE_WORDS.some((w) => b.label === w)) ||
          btns.find((b) => b.enabled && CLOSE_WORDS.some((w) => (b.label || "").indexOf(w) >= 0 && (b.label || "").length <= 12));
        if (close) { await C.click(close.x, close.y); await sleep(900); } else { await C.key("Escape"); await sleep(700); }
      }
      return await nav.atHome();
    },
    // "Đang ở màn làng" = MainScene còn sống (có chữ chạy) và không có màn nào phủ lên:
    // nhận diện bằng nhãn toà nhà "Cốt Truyện" (nút mở bản đồ) đang hiện.
    async atHome() {
      const w = String(await C.ev(WHERE));
      if (!/MainScene/.test(w)) return false;
      const nodes = await C.ui("Cốt Truyện");
      return nodes.some((n) => n.type === "label" && n.text === "Cốt Truyện");
    },
  };
  return nav;
}

// Mở một màn của làng theo NHÃN toà nhà: nhãn nằm dưới toà nhà (không phải nút), nên bấm vào
// chính toà nhà = điểm cách nhãn ~38 px về phía trên (kinh nghiệm của sweep_touch.js findStory).
async function openFromHome(nav, name) {
  const back = await nav.backHome();
  if (!back) return { ok: false, why: "không về được màn làng" };
  const labels = await nav.ui(name);
  const hit = labels.find((n) => n.type === "label" && (n.text || "").trim() === name) ||
    labels.find((n) => n.type === "label" && (n.text || "").indexOf(name) >= 0);
  if (!hit) return { ok: false, why: "không có nhãn trên màn làng" };
  const before = await nav.sig();
  const kBefore = await nav.ev(KIDS_JS);
  await nav.click(hit.x, hit.y - 38);
  await sleep(2500);
  const kAfter = await nav.ev(KIDS_JS);
  const changed = (await nav.sig()) !== before || kAfter !== kBefore;
  return { ok: changed, why: changed ? "mở được" : "bấm không đổi màn", at: { x: hit.x, y: hit.y - 38 } };
}

// Đăng nhập bằng CLICK THẬT (không gọi JS của game để hành động) và đưa về màn làng.
// Dùng chung cho browser_login.js và bản rút gọn t3q8_browser_check.js (regress).
async function loginToHome(nav, opts) {
  const acc = opts.acc, pass = opts.pass || "123456", server = String(opts.server || "1");
  if (opts.reload) { await nav.get("/reload"); await sleep(3000); }
  let ready = false;
  for (let i = 0; i < 90; i++) {
    const ui = await nav.ui().catch(() => []);
    if (ui.some((n) => n.type === "editbox")) { ready = true; break; }
    if (await nav.atHome()) return { ok: true, why: "đã ở màn làng" };
    await sleep(2000);
  }
  if (!ready) return { ok: false, why: "client không tải xong (không thấy ô đăng nhập)" };
  await nav.hook();
  const boxes = (await nav.ui()).filter((n) => n.type === "editbox");
  if (boxes.length >= 2 && acc) {
    await nav.click(boxes[0].x, boxes[0].y);
    await nav.key("ctrl+a,Backspace");
    await nav.get("/type?text=" + encodeURIComponent(acc));
    await nav.click(boxes[1].x, boxes[1].y);
    await nav.key("ctrl+a,Backspace");
    await nav.get("/type?text=" + encodeURIComponent(pass));
    await sleep(400);
    // UI đăng nhập mới (11/11): nút nhãn "Đăng nhập" (cam, thấp nhất); UI cũ: "Lập tức đăng nhập".
    const btn = (await nav.ui("Lập tức đăng nhập"))[0] ||
      (await nav.ui("Đăng nhập")).filter((n) => n.type === "label" && (n.text || "").trim() === "Đăng nhập").sort((a, b) => b.y - a.y)[0];
    if (!btn) return { ok: false, why: "không thấy nút Đăng nhập" };
    await nav.click(btn.x, btn.y);
    await sleep(6000);
  }
  for (let i = 0; i < 12; i++) {
    const all = await nav.ui();
    const go = all.find((n) => n.type === "label" && n.text === "Vào game");
    const inList = all.some((n) => n.type === "label" && /^Server \d+-\d+$/.test(n.text));
    if (inList) {
      const pick = all.find((n) => n.type === "label" && new RegExp("^S" + server + " ").test(n.text));
      if (pick) await nav.click(pick.x, pick.y);
      await sleep(1200);
      continue;
    }
    if (go) { await nav.click(go.x, go.y); await sleep(9000); break; }
    const row = all.find((n) => n.type === "label" && n.text === "Đổi server");
    if (row) { await nav.click(row.x, row.y); await sleep(1500); continue; }
    await sleep(1500);
  }
  for (let i = 0; i < 40; i++) {
    if (await nav.atHome()) break;
    // Tài khoản mới vào làng là vào luôn trận hướng dẫn: bật Auto rồi bấm nút thoát màn kết quả
    // (toạ độ nút ảnh, /ui không có chữ) — giống tutorial_click.js.
    const fn = await nav.ui();
    // Trận đang chạy: có đồng hồ đếm "mm:ss" (hoặc màn kết quả có nhãn "Dữ liệu"). Toạ độ nút
    // Auto/thoát là nút ẢNH, /ui không có chữ (xem tutorial_click.js).
    const inFight = fn.some((n) => n.type === "label" && /^\d\d:\d\d$/.test(n.text || "")) ||
      fn.some((n) => n.text === "Dữ liệu");
    if (inFight) {
      if (fn.some((n) => n.text === "Dữ liệu")) await nav.click(981, 506);
      else await nav.click(1038, 566);
      await sleep(5000);
      continue;
    }
    const skip = (await nav.ui("Bỏ qua"))[0] || (await nav.ui("OK"))[0] || (await nav.ui("Nhận"))[0];
    if (skip) await nav.click(skip.x, skip.y);
    else await nav.click(877, 533);
    await sleep(2500);
  }
  for (const _ of [0, 1, 2]) { const ok = (await nav.ui("OK"))[0]; if (!ok) break; await nav.click(ok.x, ok.y); await sleep(1200); }
  const home = await nav.atHome();
  return { ok: home, why: home ? "về màn làng" : String(await nav.where()) };
}

// Danh sách màn cần quét: [tên, nhãn nút để mở từ làng, có phải màn chính không]
// Tên lấy từ nhãn TIẾNG VIỆT trên màn làng (toạ độ luôn đọc qua /ui, không viết cứng).
const HOME_SCREENS = [
  "Cốt Truyện", "Thư", "Shop Bí Kíp", "Đấu Trường", "Học Viện Ninja", "Bang Hội",
  "Tranh Bá", "Tiệm Boruto", "Đấu Trường LSV", "Hộp", "Điểm danh", "Hoạt động",
  "Quà tặng tân thủ", "RAID BOSS", "MEDAL", "BATTLE PASS",
];

const KIDS_JS = `(function(){ var s = cc.director.getRunningScene(); if (!s) return -1;
  var n = 0, ch = s.getChildren(); for (var i = 0; i < ch.length; i++) if (ch[i].isVisible && ch[i].isVisible()) n++;
  return n; })()`;

module.exports = { makeNav, client, wait: sleep, HOME_SCREENS, CLOSE_WORDS, HOOK, LIST, SIG, UNDER, WHERE, openFromHome, KIDS_JS, loginToHome, MASK_JS };
