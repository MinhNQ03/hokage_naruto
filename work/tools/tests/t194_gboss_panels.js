'use strict';
// T194: màn Quà Boss Guild (bấm +/- nhiều lần) không được chồng label tên bậc;
// màn Xếp hạng không cắt tên ở 12 ký tự + "…" (thu cỡ chữ, tối thiểu 0.6).
// Nạp client/src/modules/union/GuildBossPanels.js vào ngữ cảnh giả (vm), stub cc/NumUnit.
// T194_SRC=<file> để đối chứng âm trên bản cũ.
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = process.env.T194_SRC || path.resolve(__dirname, '../../client/src/modules/union/GuildBossPanels.js');
const src = fs.readFileSync(SRC, 'utf8');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

// ---------- ngữ cảnh giả ----------
function Node() { this.children = []; this._parent = null; this._scale = 1; this._txt = ''; this._size = { width: 0, height: 0 }; }
Node.prototype.addChild = function (c, z) { c._parent = this; c._z = z || 0; this.children.push(c); return c; };
Node.prototype.removeFromParent = function () { if (this._parent) { const a = this._parent.children, i = a.indexOf(this); if (i >= 0) a.splice(i, 1); } this._parent = null; };
Node.prototype.setPosition = function (x, y) { this.x = x; this.y = y; };
Node.prototype.setScale = function (s) { this._scale = s; };
Node.prototype.getScale = function () { return this._scale; };
Node.prototype.getScaleX = function () { return this._scale; };
Node.prototype.setVisible = function (v) { this._visible = v; };
Node.prototype.isVisible = function () { return this._visible !== false; };
Node.prototype.getContentSize = function () { return this._size; };
Node.prototype.setColor = function () { };
Node.prototype.setString = function (s) { this._txt = String(s); };
function Label(fs, str) { Node.call(this); this._isLabel = true; this._fs = fs; this.setString(str); }
Label.prototype = Object.create(Node.prototype);
Label.prototype.setString = function (s) { this._txt = String(s); this._size = { width: this._txt.length * this._fs * 0.55, height: this._fs + 4 }; };
Label.prototype.getFontSize = function () { return this._fs; };

function makeCtx() {
  const cc = {
    Node: { create: () => new Node() },
    LabelTTF: { create: (s, f, fs) => new Label(fs, s) },
    Menu: { create: function () { const n = new Node(); n._items = [].slice.call(arguments); return n; } },
    MenuItemImage: function (up, down, cb) { const n = new Node(); n._cb = cb; n.children = []; this.addChild = Node.prototype.addChild; return n; },
    LayerColor: { create: () => new Node() },
    ScrollView: null,
    size: (w, h) => ({ width: w, height: h }),
    color: (r, g, b, a) => ({ r, g, b, a }),
    TEXT_ALIGNMENT_LEFT: 0,
    TEXT_ALIGNMENT_CENTER: 1,
    TEXT_ALIGNMENT_RIGHT: 2
  };
  cc.color.WHITE = cc.color(255, 255, 255, 255);
  const ccui = {
    ScrollView: {
      create: function () {
        const n = new Node();
        n.setDirection = () => { }; n.setTouchEnabled = () => { };
        n.setSize = (s) => { n.width = s.width; n.height = s.height; };
        n.setInnerContainerSize = (s) => { n._inner = s; };
        n.getInnerContainerSize = () => n._inner;
        n.DIR_VERTICAL = 1;
        return n;
      }
    }
  };
  ccui.ScrollView.DIR_VERTICAL = 1;

  const NumUnit = {
    initLabel: function (x, y, parent, fs, str) { const l = new Label(fs, str); l.x = x; l.y = y; parent.addChild(l); return l; },
    initScale9Sprite: function (x, y, w, h) { const n = new Node(); n.x = x; n.y = y; n.width = w; n.height = h; return n; },
    initImage: () => new Node(),
    initBtnClose: () => new Node()
  };

  const rnd = { width: 960, height: 640 };
  const gameColor = { gold: cc.color(255, 215, 0, 255) };
  const UiRes = { explain_zs: 'x' };
  const UnionRes = { button_left_up: 'l', button_left_down: 'l', button_right_up: 'r', button_right_down: 'r' };
  const SVRCMD = { GuildBossRewards: 1, GuildBossRank: 2 };
  const ASK = { data: null };
  const GuildBossUtil = {
    ask: function (view, cmd, params, cb) { cb(ASK.data[cmd]); },
    rewardCell: function (sc, x, y) { sc.addChild(new Node()); },
    dot: (n) => String(n), wrap: (s) => s, compact: (n) => String(n),
    button: function (parent, x, y, name, cb) { const n = new Node(); n._cb = cb; parent.addChild(n); return n; }
  };

  const BaseLayer = function () { Node.call(this); };
  BaseLayer.prototype = Object.create(Node.prototype);
  BaseLayer.prototype.initLayer = function () { };
  BaseLayer.prototype.setFade = function () { };
  BaseLayer.prototype.onClose = function () { };
  BaseLayer.extend = (props) => extend(BaseLayer, props);

  const sandbox = {
    cc, ccui, WINSIZE: rnd, NumUnit, gameColor, UiRes, UnionRes, SVRCMD, GuildBossUtil,
    BaseLayer, font: { font_name: 'Arial' }, console
  };
  vm.createContext(sandbox);
  vm.runInContext(src + '\n;this.__P = { GuildBossPanel: GuildBossPanel, GuildBossRankView: GuildBossRankView, GuildBossRewardsView: GuildBossRewardsView };', sandbox, { filename: SRC });
  sandbox.__ASK = ASK;
  return { ctx: sandbox, P: sandbox.__P };
}

function extend(Parent, props) {
  function C() {
    Node.call(this);
    if (typeof this.ctor === 'function') this.ctor.apply(this, arguments);
  }
  C.prototype = Object.create(Parent.prototype);
  Object.keys(props).forEach(function (k) {
    const f = props[k], sup = Parent.prototype[k];
    if (typeof f === 'function') {
      C.prototype[k] = function () { const old = this._super; this._super = sup || function () { }; try { return f.apply(this, arguments); } finally { this._super = old; } };
    } else {
      C.prototype[k] = f;
    }
  });
  C.extend = (p) => extend(C, p);
  return C;
}

function walk(n, out) { for (const c of n.children) { out.push(c); walk(c, out); } return out; }

const tierRow = (i) => ({ name: 'Shukaku', tier: i, member: [{ item_id: 1, count: 2 }], top1: [], top2: [], top3: [], killer: [], guild_exp: 12000, guild_fund: 3000 });
const rewardsData = { tier: 1, tiers: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(tierRow), weekly: [{ from: 1, to: 3, items: [{ item_id: 2, count: 1 }] }] };
const LONG = 'NguyenVanADaiHienDep';   // 20 ký tự
const rankData = {
  1: { ranks: [{ rank: 1, player_name: LONG, damage_week: 123456, damage_day: 1200, fights: 3 }], my_rank: 1, my_damage_week: 123456 },
  2: { ranks: [{ rank: 1, group_name: LONG, name: 'Shukaku', tier: 3, level: 9, damage: 987654 }], my_rank: 1, my_tier: 3 }
};

// ---------- (1) tĩnh: không còn cắt cứng 12 ký tự ----------
ok(!/txt\.slice\(0,\s*11\)\s*\+\s*"…"/.test(src), 'không còn cắt cứng tên 12 ký tự + "…"');

// ---------- (2) Quà: bấm +/- 10 lần chỉ còn 1 label tên bậc ----------
{
  const w = makeCtx();
  w.ctx.__ASK.data = { 1: rewardsData };
  const v = new w.P.GuildBossRewardsView({ tier: 1 });
  v.initLayer();
  const navCount = () => walk(v, []).filter((n) => n._isLabel && /Shukaku\s+-\s+Bậc\s+\d+/.test(n._txt)).length;
  ok(navCount() === 1, 'Quà-Theo bậc: 1 label tên bậc sau khi mở (' + navCount() + ')');
  const menus = () => walk(v, []).filter((n) => n._items && n._items.length === 2);
  const press = (dir) => { const m = menus(); const it = m[m.length - 1]._items[dir]; it._cb.call(v); };
  for (let i = 0; i < 6; i++) press(1);   // + 6
  for (let i = 0; i < 4; i++) press(0);   // - 4
  ok(navCount() === 1, 'Quà-Theo bậc: sau 10 lần +/− vẫn 1 label tên bậc (' + navCount() + ')');
  ok(menus().length === 1, 'Quà-Theo bậc: không rò menu +/− (' + menus().length + ' menu)');
  v.setTab(1); v.setTab(0); v.setTab(1); v.setTab(0);
  ok(navCount() === 1, 'Quà: qua lại Theo tuần ↔ Theo bậc vẫn 1 label tên bậc (' + navCount() + ')');
  ok(menus().length === 1, 'Quà: qua lại tab không rò menu +/− (' + menus().length + ' menu)');
}

// ---------- (2b) J383: Boss bậc 10, bảng quà 9 dòng ⇒ mở đúng dòng cuối, ghi "Bậc 9 trở lên (đang bậc 10)" ----------
{
  const w = makeCtx();
  w.ctx.__ASK.data = { 1: rewardsData };
  const v = new w.P.GuildBossRewardsView({ tier: 10 });
  v.initLayer();
  const labels = () => walk(v, []).filter((n) => n._isLabel).map((n) => n._txt);
  ok(labels().indexOf('Bậc 9 trở lên (đang bậc 10)') >= 0, 'J383 Quà bậc 10: nhãn "Bậc 9 trở lên (đang bậc 10)"');
  ok(!labels().some((t) => /Bậc\s+10\b/.test(t) && /-/.test(t)), 'J383 Quà bậc 10: không ghi tên Vĩ thú bậc 9 cho bậc 10');
  const menus = () => walk(v, []).filter((n) => n._items && n._items.length === 2);
  const press = (dir) => { const m = menus(); m[m.length - 1]._items[dir]._cb.call(v); };
  press(0);
  ok(labels().some((t) => /Shukaku\s+-\s+Bậc\s+8$/.test(t)), 'J383 Quà: − từ dòng cuối về Bậc 8');
  press(1);
  ok(labels().indexOf('Bậc 9 trở lên (đang bậc 10)') >= 0, 'J383 Quà: + lại về "Bậc 9 trở lên"');
}

// ---------- (3) Xếp hạng: tên 20 ký tự hiện đủ, không "…" ----------
for (const tab of [0, 1]) {
  const w = makeCtx();
  w.ctx.__ASK.data = { 2: rankData[tab + 1] };
  const v = new w.P.GuildBossRankView({});
  v.initLayer();
  if (tab === 1) v.setTab(1);
  const labels = walk(v, []).filter((n) => n._isLabel && n._txt.indexOf(LONG) >= 0);
  ok(labels.length === 1, 'Xếp hạng tab ' + tab + ': có label tên đầy đủ (' + labels.length + ')');
  const lab = labels[0];
  ok(lab && lab._txt === LONG, 'Xếp hạng tab ' + tab + ': tên 20 ký tự nguyên vẹn, không "…" (' + (lab && lab._txt) + ')');
  const keep = tab === 0 ? 'NguyenVanA' : 'NguyenVanA';
  ok(lab && lab._txt.indexOf('…') < 0 && lab._txt.indexOf(keep) === 0, 'Xếp hạng tab ' + tab + ': không bị cắt "…" giữa tên');
}

// ---------- (4) tên rất dài: chỉ cắt "…" khi đã ở cỡ tối thiểu 0.6 ----------
{
  const w = makeCtx();
  const veryLong = 'A'.repeat(200);
  w.ctx.__ASK.data = { 2: { ranks: [{ rank: 1, player_name: veryLong, damage_week: 1, damage_day: 1, fights: 1 }], my_rank: 1 } };
  const v = new w.P.GuildBossRankView({});
  v.initLayer();
  const labs = walk(v, []).filter((n) => n._isLabel && n._txt.length > 3 && n._txt.indexOf('…') >= 0);
  const scaled = walk(v, []).filter((n) => n._isLabel && n._txt.indexOf('AAAA') === 0);
  ok(scaled.length === 1 && scaled[0]._scale >= 0.6, 'Xếp hạng: tên 200 ký tự thu cỡ chữ, không nhỏ hơn 0.6 (' + (scaled[0] && scaled[0]._scale) + ')');
  ok(labs.length === 1 && labs[0].getContentSize().width * labs[0]._scale <= 311, 'Xếp hạng: chỉ cắt "…" khi vẫn tràn ở cỡ 0.6');
}

console.log(fail ? ('FAIL T194 (' + fail + ' lỗi)') : 'PASS T194');
process.exit(fail ? 1 : 0);
