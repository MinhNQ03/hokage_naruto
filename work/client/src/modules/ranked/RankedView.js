// J462 — ĐẤU HẠNG NHẪN GIẢ (client). Server: work/server/ranked.js · thiết kế docs/design/ranked/RANKED.md.
// Màn tự vẽ trên bảng 1136×640 (co theo màn), ảnh res/ranked/ (tools/ranked/gen_ranked_art.py).
// Bẫy đã gặp ở Huyết Nguyệt (J279b4/J436b) áp dụng ở đây: ảnh nạp xong MỚI dựng (Sprite width=0), kích thước
// gốc lấy từ SIZES, nút bắt chạm ở onTouchEnded (không lọt chạm xuống làng), không dùng cc.Menu/ScrollView
// (chia trang thay cuộn), chỉ 1 mô hình DragonBones (J424: 5 atlas 2048² ≈ 93 MB).
var Ranked = {
    IMG: 'res/ranked/',
    SIZES: {
        'bg_ranked.jpg': [1136, 640], 'panel.png': [96, 96], 'panel_hi.png': [96, 96], 'panel_dark.png': [96, 96],
        'bar_bg.png': [360, 26], 'bar_fill.png': [360, 26], 'chest.png': [80, 68], 'chest_open.png': [82, 92],
        'chest_light.png': [80, 70], 'chest_lock.png': [80, 68], 'ring.png': [256, 256], 'rays.png': [512, 512],
        'pedestal.png': [520, 120], 'btn_fight.png': [336, 120], 'btn_gold.png': [170, 54], 'btn_blue.png': [170, 54],
        'btn_gray.png': [170, 54], 'card_easy.png': [250, 300], 'card_even.png': [250, 300], 'card_hard.png': [250, 300],
        'crest_0.png': [256, 256], 'crest_1.png': [256, 256], 'crest_2.png': [256, 256], 'crest_3.png': [256, 256],
        'crest_4.png': [256, 256], 'crest_5.png': [256, 256]
    },
    // Màu bậc: thanh RP + chữ tên bậc.
    COLORS: [[230, 150, 90], [150, 210, 255], [255, 210, 90], [200, 130, 255], [255, 100, 80], [255, 200, 60]],
    view: null,
    _result: null,       // kết quả trận vừa đánh ⇒ hiện sau khi xem trận xong (về làng)
    _return: false,      // đang xem trận Đấu Hạng ⇒ về làng thì mở lại màn

    num: function (v) { return String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    files: function () {
        var out = [];
        for (var k in this.SIZES) out.push(this.IMG + k);
        return out;
    },
    flash: function (msg) {
        try { NumUnit.prompts(msg); } catch (e) { cc.log(msg); }
    },
    open: function () {
        var self = this;
        if (this.view) { try { this.view.close(); } catch (e) { /* bỏ */ } }
        try { Loading.add(); } catch (e) { /* bỏ */ }
        cc.loader.load(this.files(), function () {
            try { Loading.remove(); } catch (e) { /* bỏ */ }
            var scene = cc.director.getRunningScene();
            if (!scene) return;
            self.view = new RankedView();
            scene.addChild(self.view, 10000);
        });
    },
    // Thời lượng còn lại "12 ngày 4 giờ" / "3 giờ 20 phút".
    left: function (sec) {
        sec = Math.max(0, Math.floor(sec));
        var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
        if (d > 0) return d + ' ngày ' + h + ' giờ';
        if (h > 0) return h + ' giờ ' + m + ' phút';
        return m + ' phút';
    },
    ago: function (t) {
        var s = Math.max(0, Math.floor(Date.now() / 1000) - Number(t || 0));
        if (s < 60) return 'vừa xong';
        if (s < 3600) return Math.floor(s / 60) + ' phút trước';
        if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
        return Math.floor(s / 86400) + ' ngày trước';
    },
    errText: function (packet) {
        var e = (packet && (packet.error || packet)) || {};
        var m = String(e.msg || packet.msg || 'Không thực hiện được');
        return m.replace(/^Yêu cầu không hợp lệ:\s*/, '');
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
    // Lớp phủ nuốt mọi chạm (popup).
    blocker: function (parent, w, h, alpha) {
        var dim = new cc.LayerColor(cc.color(0, 0, 0, alpha === undefined ? 190 : alpha), w, h);
        parent.addChild(dim, 0);
        cc.eventManager.addListener({
            event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
            onTouchBegan: function () { return dim.isVisible(); }, onTouchMoved: function () { }, onTouchEnded: function () { }
        }, dim);
        return dim;
    },
    // Vào xem trận (biên bản server) — sau trận ReplayScene → bảng thắng/thua → về làng ⇒ MainScene mở lại Đấu Hạng.
    playReplay: function (fightData, seed, foe, result) {
        var replay = getVideoBattleRecData(fightData);
        if (!replay || typeof replay.bm !== 'string') throw new Error('Bad replay');
        var bm = BattleModle.getModleFromString(replay.bm.split(','));
        bm.replaydata = new ReplayData(bm);
        bm.replaydata.data = replay;
        bm.result = replay.result;
        bm.atk_name = gamePlayer.team_name;
        bm.atk_lv = gamePlayer.team_lv;
        bm.def_name = (foe && foe.player_name) || 'Đấu Hạng';
        bm.def_lv = (foe && foe.player_lv) || 1;
        bm.isAttackAvatar = true;
        bm.arenaFoeId = (foe && foe.fighter_id) || 1;
        bm.arenaSeed = seed;
        bm.arenaSettled = true;       // server đã chốt — ReplayScene KHÔNG gửi báo cáo kết quả
        bm.arenaReward = { gold: (result && result.gold) || 0 };
        bm.resetForReplay();
        Ranked._result = result || null;
        Ranked._return = true;
        MAINSCENE.currentViewStatus = MAINSCENE.RANKED_VIEW;
        var bg = Cache.pkBg || 'res/background/bg_1001.jpg';
        var resources = NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]);
        Loading.loadRes(resources, function () {
            var scene = new ReplayScene();
            scene.setReplayData(bg, bm, true, []);
            cc.director.runScene(scene);
        });
    },
    // MainScene.initView (về làng sau trận) — mở lại màn + hiện kết quả.
    resume: function (layer) {
        if (!Ranked._return) return;
        Ranked._return = false;
        MAINSCENE.currentViewStatus = null;
        layer.scheduleOnce(function () { Ranked.open(); }, 0.35);
    },
    // Thẻ thứ 3 ở màn chọn Đấu trường (ArenaLimitedView.ArenaModeView).
    canOpen: function () {
        return true;
    }
};

var RankedView = BaseLayer.extend({
    W: 1136, H: 640,

    ctor: function () {
        this._info = null;
        this._board = null;
        this._scope = 'all';
        this._page = 0;
        this._pending = false;
        this._closed = false;
        this._popup = null;
        this._arm = null;
        this._super();
    },

    initLayer: function () {
        this._super();
        var root = this._root = new cc.Node();
        root.setContentSize(this.W, this.H);
        root.setAnchorPoint(0.5, 0.5);
        root.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
        root.setScale(Math.min(cc.winSize.width / this.W, cc.winSize.height / this.H));
        this.addChild(root, 1);
        // nền phủ cả màn (kể cả viền ngoài bảng khi tỉ lệ màn khác 16:9)
        var under = new cc.LayerColor(cc.color(8, 6, 18, 255), cc.winSize.width, cc.winSize.height);
        this.addChild(under, 0);
        this.pic('bg_ranked.jpg', this.W / 2, this.H / 2, this.W, this.H, 0, root);
        this._content = new cc.Node();
        root.addChild(this._content, 2);
        this._top = new cc.Node();
        root.addChild(this._top, 50);
        this.request('RankedInfo', [], function (d) {
            this._info = d;
            this.render();
            if (Ranked._result) { var r = Ranked._result; Ranked._result = null; this.showResult(r); }
        });
    },

    // ---------------------------------------------------------------- công cụ vẽ
    pic: function (name, x, y, w, h, z, parent) {
        var sp = cc.Sprite.create(Ranked.IMG + name);
        if (!sp) return null;
        var nat = Ranked.SIZES[name] || [sp.width || 1, sp.height || 1];
        var sx = w ? w / nat[0] : (h ? h / nat[1] : 1);
        var sy = h ? h / nat[1] : sx;
        sp.setScale(sx, sy);
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, z || 0);
        return sp;
    },
    nine: function (name, x, y, w, h, z, parent) {
        var sp = null;
        try {
            sp = cc.Scale9Sprite.create(Ranked.IMG + name);
            sp.setCapInsets(cc.rect(22, 22, 52, 52));
            sp.setContentSize(w, h);
        } catch (e) { sp = null; }
        if (!sp) { sp = new cc.LayerColor(cc.color(14, 16, 34, 220), w, h); sp.setIgnoreAnchorPointForPosition(false); }
        sp.setAnchorPoint(0.5, 0.5);
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, z || 0);
        return sp;
    },
    label: function (text, x, y, size, color, parent, stroke, anchorX, z) {
        var l = new cc.LabelTTF(String(text === '' || text == null ? ' ' : text), 'Arial', size || 18);
        l.setPosition(x, y);
        if (anchorX !== undefined) l.setAnchorPoint(anchorX, 0.5);
        l.setColor(color || cc.color(255, 255, 255));
        if (stroke !== false) l.enableStroke(stroke || cc.color(10, 6, 20), Math.max(2, Math.round((size || 18) / 9)));
        (parent || this._content).addChild(l, z || 3);
        return l;
    },
    gold: function () { return cc.color(255, 222, 130); },
    tierColor: function (t) { var c = Ranked.COLORS[t] || Ranked.COLORS[0]; return cc.color(c[0], c[1], c[2]); },
    // Nút ảnh + nhãn, bắt chạm khi THẢ TAY (J436b).
    button: function (text, x, y, w, h, cb, kind, parent, size) {
        var self = this;
        var node = new cc.Node();
        node.setPosition(x, y);
        node._rkBtn = text || kind;
        (parent || this._content).addChild(node, 6);
        var file = kind === 'fight' ? 'btn_fight.png' : (kind === 'blue' ? 'btn_blue.png' : (kind === 'gray' ? 'btn_gray.png' : 'btn_gold.png'));
        var nat = Ranked.SIZES[file];
        var bw = kind === 'fight' ? w * nat[0] / 300 : w, bh = kind === 'fight' ? h * nat[1] / 84 : h;
        this.pic(file, 0, 0, bw, bh, 0, node);
        if (text) {
            var dark = kind === 'blue' ? cc.color(8, 24, 60) : (kind === 'gray' ? cc.color(30, 30, 36) : cc.color(90, 36, 0));
            this.label(text, 0, 0, size || Math.max(14, Math.min(30, Math.floor(h * 0.42))), cc.color(255, 250, 235), node, dark);
        }
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), w, h);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        node.addChild(hit, 9);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
            onTouchBegan: function (t) {
                if (!Ranked.touchHit(hit, t)) return false;
                node.setScale(0.95);
                return true;
            },
            onTouchEnded: function (t) {
                node.setScale(1);
                if (Ranked.touchHit(hit, t) && typeof cb === 'function' && !self._closed) cb.call(self);
            },
            onTouchCancelled: function () { node.setScale(1); }
        }), hit);
        return node;
    },
    // Vùng chạm trong suốt (thẻ, rương, dòng BXH).
    tap: function (x, y, w, h, cb, parent) {
        var self = this;
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), w, h);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        hit.setPosition(x, y);
        (parent || this._content).addChild(hit, 8);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
            onTouchBegan: function (t) { return Ranked.touchHit(hit, t); },
            onTouchEnded: function (t) { if (Ranked.touchHit(hit, t) && !self._closed) cb.call(self); }
        }), hit);
        return hit;
    },
    head: function (heroId, quality, x, y, box, parent) {
        var cands = [];
        try {
            var ic = Hero.getIconByHeroIdNQuality(heroId, quality || 1);
            // chỉ thử khung ảnh trong bảng (#…): tên trần "10100" làm trình duyệt đi tải file 404
            if (ic) cands.push(String(ic).charAt(0) === '#' ? String(ic) : '#' + ic);
        } catch (ignore) { /* thử tiếp */ }
        var h = Config.hero && Config.hero[heroId];
        if (h) cands.push('#head_' + h.icon + '.jpg');
        for (var i = 0; i < cands.length; i++) {
            var sp = cc.Sprite.create(cands[i]);
            if (sp && sp.width > 1 && sp.height > 1) {
                sp.setScale((box || 46) / Math.max(sp.width, sp.height));
                sp.setPosition(x, y);
                (parent || this._content).addChild(sp, 4);
                return sp;
            }
        }
        return null;
    },
    // Ảnh đại diện người chơi (icon gồm cả khung) — như thẻ đối thủ Đấu trường.
    avatar: function (icon, x, y, box, parent) {
        var id = Number(icon) || 10010;
        try {
            var sp = cc.Sprite.create(gamePlayer.getIcon(id));
            if (sp && sp.width > 1) {
                sp.setScale(box / Math.max(sp.width, sp.height) * 0.86);
                sp.setPosition(x, y);
                (parent || this._content).addChild(sp, 4);
                var fr = cc.Sprite.create(gamePlayer.getFrame(id));
                if (fr && fr.width > 1) { fr.setScale(box / Math.max(fr.width, fr.height)); fr.setPosition(x, y); (parent || this._content).addChild(fr, 5); }
                return sp;
            }
        } catch (e) { /* rơi xuống đầu ninja */ }
        return this.head(id % 100000, 1, x, y, box, parent);
    },
    crest: function (tier, x, y, size, parent, z) {
        return this.pic('crest_' + Math.max(0, Math.min(5, Number(tier) || 0)) + '.png', x, y, size, size, z || 4, parent);
    },
    bar: function (x, y, w, h, ratio, color, parent) {
        var bg = this.pic('bar_bg.png', x, y, w, h, 3, parent);
        var fill = this.pic('bar_fill.png', x - w / 2 + 2, y, Math.max(0.001, (w - 4) * Math.max(0, Math.min(1, ratio))), h - 6, 4, parent);
        if (fill) { fill.setAnchorPoint(0, 0.5); fill.setPosition(x - w / 2 + 2, y); fill.setColor(color); }
        return { bg: bg, fill: fill, w: w - 4, h: h - 6 };
    },
    setBar: function (b, ratio) {
        if (!b || !b.fill) return;
        b.fill.setScale(Math.max(0.001, b.w * Math.max(0, Math.min(1, ratio))) / 360, b.h / 26);
    },

    // ---------------------------------------------------------------- mạng
    request: function (cmd, args, cb, quiet) {
        if (this._pending) return;
        this._pending = true;
        var self = this;
        if (!quiet) { try { Loading.add(); } catch (e) { /* bỏ */ } }
        var done = function () { self._pending = false; if (!quiet) { try { Loading.remove(); } catch (e) { /* bỏ */ } } };
        var timeout = function () {
            if (self._closed || !self._pending) return;
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            done();
            Ranked.flash('Mất kết nối — thử lại.');
        };
        EventDispatcher.shared().addListener(cmd, function (c, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            if (self._closed) { done(); return; }
            self.unschedule(timeout);
            done();
            if (pkgReader.getPkgError(packet)) { Ranked.flash(Ranked.errText(packet)); return; }
            if (cb) cb.call(self, (packet && packet.data) || {});
        }, this);
        Netty.shared().sendPackage(cmd, args || []);
        this.scheduleOnce(timeout, cmd === 'RankedFight' || cmd === 'RankedRevenge' ? 40 : 15);
    },
    refresh: function (cb) {
        this.request('RankedInfo', [], function (d) { this._info = d; this.render(); if (cb) cb.call(this); }, true);
    },

    // ---------------------------------------------------------------- màn chính
    render: function () {
        var c = this._content;
        c.removeAllChildren(true);
        if (this._arm) { try { juggler.remove(this._arm); } catch (e) { /* bỏ */ } this._arm = null; this._armKey = null; }
        var d = this._info || {};
        this.drawTop(d);
        if (!d.enabled) return this.drawClosed('Đấu Hạng đang tạm đóng — hẹn bạn mùa sau!');
        if (!d.season) return this.drawClosed('Mùa 1 mở sau ' + Ranked.left(Number(d.start) - Number(d.now)));
        if (d.locked) return this.drawClosed('Cần cấp đội ' + d.min_lv + ' để vào Đấu Hạng');
        this.drawLeft(d);
        this.drawCenter(d);
        this.drawBoard();
        this.drawBottom(d);
    },
    drawClosed: function (msg) {
        this.nine('panel.png', this.W / 2, this.H / 2, 620, 200, 2);
        this.crest(5, this.W / 2, this.H / 2 + 40, 110);
        this.label(msg, this.W / 2, this.H / 2 - 50, 24, this.gold());
    },
    drawTop: function (d) {
        var t = this._top;
        t.removeAllChildren(true);
        // dải tiêu đề
        var band = new cc.LayerColor(cc.color(0, 0, 0, 120), this.W, 58);
        band.setPosition(0, this.H - 58);
        t.addChild(band, 0);
        var line = new cc.LayerColor(cc.color(222, 178, 92, 200), this.W, 2);
        line.setPosition(0, this.H - 59);
        t.addChild(line, 1);
        this.label('ĐẤU HẠNG NHẪN GIẢ', this.W / 2, this.H - 27, 30, this.gold(), t, cc.color(70, 30, 0));
        if (d.season) {
            this.label('MÙA ' + d.season, 150, this.H - 20, 20, cc.color(255, 255, 255), t, undefined, 0);
            this.label('Kết thúc sau ' + Ranked.left(Number(d.end) - Number(d.now)), 150, this.H - 42, 15, cc.color(255, 200, 140), t, undefined, 0);
        }
        this.button('', 44, this.H - 29, 56, 44, function () { this.close(); }, 'gray', t);
        this.label('‹', 42, this.H - 31, 36, cc.color(255, 255, 255), t, false, undefined, 10);
        this.button('LUẬT', this.W - 60, this.H - 29, 90, 42, function () { this.showRules(); }, 'blue', t, 17);
        var log = this.button('NHẬT KÝ', this.W - 170, this.H - 29, 110, 42, function () { this.showHistory(); }, 'blue', t, 17);
        if (Number(d.def_new) > 0) {
            var dot = new cc.LayerColor(cc.color(230, 40, 40), 22, 22);
            dot.setPosition(42, 8);
            log.addChild(dot, 20);
            this.label(String(Math.min(9, d.def_new)), 53, 19, 14, cc.color(255, 255, 255), log, false, undefined, 21);
        }
    },
    drawLeft: function (d) {
        var x = 190;
        this.nine('panel.png', x, 330, 340, 500, 1);
        var t = Number(d.tier) || 0;
        // tia sáng xoay phía sau huy hiệu (bậc Ám Bộ trở lên)
        if (t >= 3) {
            var rays = this.pic('rays.png', x, 470, 300, 300, 2);
            if (rays) { rays.setColor(this.tierColor(t)); rays.setOpacity(150); rays.runAction(cc.repeatForever(cc.rotateBy(18, 360))); }
        }
        var cr = this.crest(t, x, 470, 170);
        if (cr) cr.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(1.6, cr.getScaleX() * 1.04), cc.scaleTo(1.6, cr.getScaleX()))));
        this.label(d.tier_name || '', x, 365, 30, this.tierColor(t), null, cc.color(20, 8, 30));
        var hi = d.mark_hi;
        var lo = Number(d.mark_lo) || 0;
        var rpTxt = hi == null ? Ranked.num(d.rp) + ' RP' : Ranked.num(d.rp) + ' / ' + Ranked.num(hi) + ' RP';
        this.label(rpTxt, x, 332, 22, cc.color(255, 255, 255));
        var ratio = hi == null ? 1 : (Number(d.rp) - lo) / Math.max(1, hi - lo);
        this._mainBar = this.bar(x, 304, 290, 24, ratio, this.tierColor(t));
        this.label(Ranked.num(lo), x - 145, 284, 13, cc.color(200, 200, 215), null, undefined, 0);
        this.label(hi == null ? 'ĐỈNH' : Ranked.num(hi), x + 145, 284, 13, cc.color(200, 200, 215), null, undefined, 1);
        // thống kê
        var wl = Number(d.w) + Number(d.l);
        var rate = wl ? Math.round(Number(d.w) * 100 / wl) : 0;
        this.nine('panel_dark.png', x, 236, 300, 62, 2);
        this.label('Thắng ' + d.w + ' · Thua ' + d.l + ' · ' + rate + '%', x, 250, 16, cc.color(230, 235, 255));
        var st = Number(d.streak) || 0;
        this.label((st >= 2 ? 'Chuỗi thắng ' + st + '  ' : '') + 'Hạng #' + (d.rank || '-') + ' liên server · #' + (d.rank_sv || '-') + ' server', x, 225, 14, st >= 2 ? cc.color(255, 170, 80) : cc.color(190, 200, 225));
        // đường thăng bậc: 5 rương (Trung Nhẫn → Truyền Thuyết)
        this.label('ĐƯỜNG THĂNG BẬC', x, 186, 16, this.gold());
        var tiers = d.tiers || [];
        var claimed = d.claimed || [];
        var peakT = Number(d.peak_tier) || 0;
        for (var i = 1; i < tiers.length; i++) {
            var cx = x - 128 + (i - 1) * 64;
            var got = claimed.indexOf(i) >= 0, ready = !got && peakT >= i;
            this.crest(i, cx, 106, 30, null, 6);
            if (ready) {   // chờ NHẬN: tia vàng xoay sau rương vàng (Gemini) — nhìn là biết bấm
                var rr = this.pic('rays.png', cx, 142, 96, 96, 4);
                if (rr) { rr.setColor(cc.color(255, 205, 90)); rr.runAction(cc.repeatForever(cc.rotateBy(6, 360))); }
            }
            var ch = this.pic(got ? 'chest_open.png' : (ready ? 'chest.png' : 'chest_lock.png'), cx, 140, got ? 48 : 54, null, 5);
            if (ready && ch) ch.runAction(cc.repeatForever(cc.sequence(cc.moveBy(0.45, 0, 5), cc.moveBy(0.45, 0, -5))));
            this.label(['', 'Trung', 'Thượng', 'Ám Bộ', 'Kage', 'T.Thuyết'][i] || tiers[i].name, cx, 80, 12, ready ? cc.color(255, 230, 140) : cc.color(190, 190, 205), null, undefined, undefined, 6);
            (function (self, idx, isReady, isGot) {
                self.tap(cx, 125, 60, 90, function () { if (isReady) this.claim(idx); else this.showTierReward(idx, isGot); });
            })(this, i, ready, got);
        }
    },
    drawCenter: function (d) {
        var x = 568;
        // hào quang theo màu bậc sau lưng ninja + vòng sáng dưới chân
        var tc = this.tierColor(Number(d.tier) || 0);
        var aura = this.pic('rays.png', x, 330, 420, 420, 0);
        if (aura) { aura.setColor(tc); aura.setOpacity(110); aura.runAction(cc.repeatForever(cc.rotateBy(30, 360))); }
        this.pic('pedestal.png', x, 228, 330, 76, 1);
        var glow = this.pic('ring.png', x, 236, 300, 70, 1);
        if (glow) { glow.setColor(tc); glow.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(1.2, 120), cc.fadeTo(1.2, 255)))); }
        // mô hình ninja chủ lực (ninja đầu tiên của đội thủ)
        var lead = this.heroOf((d.def || [])[0]);
        if (lead) this.showModel(lead, x, 330);
        // đội thủ: 5 đầu ninja
        this.nine('panel_dark.png', x, 158, 330, 92, 2);
        this.label('ĐỘI THỦ · Lực ' + Ranked.num(d.def_power), x, 192, 15, this.gold());
        var ids = d.def || [];
        for (var i = 0; i < 5; i++) {
            var hx = x - 120 + i * 60;
            var fr = new cc.LayerColor(cc.color(255, 255, 255, 22), 52, 52);
            fr.setPosition(hx - 26, 128);
            this._content.addChild(fr, 3);
            var h = this.heroOf(ids[i]);
            if (h) this.head(h.id, this.qualityOf(h), hx, 154, 50);
        }
        this.button('ĐỘI CÔNG', x - 85, 84, 150, 46, function () { this.showTeam('atk'); }, 'blue', null, 17);
        this.button('ĐỘI THỦ', x + 85, 84, 150, 46, function () { this.showTeam('def'); }, 'blue', null, 17);
    },
    drawBottom: function (d) {
        var x = 568;
        this.button('ĐẤU HẠNG', x, 36, 270, 70, function () { this.showFoes(false); }, 'fight', null, 30);
        var left = Number(d.free) + Number(d.paid);
        var info = 'Lượt: ' + left + (Number(d.paid) ? ' (' + d.paid + ' đã mua)' : '') + ' · tích tối đa ' + d.stock_max;
        this.label(info, x + 300, 50, 15, left ? cc.color(220, 255, 220) : cc.color(255, 150, 140), null, undefined, 0.5);
        if (Number(d.buy_price) > 0) this.button('+ MUA LƯỢT ' + Ranked.num(d.buy_price) + ' KC', x + 300, 22, 190, 34, function () { this.buy(); }, 'gold', null, 13);
        else this.label('Đã mua tối đa hôm nay', x + 300, 22, 13, cc.color(200, 200, 210));
        this.label('Thắng +' + Ranked.num(d.win_gold) + ' vàng · Thua +' + Ranked.num(d.lose_gold) + ' vàng', x - 300, 36, 13, cc.color(210, 210, 225));
    },
    heroOf: function (id) {
        try { return gamePlayer.findHeroById(Number(id)); } catch (e) { return null; }
    },
    qualityOf: function (h) {
        try { return (h.quality && h.quality.quality) || 1; } catch (e) { return 1; }
    },
    showModel: function (hero, x, y) {
        var self = this;
        var key = null;
        try { key = Hero.getModelId(hero); } catch (e) { key = null; }
        if (!key) return;
        this._armKey = key;
        cc.loader.load(['res/character/skeleton_' + key + '.json', 'res/character/texture_' + key + '.json', 'res/character/texture_' + key + '.png'], function () {
            if (self._closed || self._armKey !== key || self._arm) return;
            try {
                var arm = DragonBonesNode.create('skeleton_' + key, 'texture_' + key, 'character_' + key);
                if (!arm) return;
                arm.setScale(1.5);
                arm.setPosition(x, y - 95);
                self._content.addChild(arm, 2);
                arm.gotoAndPlay('wait');
                self._arm = arm;
            } catch (e) { /* thiếu mô hình ⇒ chỉ bệ */ }
        });
    },

    // ---------------------------------------------------------------- BXH (chia trang 7 dòng, dòng TÔI ghim)
    drawBoard: function () {
        var x = 946, top = 548;
        this.nine('panel.png', x, 330, 360, 500, 1);
        var self = this;
        var tabs = [['all', 'LIÊN SERVER'], ['server', 'SERVER']];
        for (var i = 0; i < tabs.length; i++) {
            (function (key, name, tx) {
                self.button(name, tx, top, 150, 40, function () { this._scope = key; this._page = 0; this._boardData = null; this.drawBoard(); }, key === self._scope ? 'gold' : 'gray', null, 15);
            })(tabs[i][0], tabs[i][1], x - 80 + i * 160);
        }
        if (!this._boardData || this._boardData.scope !== this._scope) {
            if (!this._boardLoading) {
                this._boardLoading = true;
                var scope = this._scope;
                this.request('RankedBoard', [scope], function (dd) { this._boardLoading = false; this._boardData = dd; this.render(); }, true);
                this.scheduleOnce(function () { self._boardLoading = false; }, 5);
            }
            this.label('Đang tải…', x, 330, 16, cc.color(200, 200, 210));
            return;
        }
        var data = this._boardData;
        var rows = data.rows || [];
        var per = 7, pages = Math.max(1, Math.ceil(rows.length / per));
        this._page = Math.max(0, Math.min(pages - 1, this._page));
        var y0 = top - 52;
        if (!rows.length) this.label('Chưa có ai — hãy là người đầu tiên!', x, 360, 15, cc.color(200, 200, 210));
        for (var k = 0; k < per; k++) {
            var r = rows[this._page * per + k];
            if (!r) break;
            this.boardRow(r, x, y0 - k * 50, r.pid === (data.mine && data.mine.pid));
        }
        if (pages > 1) {
            this.button('‹', x - 120, 126, 50, 34, function () { this._page -= 1; this.render(); }, 'gray', null, 22);
            this.label((this._page + 1) + '/' + pages, x, 126, 15, cc.color(220, 220, 230));
            this.button('›', x + 120, 126, 50, 34, function () { this._page += 1; this.render(); }, 'gray', null, 22);
        }
        if (data.mine) this.boardRow(data.mine, x, 96, true, true);
        // ít người ⇒ chỗ trống hiện quà top mùa (động lực leo top)
        if (rows.length <= 4) {
            var tr = (this._info && this._info.top_reward) || [];
            var yy = y0 - Math.max(1, rows.length) * 50 - 30;
            this.label('QUÀ TOP CUỐI MÙA (từ Kage)', x, yy, 15, this.gold());
            for (var q = 0; q < tr.length; q++) {
                var kc = 0;
                for (var z = 0; z < tr[q].reward.length; z++) if (tr[q].reward[z][0] === 4) kc += tr[q].reward[z][2];
                this.label('Hạng ' + tr[q].rank + ':  +' + Ranked.num(kc) + ' KC', x, yy - 28 - q * 26, 15, [cc.color(255, 215, 80), cc.color(215, 225, 240), cc.color(235, 160, 90)][q] || cc.color(230, 230, 230));
            }
        }
    },
    boardRow: function (r, x, y, mine, pinned) {
        this.nine(mine ? 'panel_hi.png' : 'panel_dark.png', x, y, 336, 46, 2);
        var medal = [null, cc.color(255, 210, 60), cc.color(210, 220, 235), cc.color(230, 150, 80)][r.rank] || null;
        this.label(pinned ? 'TÔI' : '#' + r.rank, x - 150, y, r.rank <= 3 && !pinned ? 22 : 16, medal || cc.color(230, 230, 240), null, undefined, 0);
        if (pinned) this.label('#' + r.rank, x - 150, y - 14, 11, cc.color(230, 230, 240), null, false, 0);
        this.avatar(r.icon, x - 96, y, 38);
        this.label(String(r.name || 'Nhẫn giả').slice(0, 14), x - 70, y + 8, 15, cc.color(255, 255, 255), null, undefined, 0);
        this.label('S' + r.server_id + ' · ' + r.tier_name, x - 70, y - 11, 12, this.tierColor(r.tier), null, undefined, 0);
        this.crest(r.tier, x + 92, y, 34);
        this.label(Ranked.num(r.rp), x + 160, y, 17, this.gold(), null, undefined, 1);
    },

    // ---------------------------------------------------------------- popup chung
    popup: function (w, h, title) {
        this.closePopup();
        var p = this._popup = new cc.Node();
        this._root.addChild(p, 100);
        Ranked.blocker(p, this.W, this.H, 200);
        var box = this.nine('panel.png', this.W / 2, this.H / 2, w, h, 1, p);
        if (title) this.label(title, this.W / 2, this.H / 2 + h / 2 - 30, 24, this.gold(), p, cc.color(60, 25, 0), undefined, 5);
        this.button('✕', this.W / 2 + w / 2 - 30, this.H / 2 + h / 2 - 30, 46, 40, function () { this.closePopup(); }, 'gray', p, 20);
        return p;
    },
    closePopup: function () {
        if (this._popup) { this._popup.removeFromParent(true); this._popup = null; }
    },

    // ---------------------------------------------------------------- chọn đối thủ
    showFoes: function (refresh) {
        var d = this._info || {};
        if (!refresh && Number(d.free) + Number(d.paid) <= 0) {
            Ranked.flash(Number(d.buy_price) > 0 ? 'Hết lượt — bấm "+ MUA LƯỢT" hoặc chờ 00:00' : 'Hết lượt hôm nay — quay lại sau 00:00');
            return;
        }
        this.request('RankedOpponents', [refresh ? 1 : 0], function (r) { this._foes = r; this.drawFoes(); });
    },
    drawFoes: function () {
        var r = this._foes || {};
        var p = this.popup(1080, 560, 'CHỌN ĐỐI THỦ');
        var fs = r.fighters || [];
        var files = ['card_easy.png', 'card_even.png', 'card_hard.png'];
        var accents = [cc.color(120, 230, 150), cc.color(130, 190, 255), cc.color(255, 140, 100)];
        for (var i = 0; i < fs.length && i < 3; i++) {
            var f = fs[i], cx = this.W / 2 - 340 + i * 340, cy = this.H / 2 + 10;
            var s = Number(f.slot) || i;
            this.pic(files[s] || files[1], cx, cy, 300, 380, 2, p);
            this.label(f.slot_name || '', cx, cy + 168, 22, cc.color(255, 255, 255), p, cc.color(0, 0, 0), undefined, 5);
            this.crest(f.tier, cx - 96, cy + 112, 64, p, 5);
            this.avatar(f.icon, cx + 10, cy + 112, 64, p);
            this.label(String(f.player_name || '').slice(0, 14), cx, cy + 62, 18, cc.color(255, 255, 255), p, undefined, undefined, 5);
            this.label((f.real ? 'S' + f.server_id + ' · ' : 'Ảnh Phân Thân · ') + f.tier_name + ' · ' + Ranked.num(f.rp) + ' RP', cx, cy + 38, 13, this.tierColor(f.tier), p, undefined, undefined, 5);
            this.label('Lực chiến ' + Ranked.num(f.fight_value), cx, cy + 14, 15, this.gold(), p, undefined, undefined, 5);
            var hs = f.heroes || [];
            for (var k = 0; k < 5 && k < hs.length; k++) this.head(hs[k].hero_id, hs[k].quality, cx - 104 + k * 52, cy - 26, 46, p);
            this.label('THẮNG  +' + f.win_rp + ' RP', cx, cy - 76, 22, accents[s] || accents[1], p, cc.color(0, 0, 0), undefined, 5);
            this.label(f.lose_rp > 0 ? 'Thua  −' + f.lose_rp + ' RP' : 'Thua  không mất RP', cx, cy - 104, 16, cc.color(255, 180, 170), p, undefined, undefined, 5);
            (function (self, foe) {
                self.button('KHIÊU CHIẾN', cx, cy - 150, 200, 52, function () { this.fight(foe); }, 'gold', p, 20);
            })(this, f);
        }
        var refreshTxt = Number(r.refresh_left) > 0 ? 'ĐỔI ĐỐI THỦ (miễn phí ' + r.refresh_left + ')' : 'ĐỔI ĐỐI THỦ (' + r.refresh_kc + ' KC)';
        this.button(refreshTxt, this.W / 2 - 160, this.H / 2 - 240, 280, 44, function () { this.showFoes(true); }, 'blue', p, 15);
        var d = this._info || {};
        this.label('Đội công: lực ' + Ranked.num(d.atk_power), this.W / 2 + 110, this.H / 2 - 240, 16, cc.color(230, 230, 240), p, undefined, undefined, 5);
        this.button('ĐỔI ĐỘI', this.W / 2 + 280, this.H / 2 - 240, 120, 44, function () { this.showTeam('atk'); }, 'gold', p, 15);
    },
    fight: function (foe, revengeId) {
        var cmd = revengeId ? 'RankedRevenge' : 'RankedFight';
        var args = revengeId ? [revengeId] : [foe.fighter_id, foe.slot];
        this.request(cmd, args, function (res) {
            this.closePopup();
            var f = res.foe || foe || {};
            if (res.fight_data) {
                try { Ranked.playReplay(res.fight_data, res.seed, f, res); this._leaving = true; return; }
                catch (e) { /* biên bản hỏng ⇒ hiện kết quả luôn */ }
            }
            this.refresh(function () { this.showResult(res); });
        });
    },

    // ---------------------------------------------------------------- kết quả trận (thanh RP chạy + mừng lên bậc)
    showResult: function (res) {
        var self = this;
        var p = this.popup(620, 430, null);
        var win = Number(res.isWin) === 1;
        this.label(win ? 'CHIẾN THẮNG' : 'THẤT BẠI', this.W / 2, this.H / 2 + 175, 40, win ? cc.color(255, 220, 90) : cc.color(200, 200, 215), p, win ? cc.color(120, 40, 0) : cc.color(20, 20, 30), undefined, 5);
        var t0 = Number(res.tier_before) || 0, t1 = Number(res.tier_after) || 0;
        var cr = this.crest(t0, this.W / 2, this.H / 2 + 70, 140, p, 5);
        var name = this.label(res.tier_name_before || '', this.W / 2, this.H / 2 - 18, 24, this.tierColor(t0), p, undefined, undefined, 5);
        var delta = Number(res.delta) || 0;
        var dl = this.label((delta > 0 ? '+' : '') + delta + ' RP' + (delta === 0 && !win ? ' (sàn bậc)' : ''), this.W / 2, this.H / 2 - 52, 28, delta > 0 ? cc.color(140, 255, 160) : (delta < 0 ? cc.color(255, 140, 130) : cc.color(200, 200, 215)), p, undefined, undefined, 5);
        var rp = this.label(Ranked.num(res.rp_before) + ' RP', this.W / 2, this.H / 2 - 86, 18, cc.color(255, 255, 255), p, undefined, undefined, 5);
        var b = this.bar(this.W / 2, this.H / 2 - 112, 420, 24, 0, this.tierColor(t0), p);
        var d = this._info || {};
        var lohi = function (v) {
            var lo = 0, hi = null, tiers = d.tiers || [];
            for (var i = 0; i < tiers.length; i++) for (var j = 0; j < tiers[i].divs.length; j++) {
                var m = tiers[i].divs[j];
                if (m <= v) lo = m; else if (hi === null) hi = m;
            }
            return [lo, hi];
        };
        var r0 = Number(res.rp_before) || 0, r1 = Number(res.rp_after) || 0;
        var setRp = function (v) {
            var q = lohi(v);
            self.setBar(b, q[1] === null ? 1 : (v - q[0]) / Math.max(1, q[1] - q[0]));
            rp.setString(Ranked.num(v) + ' RP');
        };
        setRp(r0);
        var extra = [];
        if (Number(res.streak) >= 2 && win) extra.push('Chuỗi thắng ' + res.streak);
        if (res.gold) extra.push('+' + Ranked.num(res.gold) + ' vàng');
        if (Number(res.def_delta)) extra.push('Đối thủ ' + (res.def_delta > 0 ? '+' : '') + res.def_delta + ' RP');
        this.label(extra.join(' · ') || ' ', this.W / 2, this.H / 2 - 146, 15, cc.color(220, 220, 235), p, undefined, undefined, 5);
        this.button('TIẾP TỤC', this.W / 2, this.H / 2 - 186, 200, 50, function () { this.closePopup(); this.render(); }, 'gold', p, 20);
        // chạy số RP trong 1,2 s
        var steps = 30, k = 0;
        this.schedule(function tick() {
            k += 1;
            setRp(Math.round(r0 + (r1 - r0) * k / steps));
            if (k >= steps) {
                self.unschedule(tick);
                if (res.tier_name && res.tier_name !== res.tier_name_before) {
                    name.setString(res.tier_name);
                    name.setColor(self.tierColor(t1));
                    if (cr) { cr.removeFromParent(true); }
                    var c2 = self.crest(t1, self.W / 2, self.H / 2 + 70, 140, p, 5);
                    if (c2) { var s = c2.getScaleX(); c2.setScale(s * 1.6); c2.runAction(cc.scaleTo(0.35, s).easing(cc.easeBackOut())); }
                    setRp(r1);
                }
                if (Number(res.tier_up) === 1) self.celebrate(t1, res.tier_name);
            }
        }, 0.04);
    },
    celebrate: function (tier, tierName) {
        var self = this;
        var p = new cc.Node();
        this._root.addChild(p, 200);
        Ranked.blocker(p, this.W, this.H, 215);
        var rays = this.pic('rays.png', this.W / 2, this.H / 2 + 40, 760, 760, 1, p);
        if (rays) { rays.setColor(this.tierColor(tier)); rays.runAction(cc.repeatForever(cc.rotateBy(10, 360))); }
        var ring = this.pic('ring.png', this.W / 2, this.H / 2 + 40, 300, 300, 2, p);
        if (ring) { ring.setColor(this.tierColor(tier)); ring.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(0.8, ring.getScaleX() * 1.25), cc.scaleTo(0.8, ring.getScaleX())))); }
        var c = this.crest(tier, this.W / 2, this.H / 2 + 40, 250, p, 3);
        if (c) { var s = c.getScaleX(); c.setScale(0.1); c.runAction(cc.scaleTo(0.55, s).easing(cc.easeBackOut())); }
        this.label('THĂNG BẬC!', this.W / 2, this.H / 2 + 215, 46, cc.color(255, 230, 120), p, cc.color(110, 40, 0), undefined, 5);
        this.label(String(tierName || '').toUpperCase(), this.W / 2, this.H / 2 - 120, 38, this.tierColor(tier), p, cc.color(20, 8, 30), undefined, 5);
        this.label('Quà thăng bậc đã mở trên ĐƯỜNG THĂNG BẬC', this.W / 2, this.H / 2 - 165, 18, cc.color(240, 240, 250), p, undefined, undefined, 5);
        this.button('TUYỆT VỜI', this.W / 2, this.H / 2 - 225, 220, 56, function () { p.removeFromParent(true); }, 'fight', p, 22);
    },

    // ---------------------------------------------------------------- quà bậc
    claim: function (tier) {
        this.request('RankedClaim', [tier], function (d) {
            this._info = d;
            this.render();
            this.showGot(d.got || [], 'QUÀ THĂNG BẬC');
        });
    },
    rewardText: function (r) {
        var t = Number(r.type !== undefined ? r.type : r[0]), id = Number(r.item_id !== undefined ? r.item_id : r[1]), n = Number(r.amount !== undefined ? r.amount : r[2]);
        if (t === 4) return Ranked.num(n) + ' Kim cương';
        if (t === 3) return Ranked.num(n) + ' Vàng';
        if (t === 5) return Ranked.num(n) + ' Thể lực';
        var name = '';
        try { name = (Config.item[id] && Config.item[id].name) || ''; } catch (e) { name = ''; }
        return (name || ('Vật phẩm ' + id)) + ' ×' + n;
    },
    showGot: function (list, title) {
        var p = this.popup(520, 120 + list.length * 40, title);
        for (var i = 0; i < list.length; i++) this.label(this.rewardText(list[i]), this.W / 2, this.H / 2 + (list.length - 1) * 20 - i * 40 - 8, 20, cc.color(255, 240, 200), p, undefined, undefined, 5);
    },
    showTierReward: function (tier, got) {
        var d = this._info || {};
        var t = (d.tiers || [])[tier] || {};
        var up = t.up || [], ss = t.season || [];
        var p = this.popup(560, 170 + (up.length + ss.length) * 30, t.name);
        var y = this.H / 2 + (up.length + ss.length) * 15 + 20;
        this.label(got ? 'Đã nhận quà thăng bậc' : 'Đạt ' + t.name + ' (' + t.divs[0] + ' RP) để mở:', this.W / 2, y, 16, cc.color(220, 220, 235), p, undefined, undefined, 5);
        for (var i = 0; i < up.length; i++) this.label('• ' + this.rewardText(up[i]), this.W / 2, y - 30 - i * 30, 17, cc.color(255, 236, 190), p, undefined, undefined, 5);
        var y2 = y - 40 - up.length * 30;
        this.label('Quà cuối mùa nếu bậc cao nhất là ' + t.name + ':', this.W / 2, y2, 15, cc.color(200, 210, 235), p, undefined, undefined, 5);
        for (var j = 0; j < ss.length; j++) this.label('• ' + this.rewardText(ss[j]), this.W / 2, y2 - 28 - j * 28, 16, cc.color(220, 230, 255), p, undefined, undefined, 5);
    },

    // ---------------------------------------------------------------- mua lượt
    buy: function () {
        this.request('RankedBuy', [], function (d) { this._info = d; this.render(); Ranked.flash('Đã mua thêm 1 lượt Đấu Hạng'); });
    },

    // ---------------------------------------------------------------- chọn đội (chia trang 12 ninja)
    showTeam: function (side) {
        var d = this._info || {};
        var all = [];
        var heros = gamePlayer.getHeros || {};
        for (var k in heros) { var h = heros[k]; if (h && h.id) all.push(h); }
        all.sort(function (a, b) { return (b.getPower ? b.getPower() : 0) - (a.getPower ? a.getPower() : 0); });
        this._teamSide = side;
        this._teamAll = all;
        this._teamPick = ((side === 'def' ? d.def : d.atk) || []).slice(0, 5);
        this._teamPage = 0;
        this.drawTeam();
    },
    drawTeam: function () {
        var side = this._teamSide;
        var p = this.popup(900, 560, side === 'def' ? 'ĐỘI THỦ — người khác đánh bạn sẽ gặp đội này' : 'ĐỘI CÔNG — đội ra trận khi bạn khiêu chiến');
        var pick = this._teamPick, all = this._teamAll;
        var power = 0, self = this;
        // 5 ô đã chọn
        for (var i = 0; i < 5; i++) {
            var sx = this.W / 2 - 240 + i * 120, sy = this.H / 2 + 170;
            var slot = new cc.LayerColor(cc.color(255, 220, 140, 40), 86, 86);
            slot.setPosition(sx - 43, sy - 43);
            p.addChild(slot, 2);
            var h = this.heroOf(pick[i]);
            if (h) {
                power += h.getPower ? h.getPower() : 0;
                this.head(h.id, this.qualityOf(h), sx, sy, 80, p);
                (function (id) { self.tap(sx, sy, 86, 86, function () { this._teamPick.splice(this._teamPick.indexOf(id), 1); this.drawTeam(); }, p); })(h.id);
            } else this.label(String(i + 1), sx, sy, 26, cc.color(255, 255, 255, 120), p, false, undefined, 3);
        }
        this.label('Lực chiến ' + Ranked.num(power) + ' · chạm ninja để thêm/bỏ (tối đa 5)', this.W / 2, this.H / 2 + 108, 16, this.gold(), p, undefined, undefined, 5);
        // lưới ninja sở hữu: 2 hàng × 6, chia trang
        var per = 12, pages = Math.max(1, Math.ceil(all.length / per));
        this._teamPage = Math.max(0, Math.min(pages - 1, this._teamPage));
        for (var k = 0; k < per; k++) {
            var hero = all[this._teamPage * per + k];
            if (!hero) break;
            var gx = this.W / 2 - 330 + (k % 6) * 132, gy = this.H / 2 + 20 - Math.floor(k / 6) * 132;
            var on = pick.indexOf(hero.id) >= 0;
            var cell = new cc.LayerColor(on ? cc.color(255, 200, 80, 120) : cc.color(255, 255, 255, 20), 104, 120);
            cell.setPosition(gx - 52, gy - 66);
            p.addChild(cell, 2);
            this.head(hero.id, this.qualityOf(hero), gx, gy + 6, 84, p);
            this.label(Ranked.num(hero.getPower ? hero.getPower() : 0), gx, gy - 52, 13, on ? cc.color(255, 240, 180) : cc.color(220, 220, 230), p, undefined, undefined, 5);
            (function (id) {
                self.tap(gx, gy, 104, 120, function () {
                    var at = this._teamPick.indexOf(id);
                    if (at >= 0) this._teamPick.splice(at, 1);
                    else if (this._teamPick.length < 5) this._teamPick.push(id);
                    else { Ranked.flash('Tối đa 5 ninja — chạm ô trên để bỏ bớt'); return; }
                    this.drawTeam();
                }, p);
            })(hero.id);
        }
        if (pages > 1) {
            this.button('‹', this.W / 2 - 400, this.H / 2 - 45, 50, 60, function () { this._teamPage -= 1; this.drawTeam(); }, 'gray', p, 26);
            this.button('›', this.W / 2 + 400, this.H / 2 - 45, 50, 60, function () { this._teamPage += 1; this.drawTeam(); }, 'gray', p, 26);
            this.label((this._teamPage + 1) + '/' + pages, this.W / 2, this.H / 2 - 222, 15, cc.color(220, 220, 230), p, undefined, undefined, 5);
        }
        this.button('LƯU ĐỘI HÌNH', this.W / 2, this.H / 2 - 240 + 0, 220, 48, function () {
            if (!this._teamPick.length) { Ranked.flash('Chọn ít nhất 1 ninja'); return; }
            this.request('RankedLineup', [side, this._teamPick.join(',')], function (d) {
                this._info = d; this.closePopup(); this.render(); Ranked.flash('Đã lưu đội hình');
            });
        }, 'gold', p, 18);
    },

    // ---------------------------------------------------------------- nhật ký (công + thủ), xem lại, phục thù
    showHistory: function () {
        this.request('RankedHistory', [], function (d) {
            this._hist = d.history || [];
            this._histPage = 0;
            if (this._info) this._info.def_new = 0;
            this.drawTop(this._info || {});
            this.drawHistory();
        });
    },
    drawHistory: function () {
        var rows = this._hist || [];
        var p = this.popup(900, 560, 'NHẬT KÝ ĐẤU HẠNG');
        var per = 6, pages = Math.max(1, Math.ceil(rows.length / per));
        this._histPage = Math.max(0, Math.min(pages - 1, this._histPage));
        if (!rows.length) this.label('Chưa có trận nào mùa này.', this.W / 2, this.H / 2, 18, cc.color(210, 210, 225), p, undefined, undefined, 5);
        for (var k = 0; k < per; k++) {
            var h = rows[this._histPage * per + k];
            if (!h) break;
            var y = this.H / 2 + 175 - k * 70;
            this.nine(h.win ? 'panel_hi.png' : 'panel_dark.png', this.W / 2, y, 840, 62, 2, p);
            this.label(h.as_def ? 'PHÒNG THỦ' : (h.revenge ? 'PHỤC THÙ' : 'TẤN CÔNG'), this.W / 2 - 400, y + 10, 14, h.as_def ? cc.color(150, 200, 255) : cc.color(255, 200, 120), p, undefined, 0, 5);
            this.label(Ranked.ago(h.t), this.W / 2 - 400, y - 12, 12, cc.color(190, 190, 205), p, undefined, 0, 5);
            var foe = h.foe || {};
            this.avatar(foe.icon, this.W / 2 - 270, y, 46, p);
            this.label(String(foe.name || 'Nhẫn giả').slice(0, 16), this.W / 2 - 238, y + 10, 16, cc.color(255, 255, 255), p, undefined, 0, 5);
            this.label((foe.real ? 'S' + foe.server_id : 'Ảnh Phân Thân') + ' · ' + Ranked.num(foe.rp) + ' RP', this.W / 2 - 238, y - 12, 12, cc.color(200, 205, 225), p, undefined, 0, 5);
            this.label(h.win ? 'THẮNG' : 'THUA', this.W / 2 + 20, y, 22, h.win ? cc.color(140, 255, 160) : cc.color(255, 140, 130), p, undefined, undefined, 5);
            this.label((h.delta >= 0 ? '+' : '') + h.delta + ' RP', this.W / 2 + 120, y, 18, h.delta >= 0 ? cc.color(140, 255, 160) : cc.color(255, 140, 130), p, undefined, undefined, 5);
            (function (self, row, yy) {
                if (row.rec) self.button('XEM LẠI', self.W / 2 + 255, yy, 110, 40, function () { this.replayNote(row); }, 'blue', p, 15);
                if (row.can_revenge) self.button('PHỤC THÙ', self.W / 2 + 370, yy, 110, 40, function () { this.fight(row.foe, row.id); }, 'gold', p, 15);
            })(this, h, y);
        }
        if (pages > 1) {
            this.button('‹', this.W / 2 - 80, this.H / 2 - 240, 60, 40, function () { this._histPage -= 1; this.drawHistory(); }, 'gray', p, 24);
            this.label((this._histPage + 1) + '/' + pages, this.W / 2, this.H / 2 - 240, 16, cc.color(220, 220, 230), p, undefined, undefined, 5);
            this.button('›', this.W / 2 + 80, this.H / 2 - 240, 60, 40, function () { this._histPage += 1; this.drawHistory(); }, 'gray', p, 24);
        }
    },
    replayNote: function (row) {
        this.request('RankedReplay', [row.id], function (d) {
            try {
                Ranked.playReplay(d.fight_data, 0, row.as_def ? { player_name: (row.foe || {}).name, player_lv: (row.foe || {}).lv, fighter_id: (row.foe || {}).pid } : row.foe, null);
                this._leaving = true;
            } catch (e) { Ranked.flash('Trận này không còn biên bản xem lại'); }
        });
    },

    // ---------------------------------------------------------------- luật
    showRules: function () {
        var d = this._info || {};
        var p = this.popup(940, 580, 'LUẬT ĐẤU HẠNG');
        var lines = [
            '• Mỗi mùa ' + Math.round((Number(d.end) - Number(d.start)) / 86400 || 14) + ' ngày. Leo bậc bằng RP: Hạ Nhẫn → Trung Nhẫn → Thượng Nhẫn → Ám Bộ → Kage → Truyền Thuyết.',
            '• Mỗi lượt chọn 1 trong 3 đối thủ: DỄ (ít RP), CÂN SỨC, THỬ THÁCH (nhiều RP). Số RP thắng/thua ghi sẵn trên thẻ.',
            '• Đối thủ là người chơi thật mọi server; không có ai đúng sức thì gặp Ảnh Phân Thân (đội thật được chỉnh theo bậc).',
            '• Thắng liên tiếp được thưởng chuỗi (+4/+8/+12 RP). Đã chạm bậc lớn nào thì RP không rơi dưới mốc bậc đó.',
            '• Bị đánh khi vắng mặt chỉ mất một nửa và tối đa 60 RP/ngày; phòng thủ thắng được tối đa 40 RP/ngày.',
            '• Bị đánh thua ⇒ PHỤC THÙ trong Nhật ký: thắng được ×1,25 RP (mỗi trận một lần).',
            '• ' + d.daily + ' lượt miễn phí/ngày, tích tối đa ' + d.stock_max + ' lượt. Mua thêm tối đa ' + d.buy_max + ' lượt/ngày.',
            '• Quà THĂNG BẬC: nhận một lần mỗi mùa trên Đường thăng bậc.',
            '• Quà CUỐI MÙA (thư) theo bậc CAO NHẤT đạt được trong mùa (cần đánh ≥ 5 trận) + top 1–3 liên server (từ Kage).',
            '• Mùa mới: RP = một nửa RP cũ (tối đa 825 — Ám Bộ III).'
        ];
        for (var i = 0; i < lines.length; i++) {
            var l = this.label(lines[i], this.W / 2 - 430, this.H / 2 + 210 - i * 44, 16, cc.color(235, 235, 245), p, undefined, 0, 5);
            try { l.setDimensions(cc.size(860, 0)); } catch (e) { /* bỏ */ }
        }
    },

    // ---------------------------------------------------------------- đóng
    onClose: function () { this.close(); },
    close: function () {
        this._closed = true;
        this.closePopup();
        if (this._arm) { try { juggler.remove(this._arm); } catch (e) { /* bỏ */ } this._arm = null; }
        try { EventDispatcher.shared().removeListenerByDelgate(this); } catch (e) { /* bỏ */ }
        this.unscheduleAllCallbacks();
        if (Ranked.view === this) Ranked.view = null;
        if (!this._leaving && MAINSCENE.currentViewStatus === MAINSCENE.RANKED_VIEW) MAINSCENE.currentViewStatus = null;
        this.removeFromParent(true);
    },
    onExit: function () {
        this._closed = true;
        if (this._arm) { try { juggler.remove(this._arm); } catch (e) { /* bỏ */ } this._arm = null; }
        if (Ranked.view === this) Ranked.view = null;
        try { EventDispatcher.shared().removeListenerByDelgate(this); } catch (e) { /* bỏ */ }
        this.unscheduleAllCallbacks();
        this._super();
    }
});
