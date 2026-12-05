/**
 * J406 Thiền Chakra — quà thời gian online (giữ game MỞ để tích chakra).
 * Server: OnlineInfo (đọc) · OnlineTick (mỗi 60 s) · OnlineClaim [idx] | [6, slot] · OnlineWeekClaim [i].
 * Mọi lệnh trả cùng một object info ⇒ nhận xong vẽ lại từ info (client không tự cộng).
 * Luật: không cc.Menu (nút = LayerColor + touch listener), callback mạng kiểm _alive, không ES6,
 * không cc.ParticleSystem (hiệu ứng bằng sprite + action). Ảnh thiếu ⇒ vẽ DrawNode thay thế.
 * Ảnh: res/online/ (bộ TẠM từ python PIL; ảnh thật thay đúng tên + kích thước).
 */
var OnlineGift = {
    IMG: 'res/online/',
    FILES: ['bg.png', 'seal_on.png', 'seal_off.png', 'scroll_back.png', 'scroll_front.png', 'icon_lang.png'],
    THEMES: {
        fire: { main: [255, 150, 70], dark: [120, 40, 22], glow: [255, 214, 140] },
        water: { main: [90, 180, 255], dark: [18, 56, 120], glow: [170, 236, 255] }
    },
    info: null,
    infoAt: 0,
    view: null,
    _pend: {},
    _cbs: {},
    _loaded: false,
    _entered: false,
    _hidden: false,
    _ticking: false,
    _lastTick: 0,
    _wasShown: true,

    // ---------- tiện ích ----------
    col: function (a, alpha) { return cc.color(a[0], a[1], a[2], alpha === undefined ? 255 : alpha); },
    theme: function (info) { return this.THEMES[(info && info.theme) === 'water' ? 'water' : 'fire']; },
    num: function (v) { return String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    short: function (v) {
        v = Number(v) || 0;
        if (v >= 1e6) return String(Math.round(v / 1e5) / 10).replace('.', ',') + 'tr';
        if (v >= 1e4) return Math.round(v / 100) / 10 + 'k';
        return OnlineGift.num(v);
    },
    mmss: function (sec) {
        sec = Math.max(0, Math.floor(sec));
        var m = Math.floor(sec / 60), s = sec % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    },
    hms: function (sec) {
        sec = Math.max(0, Math.floor(sec));
        var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
        return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    },
    itemName: function (r) {
        var t = Number(r.type), id = Number(r.item_id);
        if (t === 3) return 'Vàng';
        if (t === 4) return 'Kim cương';
        if (t === 5) return 'Thể lực';
        var it = (typeof Config !== 'undefined' && Config.item) ? Config.item[id] : null;
        return it ? it.name : ('Vật phẩm ' + id);
    },
    touchHit: function (node, touch) {
        try {
            for (var n = node; n; n = n.getParent ? n.getParent() : null) {
                if (n.isVisible && !n.isVisible()) return false;
            }
            var p = node.convertToNodeSpace(touch.getLocation());
            var s = node.getContentSize();
            return p.x >= 0 && p.y >= 0 && p.x <= s.width && p.y <= s.height;
        } catch (e) { return false; }
    },
    blockTouch: function (node) {
        try {
            cc.eventManager.addListener({ event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
                onTouchBegan: function () { return true; }, onTouchMoved: function () {}, onTouchEnded: function () {} }, node);
        } catch (e) { /* engine cũ */ }
    },
    label: function (text, x, y, size, color, parent, stroke, maxW) {
        var lb = new cc.LabelTTF(String(text), 'Arial', size || 18);
        lb.setPosition(x, y);
        lb.setColor(color || cc.color(255, 244, 220));
        try { lb.enableStroke(stroke || cc.color(20, 12, 8), 2); } catch (e) { /* */ }
        if (maxW) {
            try {
                var sz = size || 18;
                while (lb.getContentSize().width > maxW && sz > 10) { sz -= 1; lb.setFontSize(sz); }
            } catch (e2) { /* */ }
        }
        if (parent) parent.addChild(lb, 10);
        return lb;
    },
    // Vẽ cung tròn bằng đoạn thẳng. Góc độ toán học (0 = phải, ngược chiều kim đồng hồ).
    arc: function (dn, cx, cy, r, aFrom, aTo, width, color) {
        var steps = Math.max(2, Math.ceil(Math.abs(aTo - aFrom) / 5));
        var prev = null;
        for (var i = 0; i <= steps; i++) {
            var a = (aFrom + (aTo - aFrom) * i / steps) * Math.PI / 180;
            var p = cc.p(cx + r * Math.cos(a), cy + r * Math.sin(a));
            if (prev) dn.drawSegment(prev, p, width / 2, color);
            prev = p;
        }
    },
    rect: function (dn, x, y, w, h, fill, border, bw) {
        dn.drawPoly([cc.p(x, y), cc.p(x + w, y), cc.p(x + w, y + h), cc.p(x, y + h)], fill, bw || 0, border || fill);
    },
    sprite: function (name) {
        try {
            var tex = cc.textureCache.addImage(OnlineGift.IMG + name);
            if (tex) return cc.Sprite.create(tex);
        } catch (e) { /* */ }
        return null;
    },
    flash: function (msg) { try { NumUnit.prompts(String(msg)); } catch (e) { /* */ } },

    // ---------- trạng thái / nhịp ----------
    setInfo: function (d) {
        if (!d || !d.seals) return;
        this.info = d;
        this.infoAt = Date.now();
        if (this.view && this.view._alive) this.view.onInfo(d);
        this.refreshEntry();
    },
    // đang tích chakra ngay lúc này? (mở game + đã vào làng + có mạng)
    isActive: function () {
        var d = this.info;
        if (!d || !d.on || d.lock_lv) return false;
        return this._entered && this.isShown() && this.isOnline();
    },
    isOnline: function () { try { return !!Netty.shared().isConnected(); } catch (e) { return false; } },
    isShown: function () {
        if (this._hidden) return false;
        if (typeof document !== 'undefined' && document && document.hidden) return false;
        return true;
    },
    // giây đã tính hôm nay (cục bộ, mượt giữa các tick; trần 90 s sau lần cập nhật cuối)
    localSec: function () {
        var d = this.info;
        if (!d) return 0;
        var base = Number(d.day_sec) || 0, max = Number(d.max_sec) || 5400;
        if (this.isActive()) base += Math.min(90, (Date.now() - this.infoAt) / 1000);
        return Math.max(0, Math.min(max, base));
    },
    nowSec: function () {
        try { return Cache.getServerTime() / 1000; } catch (e) { return Date.now() / 1000; }
    },
    sealReady: function (s) {
        if (!s || s.got) return false;
        if (s.ready) return true;
        return this.localSec() >= (Number(s.min) || 0) * 60;
    },

    startTicker: function () {
        if (this._ticking) return;
        this._ticking = true;
        var self = this;
        try {
            cc.eventManager.addCustomListener(cc.game.EVENT_HIDE, function () { self._hidden = true; });
            cc.eventManager.addCustomListener(cc.game.EVENT_SHOW, function () { self._hidden = false; });
        } catch (e) { /* engine không có */ }
        try {
            cc.director.getScheduler().scheduleCallbackForTarget(this, this.update, 1);
        } catch (e2) {
            try { cc.director.getScheduler().scheduleUpdateForTarget(this, 0, false); } catch (e3) { this._ticking = false; }
        }
    },
    update: function () {
        var now = Date.now(), k;
        for (k in this._pend) {
            if (this._pend.hasOwnProperty(k) && this._pend[k] && now - this._pend[k] > 12000) this.fail(k, 'Mất kết nối — thử lại.');
        }
        var shown = this.isShown();
        if (shown && !this._wasShown) this._lastTick = 0; // vừa hiện lại: tick ngay
        this._wasShown = shown;
        if (this._entered && !this.info && !this._pend.OnlineInfo && this.isOnline() && now - (this._askAt || 0) > 15000) this.askInfo();   // gói OnlineInfo mất ⇒ hỏi lại
        if (!this.isActive()) return;
        if (this._pend.OnlineTick) return;
        if (now - this._lastTick >= 60000) {
            this._lastTick = now;
            this.send('OnlineTick', [], null);
        }
    },

    // ---------- mạng ----------
    fail: function (cmd, msg) {
        var cb = this._cbs[cmd];
        this._pend[cmd] = 0;
        this._cbs[cmd] = null;
        EventDispatcher.shared().removeListenerByDelgate(this, cmd);
        if (cb) cb(null, msg);
    },
    // cb(info, errMsg) — gọi đúng 1 lần. Trả false nếu lệnh cùng tên đang chờ.
    send: function (cmd, args, cb) {
        if (this._pend[cmd]) return false;
        if (!this.isOnline()) { if (cb) cb(null, 'Mất kết nối — thử lại.'); return true; }
        var self = this;
        this._pend[cmd] = Date.now();
        this._cbs[cmd] = cb || null;
        EventDispatcher.shared().removeListenerByDelgate(this, cmd);
        EventDispatcher.shared().addListener(cmd, function (command, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            var f = self._cbs[cmd];
            self._pend[cmd] = 0;
            self._cbs[cmd] = null;
            if (pkgReader.getPkgError(packet)) { if (f) f(null, (packet && packet.msg) || 'Không thực hiện được.'); return; }
            var d = (packet && packet.data) || null;
            if (d && d.seals) self.setInfo(d);
            if (f) f(d, null);
        }, this);
        Netty.shared().sendPackage(cmd, args || []);
        return true;
    },

    // ---------- icon làng ----------
    // J469: icon tạo NGAY từ RuleVars (online_on/online_min_lv); OnlineInfo về sau chỉ điền đồng hồ + chấm đỏ.
    installEntry: function (layer) {
        var host = layer && layer.zhuangPanMenu;
        if (!host || layer._onlineEntry || layer._onlineFail) return;
        if (Number(CoBoss.rv('online_on', 0)) !== 1 || Number(gamePlayer.team_lv) < Number(CoBoss.rv('online_min_lv', 0))) return;
        this._entered = true;
        try { this.addEntry(layer, host); } catch (e) { layer._onlineFail = true; cc.log('Online entry: ' + e); return; }
        this.startTicker();
        this.askInfo();
    },
    askInfo: function () {
        this._askAt = Date.now();
        this.send('OnlineInfo', [], null);
    },
    NAP_X: 230, NAP_TOP: 115,   // vị trí nút Nạp (MainScene.js btn_shop)
    ENTRY_DY: 104,    // nút nằm DƯỚI biểu tượng ĐẦU bên trái (Nạp) của hàng sự kiện (hàng thứ hai), cách 104
    addEntry: function (layer, host) {
        if (layer._onlineEntry) return;
        // KHÔNG chen vào hàng biểu tượng trên (đã quá dài — chen thêm đẩy BXH ra ngoài màn điện thoại).
        // Hàng thứ hai: ngay dưới biểu tượng ĐẦU (Nạp) của hàng sự kiện (vùng sự kiện quen thuộc), cùng z
        // với hàng (popup vẫn đè lên). Nhãn dưới nút = đếm ngược mốc kế / "Nhận quà!" / "Đã đủ".
        var self = this;
        var mk = function (pressed) {
            var sp = cc.Sprite.create();
            sp.setContentSize(cc.size(100, 100));
            var art = self.sprite('icon_lang.png');
            if (art) { art.setPosition(50, 52); sp.addChild(art); }
            else { var dn = cc.DrawNode.create(); dn.drawDot(cc.p(50, 52), 42, cc.color(60, 40, 120)); sp.addChild(dn); }
            if (pressed) sp.setColor(cc.color(185, 185, 185));
            return sp;
        };
        var item = new cc.MenuItemSprite(mk(false), mk(true), function () { OnlineGift.open(); }, layer);
        item.setScale(0.72);
        var menu = new cc.Menu(item);
        menu.setPosition(0, 0);
        this._host = host;
        layer.addChild(menu, host.getLocalZOrder());
        layer._onlineEntry = item;
        var ring = new cc.DrawNode();
        item.addChild(ring, 5);
        var dot = new cc.DrawNode();
        dot.drawDot(cc.p(86, 88), 9, cc.color(235, 40, 40));
        dot.drawCircle(cc.p(86, 88), 9, 0, 16, false, 1.5, cc.color(255, 255, 255));
        dot.setVisible(false);
        item.addChild(dot, 6);
        var lb = new cc.LabelTTF('', 'Arial', 17);
        lb.setPosition(50, 4);
        lb.setColor(cc.color(255, 240, 200));
        lb.enableStroke(cc.color(30, 14, 50), 3);
        item.addChild(lb, 7);
        this._entry = { item: item, ring: ring, dot: dot, lb: lb, last: -1 };
        this.placeEntry();
        item.schedule(function () { OnlineGift.refreshEntry(); }, 1);
        this.refreshEntry();
    },
    // Đặt nút ngay dưới biểu tượng đầu bên trái (Nạp) của hàng sự kiện (người dùng chọn 24/11). Gọi lại mỗi giây:
    // hàng có thể dịch khi nút sự kiện khác nạp sau ⇒ nút này đi theo.
    // J414d: vào trận thì màn làng bị huỷ nhưng _entry vẫn giữ nút cũ ⇒ OnlineTick gọi getPosition lên đối tượng
    // đã giải phóng ("Invalid Native Object" trên máy thật, 1.0.7.115). Nút chết ⇒ bỏ tham chiếu, màn làng mới dựng lại.
    entryAlive: function () {
        var e = this._entry;
        if (!e) return false;
        if (cc.sys && cc.sys.isObjectValid && !cc.sys.isObjectValid(e.item)) { this._entry = null; return false; }
        if (!e.item.getParent || !e.item.getParent()) { this._entry = null; return false; }
        return true;
    },
    placeEntry: function () {
        if (!this.entryAlive()) return;
        var e = this._entry;
        // Nút Nạp dựng cố định ở (230, cao màn − 115) — MainScene.js "// 充值" btn_shop. Nút này ngay dưới nó.
        var ws = cc.director.getWinSize(), x = this.NAP_X, y = ws.height - this.NAP_TOP - this.ENTRY_DY;
        var p = e.item.getPosition();
        if (Math.abs(p.x - x) > 0.5 || Math.abs(p.y - y) > 0.5) e.item.setPosition(x, y);
    },
    refreshEntry: function () {
        if (!this.entryAlive()) return;
        var e = this._entry;
        if (!this.info) return;
        try {
            this.placeEntry();
            var max = Number(this.info.max_sec) || 5400, sec = this.localSec(), key = Math.floor(sec);
            var red = false, s = this.info.seals || [];
            for (var i = 0; i < s.length; i++) if (this.sealReady(s[i])) red = true;
            var w = this.info.week;
            if (w && w.tracks) for (var j = 0; j < w.tracks.length; j++) if (w.tracks[j].ready && !w.tracks[j].got) red = true;
            e.dot.setVisible(red);
            if (key === e.last) return;
            var nxt = 0;
            for (var q = 0; q < s.length; q++) if (!s[q].got && sec < s[q].min * 60) { nxt = s[q].min * 60; break; }
            var txt = red ? 'Nhận quà!' : (nxt ? this.mmss(nxt - sec) : 'Đã đủ');
            if (e.lb.getString() !== txt) e.lb.setString(txt);
            e.last = key;
            var th = this.theme(this.info);
            e.ring.clear();
            this.arc(e.ring, 50, 52, 46, 0, 360, 5, cc.color(0, 0, 0, 110));
            if (sec > 0) this.arc(e.ring, 50, 52, 46, 90, 90 - 360 * sec / max, 5, this.col(th.main));
        } catch (err) { /* node đã free */ }
    },

    // ---------- mở màn ----------
    open: function () {
        var self = this;
        this.preload(function () {
            self.send('OnlineInfo', [], function (d, err) {
                if (err || !d) {
                    if (self.info) self.openWith(self.info);
                    else self.flash(err || 'Chưa mở được Thiền Chakra.');
                    return;
                }
                self.openWith(d);
            });
        });
    },
    preload: function (cb) {
        if (this._loaded) { cb(); return; }
        var self = this, list = [];
        for (var i = 0; i < this.FILES.length; i++) list.push(this.IMG + this.FILES[i]);
        try { cc.loader.load(list, function () { self._loaded = true; cb(); }); } catch (e) { cb(); }
    },
    // Dựng màn từ một object info (dùng để kiểm UI không cần server).
    openWith: function (info) {
        if (this.view) { try { this.view.close(); } catch (e) { /* */ } }
        var scene = cc.director.getRunningScene();
        if (!scene) return null;
        if (info && info.seals && !this.info) { this.info = info; this.infoAt = Date.now(); }
        var self = this;
        this.preload(function () {
            var v = new OnlineGiftView(info);
            scene.addChild(v, NumUnit.topZ(1000));
            self.view = v;
        });
        return null;
    },

    // ---------- popup nhận quà ----------
    showGot: function (got) {
        if (!got || !got.length) return;
        var scene = cc.director.getRunningScene();
        if (!scene) return;
        var W = cc.winSize.width, H = cc.winSize.height;
        var layer = new cc.LayerColor(cc.color(0, 0, 0, 170), W, H);
        this.blockTouch(layer);
        var n = got.length, step = 110, w = Math.max(360, n * step + 60), h = 280;
        var box = new cc.DrawNode();
        var x0 = W / 2 - w / 2, y0 = H / 2 - h / 2;
        this.rect(box, x0, y0, w, h, cc.color(24, 18, 30, 245), cc.color(255, 214, 140), 3);
        layer.addChild(box, 1);
        this.label('NHẬN ĐƯỢC', W / 2, y0 + h - 34, 26, cc.color(255, 226, 150), layer);
        for (var i = 0; i < n; i++) {
            var cx = W / 2 + (i - (n - 1) / 2) * step, cy = y0 + 150;
            this.cell(got[i], cx, cy, 1, layer, 20);
        }
        var closed = false;
        var close = function () { if (closed) return; closed = true; layer.removeFromParent(true); };
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 150, 44);
        hit.setPosition(W / 2 - 75, y0 + 14);
        var bt = new cc.DrawNode();
        this.rect(bt, W / 2 - 75, y0 + 14, 150, 44, cc.color(200, 120, 40), cc.color(255, 220, 150), 2);
        layer.addChild(bt, 2);
        this.label('OK', W / 2, y0 + 36, 22, cc.color(255, 255, 255), layer);
        layer.addChild(hit, 12);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
            onTouchBegan: function (t) { return OnlineGift.touchHit(hit, t); },
            onTouchEnded: function (t) { if (OnlineGift.touchHit(hit, t)) close(); }
        }), hit);
        scene.addChild(layer, NumUnit.topZ(1000));
        layer.runAction(cc.sequence(cc.delayTime(12), cc.callFunc(close)));
    },
    // Ô quà: ActiveItem (icon + chạm xem chi tiết) + nhãn số lượng tự vẽ, nét viền rõ.
    cell: function (r, x, y, scale, parent, lblSize, dim) {
        var data = { type: Number(r.type) === 5 ? 4 : Number(r.type), item_id: Number(r.item_id), amount: Number(r.amount) };
        var cell = null;
        try { cell = new ActiveItem(data); } catch (e) { cell = null; }
        var lbY = y - 52 * scale;
        if (!cell) {
            this.label(this.itemName(r), x, y, Math.max(11, Math.round(14 * scale)), null, parent, null, 100 * scale);
        } else {
            try {
                var ch = cell.getChildren();
                for (var i = 0; i < ch.length; i++) {
                    var str = ch[i] && ch[i].getString ? String(ch[i].getString()) : '';
                    if (str.charAt(0) === '×') ch[i].setVisible(false);
                }
            } catch (e2) { /* */ }
            cell.setAnchorPoint(0, 0);
            cell.setPosition(x, y);
            cell.setScale(scale);
            if (dim) { try { cell.setCascadeOpacityEnabled(true); cell.setOpacity(120); } catch (e3) { /* */ } }
            parent.addChild(cell, 7);
        }
        var lb = this.label('×' + this.short(r.amount), x, lbY, lblSize || 18, dim ? cc.color(200, 190, 170) : cc.color(255, 226, 150), parent);
        return cell || lb;
    }
};

// ======================================================================
var OnlineGiftView = cc.Layer.extend({
    _alive: true,
    ctor: function (info) {
        this._super();
        this._info = info;
        this._infoAt = Date.now();
        this._sel = 0;
        this._busy = false;
        this._anim = false;
        this._refs = {};
        this._sig = '';
        this._lastSec = -1;
        var W = cc.winSize.width, H = cc.winSize.height;
        var shade = new cc.LayerColor(cc.color(0, 0, 0, 175), W, H);
        this.addChild(shade, 0);
        OnlineGift.blockTouch(shade);
        var root = new cc.Node();
        root.setPosition((W - 1136) / 2, (H - 640) / 2);
        this.addChild(root, 1);
        this._root = root;
        this.buildStatic();
        this._dyn = new cc.Node();
        root.addChild(this._dyn, 5);
        this._ringNode = new cc.DrawNode();
        root.addChild(this._ringNode, 4);
        this.pickDefault();
        this.render();
        this.schedule(this.tick, 0.25);
    },
    onExit: function () {
        this._alive = false;
        if (OnlineGift.view === this) OnlineGift.view = null;
        this._super();
    },
    close: function () {
        if (!this._alive) return;
        this._alive = false;
        if (OnlineGift.view === this) OnlineGift.view = null;
        this.removeFromParent(true);
    },
    th: function () { return OnlineGift.theme(this._info); },

    buildStatic: function () {
        var root = this._root, th = this.th(), self = this;
        var bg = OnlineGift.sprite('bg.png');
        if (bg) {
            bg.setPosition(568, 320);
            bg.setColor(OnlineGift.col(th.dark));
            // nền xám trung tính ⇒ nhân màu theme; sáng lên chút cho đỡ tối
            bg.setColor(cc.color(Math.min(255, th.dark[0] * 2 + 40), Math.min(255, th.dark[1] * 2 + 40), Math.min(255, th.dark[2] * 2 + 40)));
            root.addChild(bg, 0);
        } else {
            var dn = new cc.DrawNode();
            OnlineGift.rect(dn, 118, 40, 900, 560, OnlineGift.col(th.dark, 245), OnlineGift.col(th.glow), 3);
            root.addChild(dn, 0);
        }
        this._titleLb = OnlineGift.label('THIỀN CHAKRA', 568, 574, 32, OnlineGift.col(th.glow), root, cc.color(40, 14, 8));
        this._weekLb = OnlineGift.label('', 568, 546, 18, cc.color(255, 244, 220), root);
        // nút X
        var xb = new cc.DrawNode();
        xb.drawDot(cc.p(996, 574), 17, cc.color(30, 14, 14, 235));
        xb.drawCircle(cc.p(996, 574), 17, 0, 24, false, 2, cc.color(255, 220, 160));
        xb.drawSegment(cc.p(989, 567), cc.p(1003, 581), 2, cc.color(255, 230, 190));
        xb.drawSegment(cc.p(989, 581), cc.p(1003, 567), 2, cc.color(255, 230, 190));
        root.addChild(xb, 20);
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 44, 44);
        hit.setPosition(974, 552);
        root.addChild(hit, 21);
        this.tap(hit, function () { self.close(); });
        // chú thích đáy
        this._noteLb = OnlineGift.label('Chỉ tính khi đang mở game · Làm mới lúc 05:00 mỗi ngày', 440, 56, 14, cc.color(255, 236, 200), root, null, 560);
        this._resetLb = OnlineGift.label('', 880, 56, 14, OnlineGift.col(th.glow), root);
    },

    // nút chạm: hit là LayerColor trong suốt
    tap: function (hit, cb, press) {
        var self = this;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function (t) {
                if (!self._alive || !OnlineGift.touchHit(hit, t)) return false;
                if (press) press.setScale(0.95);
                return true;
            },
            onTouchEnded: function (t) {
                if (press) press.setScale(1);
                if (!self._alive || !OnlineGift.touchHit(hit, t)) return;
                cb();
            },
            onTouchCancelled: function () { if (press) press.setScale(1); }
        }), hit);
    },
    btn: function (parent, x, y, w, h, text, fill, border, cb, size) {
        var node = new cc.Node();
        node.setContentSize(w, h);
        node.setAnchorPoint(0.5, 0.5);
        node.setPosition(x, y);
        var dn = new cc.DrawNode();
        OnlineGift.rect(dn, 0, 0, w, h, fill, border, 2);
        node.addChild(dn, 0);
        OnlineGift.label(text, w / 2, h / 2, size || 20, cc.color(255, 255, 255), node, null, w - 12);
        parent.addChild(node, 8);
        if (cb) {
            var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), w, h);
            node.addChild(hit, 12);
            this.tap(hit, cb, node);
        }
        return node;
    },

    pickDefault: function () {
        var s = this._info.seals || [], i;
        for (i = 0; i < s.length; i++) if (OnlineGift.sealReady(s[i])) { this._sel = s[i].idx; return; }
        for (i = 0; i < s.length; i++) if (!s[i].got) { this._sel = s[i].idx; return; }
        this._sel = 6;
    },
    seal: function (idx) {
        var s = this._info.seals || [];
        for (var i = 0; i < s.length; i++) if (Number(s[i].idx) === idx) return s[i];
        return null;
    },
    // chữ ký trạng thái ⇒ đổi thì vẽ lại
    signature: function () {
        var s = this._info.seals || [], out = '';
        for (var i = 0; i < s.length; i++) out += (s[i].got ? 'g' : (OnlineGift.sealReady(s[i]) ? 'r' : 'l'));
        var w = this._info.week;
        if (w && w.tracks) for (var j = 0; j < w.tracks.length; j++) out += (w.tracks[j].got ? 'g' : (w.tracks[j].ready ? 'r' : 'l'));
        var b = this._info.bian;
        return out + (b ? b.slot : '-') + this._sel + (this._info.theme || '');
    },
    onInfo: function (d) {
        this._info = d;
        this._infoAt = Date.now();
        this._weekLb.setString(d.week_name || '');
        if (!this._anim) { this._sig = ''; this.tick(); }
    },
    sec: function () { return OnlineGift.localSec(); },

    // ---------- vẽ động ----------
    render: function () {
        if (!this._alive) return;
        this._dyn.removeAllChildren(true);
        this._refs = {};
        var i = this._info;
        this._weekLb.setString(i.week_name || '');
        this.renderSeals();
        this.renderDetail();
        this.renderWeek();
        this._sig = this.signature();
        this._lastSec = -1;
        this.tick();
    },
    // Ấn xếp đều 45° trên cung 270° (từ dưới-trái, theo kim đồng hồ qua đỉnh, tới dưới-phải); tiến độ nội suy theo mốc phút.
    ringAngle: function (minutes) {
        var M = [0, 5, 15, 30, 45, 60, 90], m = Math.max(0, Math.min(90, minutes));
        for (var k = 1; k < M.length; k++) {
            if (m <= M[k]) return 225 - 45 * (k - 1) - 45 * (m - M[k - 1]) / (M[k] - M[k - 1]);
        }
        return -45;
    },
    ringPos: function (minutes) {
        var a = this.ringAngle(minutes) * Math.PI / 180;
        return cc.p(330 + 140 * Math.cos(a), 340 + 140 * Math.sin(a));
    },
    renderSeals: function () {
        var s = this._info.seals || [], th = this.th(), self = this, dyn = this._dyn;
        var base = new cc.DrawNode();
        dyn.addChild(base, 0);
        // trung tâm
        base.drawDot(cc.p(330, 340), 92, cc.color(14, 10, 20, 215));
        OnlineGift.arc(base, 330, 340, 92, 0, 360, 3, OnlineGift.col(th.glow, 160));
        this._refs.timeLb = OnlineGift.label('00:00', 330, 352, 40, cc.color(255, 255, 255), dyn, cc.color(20, 8, 4));
        OnlineGift.label('/ 90:00', 330, 318, 18, OnlineGift.col(th.glow), dyn);
        OnlineGift.label('hôm nay', 330, 388, 14, cc.color(220, 210, 190), dyn);
        for (var k = 0; k < s.length; k++) {
            (function (seal) {
                var idx = Number(seal.idx), p = self.ringPos(Number(seal.min) || 0);
                var got = !!seal.got, ready = OnlineGift.sealReady(seal), sel = (self._sel === idx);
                var node = new cc.Node();
                node.setContentSize(80, 80);
                node.setAnchorPoint(0.5, 0.5);
                node.setPosition(p.x, p.y);
                dyn.addChild(node, 6);
                var art = OnlineGift.sprite(got || ready ? 'seal_on.png' : 'seal_off.png');
                if (art) {
                    art.setPosition(40, 40);
                    art.setScale(0.8);
                    if (got) art.setColor(cc.color(120, 220, 130));
                    else if (ready) art.setColor(OnlineGift.col(th.main));
                    node.addChild(art, 0);
                } else {
                    var d0 = new cc.DrawNode();
                    d0.drawDot(cc.p(40, 40), 38, got ? cc.color(60, 150, 70) : (ready ? OnlineGift.col(th.main) : cc.color(70, 70, 76)));
                    node.addChild(d0, 0);
                }
                if (sel) {
                    var ring = new cc.DrawNode();
                    OnlineGift.arc(ring, 40, 40, 44, 0, 360, 3, cc.color(255, 255, 255, 230));
                    node.addChild(ring, 1);
                }
                var nm = String(seal.name || '').toUpperCase();
                if (idx === 6) nm = 'BÍ';
                if (got) {
                    var ck = new cc.DrawNode();
                    ck.drawSegment(cc.p(26, 40), cc.p(37, 29), 3.5, cc.color(255, 255, 255));
                    ck.drawSegment(cc.p(37, 29), cc.p(56, 54), 3.5, cc.color(255, 255, 255));
                    node.addChild(ck, 4);
                } else {
                    OnlineGift.label(nm, 40, 40, nm.length > 3 ? 20 : 24, ready ? cc.color(255, 255, 255) : cc.color(190, 190, 195), node, null, 56);
                }
                OnlineGift.label((Number(seal.min) || 0) + '\'', 40, -10, 17, got ? cc.color(160, 240, 170) : (ready ? cc.color(255, 236, 150) : cc.color(200, 195, 185)), node);
                if (ready) {
                    node.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(0.55, 1.1), cc.scaleTo(0.55, 1.0))));
                    var dot = new cc.DrawNode();
                    dot.drawDot(cc.p(70, 70), 9, cc.color(235, 40, 40));
                    dot.drawCircle(cc.p(70, 70), 9, 0, 16, false, 1.5, cc.color(255, 255, 255));
                    node.addChild(dot, 8);
                }
                var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 80, 80);
                node.addChild(hit, 12);
                self.tap(hit, function () {
                    if (self._busy || self._anim) return;
                    self._sel = idx;
                    self.render();
                });
            })(s[k]);
        }
    },
    renderDetail: function () {
        var seal = this.seal(this._sel), dyn = this._dyn, th = this.th(), self = this;
        if (!seal) return;
        var idx = Number(seal.idx), min = Number(seal.min) || 0;
        var panel = new cc.DrawNode();
        OnlineGift.rect(panel, 570, 160, 430, 370, cc.color(10, 8, 16, 150), OnlineGift.col(th.glow, 140), 2);
        dyn.addChild(panel, 1);
        var cx = 785;
        var got = !!seal.got, ready = OnlineGift.sealReady(seal);
        var ttl = idx === 6 ? 'BÍ ẤN · ' + min + ' phút' : 'ẤN ' + String(seal.name || '').toUpperCase() + ' · ' + min + ' phút';
        OnlineGift.label(ttl, cx, 502, 26, OnlineGift.col(th.glow), dyn, cc.color(30, 10, 4), 400);
        var hint = '';
        if (got) hint = 'Đã nhận hôm nay';
        else if (ready) hint = idx === 6 ? 'Chọn 1 cuộn bí thuật — số phận quyết định!' : 'Chakra đã đủ — nhận quà ngay';
        else hint = 'Chưa đủ chakra';
        this._refs.hint = OnlineGift.label(hint, cx, 472, 17, got ? cc.color(160, 240, 170) : cc.color(255, 244, 220), dyn, null, 400);
        if (idx === 6) { this.renderBian(seal, cx, ready); return; }
        var rw = seal.rewards || [], n = rw.length, step = Math.min(110, 360 / Math.max(1, n));
        for (var i = 0; i < n; i++) OnlineGift.cell(rw[i], cx + (i - (n - 1) / 2) * step, 372, 1.0, dyn, 20, got);
        var by = 232;
        if (got) {
            this.btn(dyn, cx, by, 180, 52, 'Đã nhận', cc.color(60, 110, 70), cc.color(150, 230, 160), null, 22);
        } else if (ready) {
            this.btn(dyn, cx, by, 180, 52, 'NHẬN', OnlineGift.col(th.main), cc.color(255, 240, 200), function () { self.claim(idx); }, 24);
        } else {
            var b = this.btn(dyn, cx, by, 200, 52, 'Còn 00:00', cc.color(70, 70, 78), cc.color(150, 150, 160), null, 22);
            this._refs.cdBtn = b;
            this._refs.cdMin = min;
            this._refs.cdLb = b.getChildren()[b.getChildren().length - 1];
        }
    },
    renderBian: function (seal, cx, ready) {
        var dyn = this._dyn, self = this, th = this.th();
        var b = this._info.bian || { slot: -1, cards: null };
        var chosen = Number(b.slot);
        var done = !!seal.got || (chosen >= 0 && b.cards);
        this._cards = [];
        for (var s = 0; s < 3; s++) {
            (function (slot) {
                var x = cx + (slot - 1) * 135, y = 375;
                var node = new cc.Node();
                node.setContentSize(120, 170);
                node.setAnchorPoint(0.5, 0.5);
                node.setScale(0.85);
                node.setPosition(x, y);
                dyn.addChild(node, 6);
                self._cards[slot] = node;
                if (done && b.cards) {
                    self.cardFace(node, b.cards[slot], slot === chosen, slot !== chosen);
                } else {
                    self.cardBack(node, ready);
                    if (ready) {
                        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 120, 170);
                        node.addChild(hit, 12);
                        self.tap(hit, function () { self.pickCard(slot); });
                        node.runAction(cc.repeatForever(cc.sequence(cc.moveBy(0.7, cc.p(0, 6)), cc.moveBy(0.7, cc.p(0, -6)))));
                    }
                }
            })(s);
        }
        if (done && b.cards) {
            this._refs.hint.setString('Bạn chọn cuộn ' + (chosen + 1) + ' · hai cuộn còn lại là quà đã bỏ lỡ');
            this._refs.hint.setColor(cc.color(160, 240, 170));
        } else if (!ready) {
            var min = Number(seal.min) || 0;
            this._refs.cdMin = min;
            this._refs.hint.setString('Còn 00:00 nữa là mở cuộn');
            this._refs.cdLb = this._refs.hint;
        }
        // xem trước pool
        var pool = this._info.pool || [];
        if (pool.length) {
            OnlineGift.label('Có thể ra:', cx, 270, 15, cc.color(220, 210, 190), dyn);
            var n = Math.min(8, pool.length), st = Math.min(52, 400 / n);
            for (var i = 0; i < n; i++) OnlineGift.cell(pool[i], cx + (i - (n - 1) / 2) * st, 232, 0.42, dyn, 12);
        }
    },
    cardBack: function (node, ready) {
        var sp = OnlineGift.sprite('scroll_back.png');
        if (sp) { sp.setPosition(60, 85); node.addChild(sp, 0); if (!ready) sp.setColor(cc.color(150, 150, 150)); }
        else {
            var dn = new cc.DrawNode();
            OnlineGift.rect(dn, 6, 6, 108, 158, cc.color(110, 96, 140), cc.color(255, 235, 190), 3);
            node.addChild(dn, 0);
            OnlineGift.label('?', 60, 85, 60, cc.color(255, 235, 190), node);
        }
    },
    cardFace: function (node, reward, chosen, dim) {
        var sp = OnlineGift.sprite('scroll_front.png');
        if (sp) { sp.setPosition(60, 85); node.addChild(sp, 0); if (dim) sp.setColor(cc.color(160, 160, 160)); }
        else {
            var dn = new cc.DrawNode();
            OnlineGift.rect(dn, 6, 6, 108, 158, cc.color(236, 222, 186), cc.color(120, 80, 40), 3);
            node.addChild(dn, 0);
        }
        if (reward) {
            OnlineGift.cell(reward, 60, 100, 0.9, node, 20, dim);
            var nm = OnlineGift.label(OnlineGift.itemName(reward), 60, 28, 13, dim ? cc.color(220, 215, 205) : cc.color(255, 255, 255), node, null, 100);
            if (dim) nm.setOpacity(170);
        }
        if (chosen) {
            var g = new cc.DrawNode();
            OnlineGift.arc(g, 60, 85, 0, 0, 0, 1, cc.color(0, 0, 0, 0));
            OnlineGift.rect(g, 2, 2, 116, 166, cc.color(0, 0, 0, 0), cc.color(255, 220, 90), 4);
            node.addChild(g, 9);
        }
    },
    // lật: scaleX 1 → 0, đổi mặt, 0 → 1
    flipTo: function (slot, reward, chosen, dim, done) {
        var node = this._cards && this._cards[slot], self = this;
        if (!node || !this._alive) { if (done) done(); return; }
        node.stopAllActions();
        var base = node.getScale();
        node.runAction(cc.sequence(
            cc.scaleTo(0.18, 0, base),
            cc.callFunc(function () {
                if (!self._alive) return;
                node.removeAllChildren(true);
                self.cardFace(node, reward, chosen, dim);
            }),
            cc.scaleTo(0.18, base, base),
            cc.callFunc(function () { if (done) done(); })
        ));
    },

    // ---------- chuỗi tuần ----------
    renderWeek: function () {
        var w = this._info.week || { days: 0, tracks: [] }, dyn = this._dyn, th = this.th(), self = this;
        var fr = new cc.DrawNode();
        OnlineGift.rect(fr, 140, 74, 860, 78, cc.color(10, 8, 16, 170), OnlineGift.col(th.glow, 140), 2);
        dyn.addChild(fr, 1);
        OnlineGift.label('CHUỖI TU LUYỆN TUẦN', 245, 134, 17, OnlineGift.col(th.glow), dyn, null, 190);
        OnlineGift.label((w.days || 0) + '/7 ngày đủ 90 phút', 245, 112, 14, cc.color(255, 244, 220), dyn, null, 190);
        var dots = new cc.DrawNode();
        for (var d = 0; d < 7; d++) {
            var on = d < (w.days || 0);
            dots.drawDot(cc.p(165 + d * 28, 90), 9, on ? OnlineGift.col(th.main) : cc.color(60, 56, 66));
            dots.drawCircle(cc.p(165 + d * 28, 90), 9, 0, 14, false, 1.5, on ? cc.color(255, 240, 200) : cc.color(110, 104, 120));
        }
        dyn.addChild(dots, 2);
        var tr = w.tracks || [];
        for (var k = 0; k < tr.length && k < 3; k++) {
            (function (t, bi) {
                var bx = 350 + bi * 217, ready = !!t.ready && !t.got, got = !!t.got;
                var bd = new cc.DrawNode();
                OnlineGift.rect(bd, bx, 80, 207, 66, got ? cc.color(40, 80, 50, 200) : (ready ? OnlineGift.col(th.dark, 230) : cc.color(30, 26, 38, 200)),
                    ready ? cc.color(255, 235, 150) : OnlineGift.col(th.glow, 110), ready ? 3 : 1.5);
                dyn.addChild(bd, 2);
                OnlineGift.label(t.need + ' ngày', bx + 38, 126, 17, cc.color(255, 244, 220), dyn, null, 66);
                var stTxt = got ? 'ĐÃ NHẬN' : (ready ? 'NHẬN' : (Math.min(w.days || 0, t.need) + '/' + t.need));
                var stCol = got ? cc.color(160, 240, 170) : (ready ? cc.color(255, 236, 120) : cc.color(200, 195, 185));
                var sl = OnlineGift.label(stTxt, bx + 38, 98, 15, stCol, dyn, null, 66);
                if (ready) sl.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.5, 130), cc.fadeTo(0.5, 255))));
                var rw = t.rewards || [], n = Math.min(3, rw.length), st = n > 0 ? Math.min(46, 118 / n) : 46;
                for (var i = 0; i < n; i++) OnlineGift.cell(rw[i], bx + 120 + (i - (n - 1) / 2) * st, 118, 0.4, dyn, 12, got);
                if (ready) {
                    var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 207, 66);
                    hit.setPosition(bx, 80);
                    dyn.addChild(hit, 12);
                    self.tap(hit, function () { self.claimWeek(bi); });
                }
            })(tr[k], k);
        }
    },

    // ---------- cập nhật mỗi 0.25 s ----------
    tick: function () {
        if (!this._alive || !this._info) return;
        var info = this._info, max = Number(info.max_sec) || 5400, sec = this.sec(), th = this.th();
        if (!this._anim && this.signature() !== this._sig) { this.render(); return; }
        var key = Math.floor(sec);
        if (key !== this._lastSec) {
            this._lastSec = key;
            if (this._refs.timeLb) this._refs.timeLb.setString(OnlineGift.mmss(sec));
            var dn = this._ringNode;
            dn.clear();
            OnlineGift.arc(dn, 330, 340, 140, -45, 225, 7, cc.color(0, 0, 0, 130));
            var f = Math.max(0, Math.min(1, sec / max));
            if (f > 0.002) OnlineGift.arc(dn, 330, 340, 140, 225, this.ringAngle(sec / 60), 7, OnlineGift.col(th.main));
            if (this._refs.cdLb && this._refs.cdMin !== undefined) {
                var rest = this._refs.cdMin * 60 - sec;
                this._refs.cdLb.setString(this._refs.cdLb === this._refs.hint ? 'Còn ' + OnlineGift.mmss(rest) + ' nữa là mở cuộn' : 'Còn ' + OnlineGift.mmss(rest));
            }
            var left = (Number(info.next_reset) || 0) - OnlineGift.nowSec();
            this._resetLb.setString(left > 0 ? 'Làm mới sau ' + OnlineGift.hms(left) : '');
        }
    },

    // ---------- lệnh ----------
    claim: function (idx) {
        var self = this;
        if (this._busy) return;
        this._busy = true;
        var ok = OnlineGift.send('OnlineClaim', [idx], function (d, err) {
            self._busy = false;
            if (!self._alive) return;
            if (err || !d) { OnlineGift.flash(err || 'Không nhận được.'); self.render(); return; }
            self._info = d;
            if (d.got && d.got.length) OnlineGift.showGot(d.got);
            self.pickDefaultAfter(idx);
            self.render();
        });
        if (ok === false) this._busy = false;
    },
    pickDefaultAfter: function (idx) {
        var s = this._info.seals || [];
        for (var i = 0; i < s.length; i++) if (OnlineGift.sealReady(s[i])) { this._sel = s[i].idx; return; }
        this._sel = idx;
    },
    claimWeek: function (i) {
        var self = this;
        if (this._busy) return;
        this._busy = true;
        var ok = OnlineGift.send('OnlineWeekClaim', [i], function (d, err) {
            self._busy = false;
            if (!self._alive) return;
            if (err || !d) { OnlineGift.flash(err || 'Không nhận được.'); self.render(); return; }
            self._info = d;
            if (d.got && d.got.length) OnlineGift.showGot(d.got);
            self.render();
        });
        if (ok === false) this._busy = false;
    },
    pickCard: function (slot) {
        var self = this;
        if (this._busy || this._anim) return;
        this._busy = true;
        var ok = OnlineGift.send('OnlineClaim', [6, slot], function (d, err) {
            self._busy = false;
            if (!self._alive) return;
            if (err || !d) { OnlineGift.flash(err || 'Không nhận được.'); self.render(); return; }
            self._info = d;
            self.revealCards(d, slot);
        });
        if (ok === false) this._busy = false;
    },
    revealCards: function (d, slot) {
        var self = this, b = d.bian || {}, cards = b.cards;
        var chosen = (b.slot !== undefined && Number(b.slot) >= 0) ? Number(b.slot) : slot;
        if (!cards || !this._cards) { if (d.got) OnlineGift.showGot(d.got); this.render(); return; }
        this._anim = true;
        for (var c = 0; c < 3; c++) if (this._cards[c]) this._cards[c].stopAllActions();
        var others = [];
        for (var k = 0; k < 3; k++) if (k !== chosen) others.push(k);
        var finish = function () {
            if (!self._alive) return;
            self._anim = false;
            if (d.got && d.got.length) OnlineGift.showGot(d.got);
            self.render();
        };
        this.flipTo(chosen, cards[chosen], true, false, function () {
            if (!self._alive) return;
            self.runAction(cc.sequence(cc.delayTime(0.6), cc.callFunc(function () {
                if (!self._alive) return;
                self.flipTo(others[0], cards[others[0]], false, true, null);
                self.runAction(cc.sequence(cc.delayTime(0.35), cc.callFunc(function () {
                    if (!self._alive) return;
                    self.flipTo(others[1], cards[others[1]], false, true, function () {
                        if (!self._alive) return;
                        self.runAction(cc.sequence(cc.delayTime(1.0), cc.callFunc(finish)));
                    });
                })));
            })));
        });
    }
});
