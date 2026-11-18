// J307 — popup mô tả kỹ năng (showTips): ĐO BẰNG CODE thay vì nhìn.
// Mỗi ca: mở màn Kỹ năng → showTips → đo bounding box MỌI label con trong hệ toạ độ popup
// (gốc dưới-trái = 0,0 … W,H), nền đục fill phải phủ popup, popup phải nằm trong màn hình.
// Chạy (slot 13):
//   bash work/tools/click/env.sh up 13
//   node work/tools/click/scenarios/skill_tips.js --only all|ngan|dai|sieu|cuoi|dau \
//        --shots work/tools/reports/T307/shots   (--only lap = bấm lại nhiều lần, giả lập JSB)
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

// Ca thật 18/11 (Baryon Naruto) = 141 ký tự.
const REAL141 = ("Tăng sát thương cho bản thân và đồng đội, giảm hồi chiêu, hồi máu theo thời gian, " +
  "thêm hiệu ứng thiêu đốt khi đánh trúng kẻ địch trong 3 giây.").slice(0, 141);
const SUPER = new Array(40).join("Mô tả kỹ năng rất dài để kiểm cuộn: tăng sát thương, giảm hồi chiêu, hiệu ứng theo cấp. ");

// Đo popup đang mở: trả mọi số đo cần cho kết luận (không phán bằng mắt).
const MEASURE = (caseName) => `(function(){
  var pick = window.__items && window.__items[window.__pickIdx];
  if (!pick) return JSON.stringify({ case: '${caseName}', err: 'no item' });
  if (window.__lastPopup) { try { window.__lastPopup.removeFromParent(); } catch(e){} window.__lastPopup = null; }
  if (window.__inj && pick.node._skill.config) { pick.node._skill.config.__orig = pick.node._skill.config.__orig || pick.node._skill.config.intro; pick.node._skill.config.intro = window.__inj; }
  try { pick.node.showTips(); } catch (eT) { return JSON.stringify({ case: '${caseName}', err: String(eT && eT.stack || eT).slice(0, 400) }); }
  if (pick.node._skill.config && pick.node._skill.config.__orig) pick.node._skill.config.intro = pick.node._skill.config.__orig;
  var p = pick.node.popup;
  if (!p) return JSON.stringify({ case: '${caseName}', err: 'popup null' });
  window.__lastPopup = p;
  var W = p.width, H = p.height, ap = p.getAnchorPoint(), win = cc.winSize;
  // gốc dưới-trái của popup, trong toạ độ THẾ GIỚI
  var bl = p.convertToWorldSpace(cc.p(0, 0));   // (0,0) node = GÓC DƯỚI-TRÁI của popup
  var loc = function (n) {
    var b = n.getBoundingBoxToWorld ? n.getBoundingBoxToWorld() : n.getBoundingBox();
    return { x: b.x - bl.x, y: b.y - bl.y, w: b.width, h: b.height };
  };
  var labels = [], fill = null, scroll = null, clipOn = false;
  (function w(n) {
    if (n !== p) {
      if (n instanceof cc.LabelTTF || (cc.Label && n instanceof cc.Label)) { var full = String(n.getString ? n.getString() : ''); labels.push(Object.assign({ t: full.slice(0, 18), llen: full.length }, loc(n))); }
      if (n instanceof cc.LayerColor) fill = loc(n);
      if (n instanceof ccui.ScrollView) { scroll = n; clipOn = !!(n.isClippingEnabled ? n.isClippingEnabled() : n._clippingEnabled); }
    }
    var ch = n.getChildren ? n.getChildren() : [];
    for (var i = 0; i < ch.length; i++) w(ch[i]);
  })(p);
  var maxLen = 0;
  for (var q = 0; q < labels.length; q++) if (labels[q].llen > maxLen) maxLen = labels[q].llen;
  var out = { case: '${caseName}', textLen: String(maxLen), realLen: String(pick.len), W: W, H: H,
    px: Math.round(p.x * 10) / 10, py: Math.round(p.y * 10) / 10,
    win: { w: win.width, h: win.height }, labels: labels.length, fill: fill };
  // 1) label trong popup, lề >= 8 (chỉ ca KHÔNG cuộn; ca cuộn đo vùng nhìn + inner)
  if (scroll) {
    var sv = loc(scroll), inner = scroll.getInnerContainerSize();
    out.scroll = { x: sv.x, y: sv.y, w: sv.w, h: sv.h, innerH: inner.height, innerW: inner.width, clip: clipOn };
    out.labelsInsideView = true;
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      if (L.x < sv.x - 0.5 || L.x + L.w > sv.x + sv.w + 0.5) out.labelsInsideView = false;
    }
  } else {
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, bad = [];
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      minX = Math.min(minX, L.x); minY = Math.min(minY, L.y);
      maxX = Math.max(maxX, L.x + L.w); maxY = Math.max(maxY, L.y + L.h);
      if (L.x < 8 || L.y < 8 || L.x + L.w > W - 8 || L.y + L.h > H - 8) bad.push(L);
    }
    out.text = { x: minX, y: minY, right: maxX, top: maxY, out: bad.length };
  }
  out.popupInWin = (p.x - W / 2 >= 0 && p.x + W / 2 <= win.width && p.y - H / 2 >= 0 && p.y + H / 2 <= win.height);
  out.fillCovers = !!fill && fill.w >= W - 12 && fill.h >= H - 12 && Math.abs(fill.x + fill.w / 2 - W / 2) <= 1 && Math.abs(fill.y + fill.h / 2 - H / 2) <= 1;
  return JSON.stringify(out);
})()`;

// Gom nguyên liệu: mọi SkillItem của mọi hero trên màn (kèm độ dài chữ + toạ độ y thế giới).
const SCAN = `(function(){
  var out = [], svs = [];
  (function w(n){
    if (n instanceof SkillView) svs.push(n);
    var ch = n.getChildren ? n.getChildren() : [];
    for (var i = 0; i < ch.length; i++) w(ch[i]);
  })(cc.director.getRunningScene());
  for (var s = 0; s < svs.length; s++) {
    (function w2(n){
      if (n._skill && n._skill.config) {
        var s1 = String(n._skill.config.intro || ''), s2 = String(n._skill.getSkillIntro ? n._skill.getSkillIntro() : '');
        var wp = ccui.Widget.prototype.getWorldPosition.call(n);
        out.push({ node: n, len: s1.length + s2.length, y: wp.y, x: wp.x, id: n._skill.config.id });
      }
      var ch = n.getChildren ? n.getChildren() : [];
      for (var i = 0; i < ch.length; i++) w2(ch[i]);
    })(svs[s]);
  }
  window.__items = out;
  return JSON.stringify({ items: out.length, lens: out.map(function (o) { return o.len; }), ys: out.map(function (o) { return Math.round(o.y); }) });
})()`;

const CLEAN = `(function(){
  (function w(n){ var ch=(n.getChildren?n.getChildren():[]).slice();
    for (var i=0;i<ch.length;i++){ w(ch[i]); if (ch[i]._skillTips) { try{ch[i].removeFromParent();}catch(e){} } } })(cc.director.getRunningScene());
  window.__lastPopup = null; return 1;
})()`;

(async () => {
  const only = common.args().opt("only", "all");
  const { c, shots, result } = await common.prepare({ name: "skill_tips", fixture: { lv: 70, heroes: [10020, 10070] } });
  const open = await ev(c, `(function(){
    try {
      var hs = gamePlayer.getHeros || [], n = 0;
      for (var i = 0; i < hs.length; i++) {
        var v = new SkillView(hs[i]);
        cc.director.getRunningScene().addChild(v, 20000 + i);
        n++;
      }
      return n > 0 ? 'ok' : 'nohero';
    } catch (e) { return 'ERR ' + (e && e.stack || e); }
  })()`);
  result.check("mở màn Kỹ năng", open === "ok", String(open).slice(0, 200));
  await lib.sleep(1500);

  const scan = JSON.parse(await ev(c, SCAN));
  result.check("thấy kỹ năng trên màn", scan.items > 0, JSON.stringify(scan).slice(0, 200));

  // chọn item theo ca (chạy trong trang, trả chỉ số)
  const choose = async (mode) => {
    const js = `(function(){
      var a = window.__items || [], best = 0, by = window.__items ? window.__items.map(function(o,i){return i;}) : [];
      if (!a.length) return -1;
      if ('${mode}' === 'ngan') { for (var i=1;i<a.length;i++) if (a[i].len < a[best].len) best = i; }
      else if ('${mode}' === 'dai') { var d=1e9; for (var i=0;i<a.length;i++){ var dd=Math.abs(a[i].len-141); if(dd<d){d=dd;best=i;} } }
      else if ('${mode}' === 'cuoi') { for (var i=1;i<a.length;i++) if (a[i].y < a[best].y) best = i; }
      else if ('${mode}' === 'dau') { for (var i=1;i<a.length;i++) if (a[i].y > a[best].y) best = i; }
      else if ('${mode}' === 'sieu') { for (var i=1;i<a.length;i++) if (a[i].len > a[best].len) best = i; }
      window.__pickIdx = best;
      return best;
    })()`;
    return await ev(c, js);
  };

  // 18/11 (người dùng, máy thật): bấm xem → thả ẩn → bấm lại KHÔNG hiện nữa. Gốc: onTouchEnded gỡ popup nhưng giữ tham
  // chiếu; JSB giải phóng node đã gỡ ⇒ lần sau showTips gọi removeFromParent() trên node chết ⇒ "Invalid Native Object".
  // Chrome không giải phóng nên KHÔNG lộ ⇒ ca "lap" GIẢ LẬP JSB: popup kỹ năng đã gỡ khỏi cây mà còn bị gọi
  // removeFromParent/getParent ⇒ ném lỗi như máy thật. Chạm THẬT qua cc.eventManager (BEGAN rồi ENDED), lặp 3 lần.
  const LAP = `(function(){
    var pick = window.__items && window.__items[window.__pickIdx];
    if (!pick) return JSON.stringify({ err: 'no item' });
    var node = pick.node;
    [cc.Node, cc.Scale9Sprite, ccui && ccui.Scale9Sprite].forEach(function (K) {
      if (!K || !K.prototype || K.prototype.__jsbEmu) return;
      var oR = K.prototype.removeFromParent, oP = K.prototype.getParent;
      K.prototype.removeFromParent = function () { if (this.__dead) throw new Error('Invalid Native Object (giả lập JSB)'); var r = oR.apply(this, arguments); if (this._skillTips) this.__dead = true; return r; };
      K.prototype.getParent = function () { if (this.__dead) throw new Error('Invalid Native Object (giả lập JSB)'); return oP.apply(this, arguments); };
      K.prototype.__jsbEmu = 1;
    });
    // Kịch bản mở NHIỀU SkillView chồng nhau (mỗi ninja 1 màn) ⇒ màn trên nuốt chạm. Chỉ giữ màn chứa ô được chọn.
    var view = node; while (view && !(view instanceof SkillView)) view = view.getParent();
    var sc = cc.director.getRunningScene(), kids = sc.getChildren().slice();
    for (var q = 0; q < kids.length; q++) if (kids[q] instanceof SkillView && kids[q] !== view) kids[q].removeFromParent();
    var w = node.convertToWorldSpace(cc.p(0, 0)), out = [];
    var t = null;   // BEGAN và ENDED phải CÙNG một đối tượng touch (eventManager giao ENDED cho listener đã nhận touch đó)
    var send = function (code) { if (code === cc.EventTouch.EventCode.BEGAN) { t = new cc.Touch(w.x, w.y, 1); t._prevPoint = cc.p(w.x, w.y); t._startPoint = cc.p(w.x, w.y); t._startPointCaptured = true; } var e = new cc.EventTouch([t]); e._eventCode = code; cc.eventManager.dispatchEvent(e); };
    for (var k = 0; k < 3; k++) {
      var err = null;
      try { send(cc.EventTouch.EventCode.BEGAN); } catch (eB) { err = String(eB && eB.message || eB); }
      var shown = false; try { shown = !!(node.popup && node.popup.getParent()); } catch (eS) { err = err || String(eS.message); }
      try { send(cc.EventTouch.EventCode.ENDED); } catch (eE) { err = err || String(eE && eE.message || eE); }
      var hidden = true; try { hidden = !(node.popup && node.popup.getParent()); } catch (eH) { hidden = true; }
      out.push({ lan: k + 1, hien: shown, an_sau_tha: hidden, loi: err });
    }
    return JSON.stringify({ out: out });
  })()`;
  if (only === "all" || only === "lap") {
    await ev(c, CLEAN);
    await choose("dai");
    await ev(c, `(function(){ window.__inj = null; return 1; })()`);
    const r = JSON.parse(await ev(c, LAP));
    console.log("LAP " + JSON.stringify(r));
    const ok = r.out && r.out.length === 3 && r.out.every((x) => x.hien && x.an_sau_tha && !x.loi);
    result.check("[LAP] bấm → thả → bấm lại 3 lần: lần nào cũng HIỆN, thả là ẨN, không lỗi (giả lập JSB)", ok, JSON.stringify(r).slice(0, 300));
    await ev(c, CLEAN);
    if (only === "lap") { const pr = await common.problems(c); result.check("không có exception/listener error của client", pr.length === 0, pr.join(" | ").slice(0, 300)); result.summary(); process.exit(0); }
  }

  const cases = ["ngan", "dai", "sieu", "cuoi", "dau"];
  const list = only === "all" ? cases : cases.filter((x) => x === only);
  if (!list.length) throw new Error("--only không hợp lệ: " + only);

  for (const name of list) {
    await ev(c, CLEAN);
    await lib.sleep(250);
    const idx = await choose(name);
    // ca "sieu" / "cuoi" / "dau": chữ rất dài để ép cuộn / ép popup cao sát mép
    const inj = name === "sieu" ? SUPER : (name === "cuoi" || name === "dau" ? REAL141 : "");
    await ev(c, `(function(){ window.__inj = ${JSON.stringify(inj)} || null; return 1; })()`);
    const m = JSON.parse(await ev(c, MEASURE(name)));
    const tag = name.toUpperCase();
    if (m.err) { result.check(`[${tag}] showTips không ném exception`, false, String(m.err)); continue; }

    const inside = !!m.scroll
      ? (m.scroll.x >= 8 && m.scroll.y >= 8 && m.scroll.x + m.scroll.w <= m.W - 8 && m.scroll.y + m.scroll.h <= m.H - 8 && m.labelsInsideView === true && m.scroll.clip === true)
      : (m.text && m.text.out === 0 && m.text.x >= 8 && m.text.y >= 8 && m.text.right <= m.W - 8 && m.text.top <= m.H - 8);
    result.check(`[${tag}] label nằm trong popup, lề >= 8px`, inside, JSON.stringify(m.scroll ? m.scroll : m.text) + " W=" + m.W + " H=" + m.H);
    result.check(`[${tag}] nền đục fill phủ đúng popup`, m.fillCovers === true, JSON.stringify(m.fill) + " W=" + m.W + " H=" + m.H);
    result.check(`[${tag}] popup nằm trong màn hình`, m.popupInWin === true, `popup ${m.W}x${m.H} @(${m.px},${m.py}) win ${m.win.w}x${m.win.h}`);
    if (name === "sieu") result.check(`[${tag}] chữ siêu dài ⇒ có ScrollView cuộn được`, !!m.scroll && m.scroll.innerH > m.scroll.h, JSON.stringify(m.scroll));
    if (name === "dai") result.check(`[${tag}] ca thật ~141 ký tự`, Math.abs(Number(m.realLen || m.textLen) - 141) <= 25, "intro+kỹ năng=" + (m.realLen || m.textLen));
    console.log("MEASURE " + tag + " " + JSON.stringify(m));
    await lib.shot(c, path.join(shots, "skill_tips_" + name + ".jpg"));
    await ev(c, CLEAN);
    await lib.sleep(200);
  }

  const probs = await common.problems(c);
  result.check("không có exception/listener error của client", probs.length === 0, probs.join(" | ").slice(0, 300));
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + (e && e.stack || e)); process.exit(1); });
