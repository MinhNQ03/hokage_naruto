// Audit chữ/phông/màu (T3q9) dùng chung cho t3q9_text_scan.js (quét nhiều màn) và t3q89_ui_check.js
// (bản rút gọn cho regress). Chỉ ĐỌC scene của cocos: không bấm, không gọi hàm đổi state.
// Quét MỘT màn: trả về các vi phạm. Chỉ đọc (không bấm, không gọi hàm đổi state).
const AUDIT = `(function(){
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  var W = 1136, H = 661;
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height }; }
  function vis(n){ for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return false; return true; }
  function clipped(n){ for (var c = n; c; c = c.getParent()) { if (typeof c.isClippingEnabled === 'function' && c.isClippingEnabled()) return true; } return false; }
  function inScroll(n){ for (var c = n; c; c = c.getParent()) { if (window.ccui && ccui.ScrollView && c instanceof ccui.ScrollView) return true; } return false; }
  function bbox(n){
    var s = (typeof n.getContentSize === 'function') ? n.getContentSize() : { width: 0, height: 0 };
    var a = toS(n.convertToWorldSpace(cc.p(0, 0))), b = toS(n.convertToWorldSpace(cc.p(s.width, s.height)));
    return { x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y), x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y),
      w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }
  function labelText(n){
    try {
      if (n instanceof cc.LabelBMFont) return { t: String(n.getString() || ''), bm: true, font: n._fntFile || '' };
      if (typeof n.getString === 'function') return { t: String(n.getString() || ''), bm: false, font: (typeof n.getFontName === 'function' ? String(n.getFontName() || '') : '') };
    } catch (e) {}
    return { t: '', bm: false, font: '' };
  }
  var labels = [];
  (function w(n){
    if (!n || typeof n.getChildren !== 'function') return;
    if (vis(n)) {
      var info = labelText(n);
      if (info.t !== undefined && (info.t !== '' || info.bm)) {
        var op = (typeof n.getOpacity === 'function') ? n.getOpacity() : 255;
        if (op > 40 && info.t) {
          var bb = bbox(n);
          var par = n.getParent();
          labels.push({ t: info.t, bm: info.bm, font: info.font, op: op, bb: bb,
            parent: par ? ((par.constructor && par.constructor.name) || '') : '',
            parentW: par && par.getContentSize ? Math.round(par.getContentSize().width * sx) : 0,
            parentH: par && par.getContentSize ? Math.round(par.getContentSize().height * sy) : 0,
            clipped: clipped(n), inScroll: inScroll(n), cls: (n.constructor && n.constructor.name) || '' });
        }
      }
    }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]);
  })(cc.director.getRunningScene());

  var out = { bad: [], font: [], overflow: [], outside: [], overlap: [], labels: labels.length };
  var BAD = /(undefined|NaN|\\[object|Infinity|\\bnull\\b)/;
  var VN = /[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/;
  labels.forEach(function(l){
    if (BAD.test(l.t)) out.bad.push({ text: l.t.slice(0, 60), parent: l.parent, cls: l.cls });
    if (l.bm && /[^0-9+\\-.,:;\\/xX% ]/.test(l.t)) out.font.push({ text: l.t.slice(0, 60), font: l.font, parent: l.parent });
    if (!l.clipped && l.parentW > 8 && l.parentH > 8) {
      if (l.bb.w > l.parentW + 6 || l.bb.h > l.parentH + 6)
        out.overflow.push({ text: l.t.slice(0, 40), w: Math.round(l.bb.w), h: Math.round(l.bb.h),
          parentW: l.parentW, parentH: l.parentH, parent: l.parent, cls: l.cls });
    }
    // Nhãn nằm ngoài màn (nội dung cuộn, màn đang đóng) không phải lỗi hiển thị: bỏ qua.
    l.off = (l.bb.x1 < -6 || l.bb.x2 > W + 6 || l.bb.y1 < -6 || l.bb.y2 > H + 6);
    if (l.off && l.inScroll)
      out.scrollOut = (out.scrollOut || 0) + 1;
    else if (l.off)
      out.outside.push({ text: l.t.slice(0, 40), bb: [Math.round(l.bb.x1), Math.round(l.bb.y1), Math.round(l.bb.x2), Math.round(l.bb.y2)], cls: l.cls });
  });
  // đè nhau: chỉ xét nhãn ở CÙNG cha (cùng khung) để không báo oan các lớp phủ cố ý
  for (var i = 0; i < labels.length; i++) for (var j = i + 1; j < labels.length; j++) {
    var a = labels[i], b = labels[j];
    if (a.off || b.off) continue;
    if (a.parent !== b.parent) continue;
    var ix = Math.min(a.bb.x2, b.bb.x2) - Math.max(a.bb.x1, b.bb.x1);
    var iy = Math.min(a.bb.y2, b.bb.y2) - Math.max(a.bb.y1, b.bb.y1);
    if (ix <= 2 || iy <= 2) continue;
    var inter = ix * iy, minA = Math.min(a.bb.w * a.bb.h, b.bb.w * b.bb.h) || 1;
    if (inter / minA > 0.25) out.overlap.push({ a: a.t.slice(0, 34), b: b.t.slice(0, 34),
      ratio: Math.round(inter / minA * 100) / 100, parent: a.parent, bbA: [Math.round(a.bb.x1), Math.round(a.bb.y1)], bbB: [Math.round(b.bb.x1), Math.round(b.bb.y1)] });
  }
  return out;
})()`;

// Đè nhau GIỮA CÁC KHUNG KHÁC NHAU (nhãn của toà nhà vs huy hiệu LV, tên server vs "Đổi server"):
// so mọi nhãn đang hiện với nhau, bỏ cặp lồng nhau (cha-con) và cặp cùng cha.
const OVERLAP_ALL = `(function(){
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height }; }
  function vis(n){ for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return false; return true; }
  function bbox(n){ var s = n.getContentSize();
    var a = toS(n.convertToWorldSpace(cc.p(0, 0))), b = toS(n.convertToWorldSpace(cc.p(s.width, s.height)));
    return { x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y), x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y),
      w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }; }
  var L = [];
  (function w(n){ if (!n || typeof n.getChildren !== 'function') return;
    if (vis(n) && n.getString) { try { var t = String(n.getString() || ''); } catch (e) { var t = ''; }
      if (t) { var op = (typeof n.getOpacity === 'function') ? n.getOpacity() : 255;
        if (op > 40) L.push({ n: n, t: t, bb: bbox(n) }); } }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(cc.director.getRunningScene());
  var out = [];
  for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) {
    var a = L[i], b = L[j];
    var p = a.n, anc = false; while (p) { if (p === b.n) { anc = true; break; } p = p.getParent(); }
    p = b.n; while (p && !anc) { if (p === a.n) { anc = true; break; } p = p.getParent(); }
    if (anc) continue;
    // Nhãn ngoài màn (nội dung cuộn) không hiện với người chơi nên không tính là đè nhau.
    if (a.bb.x1 < -6 || a.bb.x2 > 1136 + 6 || a.bb.y1 < -6 || a.bb.y2 > 661 + 6) continue;
    if (b.bb.x1 < -6 || b.bb.x2 > 1136 + 6 || b.bb.y1 < -6 || b.bb.y2 > 661 + 6) continue;
    var ix = Math.min(a.bb.x2, b.bb.x2) - Math.max(a.bb.x1, b.bb.x1);
    var iy = Math.min(a.bb.y2, b.bb.y2) - Math.max(a.bb.y1, b.bb.y1);
    if (ix <= 3 || iy <= 3) continue;
    var inter = ix * iy, minA = Math.min(a.bb.w * a.bb.h, b.bb.w * b.bb.h) || 1;
    if (inter / minA > 0.2) out.push({ a: a.t.slice(0, 34), b: b.t.slice(0, 34), ratio: Math.round(inter / minA * 100) / 100,
      at: [Math.round(a.bb.x1), Math.round(a.bb.y1), Math.round(b.bb.x1), Math.round(b.bb.y1)] });
  }
  return out;
})()`;


module.exports = { AUDIT, OVERLAP_ALL };
