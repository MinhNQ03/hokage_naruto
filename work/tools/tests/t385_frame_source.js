// J385: ô khung Bộ sưu tập ghi CÁCH LẤY + bấm ô hiện thông báo. Dựng FriendshipLookItemFrame trong vm với cc/ccui giả.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
function makeCtx(owned) {
  const labels = [], prompts = [];
  function Node() { this.children = []; }
  Node.prototype = { addChild(n) { this.children.push(n); }, addNode(n) { this.children.push(n); }, setSize() {}, setTouchEnabled(v) { this._touch = v; },
    setSwallowTouches(v) { this._swallow = v; }, addTouchEventListener(fn, t) { this._tl = fn.bind(t); } };
  function extend(proto) { const Base = this; function C() { if (this.ctor) this.ctor.apply(this, arguments); }
    C.prototype = Object.create(Base.prototype);
    for (const k of Object.keys(proto)) { const f = proto[k]; C.prototype[k] = typeof f === 'function' && k === 'ctor'
      ? function () { const s = this._super; this._super = function () { Base.call(this); }; const r = f.apply(this, arguments); this._super = s; return r; } : f; }
    C.extend = extend; return C; }
  Node.extend = extend;
  const sprite = () => ({ setTextureRect() {}, setColor() {}, setAnchorPoint() {}, setVisible(v) { this.v = v; }, setOpacity() {}, setScale() {} });
  const ctx = {
    cc: { Class: { extend }, size: (w, h) => ({ w, h }), rect: () => ({}), color: (r, g, b) => ({ r, g, b }), p: () => ({}), Sprite: { create: sprite }, TEXT_ALIGNMENT_CENTER: 1 },
    ccui: { Layout: Node, Widget: { TOUCH_ENDED: 2, TOUCH_BEGAN: 0 } },
    NumUnit: { initImage: () => sprite(), initLabel: (x, y, p, sz, s) => { const l = { x, y, s, setHorizontalAlignment() {} }; labels.push(l); return l; }, prompts: (s) => prompts.push(s) },
    gameColor: { gold: {} }, Config: { item: { 55: { quality: 1, sell_price: 5 } } },
    LbReward: { ensure() {} }, labels, prompts,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'client/src/modules/friendship/FriendshipLookItemFrame.js'), 'utf8'), ctx);
  return ctx;
}
for (const [id, short] of [[904, 'Top 1-3\nĐua Tuyết/tuần'], [760, 'Tiệm Tất\n1.200 Tất'], [100, 'Lịch Tuyết\nô 14'], [55, 'VIP 5']]) {
  const c = makeCtx(); const v = new c.FriendshipLookItemFrame(id, [], null);
  ok(c.labels.some((l) => l.s === short), 'khung ' + id + ' chưa có: ghi "' + short + '"');
  ok(v._touch === true && v._swallow === false, 'khung ' + id + ': bấm được, không chặn cuộn');
  v._tl(v, 0); ok(c.prompts.length === 0, 'khung ' + id + ': chạm xuống (BEGAN) chưa hiện');
  v._tl(v, 2); ok(c.prompts.length === 1 && /^Cách lấy: /.test(c.prompts[0]), 'khung ' + id + ': thả tay hiện "Cách lấy: …"');
}
{ const c = makeCtx(); const v = new c.FriendshipLookItemFrame(904, [904], null);
  ok(c.labels.some((l) => l.s === 'Đã có'), 'khung 904 đã có: ghi "Đã có"');
  v._tl(v, 2); ok(/^Đã có\. Cách lấy: /.test(c.prompts[0] || ''), 'khung 904 đã có: thông báo "Đã có. Cách lấy"'); }
{ const c = makeCtx(); const v = new c.FriendshipLookItemFrame(12345, [], null);
  ok(c.labels.length === 0 && !v._touch, 'khung không rõ nguồn: không ghi chữ, không bấm'); }
const pop = fs.readFileSync(path.join(ROOT, 'client/src/modules/friendship/FriendshipLookPopup.js'), 'utf8');
ok(/Bấm vào từng khung để xem cách lấy/.test(pop), 'popup bộ khung có câu nhắc bấm xem cách lấy');
console.log(fail ? 'FAIL T385 (' + fail + ')' : 'PASS T385');
process.exit(fail ? 1 : 0);
