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
        'crest_4.png': [256, 256], 'crest_5.png': [256, 256],
        // v2 (02/12): bộ sơn mài đỏ–vàng (Gemini; giữ chỗ: tools/ranked/gen_v2_placeholders.py)
        'frame_main.png': [240, 300], 'title_plaque.png': [560, 110], 'tab_on.png': [70, 190], 'tab_off.png': [70, 190],
        'lantern.png': [70, 120], 'btn_red.png': [170, 54], 'shine.png': [48, 160], 'glow.png': [128, 128],
        'res/leaderboard/medal_1.png': [110, 98], 'res/leaderboard/medal_2.png': [109, 98], 'res/leaderboard/medal_3.png': [106, 98],
        'res/leaderboard/row_red.png': [876, 70], 'res/leaderboard/row_gold.png': [876, 70], 'res/leaderboard/sparkle.png': [96, 96],
        'res/leaderboard/icon_diamond.png': [30, 26],
        // đợt 3 (04/12): màn CẤM – CHỌN + GHÉP TRẬN (Gemini; giữ chỗ: tools/ranked/gen_v3_placeholders.py)
        'draft_bg.jpg': [1090, 610], 'popup_bg.jpg': [1090, 610], 'log_empty.png': [220, 220], 'win_banner.png': [560, 204], 'lose_banner.png': [560, 204], 'slot_enemy.png': [120, 120], 'slot_ally.png': [120, 120], 'slot_empty.png': [120, 120],
        'ban_seal.png': [128, 128], 'focus_ring.png': [150, 150], 'vs_emblem.png': [220, 220], 'match_card.png': [320, 380],
        'match_radar.png': [360, 360], 'el_6.png': [50, 46],
        // J486b (06/12) CÁN CÂN CHAKRA (Gemini ~/Pictures/ranked_gemini/can_can → tools/ranked/cancan_assets.py): lỗ ruột khung x108–891 y47–97
        'cc_frame.png': [1000, 146], 'cc_red.png': [784, 51], 'cc_blue.png': [784, 51], 'cc_chip.png': [351, 64]
    },
    // 9 mảnh: lề không giãn theo từng ảnh
    CAPS: { 'cc_chip.png': [48, 18, 255, 28], 'frame_main.png': [44, 44, 152, 212], 'panel.png': [22, 22, 52, 52], 'panel_hi.png': [22, 22, 52, 52], 'panel_dark.png': [22, 22, 52, 52] },
    path: function (name) { return name.indexOf('res/') === 0 ? name : this.IMG + name; },
    // Màu bậc: thanh RP + chữ tên bậc.
    COLORS: [[230, 150, 90], [150, 210, 255], [255, 210, 90], [200, 130, 255], [255, 100, 80], [255, 200, 60]],
    view: null,
    _result: null,       // kết quả trận vừa đánh ⇒ hiện sau khi xem trận xong (về làng)
    _return: false,      // đang xem trận Đấu Hạng ⇒ về làng thì mở lại màn

    num: function (v) { return String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    files: function () {
        var out = [];
        for (var k in this.SIZES) out.push(this.path(k));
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
    // Biên bản Đấu Hạng gửi dạng nén "Z1:" (deflate + base64, ~40 KB thay vì ~1 MB) ⇒ giải ở đây; JSON thô vẫn nhận như cũ.
    // KHÔNG dùng atob: app native (JSB) không có atob toàn cục (web có) ⇒ Waydroid 05/12 trận không phát. Tự giải base64 → Uint8Array.
    unz: function (s) {
        if (typeof s !== 'string' || s.substr(0, 3) !== 'Z1:') return s;
        try { return pako.inflate(Ranked.b64(s.substr(3)), { to: 'string' }); }
        catch (e) { cc.log('[ranked] giải biên bản lỗi: ' + e); return ''; }
    },
    b64: function (s) {
        var T = Ranked._b64t, i;
        if (!T) {
            T = Ranked._b64t = new Array(256);
            var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
            for (i = 0; i < 256; i++) T[i] = 0;
            for (i = 0; i < 64; i++) T[A.charCodeAt(i)] = i;
        }
        var n = s.length, pad = s.charAt(n - 1) === '=' ? (s.charAt(n - 2) === '=' ? 2 : 1) : 0;
        var len = ((n >> 2) * 3) - pad, out = new Uint8Array(len), j = 0;
        for (i = 0; i < n; i += 4) {
            var v = (T[s.charCodeAt(i)] << 18) | (T[s.charCodeAt(i + 1)] << 12) | (T[s.charCodeAt(i + 2)] << 6) | T[s.charCodeAt(i + 3)];
            if (j < len) out[j++] = (v >> 16) & 255;
            if (j < len) out[j++] = (v >> 8) & 255;
            if (j < len) out[j++] = v & 255;
        }
        return out;
    },
    // Gỡ node đã lưu: native ném "Invalid Native Object" nếu node đã bị huỷ theo cha (web thì im) ⇒ vẽ màn dở dang.
    kill: function (n) {
        try { if (n && (!cc.sys.isObjectValid || cc.sys.isObjectValid(n)) && n.getParent()) n.removeFromParent(true); } catch (e) { /* đã huỷ */ }
        return null;
    },
    playReplay: function (fightData, seed, foe, result) {
        var replay = getVideoBattleRecData(Ranked.unz(fightData));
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
        this._fx = new cc.Node();
        root.addChild(this._fx, 1);
        this._embers = 0;
        this.schedule(this.spawnEmber, 0.28);
        this.stars();
        this._bootTry = 0;
        this.boot();
    },
    // Nạp màn lần đầu. Server chưa sẵn sàng / mất mạng ⇒ tự thử lại 3 lần, rồi hiện thông báo + THỬ LẠI / QUAY LẠI
    // (trước đây lỗi ⇒ chỉ còn nền, không có nút thoát).
    boot: function () {
        this.request('RankedInfo', [], function (d) {
            this.bootMsg(null);
            this._info = d;
            var first = function () {
                this.render();
                if (Ranked._result) { var r = Ranked._result; Ranked._result = null; this.showResult(r); }
            };
            if (!d.season || d.locked || !d.enabled) return first.call(this);
            this.request('RankedBoard', [this._scope], function (b) { this._boardData = b; first.call(this); }, true,
                function () { this._boardData = { rows: [] }; first.call(this); });
        }, this._bootTry > 0, function (msg) {
            this._bootTry += 1;
            if (this._bootTry <= 3) {
                this.bootMsg('Đang kết nối Đấu Hạng… (' + this._bootTry + '/3)', false);
                this.scheduleOnce(this.boot, 3);
            } else this.bootMsg('Đấu Hạng tạm thời chưa sẵn sàng\n' + msg, true);
        });
    },
    bootMsg: function (text, buttons) {
        this._bootNode = Ranked.kill(this._bootNode);
        if (!text || this._closed) return;
        var n = new cc.Node();
        this.addChild(n, 60);
        this._bootNode = n;
        var bg = new cc.LayerColor(cc.color(0, 0, 0, 170), 560, buttons ? 220 : 110);
        bg.setPosition(this.W / 2 - 280, this.H / 2 - (buttons ? 110 : 55));
        n.addChild(bg);
        var l = this.label(text, this.W / 2, this.H / 2 + (buttons ? 45 : 0), 22, cc.color(255, 236, 190), n);
        try { l.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER); } catch (e) { /* bỏ */ }
        if (!buttons) return;
        this.button('THỬ LẠI', this.W / 2 - 110, this.H / 2 - 55, 180, 56, function () { this._bootTry = 0; this.bootMsg(null); this.boot(); }, 'gold', n, 20);
        this.button('QUAY LẠI', this.W / 2 + 110, this.H / 2 - 55, 180, 56, function () { this.close(); }, 'blue', n, 20);
    },

    // ---------------------------------------------------------------- hiệu ứng (v2)
    // Tàn lửa bay lên từ đáy màn (≤ 22 hạt, tự gỡ) — nền sống động.
    spawnEmber: function () {
        if (this._closed || this._embers >= 22) return;
        var sp = cc.Sprite.create(Ranked.path('res/leaderboard/sparkle.png'));
        if (!sp) return;
        var self = this, sc = 0.08 + Math.random() * 0.12;
        sp.setScale(sc);
        sp.setColor(Math.random() < 0.7 ? cc.color(255, 150 + Math.floor(Math.random() * 60), 60) : cc.color(255, 230, 160));
        sp.setPosition(40 + Math.random() * (this.W - 80), -10);
        sp.setOpacity(0);
        var up = 300 + Math.random() * 320, dur = 4 + Math.random() * 3, sway = (Math.random() - 0.5) * 120;
        this._fx.addChild(sp);
        this._embers += 1;
        sp.runAction(cc.spawn(cc.moveBy(dur, sway, up), cc.rotateBy(dur, 240), cc.sequence(cc.fadeTo(0.6, 230), cc.delayTime(dur - 1.8), cc.fadeOut(1.2))));
        sp.runAction(cc.sequence(cc.delayTime(dur + 0.05), cc.callFunc(function () { self._embers -= 1; sp.removeFromParent(true); })));
    },
    // Lấp lánh quanh một điểm (huy hiệu).
    twinkle: function (x, y, r, n, parent) {
        for (var i = 0; i < n; i++) {
            var sp = this.pic('res/leaderboard/sparkle.png', x, y, 30, 30, 7, parent);
            if (!sp) return;
            var a = Math.PI * 2 * i / n + Math.random() * 0.6, rr = r * (0.75 + Math.random() * 0.35);
            sp.setPosition(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
            sp.setScale(0);
            var s0 = 0.28 + Math.random() * 0.2;
            sp.runAction(cc.repeatForever(cc.sequence(cc.delayTime(Math.random() * 1.6),
                cc.spawn(cc.scaleTo(0.35, s0), cc.rotateBy(0.7, 90)), cc.scaleTo(0.35, 0), cc.delayTime(0.6 + Math.random()))));
        }
    },
    // Vệt sáng chéo quét qua vùng (x,y,w,h) mỗi `period` giây — hoà trộn cộng, mờ ở 2 đầu (không cần ClippingNode).
    sweep: function (x, y, w, h, period, delay, parent, z) {
        var sp = this.pic('shine.png', x - w / 2, y, h * 0.3, h * 0.95, z || 8, parent);
        if (!sp) return;
        sp.setBlendFunc(cc.ONE, cc.ONE);
        sp.setRotation(18);
        sp.setOpacity(0);
        var sx = sp.getScaleX(), sy = sp.getScaleY();
        sp.runAction(cc.repeatForever(cc.sequence(
            cc.delayTime(delay || 0),
            cc.place(cc.p(x - w / 2 + h * 0.2, y)),
            cc.spawn(cc.moveTo(0.75, x + w / 2 - h * 0.2, y).easing(cc.easeSineInOut()),
                cc.sequence(cc.fadeTo(0.2, 210), cc.delayTime(0.35), cc.fadeTo(0.2, 0))),
            cc.delayTime(Math.max(0.2, period - 0.75 - (delay || 0))))));
        return sp;
    },
    // Sao nhấp nháy trên bầu trời nền (quanh trăng) — vẽ 1 lần vào lớp hiệu ứng.
    stars: function () {
        for (var i = 0; i < 9; i++) {
            var sp = this.pic('res/leaderboard/sparkle.png', 380 + Math.random() * 380, 470 + Math.random() * 120, 20, 20, 0, this._fx);
            if (!sp) return;
            sp.setOpacity(0);
            var s0 = 0.12 + Math.random() * 0.14;
            sp.setScale(s0);
            sp.runAction(cc.repeatForever(cc.sequence(cc.delayTime(Math.random() * 2.5), cc.fadeTo(0.4, 255), cc.scaleTo(0.25, s0 * 1.5),
                cc.scaleTo(0.25, s0), cc.fadeTo(0.5, 0), cc.delayTime(0.8 + Math.random() * 2))));
        }
    },
    // Chạy fn(k) với k 0→1 trong dur giây; tự dừng khi màn vẽ lại (không đụng node đã gỡ — JSB "Invalid Native Object").
    tween: function (dur, fn) {
        var self = this, id = this._renderId, t = 0;
        var step = function (dt) {
            if (self._closed || self._renderId !== id) { self.unschedule(step); return; }
            t += dt;
            var k = Math.min(1, t / dur);
            fn.call(self, 1 - Math.pow(1 - k, 3));
            if (k >= 1) self.unschedule(step);
        };
        this.schedule(step, 0);
    },
    // Vẽ một cột vào node riêng (để trượt vào khi mở màn).
    column: function (draw, d, dx, dy, delay) {
        var base = this._content, col = new cc.Node();
        base.addChild(col, 1);
        this._content = col;
        try { draw.call(this, d); } finally { this._content = base; }
        if (this._intro) {
            col.setPosition(dx, dy);
            col.runAction(cc.sequence(cc.delayTime(delay), cc.moveTo(0.5, 0, 0).easing(cc.easeBackOut())));
        }
        return col;
    },

    // ---------------------------------------------------------------- công cụ vẽ
    pic: function (name, x, y, w, h, z, parent) {
        var sp = cc.Sprite.create(Ranked.path(name));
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
            sp = cc.Scale9Sprite.create(Ranked.path(name));
            var cap = Ranked.CAPS[name] || [22, 22, 52, 52];
            sp.setCapInsets(cc.rect(cap[0], cap[1], cap[2], cap[3]));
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
    // Con dấu đỏ nghiêng (TRUY NÃ), nhịp đập — dùng ở thẻ đối thủ, dòng BXH, màn chính khi mình bị truy nã.
    stamp: function (text, x, y, w, h, size, parent, z, rot) {
        var n = new cc.Node();
        n.setPosition(x, y);
        n.setRotation(rot == null ? -10 : rot);
        (parent || this._content).addChild(n, z || 6);
        this.pic('btn_red.png', 0, 0, w, h, 0, n);
        this.label(text, 0, 1, size, cc.color(255, 240, 200), n, cc.color(60, 0, 0), undefined, 1);
        n.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(0.45, 1.08).easing(cc.easeSineInOut()), cc.scaleTo(0.45, 1).easing(cc.easeSineInOut()))));
        return n;
    },
    tierColor: function (t) { var c = Ranked.COLORS[t] || Ranked.COLORS[0]; return cc.color(c[0], c[1], c[2]); },
    // Nút ảnh + nhãn, bắt chạm khi THẢ TAY (J436b).
    button: function (text, x, y, w, h, cb, kind, parent, size) {
        var self = this;
        var node = new cc.Node();
        node.setPosition(x, y);
        node._rkBtn = text || kind;
        (parent || this._content).addChild(node, 6);
        var file = kind === 'fight' ? 'btn_fight.png' : (kind === 'blue' ? 'btn_red.png' : (kind === 'gray' ? 'btn_gray.png' : 'btn_gold.png'));
        var nat = Ranked.SIZES[file];
        var bw = kind === 'fight' ? w * nat[0] / 300 : w, bh = kind === 'fight' ? h * nat[1] / 84 : h;
        this.pic(file, 0, 0, bw, bh, 0, node);
        if (text) {
            var dark = kind === 'blue' ? cc.color(70, 8, 8) : (kind === 'gray' ? cc.color(30, 30, 36) : cc.color(90, 36, 0));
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
                node.stopActionByTag(77);
                node.setScale(0.92);
                return true;
            },
            onTouchEnded: function (t) {
                var pop = cc.sequence(cc.scaleTo(0.08, 1.06), cc.scaleTo(0.1, 1)); pop.setTag(77); node.runAction(pop);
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
        // phẩm thức tỉnh có thể chưa có khung ảnh riêng ⇒ thử ảnh phẩm 1 (Waydroid 02/12: ô bị cấm trống)
        try { var ic1 = Hero.getIconByHeroIdNQuality(heroId, 1); if (ic1) cands.push(String(ic1).charAt(0) === '#' ? String(ic1) : '#' + ic1); } catch (ignore2) { /* bỏ */ }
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
                this.pic('slot_enemy.png', x, y, box * 1.12, box * 1.12, 5, parent);   // khung avatar game co sai tỉ lệ (ô xanh lá) ⇒ dùng khung Gemini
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
    // fail(msg): gọi khi server báo lỗi / hết giờ (thay cho chỉ nháy chữ) — màn mở đầu cần để không đứng trống.
    request: function (cmd, args, cb, quiet, fail) {
        if (this._pending) return;
        this._pending = true;
        var self = this;
        if (!quiet) { try { Loading.add(); } catch (e) { /* bỏ */ } }
        var done = function () { self._pending = false; if (!quiet) { try { Loading.remove(); } catch (e) { /* bỏ */ } } };
        var timeout = function () {
            if (self._closed || !self._pending) return;
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            done();
            if (fail) fail.call(self, 'Mất kết nối'); else Ranked.flash('Mất kết nối — thử lại.');
        };
        EventDispatcher.shared().addListener(cmd, function (c, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            if (self._closed) { done(); return; }
            self.unschedule(timeout);
            done();
            if (pkgReader.getPkgError(packet)) { if (fail) fail.call(self, Ranked.errText(packet)); else Ranked.flash(Ranked.errText(packet)); return; }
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
        this._renderId = (this._renderId || 0) + 1;
        this._intro = !this._introDone;
        this._introDone = true;
        this.drawTop(d);
        if (!d.enabled) return this.drawClosed('Đấu Hạng đang tạm đóng — hẹn bạn mùa sau!');
        if (!d.season) return this.drawClosed('Mùa 1 mở sau ' + Ranked.left(Number(d.start) - Number(d.now)));
        if (d.locked) return this.drawClosed('Cần cấp đội ' + d.min_lv + ' để vào Đấu Hạng');
        // mở màn: trái trượt từ trái, BXH từ phải, đáy từ dưới; giữa hiện dần (chỉ lần đầu mở)
        this.column(this.drawLeft, d, -420, 0, 0.05);
        this.column(this.drawCenter, d, 0, -60, 0.15);
        this.column(this.drawBoard, d, 420, 0, 0.1);
        this.column(this.drawBottom, d, 0, -160, 0.25);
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
        // biển gỗ sơn mài treo + 2 đèn lồng đung đưa (v2)
        for (var li = 0; li < (Ranked.LANTERN ? 2 : 0); li++) {   // tông Tử Tinh (04/12): bỏ đèn lồng đỏ — trùng Giáng Sinh
            var lt = this.pic('lantern.png', this.W / 2 + (li ? 236 : -236), this.H - 46, 40, 69, 1, t);
            if (lt) {
                lt.setAnchorPoint(0.5, 1);
                lt.setRotation(li ? -4 : 4);
                lt.runAction(cc.repeatForever(cc.sequence(cc.rotateTo(1.6 + li * 0.3, li ? 5 : -5).easing(cc.easeSineInOut()),
                    cc.rotateTo(1.6 + li * 0.3, li ? -5 : 5).easing(cc.easeSineInOut()))));
            }
        }
        this.pic('title_plaque.png', this.W / 2, this.H - 30, 520, 96, 2, t);
        this.label('ĐẤU HẠNG NHẪN GIẢ', this.W / 2, this.H - 42, 27, cc.color(255, 232, 160), t, cc.color(50, 0, 80), undefined, 4);
        this.sweep(this.W / 2, this.H - 42, 320, 40, 4.2, 0.6, t, 5);
        if (d.season) {
            this.label('MÙA ' + d.season, 150, this.H - 20, 20, cc.color(255, 255, 255), t, undefined, 0);
            this.label('Kết thúc sau ' + Ranked.left(Number(d.end) - Number(d.now)), 150, this.H - 42, 15, cc.color(255, 200, 140), t, undefined, 0);
        }
        this.button('', 44, this.H - 29, 56, 44, function () { this.close(); }, 'gray', t);
        this.label('‹', 42, this.H - 31, 36, cc.color(255, 255, 255), t, false, undefined, 10);
        this.button('LUẬT', this.W - 60, this.H - 29, 90, 42, function () { this.showRules(); }, 'blue', t, 17);
        var log = this.button('NHẬT KÝ', this.W - 163, this.H - 29, 104, 42, function () { this.showHistory(); }, 'blue', t, 17);
        if (d.tac) this.button('META', this.W - 262, this.H - 29, 84, 42, function () { this.showMeta(); }, 'gold', t, 17);
        if (Number(d.def_new) > 0) {
            var dot = new cc.LayerColor(cc.color(230, 40, 40), 22, 22);
            dot.setPosition(42, 8);
            log.addChild(dot, 20);
            this.label(String(Math.min(9, d.def_new)), 53, 19, 14, cc.color(255, 255, 255), log, false, undefined, 21);
        }
    },
    drawLeft: function (d) {
        var x = 190;
        this.nine('frame_main.png', x, 322, 344, 516, 1);
        var t = Number(d.tier) || 0;
        // tia sáng xoay phía sau huy hiệu (bậc Ám Bộ trở lên)
        if (t >= 3) {
            var rays = this.pic('rays.png', x, 470, 300, 300, 2);
            if (rays) { rays.setColor(this.tierColor(t)); rays.setOpacity(150); rays.runAction(cc.repeatForever(cc.rotateBy(18, 360))); }
        }
        var gl = this.pic('glow.png', x, 470, 250, 250, 3);
        if (gl) { gl.setColor(this.tierColor(t)); gl.setBlendFunc(cc.ONE, cc.ONE); gl.setOpacity(90);
            gl.runAction(cc.repeatForever(cc.sequence(cc.spawn(cc.fadeTo(1.4, 190), cc.scaleBy(1.4, 1.12)), cc.spawn(cc.fadeTo(1.4, 90), cc.scaleBy(1.4, 1 / 1.12))))); }
        var cr = this.crest(t, x, 470, 170);
        if (cr) {
            var cs = cr.getScaleX();
            var breathe = cc.repeatForever(cc.sequence(cc.scaleTo(1.6, cs * 1.04).easing(cc.easeSineInOut()), cc.scaleTo(1.6, cs).easing(cc.easeSineInOut())));
            if (this._intro) {
                cr.setScale(0);
                cr.runAction(cc.sequence(cc.delayTime(0.35), cc.scaleTo(0.45, cs).easing(cc.easeBackOut()), cc.callFunc(function () { cr.runAction(breathe); })));
            } else cr.runAction(breathe);
        }
        this.twinkle(x, 470, 92, 5);
        // J490: thẻ "mùa trước" (chạm ⇒ Lịch sử mùa). Chỉ hiện khi đã có ít nhất 1 mùa chốt.
        var hs = d.seasons || [];
        if (hs.length) {   // huy hiệu mùa trước góc phải trên huy hiệu bậc (cùng kiểu huy hiệu CHUỖI / TRUY NÃ)
            var lh = hs[hs.length - 1], lt = Number(lh.t) || 0;
            var sg = this.pic('glow.png', x + 120, 530, 76, 76, 4);
            if (sg) { sg.setColor(this.tierColor(lt)); sg.setBlendFunc(cc.ONE, cc.ONE); sg.setOpacity(140); }
            this.crest(lt, x + 120, 532, 50, null, 5);
            this.label('MÙA ' + lh.s + (Number(lh.pos) ? ' · #' + lh.pos : ''), x + 120, 498, 13, cc.color(255, 235, 170), null, cc.color(40, 16, 0), undefined, 6);
            this.tap(x + 120, 522, 80, 80, function () { this.showSeasons(); });
        }
        this.label(d.tier_name || '', x, 365, 30, this.tierColor(t), null, cc.color(20, 8, 30));
        var hi = d.mark_hi;
        var lo = Number(d.mark_lo) || 0;
        var rpTxt = hi == null ? Ranked.num(d.rp) + ' RP' : Ranked.num(d.rp) + ' / ' + Ranked.num(hi) + ' RP';
        var rpLbl = this.label(rpTxt, x, 332, 22, cc.color(255, 255, 255));
        var ratio = hi == null ? 1 : (Number(d.rp) - lo) / Math.max(1, hi - lo);
        this._mainBar = this.bar(x, 304, 290, 24, this._intro ? 0 : ratio, this.tierColor(t));
        if (ratio > 0.08) this.sweep(x - 145 + 145 * Math.min(1, ratio), 304, 290 * Math.min(1, ratio), 22, 3.2, 1.6, null, 6);
        if (this._intro) {
            var mb = this._mainBar, rpEnd = Number(d.rp) || 0;
            this.scheduleOnce(function () {
                this.tween(0.9, function (k) {
                    this.setBar(mb, ratio * k);
                    rpLbl.setString(hi == null ? Ranked.num(rpEnd * k) + ' RP' : Ranked.num(rpEnd * k) + ' / ' + Ranked.num(hi) + ' RP');
                });
            }, 0.5);
        }
        this.label(Ranked.num(lo), x - 145, 284, 13, cc.color(200, 200, 215), null, undefined, 0);
        this.label(hi == null ? 'ĐỈNH' : Ranked.num(hi), x + 145, 284, 13, cc.color(200, 200, 215), null, undefined, 1);
        // thống kê
        var wl = Number(d.w) + Number(d.l);
        var rate = wl ? Math.round(Number(d.w) * 100 / wl) : 0;
        this.nine('panel_dark.png', x, 236, 300, 62, 2);
        this.label('Thắng ' + d.w + ' · Thua ' + d.l + ' · ' + rate + '%', x, 250, 16, cc.color(230, 235, 255));
        var st = Number(d.streak) || 0, ms = Math.max(st, Number(d.ms) || 0);
        this.label('Chuỗi ' + st + ' (kỷ lục ' + ms + ') · #' + (d.rank || '-') + ' liên SV · #' + (d.rank_sv || '-') + ' SV', x, 225, 14, st >= 2 ? cc.color(255, 170, 80) : cc.color(190, 200, 225));
        // chuỗi ≥3 ⇒ huy hiệu lửa cạnh huy hiệu bậc; ≥ mốc truy nã ⇒ con dấu TRUY NÃ (bị cả liên server săn)
        if (st >= 3) {
            var fg = this.pic('glow.png', x - 118, 400, 70, 70, 4);
            if (fg) { fg.setColor(cc.color(255, 110, 20)); fg.setBlendFunc(cc.ONE, cc.ONE); fg.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.4, 120), cc.fadeTo(0.4, 255)))); }
            this.label('x' + st, x - 118, 400, 22, cc.color(255, 220, 120), null, cc.color(120, 20, 0), undefined, 5);
            this.label('CHUỖI', x - 118, 380, 11, cc.color(255, 200, 140), null, undefined, undefined, 5);
        }
        if (Number(d.bounty) > 0) {
            this.stamp('TRUY NÃ', x + 116, 402, 96, 30, 14, null, 6, 10);
            this.label('treo +' + d.bounty + ' RP', x + 116, 378, 11, cc.color(255, 170, 150), null, undefined, undefined, 6);
        }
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
        var aura = this.pic('rays.png', x, 344, 420, 420, 0);
        if (aura) { aura.setColor(tc); aura.setOpacity(170); aura.setBlendFunc(cc.ONE, cc.ONE); aura.runAction(cc.repeatForever(cc.rotateBy(30, 360))); }
        var aura2 = this.pic('rays.png', x, 344, 330, 330, 0);   // lớp tia thứ 2 xoay ngược (như poster)
        if (aura2) { aura2.setColor(cc.color(170, 110, 255)); aura2.setOpacity(200); aura2.setBlendFunc(cc.ONE, cc.ONE); aura2.runAction(cc.repeatForever(cc.rotateBy(20, -360))); }
        // hào quang lửa quanh nhân vật: 2 quầng cộng sáng chập chờn
        var fireC = [[520, 600, cc.color(150, 70, 255), 0.16, 230], [360, 440, cc.color(80, 190, 255), 0.21, 200]];
        for (var fc = 0; fc < fireC.length; fc++) {
            var fg = this.pic('glow.png', x, 372, fireC[fc][0], fireC[fc][1], 1);   // blend ONE,ONE: texture premultiplied (SRC_ALPHA ⇒ alpha nhân 2 lần, gần như vô hình)
            if (!fg) continue;
            fg.setColor(fireC[fc][2]); fg.setBlendFunc(cc.ONE, cc.ONE);
            var gx = fg.getScaleX(), gy = fg.getScaleY(), dt = fireC[fc][3];
            fg.runAction(cc.repeatForever(cc.sequence(cc.spawn(cc.scaleTo(dt, gx * 1.06, gy * 1.1), cc.fadeTo(dt, fireC[fc][4])),
                cc.spawn(cc.scaleTo(dt * 1.3, gx * 0.95, gy * 0.96), cc.fadeTo(dt * 1.3, fireC[fc][4] * 0.6)))));
            fg.setOpacity(fireC[fc][4] * 0.8);
        }
        // tàn lửa bốc lên từ bệ (gắn vào node riêng ⇒ tự dừng khi màn vẽ lại / đóng, không chạm node đã xoá)
        var fireN = new cc.Node();
        this._content.addChild(fireN, 3);
        fireN._n = 0;
        fireN.schedule(function () {
            if (fireN._n >= 26) return;
            var sp = cc.Sprite.create(Ranked.path('res/leaderboard/sparkle.png'));
            if (!sp) return;
            sp.setScale(0.13 + Math.random() * 0.17);
            var rc = Math.random(); sp.setColor(rc < 0.5 ? cc.color(170 + Math.floor(Math.random() * 60), 110, 255) : (rc < 0.8 ? cc.color(90, 210, 255) : cc.color(235, 225, 255)));   // tàn chakra tím–xanh
            sp.setBlendFunc(cc.ONE, cc.ONE);
            sp.setPosition(x + (Math.random() - 0.5) * 230, 236 + Math.random() * 20);
            sp.setOpacity(0);
            fireN.addChild(sp);
            fireN._n += 1;
            var d = 1.2 + Math.random() * 1.1;
            sp.runAction(cc.sequence(cc.spawn(cc.moveBy(d, (Math.random() - 0.5) * 70, 170 + Math.random() * 170), cc.rotateBy(d, 200),
                cc.sequence(cc.fadeTo(0.25, 255), cc.delayTime(d - 0.75), cc.fadeOut(0.5))),
                cc.callFunc(function () { fireN._n -= 1; sp.removeFromParent(true); })));
        }, 0.08);
        this.pic('pedestal.png', x, 244, 330, 76, 1);
        var glow = this.pic('ring.png', x, 252, 300, 70, 1);
        if (glow) { glow.setColor(tc); glow.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(1.2, 120), cc.fadeTo(1.2, 255)))); }
        // J462 04/12: sân khấu = ninja theo AVATAR người chơi (mặc định của mình; chạm 1 dòng BXH ⇒ ninja avatar người đó; thiếu mô hình ⇒ Naruto)
        this._stageCol = this._content;
        var myIcon = 0; try { myIcon = Number(gamePlayer.icon) || 0; } catch (e) { myIcon = 0; }
        this._myIcon = myIcon;
        this._stageName = this.label('', x, 266, 15, cc.color(255, 240, 200), null, cc.color(40, 0, 70), undefined, 4);
        this.setStage(this._stageWho ? this._stageWho.icon : myIcon, this._stageWho ? this._stageWho.name : '');
        this.tap(x, 360, 220, 220, function () { if (this._stageWho) this.pickStage(null); });
        var fo = d.focus || [];
        if (fo.length) {
            this.label('TÂM ĐIỂM HÔM NAY +' + Math.round((Number(d.focus_mul) || 1) * 100 - 100) + '%', x, 545, 14, cc.color(255, 215, 90), null, cc.color(40, 0, 70));
            if (d.tac && d.tac.day) this.label('☀ ' + d.tac.day.name + ' · ' + d.tac.day.desc, x, 566, 13, cc.color(255, 236, 160), null, cc.color(40, 0, 70));
            for (var f = 0; f < fo.length; f++) { this.focusMark(x - 50 + f * 50, 510); this.head(fo[f], 15, x - 50 + f * 50, 510, 42); }
        }
        this.drawDefBox();
        this.button('ĐỘI CÔNG', x - 85, 106, 150, 42, function () { this.showTeam('atk'); }, 'blue', null, 17);
        this.button('ĐỘI THỦ', x + 85, 106, 150, 42, function () { this.showTeam('def'); }, 'blue', null, 17);
        var cupB = this.button('GIẢI THỨ 7', x + 140, 440, 120, 40, function () { this.showCup(); }, 'gold', null, 15);
        if (cupB && new Date().getDay() === 6) cupB.runAction(cc.repeatForever(cc.sequence(cc.delayTime(1.5), cc.scaleTo(0.2, 1.08), cc.scaleTo(0.2, 1))));   // thứ 7: nhắc
    },
    drawBottom: function (d) {
        var x = 568;
        var halo = this.pic('ring.png', x, 34, 320, 84, 5);
        if (halo) { halo.setColor(cc.color(170, 100, 255)); halo.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.9, 60), cc.fadeTo(0.9, 230)))); }
        var ser = d.ser || null;
        var fb = this.button(ser ? 'ĐÁNH TIẾP ' + ser.w + '–' + ser.l : 'ĐẤU HẠNG', x, 34, 252, 60, function () {
            var sv = (this._info || {}).ser;
            if (sv) this.serNext(sv); else this.showFoes(false);
        }, 'fight', null, ser ? 24 : 28);
        if (ser) this.label('LOẠT BO' + ser.n + ' vs ' + ((ser.foe && ser.foe.name) || '?') + ' · thắng ' + ser.need + ' ván trước', x, 76, 13, cc.color(255, 225, 120), null, cc.color(40, 0, 70));
        else if (Number(d.bo) > 1) this.label('Bậc của bạn: mỗi trận là LOẠT BO' + d.bo + ' (thắng ' + (Math.floor(d.bo / 2) + 1) + ' ván)', x, 76, 13, cc.color(255, 225, 120), null, cc.color(40, 0, 70));
        this.sweep(0, 0, 200, 44, 3, 0.2, fb, 8);
        if (Number(d.free) + Number(d.paid) > 0) fb.runAction(cc.repeatForever(cc.sequence(cc.delayTime(1.2), cc.scaleTo(0.22, 1.07), cc.scaleTo(0.22, 1), cc.scaleTo(0.18, 1.04), cc.scaleTo(0.18, 1))));
        var left = Number(d.free) + Number(d.paid);
        var info = 'Lượt: ' + left + (Number(d.paid) ? ' (' + d.paid + ' đã mua)' : '') + ' · tích tối đa ' + d.stock_max;
        this.label(info, x + 300, 50, 15, left ? cc.color(220, 255, 220) : cc.color(255, 150, 140), null, undefined, 0.5);
        if (Number(d.buy_price) > 0) this.button('+ MUA LƯỢT ' + Ranked.num(d.buy_price) + ' KC', x + 300, 22, 190, 34, function () { this.buy(); }, 'gold', null, 13);
        else this.label('Đã mua tối đa hôm nay', x + 300, 22, 13, cc.color(200, 200, 210));
        if (ser) this.button('BỎ LOẠT', x - 300, 34, 130, 40, function () { this.serQuitAsk(); }, 'gray', null, 15);
        else this.label('Thắng +' + Ranked.num(d.win_gold) + ' vàng · Thua +' + Ranked.num(d.lose_gold) + ' vàng', x - 300, 36, 13, cc.color(210, 210, 225));
    },
    // ---------------------------------------------------------------- LOẠT Bo3/Bo5: đánh tiếp / bỏ loạt
    serNext: function (sv) {
        this.closePopup();
        this.showDraft({ fighter_id: sv.fid, slot: sv.slot, player_name: sv.foe && sv.foe.name }, Number(sv.revenge) || 0);
    },
    serQuitAsk: function () {
        var sv = (this._info || {}).ser;
        if (!sv) return;
        var p = this.popup(560, 300, null), W = this.W, H = this.H;
        this.label('BỎ LOẠT BO' + sv.n + '?', W / 2, H / 2 + 90, 30, cc.color(255, 200, 120), p, cc.color(60, 20, 0), undefined, 5);
        this.label('Tỉ số ' + sv.w + '–' + sv.l + '. Các ván còn lại tính THUA', W / 2, H / 2 + 36, 17, cc.color(235, 235, 245), p, undefined, undefined, 5);
        this.label('⇒ thua cả loạt, mất RP như thua 1 trận.', W / 2, H / 2 + 8, 17, cc.color(255, 160, 140), p, undefined, undefined, 5);
        this.label('Bỏ dở quá ' + Math.round((Number(sv.ttl) || 0) / 60) + ' phút nữa cũng bị xử như vậy.', W / 2, H / 2 - 22, 14, cc.color(200, 200, 215), p, undefined, undefined, 5);
        this.button('ĐÁNH TIẾP', W / 2 + 120, H / 2 - 90, 190, 50, function () { this.serNext(sv); }, 'gold', p, 18);
        this.button('BỎ LOẠT', W / 2 - 120, H / 2 - 90, 190, 50, function () {
            this.request('RankedSerQuit', [], function (d) {
                this.closePopup(); this._info = d; this.render();
                var q = d.quit || {};
                Ranked.flash('Đã bỏ loạt ' + q.w + '–' + q.l + (Number(q.delta) ? ' · ' + q.delta + ' RP' : ''));
            });
        }, 'gray', p, 18);
    },
    heroOf: function (id) {
        try { return gamePlayer.findHeroById(Number(id)); } catch (e) { return null; }
    },
    qualityOf: function (h) {
        try { return (h.quality && h.quality.quality) || 1; } catch (e) { return 1; }
    },
    // Chạm dòng BXH ⇒ sân khấu + khung ĐỘI THỦ chuyển sang người đó; null ⇒ về mình. Đội người khác: RankedPeek, nhớ theo pid trong phiên mở màn.
    pickStage: function (r) {
        var pid = r ? Number(r.pid) || 0 : 0;
        if (r && pid && pid === this.myPid()) r = null;
        this._stageWho = r ? { pid: pid, icon: r.icon, name: r.name } : null;
        this.setStage(r ? r.icon : this._myIcon, r ? r.name : '');
        this.drawDefBox();
        if (r && pid && !this.peekCache()[pid]) this.peek(pid);
    },
    myPid: function () { try { return Number(gamePlayer.id) || 0; } catch (e) { return 0; } },
    peekCache: function () { if (!this._peekCache) this._peekCache = {}; return this._peekCache; },
    // kênh riêng (không qua request(): _pending chung sẽ nuốt lần chạm khi màn đang chờ lệnh khác); 1 lệnh bay cùng lúc, chạm dồn ⇒ chỉ lấy người cuối
    peek: function (pid) {
        if (this._peekBusy) { this._peekNext = pid; return; }
        this._peekBusy = pid;
        var self = this, cmd = 'RankedPeek';
        var end = function (data) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            if (self._peekTo) { self.unschedule(self._peekTo); self._peekTo = null; }
            self._peekBusy = 0;
            if (self._closed) return;
            self.peekCache()[pid] = data || { fail: 1 };
            var w = self._stageWho;
            if (w && w.pid === pid) self.drawDefBox();
            var nx = self._peekNext; self._peekNext = 0;
            if (nx && nx !== pid && w && w.pid === nx && !self.peekCache()[nx]) self.peek(nx);
        };
        EventDispatcher.shared().addListener(cmd, function (c, packet) {
            end(pkgReader.getPkgError(packet) ? null : ((packet && packet.data) || null));
        }, this);
        this._peekTo = function () { end(null); delete self.peekCache()[pid]; if (self._stageWho && self._stageWho.pid === pid) self.drawDefBox(true); };
        this.scheduleOnce(this._peekTo, 10);
        Netty.shared().sendPackage(cmd, [pid]);
    },
    // khung ĐỘI THỦ dưới bệ: của mình, hoặc của người đang xem trên sân khấu
    drawDefBox: function (timedOut) {
        var col = this._stageCol, d = this._info || {}, x = 568;
        if (!col) return;
        this._defNode = Ranked.kill(this._defNode);
        var n = new cc.Node();
        col.addChild(n, 2);
        this._defNode = n;
        var base = this._content;
        this._content = n;
        try {
            var w = this._stageWho, pk = w ? this.peekCache()[w.pid] : null, heads = [], title, note = '';
            if (w && w.pid && !pk && !timedOut && this._peekBusy !== w.pid) this.peek(w.pid);   // vẽ lại màn (đổi tab…) khi chưa có đội ⇒ tự tải
            this.nine('panel_dark.png', x, 176, 330, 88, 0);
            if (!w) {
                title = 'ĐỘI THỦ · Lực ' + Ranked.num(d.def_power);
                var ids = d.def || [];
                for (var k = 0; k < ids.length && k < 5; k++) { var hh = this.heroOf(ids[k]); if (hh) heads.push({ id: hh.id, q: this.qualityOf(hh) }); }
            } else {
                var nm = String(w.name || '');
                if (nm.length > 10) nm = nm.substr(0, 9) + '…';
                title = 'ĐỘI THỦ ' + nm + (pk && pk.heroes ? ' · Lực ' + Ranked.num(pk.fv) : '');
                if (pk && pk.heroes) for (var j = 0; j < pk.heroes.length && j < 5; j++) heads.push({ id: pk.heroes[j].hero_id, q: pk.heroes[j].quality });
                else note = timedOut ? 'Mất kết nối — chạm lại tên để thử' : (pk && pk.fail ? 'Không xem được đội người này' : 'Đang tải đội thủ…');
            }
            this.label(title, x, 208, 15, w ? cc.color(190, 225, 255) : this.gold());
            for (var i = 0; i < 5; i++) {
                var hx = x - 120 + i * 60;
                var fr = new cc.LayerColor(cc.color(255, 255, 255, 22), 52, 52);
                fr.setPosition(hx - 26, 146);
                n.addChild(fr, 1);
                if (heads[i]) this.head(heads[i].id, heads[i].q || 1, hx, 172, 50);
            }
            if (note) this.label(note, x, 172, 14, cc.color(220, 215, 235), null, cc.color(20, 0, 40));
        } finally { this._content = base; }
    },
    // keys thử lần lượt: id avatar (vd 10251 thức tỉnh) → id gốc (10250) → Naruto 10010
    setStage: function (icon, name) {
        var hid = Math.round((Number(icon) || 0) % 100000);
        if (hid < 10000) hid = 10010;   // avatar động 9001–9004 / trống
        var keys = [String(hid)];
        if (hid % 10) keys.push(String(hid - hid % 10));
        if (keys.indexOf('10010') < 0) keys.push('10010');
        if (this._stageName) this._stageName.setString(name ? name : '');
        if (this._arm) { try { juggler.remove(this._arm); } catch (e) { /* bỏ */ } this._arm = Ranked.kill(this._arm); }
        this.loadArm(keys, 0, 568, 346);
    },
    loadArm: function (keys, i, x, y) {
        var self = this, key = keys[i], col = this._stageCol;
        if (!key || !col) return;
        this._armKey = key;
        var files = ['res/character/skeleton_' + key + '.json', 'res/character/texture_' + key + '.json', 'res/character/texture_' + key + '.png'];
        cc.loader.load(files, function (err) {
            if (self._closed || self._armKey !== key || self._arm || self._stageCol !== col) return;
            var arm = null;
            if (!err) { try { arm = DragonBonesNode.create('skeleton_' + key, 'texture_' + key, 'character_' + key); } catch (e) { arm = null; } }
            if (!arm) { self.loadArm(keys, i + 1, x, y); return; }
            arm.setScale(1.5);
            arm.setPosition(x, y - 95);
            col.addChild(arm, 2);
            arm.gotoAndPlay('wait');
            arm.setOpacity(0); arm.runAction(cc.fadeIn(0.25));
            self._arm = arm;
        });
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
        var x = 922, top = 548;
        this.nine('frame_main.png', x, 322, 328, 516, 1);
        this.label(this._scope === 'all' ? 'BXH LIÊN SERVER' : (this._scope === 'streak' ? 'TOP CHUỖI THẮNG' : 'BXH SERVER'), x, top + 4, 20, cc.color(255, 225, 140), null, cc.color(70, 12, 0));
        var self = this;
        // tab cuộn giấy treo dọc bên phải khung (như bảng BXH sơn mài)
        var tabs = [['all', 'LIÊN\nSV'], ['server', 'SV\nNHÀ'], ['streak', 'TOP\nCHUỖI']];
        for (var i = 0; i < tabs.length; i++) {
            (function (key, name, ty) {
                var on = key === self._scope;
                var tb = self.pic(on ? 'tab_on.png' : 'tab_off.png', 1110, ty, 46, 124, 2);
                if (tb && on) tb.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(1.2, tb.getScaleX() * 1.03, tb.getScaleY()), cc.scaleTo(1.2, tb.getScaleX(), tb.getScaleY()))));
                var tl = self.label(name, 1110, ty, 13, on ? cc.color(255, 240, 200) : cc.color(200, 190, 215), null, on ? cc.color(60, 0, 90) : cc.color(20, 15, 30), undefined, 4);
                if (tl.setHorizontalAlignment) tl.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
                self.tap(1110, ty, 52, 124, function () { if (this._scope === key) return; this._scope = key; this._page = 0; this._boardData = null; this.render(); });
            })(tabs[i][0], tabs[i][1], 486 - i * 136);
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
        var y0 = top - 48;
        if (!rows.length) this.label(this._scope === 'streak' ? 'Chưa ai có chuỗi thắng — mở màn đi!' : 'Chưa có ai — hãy là người đầu tiên!', x, 360, 15, cc.color(200, 200, 210));
        for (var k = 0; k < per; k++) {
            var r = rows[this._page * per + k];
            if (!r) break;
            var rowN = this.boardRow(r, x, y0 - k * 50, r.pid === (data.mine && data.mine.pid), false, this._scope === 'streak');
            if (this._intro && rowN) { rowN.setCascadeOpacityEnabled(true); rowN.setOpacity(0); rowN.runAction(cc.sequence(cc.delayTime(0.45 + k * 0.07), cc.fadeIn(0.3))); }
        }
        if (pages > 1) {
            this.button('‹', x - 110, 134, 50, 34, function () { this._page -= 1; this.render(); }, 'gray', null, 22);
            this.label((this._page + 1) + '/' + pages, x, 134, 15, cc.color(220, 220, 230));
            this.button('›', x + 110, 134, 50, 34, function () { this._page += 1; this.render(); }, 'gray', null, 22);
        }
        if (data.mine) {
            var me = this.boardRow(data.mine, x, 96, true, true, this._scope === 'streak');
            if (me) me.setCascadeOpacityEnabled(true);
            if (me) me.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(1.1, 200), cc.fadeTo(1.1, 255))));
        }
        // ít người ⇒ chỗ trống hiện quà top mùa (động lực leo top)
        if (rows.length <= 4) {
            var tr = (this._info && this._info.top_reward) || [];
            var yy = y0 - Math.max(1, rows.length) * 50 - 34;
            this.label('QUÀ TOP CUỐI MÙA (từ Kage)', x, yy, 16, this.gold(), null, cc.color(60, 10, 0));
            var podium = [1, 0, 2];   // hạng 2 · hạng 1 (cao, giữa) · hạng 3
            for (var q = 0; q < 3 && q < tr.length; q++) {
                var qi = podium[q], it = tr[qi];
                if (!it) continue;
                var usd = 0;
                for (var z = 0; z < it.reward.length; z++) if (Number(it.reward[z][0]) === 99) usd += Number(it.reward[z][2]);
                var px = x - 96 + q * 96, py = yy - 66 + (qi === 0 ? 14 : 0);
                if (qi === 0) { var rr2 = this.pic('rays.png', px, py, 150, 150, 2); if (rr2) { rr2.setColor(cc.color(255, 200, 80)); rr2.setOpacity(150); rr2.runAction(cc.repeatForever(cc.rotateBy(10, 360))); } }
                var md = this.pic('res/leaderboard/medal_' + it.rank + '.png', px, py, qi === 0 ? 84 : 68, null, 4);
                if (md) md.runAction(cc.repeatForever(cc.sequence(cc.moveBy(1.2 + q * 0.2, 0, 4).easing(cc.easeSineInOut()), cc.moveBy(1.2 + q * 0.2, 0, -4).easing(cc.easeSineInOut()))));
                this.label(usd ? '$' + Ranked.num(usd / 100) : this.rewardShort(it.reward, 1), px, py - 52, 16, cc.color(140, 255, 170), null, cc.color(0, 40, 10), undefined, 4);
            }
        }
    },
    boardRow: function (r, x, y, mine, pinned, streakMode) {
        var base = this._content, row = new cc.Node();
        base.addChild(row, 2);
        this._content = row;
        try {
            this.tap(x, y, 300, 46, function () { this.pickStage(mine ? null : r); });
            var rw = this.pic(mine || r.rank === 1 ? 'res/leaderboard/row_gold.png' : 'res/leaderboard/row_red.png', x, y, 300, 46, 0);
            if (rw && !(mine || r.rank === 1)) rw.setColor(cc.color(150, 120, 255));   // hàng đỏ (ảnh BXH chung) nhuộm tím — tông Tử Tinh
            if (r.rank === 1 && !pinned) this.sweep(x, y, 300, 46, 3.2, 0.6, null, 5);   // top 1 loé sáng
            if (!pinned && r.rank >= 1 && r.rank <= 3) this.pic('res/leaderboard/medal_' + r.rank + '.png', x - 122, y, 46, null, 4);
            else {
                this.label(pinned ? 'TÔI' : '#' + r.rank, x - 122, y + (pinned ? 6 : 0), pinned ? 15 : 16, pinned ? cc.color(255, 235, 150) : cc.color(235, 230, 240), null, undefined, undefined, 4);
                if (pinned) this.label('#' + r.rank, x - 122, y - 12, 11, cc.color(240, 230, 220), null, undefined, undefined, 4);
            }
            this.avatar(r.icon, x - 80, y, 36);
            if (r.titles && r.titles.length) this.label('★', x - 64, y + 15, 15, cc.color(255, 215, 80), null, cc.color(80, 30, 0), undefined, 6);   // có danh hiệu mùa trước
            this.label(String(r.name || 'Nhẫn giả').slice(0, 12), x - 56, y + 8, 14, cc.color(255, 255, 255), null, undefined, 0);
            this.label('S' + r.server_id + ' · ' + r.tier_name, x - 56, y - 11, 11, this.tierColor(r.tier), null, undefined, 0);
            this.crest(r.tier, x + 56, y, 34);
            if (streakMode) {   // TOP CHUỖI: ô phải = kỷ lục chuỗi
                this.label(String(r.ms || 0), x + 113, y + 5, 18, cc.color(255, 170, 70), null, cc.color(90, 10, 0), 0.5);
                this.label('chuỗi', x + 113, y - 12, 10, cc.color(230, 210, 190), null, undefined, 0.5);
            } else this.label(Ranked.num(r.rp), x + 113, y, 16, this.gold(), null, undefined, 0.5);   // ô tối bên phải của thanh
            if (Number(r.bounty) > 0) this.stamp('TRUY NÃ', x + 56, y + 13, 56, 17, 9, null, 6, -8);   // đè lên huy hiệu, không che tên
            else if (Number(r.streak) >= 3 && !streakMode) this.label('x' + r.streak, x + 30, y + 8, 12, cc.color(255, 150, 60), null, undefined, 0, 4);
        } finally { this._content = base; }
        return row;
    },

    // ---------------------------------------------------------------- popup chung
    // back: ✕ quay lại màn cha (vd sơ đồ Giải) thay vì đóng hẳn — mọi popup dùng chung 1 chỗ _popup
    popup: function (w, h, title, back) {
        this.closePopup();
        var p = this._popup = new cc.Node();
        p.setContentSize(this.W, this.H);   // neo giữa ⇒ hiệu ứng phóng to từ tâm, toạ độ con giữ nguyên
        p.setAnchorPoint(0.5, 0.5);
        p.setPosition(this.W / 2, this.H / 2);
        this._root.addChild(p, 100);
        Ranked.blocker(p, this.W, this.H, 200);
        var box = this.nine('frame_main.png', this.W / 2, this.H / 2, w, h, 1, p);
        this.pic('popup_bg.jpg', this.W / 2, this.H / 2, w - 44, h - 44, 1, p);   // nền Gemini trong khung (thay màu trơn)
        p.setScale(0.85);
        p.runAction(cc.scaleTo(0.22, 1).easing(cc.easeBackOut()));
        if (title) this.label(title, this.W / 2, this.H / 2 + h / 2 - 30, 24, this.gold(), p, cc.color(60, 25, 0), undefined, 5);
        this.button('✕', this.W / 2 + w / 2 - 30, this.H / 2 + h / 2 - 30, 46, 40, function () { this.closePopup(); if (back) back.call(this); }, 'gray', p, 20);
        return p;
    },
    closePopup: function () {
        this._popup = Ranked.kill(this._popup);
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
    // Ghép trận: hiệu ứng "đang tìm" 0,9 s rồi hiện 1 đối thủ + nút CẤM – CHỌN.
    drawFoes: function (instant) {
        var r = this._foes || {};
        var f = (r.fighters || [])[0];
        var p = this.popup(760, 500, 'GHÉP TRẬN');
        var cx = this.W / 2, cy = this.H / 2;
        if (!instant) {
            var ray = this.pic('rays.png', cx, cy + 10, 420, 420, 2, p);
            if (ray) { ray.setColor(cc.color(190, 150, 255)); ray.setOpacity(150); ray.runAction(cc.repeatForever(cc.rotateBy(6, 360))); }
            var radar = this.pic('match_radar.png', cx, cy + 10, 330, 330, 3, p);
            if (radar) radar.runAction(cc.repeatForever(cc.rotateBy(1.4, 360)));
            var cr = [];
            for (var t = 0; t < 6; t++) cr.push(this.crest(t, cx, cy + 10, 150, p, 4));
            for (var q = 0; q < cr.length; q++) if (cr[q]) { cr[q].setOpacity(0); cr[q].runAction(cc.sequence(cc.delayTime(q * 0.12), cc.fadeIn(0.06), cc.delayTime(0.08), cc.fadeOut(0.06))); }
            var lb = this.label('ĐANG GHÉP TRẬN…', cx, cy - 130, 24, this.gold(), p, cc.color(60, 10, 0), undefined, 5);
            lb.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.3, 120), cc.fadeTo(0.3, 255))));
            p._matching = true;
            this.scheduleOnce(function () { if (this._popup === p) this.drawFoes(true); }, 0.95);
            return;
        }
        if (!f) { this.label('Chưa ghép được — thử lại', cx, cy, 18, cc.color(220, 220, 230), p); return; }
        var real = Number(f.real) === 1;
        var glow = this.pic('glow.png', cx, cy + 20, 520, 520, 1, p);
        if (glow) { glow.setColor(real ? cc.color(190, 110, 255) : cc.color(90, 190, 255)); glow.setBlendFunc(cc.ONE, cc.ONE); glow.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.8, 120), cc.fadeTo(0.8, 230)))); }
        var card = this.pic('match_card.png', cx, cy + 20, 320, 380, 2, p);
        if (card) { card.setScale(card.getScaleX() * 0.6, card.getScaleY() * 0.6); card.runAction(cc.scaleBy(0.25, 1 / 0.6).easing(cc.easeBackOut())); }
        this.sweep(cx, cy + 20, 320, 380, 2.6, 0.4, p, 6);
        this.label(real ? 'NGƯỜI CHƠI · S' + f.server_id : 'ẢNH PHÂN THÂN', cx, cy + 172, 18, cc.color(255, 255, 255), p, cc.color(0, 0, 0), undefined, 5);
        if (Number(f.bounty) > 0) this.stamp('TRUY NÃ', cx + 120, cy + 172, 96, 30, 15, p, 7, 14);
        this.crest(f.tier, cx - 70, cy + 116, 70, p, 5);
        this.avatar(f.icon, cx + 30, cy + 116, 70, p);
        this.label(String(f.player_name || '').slice(0, 14), cx, cy + 62, 20, cc.color(255, 255, 255), p, undefined, undefined, 5);
        this.label(f.tier_name + ' · ' + Ranked.num(f.rp) + ' RP', cx, cy + 36, 14, this.tierColor(f.tier), p, undefined, undefined, 5);
        this.label('Lực chiến ' + Ranked.num(f.fight_value), cx, cy + 12, 16, this.gold(), p, undefined, undefined, 5);
        this.label('THẮNG  +' + f.win_rp + ' RP', cx, cy - 30, 24, cc.color(130, 230, 150), p, cc.color(0, 0, 0), undefined, 5);
        this.label(f.lose_rp > 0 ? 'Thua  −' + f.lose_rp + ' RP' : 'Thua  không mất RP', cx, cy - 60, 16, cc.color(255, 180, 170), p, undefined, undefined, 5);
        // J490: thành tích mùa trước của đối thủ (người thật) — gặp ai cũng biết tầm
        var lastTxt = f.last && Number(f.last.s) ? 'Mùa ' + f.last.s + ': ' + f.last.tn + (Number(f.last.pos) ? ' · #' + f.last.pos : '') : '';
        if (Number(f.bounty) > 0) this.label('chuỗi ' + f.foe_streak + ' · treo thưởng +' + f.bounty + ' RP' + (lastTxt ? ' · ' + lastTxt : ''), cx, cy - 84, 13, cc.color(255, 160, 130), p, undefined, undefined, 5);
        else if (lastTxt) this.label(lastTxt, cx, cy - 84, 13, this.tierColor(f.last.t), p, cc.color(0, 0, 0), undefined, 5);
        var self = this;
        this.button('CẤM – CHỌN  ›', cx, cy - 128, 240, 54, function () { this.showDraft(f); }, 'gold', p, 22);
        var refreshTxt = Number(r.refresh_left) > 0 ? 'TÌM ĐỐI THỦ KHÁC (miễn phí)' : 'TÌM ĐỐI THỦ KHÁC (' + r.refresh_kc + ' KC)';
        this.button(refreshTxt, cx, cy - 200, 300, 42, function () { this.showFoes(true); }, 'blue', p, 15);
    },

    // ---------------------------------------------------------------- CẤM – CHỌN
    // Bên công thấy KHO 7 ninja của đối thủ, cấm N con; bị đối thủ cấm các ninja mạnh nhất của mình;
    // chọn ≤5 ninja còn lại để khắc 5 con ra trận của đối thủ. Ninja Tâm Điểm (+20%) có dấu vàng.
    showDraft: function (foe, revengeId) {
        var args = revengeId ? [0, null, revengeId] : [foe.fighter_id, foe.slot];
        this.request('RankedDraft', args, function (d) {
            var heros = gamePlayer.getHeros || {}, all = [];
            var rest = (d.ser && d.ser.lock_me) || [];   // nghỉ vì thắng ván trước
            var off = (d.my_banned || []).concat(rest);   // bị cấm + nghỉ ⇒ không được chọn
            // J485: con NGHỈ vẫn hiện trong kho (xám + nhãn) — trước đây bị lọc mất ⇒ người chơi tưởng mất ninja.
            for (var k in heros) { var h = heros[k]; if (h && h.id && (d.my_banned || []).indexOf(h.id) < 0) all.push(h); }
            all.sort(function (a, b) {
                var ra = rest.indexOf(a.id) >= 0 ? 1 : 0, rb = rest.indexOf(b.id) >= 0 ? 1 : 0;   // đánh được trước, nghỉ sau
                return ra - rb || (b.getPower ? b.getPower() : 0) - (a.getPower ? a.getPower() : 0);
            });
            var pick = [];
            var atk = d.atk || [];
            for (var i = 0; i < atk.length; i++) if (off.indexOf(atk[i]) < 0 && this.heroOf(atk[i])) pick.push(atk[i]);
            for (var j = 0; j < all.length && pick.length < 5; j++) if (pick.indexOf(all[j].id) < 0) pick.push(all[j].id);
            this._draft = { d: d, foe: d.foe || foe, revenge: revengeId || 0, bans: [], pick: pick, all: all, page: 0, rest: rest, reuse: (d.ser && d.ser.reuse) || [] };
            this.drawDraft();
            var lm = (d.ser && d.ser.lock_me) || [], ru = (d.ser && d.ser.reuse) || [];
            if (lm.length) Ranked.flash(lm.length + ' ninja thắng ván trước phải NGHỈ ván này' + (ru.length ? ' (' + ru.length + ' con yếu nhất được trở lại vì thiếu người)' : ''));
        });
    },
    // Ô ninja có khung (ảnh Gemini): kind 'enemy' | 'ally' | 'empty'; trả về ảnh đầu (có thể null).
    slotHead: function (heroId, quality, x, y, size, parent, kind, focus) {
        if (focus) {
            var fr = this.pic('focus_ring.png', x, y, size * 1.35, size * 1.35, 3, parent);
            if (fr) { fr.runAction(cc.repeatForever(cc.rotateBy(4, 360))); fr.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.5, 150), cc.fadeTo(0.5, 255)))); }
        }
        var hd = heroId ? this.head(heroId, quality, x, y, size * 0.8, parent) : null;
        this.pic(kind === 'enemy' ? 'slot_enemy.png' : (kind === 'empty' || !heroId ? 'slot_empty.png' : 'slot_ally.png'), x, y, size, size, 5, parent);
        return hd;
    },
    banMark: function (x, y, size, parent) {
        var b = this.pic('ban_seal.png', x, y, size, size, 6, parent);
        if (b) { var s0 = b.getScaleX(); b.setScale(s0 * 1.8); b.setOpacity(0); b.runAction(cc.spawn(cc.scaleTo(0.18, s0).easing(cc.easeBackOut()), cc.fadeIn(0.12))); }
        return b;
    },
    isFocus: function (id) { var f = (this._draft && this._draft.d.focus) || (this._info && this._info.focus) || []; return f.indexOf(Number(id)) >= 0; },
    focusMark: function (x, y, p) {   // dấu Tâm Điểm: vòng vàng nhấp nháy + "+20%"
        var g = this.pic('glow.png', x, y, 74, 74, 3, p);
        if (g) { g.setColor(cc.color(255, 200, 60)); g.setBlendFunc(cc.ONE, cc.ONE); g.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.5, 90), cc.fadeTo(0.5, 230)))); }
    },
    // ---------------------------------------------------------------- CHIẾN THUẬT (04/12): Ngũ Hành · Cộng hưởng · Bí Thuật
    // Cùng công thức server (server/ranked.js tactics); số lấy từ d.tac — client chỉ hiển thị.
    // 06/12: vòng truyện Hỏa > Phong > Lôi > Thổ > Thủy > Hỏa; Lôi (6) chỉ trong rank (d.tac.lightning); Thể ngoài vòng
    EL_NAME: ['', 'Thổ', 'Phong', 'Hỏa', 'Thủy', 'Thể', 'Lôi'],
    EL_COLOR: [[220, 220, 220], [222, 170, 100], [140, 235, 150], [255, 125, 85], [110, 185, 255], [245, 225, 120], [200, 150, 255]],
    elCol: function (el) { var c = this.EL_COLOR[Number(el) || 0] || this.EL_COLOR[0]; return cc.color(c[0], c[1], c[2]); },
    heroCfg: function (id) {
        id = Number(id) || 0;
        var H = (typeof Config !== 'undefined' && Config.hero) || {};
        return H[id] || H[Math.floor(id / 10) * 10] || null;
    },
    elOf: function (id) {
        id = Number(id) || 0;
        var L = (this.tac() || {}).lightning || [];
        if (L.indexOf(id) >= 0 || L.indexOf(Math.floor(id / 10) * 10) >= 0) return 6;
        var c = this.heroCfg(id); return c ? Number(c.hero_type) || 0 : 0;
    },
    inGroup: function (g, id) { id = Number(id) || 0; return g.indexOf(id) >= 0 || g.indexOf(Math.floor(id / 10) * 10) >= 0; },
    isDh: function (id) { var dh = (this.tac() || {}).dh || []; return this.inGroup(dh, id); },
    bondName: function (bid) { var bs = (this.tac() || {}).bonds || []; for (var i = 0; i < bs.length; i++) if (bs[i].id === bid) return bs[i].name; return ''; },
    KEY_NAME: { hp: 'máu', atk: 'công', def: 'thủ', mp: 'nhẫn thuật', mp_def: 'kháng nhẫn' },
    // Duyên + Kình địch (cùng công thức server bondsOf): duyên = các nhân vật của duyên ĐỨNG CHUNG ĐỘI
    bondCalc: function (myIds, foeIds) {
        var t = this.tac() || {}, bs = t.bonds || [], rv = t.rivals || [], out = { list: [], riv: [] };
        for (var i = 0; i < bs.length; i++) {
            var bd = bs[i], hit = [], ch = bd.chars || [];
            for (var g = 0; g < ch.length; g++) for (var k = 0; k < myIds.length; k++) if (this.inGroup(ch[g], myIds[k]) && hit.indexOf(myIds[k]) < 0) { hit.push(myIds[k]); break; }
            if (hit.length >= (Number(bd.need) || 2)) {
                var pct = (hit.length >= 3 ? Number(t.bond3) : Number(t.bond2)) * ((bd.keys || []).length === 1 ? 1.5 : 1);
                out.list.push({ bd: bd, ids: hit, pct: Math.round(Math.min(Number(t.bond_cap) || 1, pct) * 100) });
            }
        }
        for (var r = 0; r < rv.length; r++) {
            var pr = [[rv[r].a, rv[r].b], [rv[r].b, rv[r].a]];
            for (var q = 0; q < 2; q++) {
                var me = 0, him = 0;
                for (var m1 = 0; m1 < myIds.length && !me; m1++) if (this.inGroup(pr[q][0] || [], myIds[m1])) me = myIds[m1];
                for (var f1 = 0; f1 < foeIds.length && !him; f1++) if (this.inGroup(pr[q][1] || [], foeIds[f1])) him = foeIds[f1];
                if (me && him) out.riv.push({ rv: rv[r], me: me, him: him });
            }
        }
        return out;
    },
    posOf: function (id) { var c = this.heroCfg(id); return c ? Number(c.type) || 2 : 2; },
    tac: function () { var d = (this._draft && this._draft.d) || this._info || {}; return d.tac || null; },
    elIcon: function (el, x, y, size, parent, z) {
        el = Number(el) || 0;
        if (el === 6) return this.pic('el_6.png', x, y, size, size * 46 / 50, z || 8, parent);
        if (el < 1 || el > 5) return null;
        var fn = 'hero_type_' + el + '.png', f = cc.spriteFrameCache.getSpriteFrame(fn);
        if (!f) { try { cc.spriteFrameCache.addSpriteFrames('res/ninja_main.plist'); } catch (e) { /* bỏ */ } f = cc.spriteFrameCache.getSpriteFrame(fn); }
        if (!f) return null;
        var s = new cc.Sprite(f);
        s.setScale(size / Math.max(1, s.width, s.height));
        s.setPosition(x, y);
        (parent || this._content).addChild(s, z || 8);
        return s;
    },
    beats: function (a, b) { var t = this.tac(); return !!(t && t.beats && Number(t.beats[a]) === Number(b)); },
    // ninja hệ el gặp danh sách hệ địch: +1 mỗi con nó khắc, −1 mỗi con khắc nó
    elScore: function (el, foeEls) { var n = 0; for (var i = 0; i < foeEls.length; i++) { if (this.beats(el, foeEls[i])) n++; else if (this.beats(foeEls[i], el)) n--; } return n; },
    resonance: function (els) {
        var t = this.tac() || {}, c = {}, same = 0, el = 0, kinds = 0;
        for (var i = 0; i < els.length; i++) { var x = els[i]; if (!c[x]) kinds++; c[x] = (c[x] || 0) + 1; if (c[x] > same) { same = c[x]; el = x; } }
        var pct = Number((t.res || [])[Math.min(5, same)]) || 0;
        if (el === 5 && pct) pct += Number(t.res_the) || 0;   // Thể ngoài vòng ⇒ cộng hưởng mạnh hơn
        return { same: same, el: el, pct: pct, ngu: c[3] && c[2] && c[6] && c[1] && c[4] ? 1 : 0 };
    },
    tacCalc: function (myEls, foeEls) {
        var t = this.tac() || {}, net = 0;
        for (var i = 0; i < myEls.length; i++) net += this.elScore(myEls[i], foeEls);
        var ar = this.resonance(myEls), dr = this.resonance(foeEls), step = Number(t.el_step) || 0, cap = Number(t.el_cap) || 0, ngu = Number(t.ngu) || 0.5;
        var aEl = net > 0 ? Math.min(cap, step * net) : 0, dEl = net < 0 ? Math.min(cap, step * -net) : 0;
        if (aEl && dr.ngu) aEl *= ngu;
        if (dEl && ar.ngu) dEl *= ngu;
        return { net: net, a: ar, d: dr, ael: Math.round(aEl * 100), del: Math.round(dEl * 100) };
    },
    card: function (id) { var cs = (this.tac() || {}).cards || []; for (var i = 0; i < cs.length; i++) if (Number(cs[i].id) === Number(id)) return cs[i]; return null; },
    cardName: function (id) { var c = this.card(id); return c ? c.name : '?'; },
    cardBeats: function (id) { var t = this.tac() || {}; return Number((t.card_beats || {})[id]) || 0; },
    cardDesc: function (id) {
        var c = this.card(id);
        if (!c) return '';
        var who = !c.pos.length ? 'Cả đội' : (c.pos.length === 1 && c.pos[0] === 3 ? 'Hàng sau' : 'Hàng trước + giữa');
        var what = c.keys.indexOf('hp') >= 0 ? 'máu + thủ' : 'công';
        return who + ' +' + Math.round(Number(c.pct) * 100) + '% ' + what;
    },
    // 3 nút Bí Thuật ngang hàng; cur = lá đang chọn; onPick(id)
    cardRow: function (cur, x0, y, w, h, gap, onPick, parent) {
        var cs = (this.tac() || {}).cards || [], self = this;
        for (var i = 0; i < cs.length; i++) {
            (function (c, bx) {
                var on = Number(c.id) === Number(cur);
                var bt = self.button(c.name, bx, y, w, h, function () { onPick(Number(c.id)); }, on ? 'gold' : 'gray', parent, 13);
                if (on && bt) self.sweep(bx, y, w, h, 2.4, 0.3, parent, 9);
            })(cs[i], x0 + i * gap);
        }
    },
    drawDraft: function () {
        var D = this._draft, d = D.d, self = this;
        var p = this.popup(1090, 610, null);
        var cx = this.W / 2, cy = this.H / 2;
        this.pic('draft_bg.jpg', cx, cy, 1046, 566, 1, p);
        var sv = d.ser || null, bo = sv ? Number(sv.n) : Number(d.bo) || 1;
        var tl;
        if (bo > 1) {   // J485: ô TỈ SỐ loạt to ở giữa (học bố cục Bo5 của game tham khảo) thay dòng chữ nhỏ
            var sw = sv ? Number(sv.w) : 0, sl = sv ? Number(sv.l) : 0, need = (sv && Number(sv.need)) || (Math.floor(bo / 2) + 1);
            // khung 560×110: dải tím ở 35–90 (tâm lệch xuống ~7%), đầu rồng giữa phía trên ⇒ 2 số đứng 2 bên đầu rồng
            var PY = cy + 277, band = PY - 5;   // đáy khung trên dòng 'Ngày Ngũ Hành' (cy+232)
            this.pic('title_plaque.png', cx, PY, 430, 84, 6, p);
            tl = this.label(String(sw), cx - 78, band, 34, cc.color(150, 215, 255), p, cc.color(0, 20, 60), undefined, 7);
            this.label(String(sl), cx + 78, band, 34, cc.color(255, 150, 140), p, cc.color(60, 0, 0), undefined, 7);
            this.label('BO' + bo + ' · VÁN ' + ((sv ? Number(sv.g) : 0) + 1), cx, band - 12, 12, cc.color(255, 225, 160), p, cc.color(40, 10, 0), undefined, 7);
            var dots = function (n, x, col) { var t = ''; for (var q = 0; q < need; q++) t += (q ? ' ' : '') + (q < n ? '●' : '○'); self.label(t, x, band, 26, col, p, cc.color(0, 0, 0), undefined, 7); };
            dots(sw, cx - 150, cc.color(120, 200, 255)); dots(sl, cx + 150, cc.color(255, 120, 110));
        } else tl = this.label('CẤM – CHỌN', cx, cy + 270, 26, this.gold(), p, cc.color(70, 15, 0), undefined, 6);
        var mul = Math.round((Number(d.focus_mul) || 1) * 100 - 100);
        var pool = d.pool || [], nb = Number(d.ban_foe) || 0;
        // ── ĐỘI ĐỊCH (nửa trên): chạm để cấm
        this.label('ĐỘI ĐỊCH · ' + String((D.foe && D.foe.player_name) || '').slice(0, 16), cx - 500, cy + 232, 17, cc.color(255, 200, 180), p, cc.color(60, 0, 0), 0, 6);
        if (sv && (sv.lock_foe || []).length) this.label('NGHỈ = thắng ván trước · TRỞ LẠI = thiếu người', cx - 500, cy + 252, 11, cc.color(255, 210, 150), p, cc.color(0, 0, 0), 0, 6);
        // đội thủ ván này = server foeTeam(): bỏ con bị cấm; con thắng ván trước (lock_foe) nghỉ, thiếu ⇒ con nghỉ YẾU NHẤT trở lại
        var left = [], rest = [], foePow = 0, lf = (sv && sv.lock_foe) || [];
        for (var i = 0; i < pool.length; i++) if (D.bans.indexOf(pool[i].hero_id) < 0) (lf.indexOf(pool[i].hero_id) >= 0 ? rest : left).push(pool[i]);
        rest.sort(function (a1, b1) { return (Number(a1.power) || 0) - (Number(b1.power) || 0); });
        left = left.concat(rest);
        var fight5 = left.slice(0, 5);
        for (var q = 0; q < fight5.length; q++) foePow += Number(fight5[q].power) || 0;
        var tacOn = !!(d.tac && Number(d.tac.on)), foeEls = [], myEls = [];
        for (var fe = 0; fe < fight5.length; fe++) { var fel = this.elOf(fight5[fe].hero_id); if (fel) foeEls.push(fel); }
        for (var me = 0; me < D.pick.length; me++) { var mel = this.elOf(D.pick[me]); if (mel) myEls.push(mel); }
        if (!D.card) D.card = Number(d.acard) || 2;
        // ▲n / ▼n: con này khắc / bị khắc bao nhiêu ninja bên kia (gợi ý cấm – chọn)
        // foe = ô của địch: ▲ = nó khắc đội ta (nguy hiểm, đỏ — nên cấm)
        var mark = function (score, x, y, sz, foe) {
            if (!tacOn || !score) return;
            var good = foe ? score < 0 : score > 0;
            self.label((score > 0 ? '▲' : '▼') + Math.abs(score), x, y, sz, good ? cc.color(120, 255, 140) : cc.color(255, 110, 100), p, cc.color(0, 0, 0), 1, 9);
        };
        var gap = 112, x0 = cx - (pool.length - 1) * gap / 2;
        for (var k = 0; k < pool.length; k++) {
            (function (h, hx) {
                var banned = D.bans.indexOf(h.hero_id) >= 0, plays = fight5.indexOf(h) >= 0;
                var hd = self.slotHead(h.hero_id, h.quality, hx, cy + 158, 96, p, 'enemy', self.isFocus(h.hero_id) && !banned);
                if (hd && banned) hd.setColor(cc.color(110, 110, 110));
                if (banned) self.banMark(hx, cy + 158, 104, p);
                self.label(Ranked.num(h.power), hx, cy + 98, 13, banned ? cc.color(150, 150, 150) : cc.color(255, 225, 200), p, cc.color(30, 0, 0), undefined, 6);
                var rested = lf.indexOf(h.hero_id) >= 0;
                if (hd && rested && !plays && !banned) hd.setColor(cc.color(105, 105, 115));
                if (!banned && !plays) self.label(rested ? 'NGHỈ' : 'dự bị', hx, cy + 216, rested ? 14 : 12, rested ? cc.color(255, 190, 100) : cc.color(220, 220, 230), p, cc.color(0, 0, 0), undefined, 7);
                else if (!banned && rested) self.label('TRỞ LẠI', hx, cy + 216, 13, cc.color(170, 220, 255), p, cc.color(0, 0, 0), undefined, 7);
                if (tacOn) {
                    var hel = self.elOf(h.hero_id);
                    if (self.isDh(h.hero_id)) self.label('♞', hx + 40, cy + 120, 18, cc.color(255, 215, 90), p, cc.color(40, 20, 0), undefined, 9);
                    self.elIcon(hel, hx - 36, cy + 196, 26, p, 9);
                    if (!banned) mark(self.elScore(hel, myEls), hx + 46, cy + 198, 14, true);   // địch khắc ta bao nhiêu ⇒ đáng cấm
                }
                self.tap(hx, cy + 158, 100, 110, function () {
                    var at = D.bans.indexOf(h.hero_id);
                    if (at >= 0) D.bans.splice(at, 1);
                    else if (D.bans.length < nb) D.bans.push(h.hero_id);
                    else { Ranked.flash('Chỉ được cấm ' + nb + ' — chạm ninja đã cấm để bỏ'); return; }
                    self.drawDraft();
                }, p);
            })(pool[k], x0 + k * gap);
        }
        // ── dải giữa: bị cấm (trái) · ĐỊCH lực – VS – TA lực · Tâm Điểm (phải)
        var myPow = 0;
        for (var a = 0; a < D.pick.length; a++) { var hh = this.heroOf(D.pick[a]); if (hh) myPow += hh.getPower ? hh.getPower() : 0; }
        var effF = foePow, effM = myPow;
        if (tacOn && D.pick.length) {
            var fIds = [], mF, mM;
            for (var fi2 = 0; fi2 < fight5.length; fi2++) fIds.push(Number(fight5[fi2].hero_id));
            mF = this.tacMult(fIds, D.pick); mM = this.tacMult(D.pick, fIds); effF = 0; effM = 0;
            for (var f3 = 0; f3 < fight5.length; f3++) effF += (Number(fight5[f3].power) || 0) * (mF[fIds[f3]] || 1);
            for (var m3 = 0; m3 < D.pick.length; m3++) { var h3 = this.heroOf(D.pick[m3]); effM += (h3 && h3.getPower ? h3.getPower() : 0) * (mM[D.pick[m3]] || 1); }
        }
        // ── J486 CÁN CÂN CHAKRA: thanh đỏ (địch) – xanh (ta); ấn VS trượt theo lực THỰC CHIẾN, mỗi lần cấm/chọn/đổi bài
        // trượt ngay (thấy quyết định có tác động). Nguồn lợi thế = thẻ nhỏ chạm được, thay khối chữ bên trái.
        var tot = effF + effM, has = D.pick.length > 0, SC = 0.44, by = cy + 46;
        var FW = 1000 * SC, HW = 784 * SC, bx0 = cx - FW / 2 + 108 * SC, TW = 784, TH = 51;   // bx0 = mép trái lỗ ruột
        var adv = has && tot ? (effM - effF) / tot : 0;
        var share = Math.max(0.06, Math.min(0.94, 0.5 - adv * 2.5));   // phần ĐỎ tính từ trái; ×2.5 để chênh 5–10% vẫn thấy rõ
        var base = new cc.LayerColor(cc.color(14, 6, 22, 255), HW, TH * SC); base.setPosition(bx0, by - TH * SC / 2); p.addChild(base, 6);
        var red = this.pic('cc_red.png', bx0, by, 0, 0, 6, p), blue = this.pic('cc_blue.png', bx0, by, 0, 0, 6, p);
        var setFill = function (sh) {
            var cut = Math.max(1, Math.min(TW - 1, Math.round(TW * sh)));
            if (red) { red.setTextureRect(cc.rect(0, 0, cut, TH)); red.setAnchorPoint(0, 0.5); red.setScale(SC); red.setPosition(bx0, by); }
            if (blue) { blue.setTextureRect(cc.rect(cut, 0, TW - cut, TH)); blue.setAnchorPoint(0, 0.5); blue.setScale(SC); blue.setPosition(bx0 + cut * SC, by); }
        };
        var mk0 = D.mk === undefined ? share : D.mk, tA = 0;
        setFill(mk0);
        if (red && Math.abs(mk0 - share) > 0.002) red.schedule(function (dt) {   // trượt 0.35 s, chậm dần
            tA = Math.min(1, tA + dt / 0.35); var e = 1 - Math.pow(1 - tA, 3); setFill(mk0 + (share - mk0) * e);
            if (tA >= 1) red.unscheduleAllCallbacks();
        }, 0);
        this.pic('cc_frame.png', cx, by, FW, 146 * SC, 7, p);
        var vs = this.pic('vs_emblem.png', bx0 + HW * mk0, by, 72, 72, 8, p);
        if (vs) { vs.runAction(cc.moveTo(0.35, cc.p(bx0 + HW * share, by)).easing(cc.easeOut(3)));
            vs.runAction(cc.repeatForever(cc.sequence(cc.scaleBy(0.6, 1.06), cc.scaleBy(0.6, 1 / 1.06)))); }
        D.mk = share;
        this.label('ĐỊCH', cx - FW / 2 - 8, by + 20, 11, cc.color(255, 150, 130), p, cc.color(0, 0, 0), 1, 7);
        this.label(Ranked.num(effF), cx - FW / 2 - 8, by, 22, cc.color(255, 120, 100), p, cc.color(50, 0, 0), 1, 7);
        this.label('TA', cx + FW / 2 + 8, by + 20, 11, cc.color(150, 210, 255), p, cc.color(0, 0, 0), 0, 7);
        this.label(has ? Ranked.num(effM) : '—', cx + FW / 2 + 8, by, 22, cc.color(130, 200, 255), p, cc.color(0, 20, 50), 0, 7);
        var lead = has && Math.min(effF, effM) > 0 ? Math.round(Math.abs(effM - effF) / Math.min(effF, effM) * 100) : 0;
        // thẻ đầu = kết luận cán cân (không đặt giữa thanh — ấn VS che); sau đó các nguồn lợi thế (khi có chiến thuật)
        var chips = [{ t: !has ? 'Chọn ninja để so lực' : !lead ? 'CÂN SỨC' : (effM > effF ? 'TA lợi thế +' : 'ĐỊCH lợi thế +') + lead + '%',
            c: !has || !lead ? cc.color(235, 230, 245) : effM > effF ? cc.color(140, 240, 160) : cc.color(255, 130, 110), big: 1 }];
        if (tacOn) {
            var tc = this.tacCalc(myEls, foeEls), fIds2 = [];
            for (var c2 = 0; c2 < fight5.length; c2++) fIds2.push(Number(fight5[c2].hero_id));
            var bc2 = this.bondCalc(D.pick, fIds2), G = cc.color(140, 240, 160), R = cc.color(255, 125, 110), Y = cc.color(255, 220, 120);
            var tday = (d.tac && d.tac.day) || null;
            if (tday) chips.push({ t: '☀ ' + tday.name, c: Y, tip: tday.name + ': ' + tday.desc });
            if (tc.ael) chips.push({ t: 'Ngũ Hành +' + tc.ael + '%', c: G, wheel: 1 });
            else if (tc.del) chips.push({ t: 'Ngũ Hành địch +' + tc.del + '%', c: R, wheel: 1 });
            var rs2 = function (r) { return r.ngu ? 'Ngũ Hành đủ 5 hệ' : self.EL_NAME[r.el] + '×' + r.same + ' +' + Math.round(r.pct * 100) + '%'; };
            if (tc.a.pct || tc.a.ngu) chips.push({ t: 'Cộng hưởng ' + rs2(tc.a), c: G, tip: 'Đội ta ≥3 ninja cùng hệ ⇒ cả đội tăng chỉ số' });
            if (tc.d.pct || tc.d.ngu) chips.push({ t: 'Địch ' + rs2(tc.d), c: R, tip: 'Đội địch ≥3 ninja cùng hệ ⇒ cả đội địch tăng chỉ số' });
            if (bc2.riv.length) chips.push({ t: '⚔ ' + bc2.riv[0].rv.name, c: R, tip: 'Kình địch: hai bên cùng +' + Math.round((Number((this.tac() || {}).rival) || 0) * 100) + '%' });
            for (var c3 = 0; c3 < bc2.list.length; c3++) chips.push({ t: 'Duyên ' + bc2.list[c3].bd.name + ' +' + bc2.list[c3].pct + '%', c: Y, tip: 'Duyên: các ninja cùng duyên đứng chung đội được cộng chỉ số' });
            if (chips.length === 1) chips.push({ t: 'Chưa có lợi thế — xếp cùng hệ / khắc hệ / cùng duyên', c: cc.color(180, 180, 195) });
        }
        {
            var cy0 = cy + 1, ws = [], totW = 0, MAXW = 640, shown = 0;
            for (var c4 = 0; c4 < chips.length; c4++) { var w4 = chips[c4].t.length * (chips[c4].big ? 8.4 : 7.2) + 44; if (totW + w4 > MAXW) break; ws.push(w4); totW += w4 + 8; shown++; }
            var xx = cx - (totW - 8) / 2;
            for (var c5 = 0; c5 < shown; c5++) {
                (function (ch, w5, x5) {
                    var K9 = 0.42, bg9 = self.nine('cc_chip.png', x5 + w5 / 2, cy0, w5 / K9, (ch.big ? 30 : 26) / K9, 7, p);   // khung Gemini: dựng to rồi thu (lề 9 ô không méo)
                    if (bg9) bg9.setScale(K9);
                    if (bg9 && ch.big && bg9.setColor) bg9.setColor(cc.color(Math.min(255, 150 + ch.c.r / 2), Math.min(255, 150 + ch.c.g / 2), Math.min(255, 150 + ch.c.b / 2)));
                    self.label(ch.t, x5 + w5 / 2, cy0, ch.big ? 14 : 12, ch.c, p, cc.color(0, 0, 0), undefined, 8);
                    if (ch.wheel || ch.tip) self.tap(x5 + w5 / 2, cy0, w5, 24, function () { if (ch.wheel) self.showElWheel(); else Ranked.flash(ch.tip); }, p);
                })(chips[c5], ws[c5], xx);
                xx += ws[c5] + 8;
            }
            if (shown < chips.length) this.label('+' + (chips.length - shown), xx + 6, cy0, 12, cc.color(220, 220, 235), p, cc.color(0, 0, 0), 0, 8);
        }
        // ── thanh BƯỚC: ① CẤM → ② CHỌN → ③ BÍ THUẬT (thay chữ nhỏ ở góc phải)
        var nAvail = 0;
        for (var na = 0; na < D.all.length; na++) if ((D.rest || []).indexOf(D.all[na].id) < 0) nAvail++;
        var need5 = Math.min(5, nAvail), st1 = D.bans.length >= nb, st2 = D.pick.length >= need5;
        var steps = [nb ? (st1 ? '✓ CẤM ' + nb : '① CẤM ' + nb + '  (' + D.bans.length + '/' + nb + ')') : '✓ KHÔNG CẤM',
            st2 ? '✓ CHỌN ' + need5 : '② CHỌN ' + need5 + '  (' + D.pick.length + '/' + need5 + ')', tacOn ? '③ BÍ THUẬT' : '③ VÀO TRẬN'];
        var cur = !st1 ? 0 : !st2 ? 1 : 2, SX = [cx - 210, cx, cx + 200];
        for (var si = 0; si < 3; si++) {
            var done = si === 0 ? st1 : si === 1 ? st2 : false;
            this.label(steps[si], SX[si], cy + 232, si === cur ? 17 : 14, si === cur ? cc.color(255, 225, 110) : done ? cc.color(140, 230, 150) : cc.color(170, 170, 190), p, cc.color(40, 10, 0), undefined, 7);
            if (si < 2) this.label('›', (SX[si] + SX[si + 1]) / 2, cy + 232, 20, cc.color(220, 190, 120), p, cc.color(0, 0, 0), undefined, 7);
        }
        var mb = d.my_banned || [], seal = Number(d.seal) || 0;
        this.label(mb.length ? 'Bạn bị cấm' : 'Không bị cấm', cx - 438, cy + 66, 14, cc.color(255, 170, 150), p, cc.color(0, 0, 0), undefined, 7);
        for (var b = 0; b < mb.length; b++) {
            var bh = this.heroOf(mb[b]), bx = cx - 468 + b * 60;
            var bhd = this.slotHead(mb[b], bh ? this.qualityOf(bh) : 1, bx, cy + 22, 56, p, 'enemy');
            if (bhd) bhd.setColor(cc.color(120, 120, 120));
            this.pic('ban_seal.png', bx, cy + 22, 60, 60, 7, p);
            if (seal && Math.floor(Number(mb[b]) / 10) * 10 === seal) this.label('ẤN PHONG THỦ', bx, cy - 12, 10, cc.color(255, 110, 90), p, cc.color(0, 0, 0), undefined, 8);
        }
        var fo = d.focus || [];
        this.label('TÂM ĐIỂM +' + mul + '%', cx + 410, cy + 66, 14, cc.color(255, 215, 90), p, cc.color(60, 20, 0), undefined, 7);
        for (var z = 0; z < fo.length; z++) this.slotHead(fo[z], 15, cx + 350 + z * 60, cy + 22, 56, p, 'ally', true);
        // ── ĐỘI TA (nửa dưới): 5 ô ra trận
        this.label('ĐỘI RA TRẬN', cx - 500, cy - 30, 16, cc.color(180, 215, 255), p, cc.color(0, 10, 40), 0, 7);
        for (var s5 = 0; s5 < 5; s5++) {
            var sx = cx - 220 + s5 * 110, sy = cy - 60;
            var ph = this.heroOf(D.pick[s5]);
            if (ph) {
                this.slotHead(ph.id, this.qualityOf(ph), sx, sy, 92, p, 'ally', this.isFocus(ph.id));
                if (tacOn) {
                    var pel = this.elOf(ph.id); this.elIcon(pel, sx - 34, sy + 34, 26, p, 9); mark(this.elScore(pel, foeEls), sx + 46, sy + 36, 14);
                    if (this.isDh(ph.id)) this.label('♞', sx + 38, sy - 30, 18, cc.color(255, 215, 90), p, cc.color(40, 20, 0), undefined, 9);
                }
                (function (id, x1, y1) { self.tap(x1, y1, 96, 96, function () { D.pick.splice(D.pick.indexOf(id), 1); self.drawDraft(); }, p); })(ph.id, sx, sy);
            } else this.slotHead(0, 0, sx, sy, 92, p, 'empty');
        }
        if (tacOn) { this.drawTacPanel(p, cx, cy, myEls, foeEls); this.drawBonds(p, cx, cy, fight5); }
        // ── kho ninja của ta (không có con bị cấm): 1 hàng × 9, chia trang
        var all = D.all, per = 9, pages = Math.max(1, Math.ceil(all.length / per));
        D.page = Math.max(0, Math.min(pages - 1, D.page));
        for (var g = 0; g < per; g++) {
            var hero = all[D.page * per + g];
            if (!hero) break;
            (function (hr, gx) {
                var on = D.pick.indexOf(hr.id) >= 0, gy = cy - 160, rs = (D.rest || []).indexOf(hr.id) >= 0;
                var hd2 = self.slotHead(hr.id, self.qualityOf(hr), gx, gy, 80, p, 'ally', self.isFocus(hr.id));
                if (hd2 && (on || rs)) hd2.setColor(rs ? cc.color(85, 85, 95) : cc.color(130, 130, 130));
                if (rs) {
                    self.label('NGHỈ', gx, gy + 4, 20, cc.color(255, 200, 120), p, cc.color(60, 20, 0), undefined, 9);
                    self.label('thắng ván trước', gx, gy - 18, 10, cc.color(255, 225, 190), p, cc.color(0, 0, 0), undefined, 9);
                } else if ((D.reuse || []).indexOf(hr.id) >= 0) self.label('TRỞ LẠI', gx, gy - 30, 12, cc.color(140, 240, 160), p, cc.color(0, 40, 0), undefined, 9);
                if (on) self.label('✓', gx, gy, 36, cc.color(140, 240, 160), p, cc.color(0, 40, 0), undefined, 8);
                if (tacOn) {
                    var rel = self.elOf(hr.id); self.elIcon(rel, gx - 30, gy + 30, 22, p, 9); mark(self.elScore(rel, foeEls), gx + 42, gy + 32, 13);
                    if (self.isDh(hr.id)) self.label('♞', gx + 34, gy - 26, 16, cc.color(255, 215, 90), p, cc.color(40, 20, 0), undefined, 9);
                }
                self.label(Ranked.num(hr.getPower ? hr.getPower() : 0), gx, gy - 50, 12, cc.color(220, 225, 240), p, cc.color(0, 0, 20), undefined, 7);
                self.tap(gx, gy, 86, 96, function () {
                    if (rs) { Ranked.flash('Ninja này thắng ván trước — phải NGHỈ ván này, ván sau được ra lại'); return; }
                    var at = D.pick.indexOf(hr.id);
                    if (at >= 0) D.pick.splice(at, 1);
                    else if (D.pick.length < 5) D.pick.push(hr.id);
                    else { Ranked.flash('Tối đa 5 ninja — chạm ô ra trận để bỏ bớt'); return; }
                    self.drawDraft();
                }, p);
            })(hero, cx - 4 * 94 + g * 94);
        }
        if (pages > 1) {
            this.button('‹', cx - 490, cy - 160, 40, 60, function () { D.page -= 1; this.drawDraft(); }, 'gray', p, 24);
            this.button('›', cx + 490, cy - 160, 40, 60, function () { D.page += 1; this.drawDraft(); }, 'gray', p, 24);
        }
        var ready = D.bans.length === nb && D.pick.length > 0;
        var go = this.button(ready ? 'VÀO TRẬN!' : (D.bans.length < nb ? 'CẤM THÊM ' + (nb - D.bans.length) : 'CHỌN NINJA'), cx, cy - 250, 250, 56, function () {
            if (D.bans.length !== nb) { Ranked.flash('Hãy cấm đủ ' + nb + ' ninja của đối thủ'); return; }
            if (!D.pick.length) { Ranked.flash('Chọn ít nhất 1 ninja'); return; }
            var sv0 = D.d && D.d.ser;   // mã ván: bấm đúp không mở loạt mới / không đánh nhầm ván
            this.fight(D.foe, D.revenge, D.bans, D.pick, tacOn ? D.card : 0, sv0 ? sv0.id + ':' + (Number(sv0.g) + 1) : '0');
        }, ready ? 'fight' : 'gray', p, 24);
        if (ready && go) { go.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(0.5, 1.06), cc.scaleTo(0.5, 1)))); this.sweep(cx, cy - 250, 250, 56, 1.8, 0.2, p, 9); }
    },
    // Trái: Ngũ Hành / Cộng hưởng hai bên (sống theo cấm – chọn). Phải: chọn Bí Thuật (địch úp bài).
    drawTacPanel: function (p, cx, cy, myEls, foeEls) {   // J486: Ngũ Hành/Cộng hưởng ⇒ thẻ lợi thế dưới Cán cân
        var D = this._draft, self = this;
        // Bí Thuật
        var bx = cx + 410;
        this.label('BÍ THUẬT', bx, cy - 24, 15, cc.color(255, 215, 120), p, cc.color(60, 20, 0), undefined, 8);
        this.cardRow(D.card, bx - 76, cy - 54, 72, 34, 76, function (id) { D.card = id; self.drawDraft(); }, p);
        this.label(this.cardDesc(D.card), bx, cy - 82, 12, cc.color(235, 235, 245), p, cc.color(0, 0, 0), undefined, 8);
        this.label('khắc ' + this.cardName(this.cardBeats(D.card)) + ' · địch úp bài', bx, cy - 100, 12, cc.color(255, 200, 150), p, cc.color(0, 0, 0), undefined, 8);
    },
    // VÒNG NGŨ HÀNH bằng hình: 5 ấn hệ xếp ngũ giác theo vòng khắc (mũi tên A→B = A khắc B), Thể ở tâm = trung lập.
    drawElWheel: function (p, x, y, r, z) {
        var ring = [3, 2, 6, 1, 4], pts = [], dn = new cc.DrawNode(), i;
        for (i = 0; i < 5; i++) { var a = Math.PI / 2 - i * 2 * Math.PI / 5; pts.push(cc.p(x + r * Math.cos(a), y + r * Math.sin(a))); }
        for (i = 0; i < 5; i++) {
            var A = pts[i], B = pts[(i + 1) % 5], dx = B.x - A.x, dy = B.y - A.y, L = Math.sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L;
            var s0 = cc.p(A.x + ux * 34, A.y + uy * 34), s1 = cc.p(B.x - ux * 40, B.y - uy * 40), c = this.EL_COLOR[ring[i]];
            dn.drawSegment(s0, s1, 3, cc.color(c[0], c[1], c[2], 255));
            dn.drawPoly([s1, cc.p(s1.x - ux * 16 - uy * 9, s1.y - uy * 16 + ux * 9), cc.p(s1.x - ux * 16 + uy * 9, s1.y - uy * 16 - ux * 9)], cc.color(c[0], c[1], c[2], 255), 1, cc.color(0, 0, 0, 200));
        }
        p.addChild(dn, (z || 8));
        for (i = 0; i < 5; i++) this.elIcon(ring[i], pts[i].x, pts[i].y, 56, p, (z || 8) + 1);
        this.elIcon(5, x, y + 8, 50, p, (z || 8) + 1);
        this.label('ngoài vòng', x, y - 22, 11, cc.color(245, 225, 120), p, cc.color(0, 0, 0), undefined, (z || 8) + 1);
    },
    showElWheel: function () {
        var self = this, node = new cc.Node(), cx = this.W / 2, cy = this.H / 2;
        this._root.addChild(node, 400);
        var bg = new cc.LayerColor(cc.color(0, 0, 0, 225), this.W, this.H); node.addChild(bg, 0);
        var card = new cc.LayerColor(cc.color(22, 14, 40, 255), 556, 466); card.setPosition(cx - 278, cy - 233); node.addChild(card, 1);
        this.nine('panel_dark.png', cx, cy, 560, 470, 2, node);
        this.label('VÒNG NGŨ HÀNH — mũi tên chỉ hệ bị khắc', cx, cy + 205, 18, this.gold(), node, cc.color(60, 20, 0), undefined, 5);
        this.drawElWheel(node, cx, cy + 10, 150, 5);
        var t = this.tac() || {};
        this.label('Mỗi cặp ta khắc địch ⇒ cả đội +' + Math.round((Number(t.el_step) || 0) * 100) + '% (tối đa +' + Math.round((Number(t.el_cap) || 0) * 100) + '%) · Thể không khắc, không bị khắc',
            cx, cy - 190, 12, cc.color(230, 225, 245), node, undefined, undefined, 5);
        this.label('chạm để đóng', cx, cy - 212, 11, cc.color(170, 165, 190), node, undefined, undefined, 5);
        var l = cc.EventListener.create({ event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
            onTouchBegan: function () { node.removeFromParent(); return true; } });
        cc.eventManager.addListener(l, bg);
    },
    // Hệ số chiến thuật TRUNG BÌNH 5 chỉ số cho từng ninja (cùng công thức server tactics, không tính thẻ úp) ⇒ lực thực chiến.
    tacMult: function (ids, foeIds) {
        var t = this.tac() || {}, myEls = [], foeEls = [], i, out = {};
        for (i = 0; i < ids.length; i++) myEls.push(this.elOf(ids[i]));
        for (i = 0; i < foeIds.length; i++) foeEls.push(this.elOf(foeIds[i]));
        var tc = this.tacCalc(myEls, foeEls), base = tc.a.pct + tc.ael / 100, bc = this.bondCalc(ids, foeIds), cap = Number(t.cap) || 0.35;
        var K = ['hp', 'atk', 'def', 'mp', 'mp_def'];
        for (i = 0; i < ids.length; i++) {
            var id = ids[i], add = {}, k, sum = 0;
            var dayEl = t.day && t.day.el ? Number(t.day.el[this.elOf(id)]) || 0 : 0;
            for (k = 0; k < 5; k++) add[K[k]] = base + dayEl + (this.isDh(id) ? Number(t.dh_pct) || 0 : 0);
            for (var b = 0; b < bc.list.length; b++) if (bc.list[b].ids.indexOf(id) >= 0) { var ks = bc.list[b].bd.keys || []; for (k = 0; k < ks.length; k++) add[ks[k]] = (add[ks[k]] || base) + bc.list[b].pct / 100; }
            for (var r = 0; r < bc.riv.length; r++) if (bc.riv[r].me === id) for (k = 0; k < 5; k++) add[K[k]] += Number(t.rival) || 0;
            for (k = 0; k < 5; k++) sum += Math.min(cap, add[K[k]]);
            out[id] = 1 + sum / 5;
        }
        return out;
    },
    // DUYÊN: vạch màu dưới các ô đứng chung duyên (cùng màu = cùng duyên) + tên duyên ở bảng trái. ⚔ KÌNH ĐỊCH trên ô hai bên.
    BOND_COL: [[255, 215, 90], [120, 230, 255], [255, 150, 220]],
    drawBonds: function (p, cx, cy, fight5) {
        var D = this._draft, foeIds = [];
        for (var i = 0; i < fight5.length; i++) foeIds.push(Number(fight5[i].hero_id));
        var bc = this.bondCalc(D.pick, foeIds), slotX = function (id) { return cx - 220 + D.pick.indexOf(id) * 110; };
        var lines = [];
        for (var b = 0; b < bc.list.length && b < 3; b++) {
            var it = bc.list[b], c = this.BOND_COL[b], dn = new cc.DrawNode();
            for (var k = 0; k < it.ids.length; k++) { var x = slotX(it.ids[k]); dn.drawSegment(cc.p(x - 34, cy - 110 - b * 5), cc.p(x + 34, cy - 110 - b * 5), 2, cc.color(c[0], c[1], c[2], 255)); }
            p.addChild(dn, 9);
            dn.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.8, 120), cc.fadeTo(0.8, 255))));
            var keys = [], ks = it.bd.keys || [];
            for (var q = 0; q < ks.length && q < 2; q++) keys.push(this.KEY_NAME[ks[q]] || ks[q]);
            lines.push({ t: '● ' + it.bd.name + ' +' + it.pct + '% ' + keys.join('/'), c: cc.color(c[0], c[1], c[2]) });
        }
        var gap = 112, pool = D.d.pool || [], x0 = cx - (pool.length - 1) * gap / 2;
        for (var r = 0; r < bc.riv.length; r++) {
            var rr = bc.riv[r], fi = -1;
            for (var f = 0; f < pool.length; f++) if (Number(pool[f].hero_id) === rr.him) fi = f;
            this.label('⚔', slotX(rr.me) - 40, cy - 98, 20, cc.color(255, 90, 80), p, cc.color(0, 0, 0), undefined, 9);
            if (fi >= 0) this.label('⚔', x0 + fi * gap - 40, cy + 120, 20, cc.color(255, 90, 80), p, cc.color(0, 0, 0), undefined, 9);
        }
        if (bc.riv.length) lines.unshift({ t: '⚔ ' + bc.riv[0].rv.name + ' — cả hai +' + Math.round((Number((this.tac() || {}).rival) || 0) * 100) + '%', c: cc.color(255, 120, 100) });
        // J486: tên duyên/kình địch hiện ở thẻ lợi thế dưới Cán cân (không còn chữ ở bảng trái)
    },
    fight: function (foe, revengeId, bans, picks, card, tok) {
        var cmd = revengeId ? 'RankedRevenge' : 'RankedFight';
        var b = (bans || []).join(','), pk = (picks || []).join(',');
        var args = revengeId ? [revengeId, '', b, pk, card || 0, tok || ''] : [foe.fighter_id, foe.slot, '', b, pk, card || 0, tok || ''];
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
    // Ván giữa LOẠT (chưa phân thắng bại): tỉ số + ai phải nghỉ + đánh tiếp. RP chỉ chốt khi hết loạt.
    showGame: function (res) {
        var sv = res.ser, win = Number(res.isWin) === 1, W = this.W, H = this.H;
        var tac = res.foe && res.foe.tac, tl = tac ? this.tacLine(tac) : null;
        var p = this.popup(620, 450, null);
        var bn = this.pic(win ? 'win_banner.png' : 'lose_banner.png', W / 2, H / 2 + 172, 480, 175, 4, p);
        if (bn) { var bx = bn.getScaleX(), by = bn.getScaleY(); bn.setScale(bx * 0.3, by * 0.3); bn.runAction(cc.scaleTo(0.35, bx, by).easing(cc.easeBackOut())); }
        this.label((win ? 'THẮNG VÁN ' : 'THUA VÁN ') + sv.g, W / 2, H / 2 + 172, 36, win ? cc.color(255, 220, 90) : cc.color(200, 200, 215), p, win ? cc.color(120, 40, 0) : cc.color(20, 20, 30), undefined, 5);
        this.label('LOẠT BO' + sv.n + ' · thắng ' + sv.need + ' ván trước', W / 2, H / 2 + 96, 16, cc.color(255, 225, 120), p, cc.color(40, 0, 70), undefined, 5);
        var pips = function (n, k) { var t = ''; for (var i = 0; i < n; i++) t += i < k ? '●' : '○'; return t; };
        this.label('TA', W / 2 - 150, H / 2 + 56, 18, cc.color(150, 200, 255), p, undefined, undefined, 5);
        this.label(String(((res.foe && res.foe.player_name) || 'ĐỊCH')).slice(0, 14), W / 2 + 150, H / 2 + 56, 18, cc.color(255, 170, 150), p, undefined, undefined, 5);
        this.label(sv.w + ' – ' + sv.l, W / 2, H / 2 + 30, 60, cc.color(255, 255, 255), p, cc.color(0, 0, 0), undefined, 5);
        this.label(pips(sv.need, sv.w), W / 2 - 150, H / 2 + 20, 22, cc.color(150, 200, 255), p, undefined, undefined, 5);
        this.label(pips(sv.need, sv.l), W / 2 + 150, H / 2 + 20, 22, cc.color(255, 170, 150), p, undefined, undefined, 5);
        this.label(win ? 'Đội vừa thắng phải NGHỈ ván sau — đổi đội, đổi chiến thuật!' : 'Đội thắng của địch phải NGHỈ ván sau — cơ hội lật kèo!',
            W / 2, H / 2 - 40, 16, cc.color(235, 235, 245), p, undefined, undefined, 5);
        this.label('RP chốt khi hết loạt · bỏ dở quá ' + Math.round((Number(sv.ttl) || 0) / 60) + ' phút = thua các ván còn lại', W / 2, H / 2 - 66, 13, cc.color(200, 200, 215), p, undefined, undefined, 5);
        if (tl) this.label(tl.text, W / 2, H / 2 - 94, 14, tl.color, p, cc.color(0, 0, 0), undefined, 5);
        this.button('VÁN ' + (Number(sv.g) + 1) + ' ›', W / 2 + 110, H / 2 - 160, 200, 52, function () { this.serNext(sv); }, 'gold', p, 20);
        this.button('NGHỈ CHÚT', W / 2 - 110, H / 2 - 160, 170, 46, function () { this.closePopup(); this.render(); }, 'gray', p, 16);
    },
    showResult: function (res) {
        var self = this;
        if (res.ser && !Number(res.ser.done)) { this.showGame(res); return; }
        var tac = res.foe && res.foe.tac, tl = tac ? this.tacLine(tac) : null;
        var p = this.popup(620, tl ? 492 : 430, null), dy = tl ? 30 : 0;
        var win = Number(res.isWin) === 1;
        var bn = this.pic(win ? 'win_banner.png' : 'lose_banner.png', this.W / 2, this.H / 2 + 172, 480, 175, 4, p);
        if (bn) { var bx = bn.getScaleX(), by = bn.getScaleY(); bn.setScale(bx * 0.3, by * 0.3); bn.runAction(cc.scaleTo(0.35, bx, by).easing(cc.easeBackOut())); }
        this.label(win ? 'CHIẾN THẮNG' : 'THẤT BẠI', this.W / 2, this.H / 2 + 172, 40, win ? cc.color(255, 220, 90) : cc.color(200, 200, 215), p, win ? cc.color(120, 40, 0) : cc.color(20, 20, 30), undefined, 5);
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
        if (res.ser) extra.push((win ? 'Thắng loạt ' : 'Thua loạt ') + res.ser.w + '–' + res.ser.l + (Number(res.ser.sweep) ? ' · THẮNG TRẮNG (thưởng thêm RP)' : ''));
        if (Number(res.streak) >= 2 && win) extra.push('Chuỗi thắng ' + res.streak);
        if (Number(res.bounty) > 0 && win) {
            extra.unshift('Hạ kẻ bị TRUY NÃ +' + res.bounty + ' RP');
            this.stamp('ĐÃ HẠ TRUY NÃ', this.W / 2 + 170, this.H / 2 + 150, 170, 40, 18, p, 8, 12);
        }
        if (res.gold) extra.push('+' + Ranked.num(res.gold) + ' vàng');
        if (Number(res.def_delta)) extra.push('Đối thủ ' + (res.def_delta > 0 ? '+' : '') + res.def_delta + ' RP');
        this.label(extra.join(' · ') || ' ', this.W / 2, this.H / 2 - 146, 15, cc.color(220, 220, 235), p, undefined, undefined, 5);
        if (tl) this.label(tl.text, this.W / 2, this.H / 2 - 172, 15, tl.color, p, cc.color(0, 0, 0), undefined, 5);
        this.button('TIẾP TỤC', this.W / 2, this.H / 2 - 186 - dy, 200, 50, function () { this.closePopup(); this.render(); }, 'gold', p, 20);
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
    // Tóm tắt chiến thuật sau trận (góc nhìn bên công = mình): hệ · cộng hưởng · bài.
    tacLine: function (t) {
        var a = t.atk || {}, d = t.def || {}, parts = [], score = 0;
        if (Number(a.el)) { parts.push('Khắc hệ +' + a.el + '%'); score++; }
        else if (Number(d.el)) { parts.push('Bị khắc hệ −' + d.el + '%'); score--; }
        if (Number(a.res)) parts.push('Cộng hưởng +' + a.res + '%');
        if (Number(d.res)) parts.push('Địch cộng hưởng +' + d.res + '%');
        var an = this.cardName(a.card), dn = this.cardName(d.card);
        if (t.win === 'atk') { parts.push(an + ' khắc ' + dn + '!'); score++; }
        else if (t.win === 'def') { parts.push('Địch ' + dn + ' khắc ' + an); score--; }
        else if (a.card) parts.push(an + ' vs ' + dn);
        if ((a.bonds || []).length) { parts.push('Duyên ×' + a.bonds.length); score++; }
        if ((d.bonds || []).length) parts.push('Địch duyên ×' + d.bonds.length);
        if ((t.riv || []).length) parts.push('KÌNH ĐỊCH!');
        if (Number(a.dh)) parts.push('♞×' + a.dh);
        if (!parts.length) return null;
        return { text: parts.join(' · '), color: score > 0 ? cc.color(140, 255, 160) : (score < 0 ? cc.color(255, 160, 140) : cc.color(255, 230, 170)) };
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
        if (t === 99) return '$' + Ranked.num(Math.round(n) / 100) + ' vào Ví';
        if (t === 4) return Ranked.num(n) + ' Kim cương';
        if (t === 3) return Ranked.num(n) + ' Vàng';
        if (t === 5) return Ranked.num(n) + ' Thể lực';
        var names = ((this._info || {}).rw_names) || ((this._cup || {}).rw_names) || {}, name = names[t + ':' + id] || '';
        if (!name) try { name = t === 2 ? ((Config.equip[id] && Config.equip[id].name) || '') : ((Config.item[id] && Config.item[id].name) || ''); } catch (e) { name = ''; }
        if (id >= 901 && id <= 999 && t === 1) return name || 'Khung động';   // khung động: mở vĩnh viễn, không có số lượng
        return (name || ('Vật phẩm ' + id)) + ' ×' + n;
    },
    // dòng quà gọn cho chỗ hẹp: món "đinh" trước (ví $ > khung > ngọc > còn lại), tối đa k món
    rewardShort: function (list, k) {
        var w = function (r) { var t = Number(r[0]), id = Number(r[1]); return t === 99 ? 0 : (t === 1 && id >= 901 && id <= 999 ? 1 : (t === 2 ? 2 : 3)); };
        var l = (list || []).slice().sort(function (a, b) { return w(a) - w(b); }), out = [];
        for (var i = 0; i < l.length && i < (k || 2); i++) out.push(this.rewardText(l[i]));
        return out.join(' + ') + (l.length > (k || 2) ? ' …' : '');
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
        this._teamMax = side === 'def' ? (Number(d.def_max) || 7) : 5;
        this._teamPick = ((side === 'def' ? d.def : d.atk) || []).slice(0, this._teamMax);
        this._teamPage = 0;
        this.drawTeam();
    },
    drawTeam: function () {
        var side = this._teamSide;
        var p = this.popup(940, 560, side === 'def' ? 'KHO THỦ 7 NINJA — địch cấm 2, 5 con đầu ra trận' : 'ĐỘI CÔNG — chọn sẵn cho bước Cấm – Chọn');
        var max = this._teamMax || 5, gap = max > 5 ? 104 : 120;
        var pick = this._teamPick, all = this._teamAll;
        var power = 0, self = this;
        // 5 ô đã chọn
        for (var i = 0; i < max; i++) {
            var sx = this.W / 2 - (max - 1) * gap / 2 + i * gap, sy = this.H / 2 + 170;
            var h = this.heroOf(pick[i]);
            if (!h) this.slotHead(0, 0, sx, sy, 90, p, 'empty');
            if (h) {
                power += h.getPower ? h.getPower() : 0;
                this.slotHead(h.id, this.qualityOf(h), sx, sy, 90, p, 'ally');
                (function (id) { self.tap(sx, sy, 86, 86, function () { this._teamPick.splice(this._teamPick.indexOf(id), 1); this.drawTeam(); }, p); })(h.id);
            }
        }
        this.label('Lực chiến ' + Ranked.num(power) + ' · chạm ninja để thêm/bỏ (tối đa ' + max + ')', this.W / 2, this.H / 2 + 108, 16, this.gold(), p, undefined, undefined, 5);
        // lưới ninja sở hữu: 2 hàng × 6, chia trang
        var per = 12, pages = Math.max(1, Math.ceil(all.length / per));
        this._teamPage = Math.max(0, Math.min(pages - 1, this._teamPage));
        for (var k = 0; k < per; k++) {
            var hero = all[this._teamPage * per + k];
            if (!hero) break;
            var gx = this.W / 2 - 330 + (k % 6) * 132, gy = this.H / 2 + 20 - Math.floor(k / 6) * 132;
            var on = pick.indexOf(hero.id) >= 0;
            var hdT = this.slotHead(hero.id, this.qualityOf(hero), gx, gy + 6, 100, p, 'ally');
            if (hdT && on) { hdT.setColor(cc.color(130, 130, 130)); this.label('✓', gx, gy + 6, 40, cc.color(140, 240, 160), p, cc.color(0, 40, 0), undefined, 8); }
            this.label(Ranked.num(hero.getPower ? hero.getPower() : 0), gx, gy - 52, 13, on ? cc.color(255, 240, 180) : cc.color(220, 220, 230), p, undefined, undefined, 5);
            (function (id) {
                self.tap(gx, gy, 104, 120, function () {
                    var at = this._teamPick.indexOf(id);
                    if (at >= 0) this._teamPick.splice(at, 1);
                    else if (this._teamPick.length < (this._teamMax || 5)) this._teamPick.push(id);
                    else { Ranked.flash('Tối đa ' + (this._teamMax || 5) + ' ninja — chạm ô trên để bỏ bớt'); return; }
                    this.drawTeam();
                }, p);
            })(hero.id);
        }
        if (pages > 1) {
            this.button('‹', this.W / 2 - 400, this.H / 2 - 45, 50, 60, function () { this._teamPage -= 1; this.drawTeam(); }, 'gray', p, 26);
            this.button('›', this.W / 2 + 400, this.H / 2 - 45, 50, 60, function () { this._teamPage += 1; this.drawTeam(); }, 'gray', p, 26);
            this.label((this._teamPage + 1) + '/' + pages, this.W / 2, this.H / 2 - 222, 15, cc.color(220, 220, 230), p, undefined, undefined, 5);
        }
        var ti = this._info || {};
        if (ti.tac && Number(ti.tac.on)) {   // lá Bí Thuật mặc định của đội này (thủ: bên công không thấy)
            var cur = side === 'def' ? (Number(ti.dcard) || 0) : (Number(ti.acard) || 2), lx = this.W / 2 - 448;
            this.label(side === 'def' ? (cur ? 'BÍ THUẬT THỦ (địch không thấy)' : 'BÍ THUẬT THỦ: Ẩn — tự đổi mỗi ngày') : 'BÍ THUẬT CÔNG mặc định', lx, this.H / 2 - 204, 13, cc.color(255, 215, 120), p, cc.color(60, 20, 0), 0, 8);
            this.cardRow(cur, lx + 38, this.H / 2 - 236, 72, 34, 76, function (id) {
                self.request('RankedCard', [side, id], function (r) {
                    ti.acard = r.acard; ti.dcard = r.dcard;
                    self.drawTeam();
                    Ranked.flash('Bí Thuật: ' + self.cardName(id) + ' — ' + self.cardDesc(id));
                });
            }, p);
        }
        if (side === 'def' && ti.tac && Number(ti.tac.on)) {   // ẤN PHONG THỦ: cấm sẵn 1 nhân vật của bên công (công khai)
            var sx = this.W / 2 + 330, sy = this.H / 2 - 222, sl = Number(ti.seal) || 0;
            this.label('ẤN PHONG THỦ', sx + 20, sy + 22, 13, cc.color(255, 130, 110), p, cc.color(60, 0, 0), undefined, 8);
            if (sl) { this.head(sl, 15, sx - 30, sy - 8, 40, p); this.pic('ban_seal.png', sx - 30, sy - 8, 44, 44, 9, p); }
            else this.label('chưa đặt', sx - 30, sy - 8, 11, cc.color(180, 175, 200), p, undefined, undefined, 8);
            this.button(sl ? 'ĐỔI' : 'ĐẶT', sx + 50, sy - 8, 76, 34, function () { this.showSealPicker(); }, 'gold', p, 14);
        }
        this.button('LƯU ĐỘI HÌNH', this.W / 2, this.H / 2 - 240 + 0, 220, 48, function () {
            if (!this._teamPick.length) { Ranked.flash('Chọn ít nhất 1 ninja'); return; }
            this.request('RankedLineup', [side, this._teamPick.join(',')], function (d) {
                this._info = d; this.closePopup(); this.render(); Ranked.flash('Đã lưu đội hình');
            });
        }, 'gold', p, 18);
    },

    // ---------------------------------------------------------------- J490: lịch sử mùa (mới nhất trên cùng)
    showSeasons: function () {
        var rows = ((this._info || {}).seasons || []).slice().reverse();
        var p = this.popup(900, 560, 'LỊCH SỬ MÙA');
        var minF = Number((this._info || {}).min_fights) || 5;
        for (var k = 0; k < Math.min(6, rows.length); k++) {
            var h = rows[k], y = this.H / 2 + 175 - k * 70, t = Number(h.t) || 0;
            this.nine(k === 0 ? 'panel_hi.png' : 'panel_dark.png', this.W / 2, y, 840, 62, 2, p);
            this.crest(t, this.W / 2 - 370, y, 54, p, 5);
            this.label('MÙA ' + h.s, this.W / 2 - 330, y + 11, 18, cc.color(255, 255, 255), p, undefined, 0, 5);
            this.label(String(h.tn || ''), this.W / 2 - 330, y - 12, 15, this.tierColor(t), p, cc.color(20, 8, 30), 0, 5);
            this.label('Cao nhất ' + Ranked.num(h.pk) + ' RP', this.W / 2 - 110, y + 11, 15, this.gold(), p, undefined, 0, 5);
            this.label('Cuối mùa ' + Ranked.num(h.rp) + ' RP', this.W / 2 - 110, y - 12, 13, cc.color(200, 205, 225), p, undefined, 0, 5);
            var wl = Number(h.w) + Number(h.l);
            this.label('Thắng ' + h.w + ' · Thua ' + h.l + (wl ? ' · ' + Math.round(Number(h.w) * 100 / wl) + '%' : ''), this.W / 2 + 80, y + 11, 15, cc.color(230, 235, 255), p, undefined, 0, 5);
            this.label('Kỷ lục chuỗi ' + (Number(h.ms) || 0) + ((h.tl || []).length ? ' · ★ ' + h.tl.length + ' danh hiệu' : ''), this.W / 2 + 80, y - 12, 13, cc.color(255, 200, 140), p, undefined, 0, 5);
            this.label(Number(h.pos) ? '#' + h.pos : '—', this.W / 2 + 370, y + 6, Number(h.pos) && Number(h.pos) <= 3 ? 28 : 22,
                Number(h.pos) && Number(h.pos) <= 3 ? cc.color(255, 220, 90) : cc.color(255, 255, 255), p, cc.color(40, 20, 0), undefined, 5);
            this.label(Number(h.pos) ? 'hạng' : 'chưa đủ ' + minF + ' trận', this.W / 2 + 370, y - 18, 11, cc.color(190, 190, 205), p, undefined, undefined, 5);
        }
        if (!rows.length) this.label('Chưa có mùa nào kết thúc.', this.W / 2, this.H / 2, 18, cc.color(255, 225, 150), p, undefined, undefined, 5);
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
        if (!rows.length) {
            var le = this.pic('log_empty.png', this.W / 2, this.H / 2 + 40, 200, 200, 4, p);
            if (le) le.runAction(cc.repeatForever(cc.sequence(cc.moveBy(1.4, 0, 8).easing(cc.easeSineInOut()), cc.moveBy(1.4, 0, -8).easing(cc.easeSineInOut()))));
            this.label('Chưa có trận nào mùa này — vào ĐẤU HẠNG nào!', this.W / 2, this.H / 2 - 85, 18, cc.color(255, 225, 150), p, cc.color(40, 20, 0), undefined, 5);
        }
        for (var k = 0; k < per; k++) {
            var h = rows[this._histPage * per + k];
            if (!h) break;
            var y = this.H / 2 + 175 - k * 70;
            this.nine(h.win ? 'panel_hi.png' : 'panel_dark.png', this.W / 2, y, 840, 62, 2, p);
            this.label(h.as_def ? 'PHÒNG THỦ' : (h.revenge ? 'PHỤC THÙ' : 'TẤN CÔNG'), this.W / 2 - 400, y + 10, 14, h.as_def ? cc.color(150, 200, 255) : cc.color(255, 200, 120), p, undefined, 0, 5);
            this.label(Ranked.ago(h.t) + (h.as_def && Number(h.ac) ? ' · bị lật ' + this.cardName(h.ac) : ''), this.W / 2 - 400, y - 12, 12, cc.color(190, 190, 205), p, undefined, 0, 5);
            var foe = h.foe || {};
            this.avatar(foe.icon, this.W / 2 - 270, y, 46, p);
            this.label(String(foe.name || 'Nhẫn giả').slice(0, 16), this.W / 2 - 238, y + 10, 16, cc.color(255, 255, 255), p, undefined, 0, 5);
            this.label((foe.real ? 'S' + foe.server_id : 'Ảnh Phân Thân') + ' · ' + Ranked.num(foe.rp) + ' RP', this.W / 2 - 238, y - 12, 12, cc.color(200, 205, 225), p, undefined, 0, 5);
            // loạt: ser = [n, ván, thắng, thua] (góc nhìn chủ dòng); RP chỉ ghi ở dòng chốt loạt
            var sr = h.ser || null, need = sr ? Math.floor(sr[0] / 2) + 1 : 0, mid = sr && sr[2] < need && sr[3] < need;
            // ván giữa loạt: loạt còn mở ⇒ 'chờ hết loạt'; đã chốt (sid khác loạt đang mở) ⇒ RP nằm ở dòng loạt
            var openSid = Number(((this._info || {}).ser || {}).id) || 0, done = mid && !(Number(h.sid) && Number(h.sid) === openSid) && !(!h.sid && openSid);
            this.label(h.win ? 'THẮNG' : 'THUA', this.W / 2 + 20, sr ? y + 8 : y, 22, h.win ? cc.color(140, 255, 160) : cc.color(255, 140, 130), p, undefined, undefined, 5);
            if (sr) this.label('Bo' + sr[0] + (h.ff ? (Number(h.ff) === 2 ? ' · địch rời ' : ' · bỏ loạt ') : (mid ? ' · ván ' + sr[1] + ' · ' : ' · loạt ')) + sr[2] + '–' + sr[3], this.W / 2 + 20, y - 16, 12, cc.color(255, 225, 120), p, undefined, undefined, 5);
            if (mid) this.label(done ? 'RP ở dòng loạt' : 'chờ hết loạt', this.W / 2 + 120, y, 13, cc.color(200, 200, 215), p, undefined, undefined, 5);
            else this.label((h.delta >= 0 ? '+' : '') + h.delta + ' RP', this.W / 2 + 120, y, 18, h.delta >= 0 ? cc.color(140, 255, 160) : cc.color(255, 140, 130), p, undefined, undefined, 5);
            (function (self, row, yy) {
                if (row.rec) self.button('XEM LẠI', self.W / 2 + 255, yy, 110, 40, function () { this.replayNote(row); }, 'blue', p, 15);
                if (row.can_revenge) self.button('PHỤC THÙ', self.W / 2 + 370, yy, 110, 40, function () { this.showDraft(row.foe, row.id); }, 'gold', p, 15);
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
    // ---------------------------------------------------------------- META liên server + hồ sơ + danh hiệu
    // Chọn Ấn Phong Thủ: ninja "nóng" nhất mùa trước (server info.hot), 9 × 3 mỗi trang; chạm = đặt; nút Bỏ.
    showSealPicker: function (page) {
        var self = this, ti = this._info || {}, hot = ti.hot || [], per = 27, pages = Math.max(1, Math.ceil(hot.length / per));
        page = Math.max(0, Math.min(pages - 1, page || 0));
        var node = new cc.Node(), cx = this.W / 2, cy = this.H / 2;
        this._root.addChild(node, 400);
        var bg = new cc.LayerColor(cc.color(0, 0, 0, 225), this.W, this.H); node.addChild(bg, 0);
        var card = new cc.LayerColor(cc.color(30, 12, 22, 255), 896, 466); card.setPosition(cx - 448, cy - 233); node.addChild(card, 1);
        this.nine('panel_dark.png', cx, cy, 900, 470, 2, node);
        this.label('ẤN PHONG THỦ — cấm sẵn 1 nhân vật khi ai đó đánh bạn', cx, cy + 205, 18, cc.color(255, 140, 120), node, cc.color(60, 0, 0), undefined, 5);
        this.label('Công khai cho bên công thấy · chỉ áp khi họ có ninja đó và vẫn còn ≥ 5 ninja · xếp theo độ phổ biến mùa này',
            cx, cy + 180, 12, cc.color(210, 200, 225), node, undefined, undefined, 5);
        var close = function () { node.removeFromParent(); };
        var pick = function (id) {
            self.request('RankedSeal', [id], function (r) { ti.seal = r.seal; close(); self.drawTeam(); Ranked.flash(r.seal ? 'Đã đặt Ấn Phong Thủ' : 'Đã bỏ Ấn Phong Thủ'); });
        };
        for (var i = 0; i < per; i++) {
            var id = hot[page * per + i];
            if (!id) break;
            (function (hid, x, y) {
                self.head(hid, 15, x, y, 64, node);
                self.elIcon(self.elOf(hid), x - 26, y + 26, 20, node, 9);
                if (Number(ti.seal) === hid) self.pic('ban_seal.png', x, y, 70, 70, 9, node);
                self.tap(x, y, 80, 80, function () { pick(hid); }, node);
            })(id, cx - 4 * 92 + (i % 9) * 92, cy + 118 - Math.floor(i / 9) * 96);
        }
        if (pages > 1) {
            this.button('‹', cx - 420, cy + 20, 36, 60, function () { close(); self.showSealPicker(page - 1); }, 'gray', node, 22);
            this.button('›', cx + 420, cy + 20, 36, 60, function () { close(); self.showSealPicker(page + 1); }, 'gray', node, 22);
        }
        this.button('BỎ ẤN', cx - 110, cy - 196, 150, 42, function () { pick(0); }, 'gray', node, 16);
        this.button('ĐÓNG', cx + 110, cy - 196, 150, 42, close, 'gold', node, 16);
    },
    showMeta: function () {
        this.request('RankedMeta', [], function (m) { this._meta = m || {}; this.drawMeta(); });
    },
    // META 06/12 — làm lại theo tư duy trang meta chuyên nghiệp nhưng chất Ninja: tab cuộn bên trái, mỗi tab trả lời
    // MỘT câu hỏi của người chơi; số là nhân vật chính (to, màu tốt/xấu), chữ phụ nhỏ mờ; hình thay chữ; trống có lời mời.
    META_TABS: [['NÊN CẤM', 'Ai đang bị cấm nhiều nhất?'], ['NÊN CHỌN', 'Ninja nào đang được tin dùng?'], ['ĐỘI HÌNH', 'Duyên nào thắng nhiều — tuần này ai là Ngựa Ô?'],
        ['HỒ SƠ', 'Bạn mạnh ở đâu?'], ['DANH HIỆU', 'Ai đang đeo danh hiệu mùa?']],
    drawMeta: function () {
        var m = this._meta || {}, d = this._info || {}, self = this, cx = this.W / 2, cy = this.H / 2;
        var tab = this._metaTab || 0;
        var p = this.popup(1080, 610, 'META LIÊN SERVER' + (d.season ? ' · MÙA ' + d.season : ''));
        // tab cuộn bên trái
        for (var i = 0; i < this.META_TABS.length; i++) {
            (function (k, ty) {
                var on = k === tab, tb = self.pic(on ? 'tab_on.png' : 'tab_off.png', cx - 446, ty, 60, 168, 3, p);
                if (tb) tb.setRotation(90);
                self.label(self.META_TABS[k][0], cx - 446, ty, on ? 17 : 15, on ? cc.color(255, 236, 160) : cc.color(205, 200, 225), p, cc.color(30, 0, 40), undefined, 5);
                self.tap(cx - 446, ty, 170, 60, function () { self._metaTab = k; self.drawMeta(); }, p);
            })(i, cy + 196 - i * 84);
        }
        var x0 = cx + 84;   // tâm vùng nội dung (rộng ~860)
        this.label(this.META_TABS[tab][1], x0, cy + 232, 22, this.gold(), p, cc.color(60, 20, 0), undefined, 5);
        this.label(Number(m.n) ? Ranked.num(m.n) + ' trận · cả 3 server · cập nhật liên tục' : 'Mùa mới — chưa có trận nào', x0, cy + 206, 12, cc.color(185, 180, 205), p, undefined, undefined, 5);
        [this.metaHeroes, this.metaHeroes, this.metaTeam, this.metaMe, this.metaTitles][tab].call(this, p, m, d, x0, cy, tab);
    },
    metaEmpty: function (p, x, y, msg) {
        this.pic('log_empty.png', x, y + 30, 150, 150, 3, p);
        this.label(msg, x, y - 70, 15, cc.color(220, 215, 235), p, cc.color(0, 0, 0), undefined, 5);
    },
    // thanh chakra: nền tối + phần sáng theo tỉ lệ
    chakraBar: function (p, x, y, w, frac, col) {
        this.pic('bar_bg.png', x, y, w, 12, 4, p);
        var f = this.pic('bar_fill.png', x - w / 2, y, w, 12, 5, p);
        if (f) { f.setAnchorPoint(0, 0.5); f.setScaleX(f.getScaleX() * Math.max(0.02, Math.min(1, frac))); f.setColor(col); }
    },
    // tab 0/1: 5 thẻ chân dung — #hạng, ấn hệ, tên, % TO, thanh chakra, số trận mờ
    metaHeroes: function (p, m, d, x0, cy, tab) {
        var list = tab === 0 ? (m.ban || []) : (m.pick || []), self = this;
        if (!list.length) { this.metaEmpty(p, x0, cy, 'Chưa có số liệu — trận của bạn sẽ viết nên META mùa này!'); return; }
        var col = tab === 0 ? cc.color(255, 120, 100) : cc.color(130, 200, 255), max = 1, wr = {};
        for (var i = 0; i < list.length; i++) max = Math.max(max, Number(list[i].pct) || 0);
        for (var w = 0; w < (m.win || []).length; w++) wr[m.win[w].hero_id] = m.win[w].pct;
        for (var k = 0; k < list.length && k < 5; k++) {
            var r = list[k], x = x0 + (k - 2) * 168, y = cy + 40, cfg = this.heroCfg(r.hero_id), top = k === 0;
            this.nine(top ? 'panel_hi.png' : 'panel_dark.png', x, y, 156, 290, 2, p);
            this.label('#' + (k + 1), x - 62, y + 124, top ? 22 : 18, top ? this.gold() : cc.color(220, 215, 235), p, cc.color(0, 0, 0), 0, 6);
            this.slotHead(r.hero_id, 15, x, y + 52, 104, p, tab === 0 ? 'enemy' : 'ally', top);
            this.elIcon(this.elOf(r.hero_id), x - 46, y + 96, 30, p, 9);
            if (tab === 0) this.pic('ban_seal.png', x + 44, y + 12, 40, 40, 8, p);
            if (this.isDh(r.hero_id)) this.label('♞', x + 50, y + 100, 18, cc.color(255, 215, 90), p, cc.color(40, 20, 0), undefined, 9);
            this.label(String((cfg && cfg.name) || ('#' + r.hero_id)).slice(0, 15), x, y - 18, 14, cc.color(245, 245, 255), p, cc.color(0, 0, 0), undefined, 6);
            this.label(r.pct + '%', x, y - 56, 34, col, p, cc.color(0, 0, 0), undefined, 6);
            this.chakraBar(p, x, y - 86, 120, (Number(r.pct) || 0) / max, col);
            var sub = Ranked.num(r.n) + (tab === 0 ? ' lần bị cấm' : ' lần ra trận');
            if (tab === 1 && wr[r.hero_id] !== undefined) sub = 'thắng ' + wr[r.hero_id] + '%';
            this.label(sub, x, y - 108, 12, tab === 1 && wr[r.hero_id] !== undefined ? (wr[r.hero_id] >= 50 ? cc.color(140, 255, 160) : cc.color(255, 160, 140)) : cc.color(175, 170, 195), p, undefined, undefined, 6);
        }
        // dải dưới: câu trả lời phụ
        if (tab === 0) {
            // KHẮC CHẾ: top bị cấm thuộc hệ gì ⇒ hệ nào khắc nó (Thể ngoài vòng: không ai khắc)
            this.label('KHẮC CHẾ', x0 - 400, cy - 150, 15, cc.color(255, 205, 150), p, cc.color(0, 0, 0), 0, 5);
            var bt = (this.tac() || {}).beats || {};
            for (var q = 0; q < list.length && q < 3; q++) {
                var el = this.elOf(list[q].hero_id), by = 0, qx = x0 - 230 + q * 250;
                for (var e in bt) if (Number(bt[e]) === el) by = Number(e);
                this.nine('panel_dark.png', qx + 50, cy - 150, 236, 64, 2, p);
                this.head(list[q].hero_id, 15, qx - 30, cy - 150, 46, p);
                this.label('⇐', qx + 14, cy - 150, 20, cc.color(255, 230, 170), p, cc.color(0, 0, 0), undefined, 6);
                if (by) { this.elIcon(by, qx + 62, cy - 150, 42, p, 6); this.label('hệ ' + this.EL_NAME[by] + ' khắc', qx + 90, cy - 150, 13, this.elCol(by), p, cc.color(0, 0, 0), 0, 6); }
                else this.label('Thể: không bị khắc', qx + 40, cy - 150, 13, cc.color(245, 225, 120), p, cc.color(0, 0, 0), 0, 6);
            }
            this.label('Ở Cấm – Chọn, ninja địch có ▲ đỏ là con khắc đội bạn — cấm nó trước.', x0, cy - 214, 12, cc.color(200, 190, 225), p, undefined, undefined, 5);
        }
        else {
            var wl = m.win || [];
            this.label(wl.length ? 'THẮNG NHIỀU NHẤT' : 'Tỉ lệ thắng: cần ≥ ' + (m.min_n || 20) + ' trận mỗi ninja', x0 - 380, cy - 160, 14, cc.color(140, 255, 160), p, cc.color(0, 0, 0), 0, 5);
            for (var j = 0; j < wl.length && j < 5; j++) {
                var hx = x0 - 160 + j * 110;
                this.head(wl[j].hero_id, 15, hx, cy - 160, 44, p);
                this.label(wl[j].pct + '%', hx + 30, cy - 160, 16, cc.color(140, 255, 160), p, cc.color(0, 0, 0), 0, 6);
            }
        }
        if (tab === 1) this.metaCards(p, m, x0, cy - 214);
    },
    // % lá thủ hôm qua — 1 dòng nhỏ (thẻ chỉ là gia vị)
    metaCards: function (p, m, x, y) {
        var dc = m.dcard || [], parts = [];
        for (var i = 0; i < dc.length; i++) parts.push(this.cardName(dc[i].id) + ' ' + dc[i].pct + '%');
        this.label('Lá thủ hôm qua (cả 3 server): ' + (parts.length ? parts.join(' · ') : 'chưa có'), x, y, 12, cc.color(200, 190, 225), p, undefined, undefined, 5);
    },
    // tab 2: duyên thắng nhiều (trái, khối chính) · Ngựa Ô · Tâm Điểm (phải)
    metaTeam: function (p, m, d, x0, cy) {
        var self = this, lx = x0 - 170, rx = x0 + 280, bs = m.bonds || [], all = (this.tac() || {}).bonds || [];
        this.nine('panel_dark.png', lx, cy - 4, 500, 400, 2, p);
        this.label('DUYÊN THẮNG NHIỀU NHẤT', lx, cy + 176, 16, cc.color(255, 215, 90), p, cc.color(60, 20, 0), undefined, 5);
        if (!bs.length) {
            this.label('Chưa duyên nào đủ 5 trận.', lx, cy + 60, 14, cc.color(200, 195, 220), p, undefined, undefined, 5);
            this.label('Xếp nhân vật cùng duyên (Đội 7, Sannin, Akatsuki…) chung đội', lx, cy + 30, 13, cc.color(175, 170, 195), p, undefined, undefined, 5);
            this.label('⇒ +% đúng loại chỉ số của duyên. Dây vàng ở Cấm – Chọn.', lx, cy + 8, 13, cc.color(175, 170, 195), p, undefined, undefined, 5);
        }
        for (var i = 0; i < bs.length && i < 5; i++) {
            var bd = null, y = cy + 128 - i * 64;
            for (var a = 0; a < all.length; a++) if (all[a].id === bs[i].id) bd = all[a];
            if (!bd) continue;
            for (var c = 0; c < bd.chars.length && c < 4; c++) this.head(bd.chars[c][0], 15, lx - 210 + c * 46, y, 40, p);
            this.label(bd.name, lx - 20, y + 10, 15, cc.color(245, 240, 255), p, cc.color(0, 0, 0), 0, 6);
            this.label(Ranked.num(bs[i].n) + ' trận', lx - 20, y - 12, 11, cc.color(175, 170, 195), p, undefined, 0, 6);
            this.label(bs[i].pct + '%', lx + 236, y, 28, bs[i].pct >= 50 ? cc.color(140, 255, 160) : cc.color(255, 160, 140), p, cc.color(0, 0, 0), 1, 6);
        }
        var row = function (title, ids, y, col, mark, empty) {
            self.nine('panel_dark.png', rx, y, 330, 120, 2, p);
            self.label(title, rx, y + 40, 15, col, p, cc.color(0, 0, 0), undefined, 5);
            if (!ids || !ids.length) { self.label(empty, rx, y - 6, 12, cc.color(175, 170, 195), p, undefined, undefined, 5); return; }
            var n = Math.min(5, ids.length);
            for (var j = 0; j < n; j++) {
                var hx = rx - (n - 1) * 30 + j * 60;
                self.head(ids[j], 15, hx, y - 8, 50, p);
                if (mark) self.label(mark, hx + 20, y - 30, 14, col, p, cc.color(0, 0, 0), undefined, 7);
            }
        };
        row('NGỰA Ô TUẦN NÀY  ♞ +' + Math.round((Number((this.tac() || {}).dh_pct) || 0) * 100) + '%', m.dh, cy + 132, cc.color(255, 215, 90), '♞', 'Cần ≥ ' + (m.min_n || 20) + ' trận để chọn Ngựa Ô');
        row('TÂM ĐIỂM HÔM NAY  +' + Math.round(((Number(d.focus_mul) || 1.2) - 1) * 100) + '%', m.focus || d.focus, cy - 4, cc.color(255, 180, 90), '', '—');
        this.nine('panel_dark.png', rx, cy - 140, 330, 120, 2, p);
        this.label('KÌNH ĐỊCH ⚔', rx, cy - 100, 15, cc.color(255, 120, 100), p, cc.color(0, 0, 0), undefined, 5);
        var rv = (this.tac() || {}).rivals || [], nm = [];
        for (var r = 0; r < rv.length; r++) nm.push(rv[r].name);
        this.label(nm.slice(0, 3).join(' · '), rx, cy - 130, 11, cc.color(235, 225, 245), p, undefined, undefined, 5);
        this.label(nm.slice(3).join(' · ') + (nm.length ? '  — gặp nhau: cả hai +' + Math.round((Number((this.tac() || {}).rival) || 0) * 100) + '%' : ''), rx, cy - 150, 11, cc.color(235, 225, 245), p, undefined, undefined, 5);
        this.metaCards(p, m, x0, cy - 236);
    },
    // vòng tỉ lệ thắng kiểu ấn chú
    ring: function (p, x, y, r, frac, col, big, cap) {
        var dn = new cc.DrawNode(), seg = 60, i, a0, a1;
        for (i = 0; i < seg; i++) { a0 = Math.PI / 2 - i * 2 * Math.PI / seg; a1 = Math.PI / 2 - (i + 1) * 2 * Math.PI / seg;
            dn.drawSegment(cc.p(x + r * Math.cos(a0), y + r * Math.sin(a0)), cc.p(x + r * Math.cos(a1), y + r * Math.sin(a1)), 7, cc.color(60, 45, 80, 255)); }
        var n = Math.round(seg * Math.max(0, Math.min(1, frac)));
        for (i = 0; i < n; i++) { a0 = Math.PI / 2 - i * 2 * Math.PI / seg; a1 = Math.PI / 2 - (i + 1) * 2 * Math.PI / seg;
            dn.drawSegment(cc.p(x + r * Math.cos(a0), y + r * Math.sin(a0)), cc.p(x + r * Math.cos(a1), y + r * Math.sin(a1)), 6, cc.color(col.r, col.g, col.b, 255)); }
        p.addChild(dn, 5);
        this.label(big, x, y + 6, r > 60 ? 40 : 26, col, p, cc.color(0, 0, 0), undefined, 6);
        this.label(cap, x, y - (r > 60 ? 28 : 20), 12, cc.color(200, 195, 220), p, undefined, undefined, 6);
    },
    metaMe: function (p, m, d, x0, cy) {
        var me = m.me || {}, w = Number(me.w) || 0, l = Number(me.l) || 0, dw = Number(me.dw) || 0, dn = Number(me.dn) || 0;
        var good = function (f) { return f >= 0.5 ? cc.color(140, 255, 160) : cc.color(255, 170, 130); };
        var fa = w + l ? w / (w + l) : 0, fd = dn ? dw / dn : 0;
        this.ring(p, x0 - 300, cy + 60, 90, fa, good(fa), w + l ? Math.round(fa * 100) + '%' : '—', 'THẮNG KHI CÔNG');
        this.label(w + ' thắng · ' + l + ' thua', x0 - 300, cy - 50, 13, cc.color(220, 215, 235), p, undefined, undefined, 5);
        this.ring(p, x0 - 300, cy - 140, 56, fd, good(fd), dn ? Math.round(fd * 100) + '%' : '—', 'GIỮ THỦ');
        var tiles = [[me.ms || 0, 'chuỗi thắng dài nhất'], [me.bk || 0, 'lần hạ TRUY NÃ'], [me.up || 0, 'lần lấy yếu thắng mạnh'],
            [me.dh || 0, 'thắng nhờ Ngựa Ô ♞'], [dw, 'lần giữ thủ'], [w + l + dn, 'tổng trận']];
        for (var i = 0; i < tiles.length; i++) {
            var tx = x0 - 30 + (i % 3) * 170, ty = cy + 118 - Math.floor(i / 3) * 112;
            this.nine('panel_dark.png', tx, ty, 156, 100, 2, p);
            this.label(String(tiles[i][0]), tx, ty + 12, 34, Number(tiles[i][0]) ? this.gold() : cc.color(150, 145, 170), p, cc.color(0, 0, 0), undefined, 5);
            this.label(tiles[i][1], tx, ty - 28, 12, cc.color(200, 195, 220), p, undefined, undefined, 5);
        }
        this.label('NINJA RUỘT', x0 - 110, cy - 96, 15, cc.color(255, 215, 120), p, cc.color(60, 20, 0), 0, 5);
        var fav = me.fav || [];
        if (!fav.length) this.label('Đánh vài trận để biết ninja ruột của bạn', x0 + 170, cy - 140, 13, cc.color(175, 170, 195), p, undefined, undefined, 5);
        for (var f = 0; f < fav.length && f < 3; f++) {
            var fx = x0 - 60 + f * 180, n = Number(fav[f].n) || 0, fw = Number(fav[f].w) || 0, fr = n ? fw / n : 0;
            this.head(fav[f].hero_id, 15, fx, cy - 150, 60, p);
            this.label(n ? Math.round(fr * 100) + '%' : '—', fx + 40, cy - 138, 22, good(fr), p, cc.color(0, 0, 0), 0, 6);
            this.label(n + ' trận', fx + 40, cy - 162, 11, cc.color(175, 170, 195), p, undefined, 0, 6);
        }
    },
    // tab 4: 6 danh hiệu = 6 bảng treo kiểu truy nã; ai đang giữ ⇒ bảng sáng + tên
    metaTitles: function (p, m, d, x0, cy) {
        var T = m.titles || {}, tac = d.tac || {}, need = tac.need || {}, names = T.names || tac.titles || {}, mine = T.mine || [], who = {};
        var cond = { 1: 'Top 1 liên server', 2: 'chuỗi thắng ≥ ' + (need[2] || 8), 3: 'hạ ≥ ' + (need[3] || 3) + ' Truy Nã', 4: 'giữ thủ ≥ ' + (need[4] || 10),
            5: '≥ ' + (need[5] || 5) + ' lần thắng khi yếu hơn', 6: '≥ ' + (need[6] || 10) + ' thắng với 2 ♞' };
        for (var h = 0; h < (T.holders || []).length; h++) { var o = T.holders[h]; who[o.t] = String(o.who || '').slice(0, 12) + (o.server_id ? ' · S' + o.server_id : ''); }
        for (var k = 1; k <= 6; k++) {
            var x = x0 + ((k - 1) % 3 - 1) * 272, y = cy + 92 - Math.floor((k - 1) / 3) * 196, own = mine.indexOf(k) >= 0, has = !!who[k];
            this.nine(has ? 'panel_hi.png' : 'panel_dark.png', x, y, 252, 180, 2, p);
            var cr = this.pic('crest_' + Math.min(5, k - 1) + '.png', x, y + 36, 74, 74, 4, p);
            if (cr && !has) cr.setColor(cc.color(120, 115, 135));
            if (own) { var gl = this.pic('glow.png', x, y + 36, 130, 130, 3, p); if (gl) gl.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.8, 90), cc.fadeTo(0.8, 255)))); }
            this.label('★ ' + (names[k] || ''), x, y - 18, 16, has ? this.gold() : cc.color(230, 215, 190), p, cc.color(40, 10, 0), undefined, 5);
            this.label(has ? who[k] : cond[k], x, y - 48, has ? 15 : 12, has ? cc.color(255, 255, 255) : cc.color(175, 170, 195), p, undefined, undefined, 5);
            if (!has) this.label('chưa ai giữ', x, y - 68, 11, cc.color(140, 135, 160), p, undefined, undefined, 5);
        }
        this.label(mine.length ? 'Bạn đang đeo ' + mine.length + ' danh hiệu — ★ hiện cạnh tên trên BXH cả mùa!' : 'Hết mùa: người cao nhất mỗi mục (cả 3 server) đeo ★ suốt mùa sau',
            x0, cy - 236, 13, mine.length ? cc.color(255, 225, 90) : cc.color(200, 195, 220), p, undefined, undefined, 5);
    },
    // ---------------------------------------------------------------- GIẢI ĐẤU HẠNG CUỐI TUẦN (đợt D): bảng nhánh 16 + dự đoán bằng phiếu
    showCup: function () {
        this.request('RankedCup', [], function (c) { this._cup = c; this.drawCup(); });
    },
    cupClock: function (sec) {
        var d = new Date(Number(sec) * 1000), pad = function (n) { return (n < 10 ? '0' : '') + n; };
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
    },
    // trạng thái 1 dòng: chờ chốt / vòng kế tiếp / vô địch
    cupStatus: function (c) {
        var cu = c.cup, names = c.round_name || [];
        if (!c.live) return 'Chốt Top 16 lúc ' + this.cupClock(c.lock) + ' thứ 7 · vòng 1/8 ' + this.cupClock(c.rounds[0]);
        if (cu.cancel) return 'Tuần này không đủ người đủ điều kiện — giải huỷ';
        var f = cu.m['4-0'];
        if (f && f.w && f.w !== '-') { var cp = cu.players[f.w === 'a' ? f.a : f.b]; return '★ VÔ ĐỊCH: ' + (cp ? cp.name + ' · S' + cp.sid : '?'); }
        var dn = cu.done || [];
        for (var r = 0; r < 4; r++) if (!Number(dn[r])) return names[r] + (Number(c.now) < Number(c.rounds[r]) ? ' lúc ' + this.cupClock(c.rounds[r]) + ' · đoán trước giờ đánh 1 phút' : ' đang đánh…');
        return 'Đang chốt quà…';
    },
    drawCup: function () {
        var c = this._cup || {}, self = this, cx = this.W / 2, cy = this.H / 2;
        var p = this.popup(1090, 610, null);
        this.pic('draft_bg.jpg', cx, cy, 1046, 566, 1, p);
        this.label('GIẢI ĐẤU HẠNG · THỨ 7', cx, cy + 270, 26, this.gold(), p, cc.color(70, 15, 0), undefined, 6);
        this.label(this.cupStatus(c), cx, cy + 238, 15, cc.color(255, 230, 150), p, cc.color(40, 0, 60), undefined, 6);
        var tk = c.tickets || {};
        this.label('Phiếu Dự Đoán: ' + (tk.left || 0) + ' · +1 mỗi ' + tk.per + ' loạt Đấu Hạng (tối đa ' + tk.max + '/tuần) · đoán đúng nhận quà cố định, KHÔNG cược KC',
            cx, cy - 262, 13, cc.color(220, 225, 245), p, cc.color(0, 0, 0), undefined, 6);
        if (!c.live || !c.cup || c.cup.cancel) { this.drawCupProj(p, c, cx, cy); return; }
        var cu = c.cup, dn = new cc.DrawNode();
        p.addChild(dn, 3);
        // vị trí từng trận: nửa trái r1 0–3, r2 0–1, r3 0; nửa phải r1 4–7, r2 2–3, r3 1; chung kết giữa
        var X = [450, 310, 175, 0], GAP = [110, 220, 0, 0], CW = [132, 132, 132, 150];   // CW = bề rộng thẻ theo vòng
        var pos = function (r, i) {
            if (r === 4) return { x: cx, y: cy - 10 };
            var half = ROUND_HALF(r), right = i >= half, k = right ? i - half : i, n = half;
            var y = r === 3 ? cy - 10 : cy - 10 + (n - 1) * GAP[r - 1] / 2 - k * GAP[r - 1];
            return { x: cx + (right ? 1 : -1) * X[r - 1], y: y };
        };
        function ROUND_HALF(r) { return [4, 2, 1][r - 1]; }
        var gold = cc.color(255, 205, 90), dim = cc.color(120, 110, 150);
        for (var r = 1; r <= 3; r++) for (var i = 0; i < [8, 4, 2][r - 1]; i++) {
            var a = pos(r, i), b = pos(r + 1, Math.floor(i / 2)), m = cu.m[r + '-' + i] || {};
            var dir = b.x > a.x ? 1 : -1, ax = a.x + dir * CW[r - 1] / 2, bx = b.x - dir * CW[r] / 2;   // nối từ MÉP thẻ (thẻ trong suốt)
            var col = m.w && !m.bye ? gold : dim, mid = (ax + bx) / 2;
            dn.drawSegment(cc.p(ax, a.y), cc.p(mid, a.y), 1.5, col);
            dn.drawSegment(cc.p(mid, a.y), cc.p(mid, b.y), 1.5, col);
            dn.drawSegment(cc.p(mid, b.y), cc.p(bx, b.y), 1.5, col);
        }
        for (var r2 = 1; r2 <= 4; r2++) for (var j = 0; j < [8, 4, 2, 1][r2 - 1]; j++) {
            (function (key, q) { self.cupCard(p, c, key, q.x, q.y, key === '4-0'); })(r2 + '-' + j, pos(r2, j));
        }
        var names = c.round_name || [];
        for (var h = 0; h < 3; h++) {
            this.label(names[h] || '', cx - X[h], cy + 212, 12, cc.color(200, 190, 230), p, undefined, undefined, 6);
            this.label(names[h] || '', cx + X[h], cy + 212, 12, cc.color(200, 190, 230), p, undefined, undefined, 6);
        }
        this.pic('crest_5.png', cx, cy + 120, 120, 120, 4, p);
        this.label(names[3] || 'Chung kết', cx, cy + 56, 15, this.gold(), p, cc.color(60, 10, 0), undefined, 6);
    },
    // thẻ trận: 2 dòng tên + tỉ số; thắng sáng vàng; ✓ phe mình đoán; thanh tỉ lệ đoán
    cupCard: function (p, c, key, x, y, big) {
        var cu = c.cup, m = cu.m[key] || {}, w = big ? 150 : 132, self = this;
        this.nine(m.w && !m.bye ? 'panel_hi.png' : 'panel_dark.png', x, y, w, 50, 4, p);
        var side = function (pid, k, yy, sc) {
            var pl = cu.players[pid], won = m.w === k, done = !!m.w && m.w !== '-';
            if (!pl) { self.label(m.bye && m.w ? '—' : '?', x - w / 2 + 10, yy, 12, cc.color(150, 145, 170), p, undefined, 0, 6); return; }
            self.label((m.my === k ? '✓ ' : '') + String(pl.name || '').slice(0, big ? 12 : 10), x - w / 2 + 8, yy, 13,
                won ? cc.color(255, 225, 110) : (done ? cc.color(150, 145, 170) : cc.color(240, 240, 250)), p, undefined, 0, 6);
            if (!m.bye && done) self.label(String(sc), x + w / 2 - 10, yy, 13, won ? cc.color(255, 225, 110) : cc.color(160, 155, 180), p, undefined, 1, 6);
        };
        side(m.a, 'a', y + 11, (m.s || [])[0] || 0);
        side(m.b, 'b', y - 11, (m.s || [])[1] || 0);
        var va = (m.vote || [])[0] || 0, vb = (m.vote || [])[1] || 0;
        if (va + vb > 0) {
            var dn = new cc.DrawNode(), L = x - w / 2 + 6, R2 = x + w / 2 - 6, cut = L + (R2 - L) * va / (va + vb);
            dn.drawSegment(cc.p(L, y - 24), cc.p(cut, y - 24), 2, cc.color(255, 110, 90));
            dn.drawSegment(cc.p(cut, y - 24), cc.p(R2, y - 24), 2, cc.color(100, 170, 255));
            p.addChild(dn, 6);
        }
        if (m.a && m.b) this.tap(x, y, w, 50, function () { self.showCupMatch(key); }, p);
    },
    // trước giờ chốt: Top 16 DỰ KIẾN (theo RP hiện tại) — leo hạng để kịp suất
    drawCupProj: function (p, c, cx, cy) {
        var list = c.proj || [];
        this.label(c.cup && c.cup.cancel ? 'Giải tuần này huỷ (thiếu người đủ điều kiện)' : 'TOP 16 DỰ KIẾN (chốt theo RP lúc ' + this.cupClock(c.lock) + ')', cx, cy + 200, 18, cc.color(255, 215, 120), p, cc.color(40, 0, 40), undefined, 6);
        if (!list.length) {
            var tr = this.pic('crest_5.png', cx, cy + 40, 200, 200, 4, p);
            if (tr) tr.runAction(cc.repeatForever(cc.sequence(cc.moveBy(1.4, 0, 8).easing(cc.easeSineInOut()), cc.moveBy(1.4, 0, -8).easing(cc.easeSineInOut()))));
            this.label('Chưa ai đủ điều kiện — đánh đủ trận + thắng người thật để giành suất!', cx, cy - 90, 16, cc.color(255, 225, 150), p, cc.color(40, 0, 40), undefined, 6);
        }
        for (var i = 0; i < list.length && i < 16; i++) {
            var col = i < 8 ? 0 : 1, row = i % 8, x = cx + (col ? 230 : -230), y = cy + 150 - row * 50, r = list[i];
            this.nine(i < 4 ? 'panel_hi.png' : 'panel_dark.png', x, y, 400, 44, 3, p);
            this.label('#' + (i + 1), x - 180, y, 16, this.gold(), p, undefined, 0, 5);
            this.avatar(r.icon, x - 120, y, 36, p);
            this.label(String(r.name || '').slice(0, 16) + ' · S' + r.sid, x - 92, y, 14, cc.color(240, 240, 250), p, undefined, 0, 5);
            this.label(Ranked.num(r.rp) + ' RP', x + 185, y, 14, this.gold(), p, undefined, 1, 5);
        }
        var pz = c.prize || {}, pn = c.place_name || {}, self2 = this;
        this.label('Quà: ' + (pn.champ || 'Vô địch') + ' ' + self2.rewardShort(pz.champ, 2) + ' · ' + (pn.final || 'Á quân') + ' ' + self2.rewardShort(pz.final, 1) +
            ' · Top 4 ' + self2.rewardShort(pz.sf, 1) + ' · Top 8/16 ' + self2.rewardShort(pz.qf, 1), cx, cy - 236, 13, cc.color(255, 225, 150), p, cc.color(0, 0, 0), undefined, 6);
    },
    // chi tiết trận: 2 thẻ người chơi + đội thủ đã chụp + tỉ lệ đoán + nút đoán / các ván + xem lại
    showCupMatch: function (key) {
        var c = this._cup || {}, cu = c.cup, m = cu.m[key], self = this, W = this.W, H = this.H;
        var r = Number(key.split('-')[0]), names = c.round_name || [];
        var p = this.popup(900, 560, (names[r - 1] || '') + ' · LOẠT BO3', function () { this.drawCup(); });
        var VS = [cu.players[m.a], cu.players[m.b]], COL = [cc.color(255, 120, 100), cc.color(110, 180, 255)];
        for (var s = 0; s < 2; s++) {
            var pl = VS[s], x = W / 2 + (s ? 232 : -232), won = m.w === (s ? 'b' : 'a');   // khe giữa 2 thẻ cho VS / tỉ số
            if (!pl) continue;
            this.nine(won ? 'panel_hi.png' : 'panel_dark.png', x, H / 2 + 90, 360, 230, 2, p);
            this.avatar(pl.icon, x - 130, H / 2 + 165, 60, p);
            this.label(String(pl.name || '').slice(0, 14), x - 92, H / 2 + 178, 18, COL[s], p, cc.color(0, 0, 0), 0, 5);
            this.label('S' + pl.sid + ' · ' + pl.tier + ' · ' + Ranked.num(pl.rp) + ' RP', x - 92, H / 2 + 154, 13, cc.color(220, 220, 235), p, undefined, 0, 5);
            this.label('Lực đội thủ ' + Ranked.num(pl.power), x - 92, H / 2 + 134, 13, cc.color(255, 225, 150), p, undefined, 0, 5);
            var team = pl.team || [];
            for (var t = 0; t < team.length && t < 7; t++) {
                var hx = x - 126 + (t % 4) * 82 + (t >= 4 ? 41 : 0), hy = H / 2 + (t < 4 ? 82 : 14);
                this.slotHead(team[t].hero_id, team[t].quality, hx, hy, 60, p, s ? 'ally' : 'enemy');
                this.elIcon(this.elOf(team[t].hero_id), hx - 22, hy + 22, 18, p, 9);
            }
            if (Number(pl.seal)) { this.label('Ấn', x + 112, H / 2 + 196, 11, cc.color(255, 150, 120), p, undefined, undefined, 5); this.slotHead(Number(pl.seal), 1, x + 148, H / 2 + 172, 40, p, 'enemy'); this.pic('ban_seal.png', x + 148, H / 2 + 172, 42, 42, 7, p); }
        }
        this.label(m.w ? (m.s[0] + ' – ' + m.s[1]) : 'VS', W / 2, H / 2 + 110, m.w ? 40 : 34, cc.color(255, 255, 255), p, cc.color(0, 0, 0), undefined, 6);
        var va = (m.vote || [])[0] || 0, vb = (m.vote || [])[1] || 0, tot = va + vb;
        var pa = tot ? Math.round(va * 100 / tot) : 50;
        var vb2 = new cc.DrawNode(), L = W / 2 - 300, cut = L + 600 * (tot ? va / tot : 0.5);   // thanh 2 màu đúng phe
        vb2.drawRect(cc.p(L - 2, H / 2 - 64), cc.p(L + 602, H / 2 - 40), cc.color(0, 0, 0, 160), 1, cc.color(255, 220, 140));
        vb2.drawRect(cc.p(L, H / 2 - 62), cc.p(cut, H / 2 - 42), COL[0], 0, COL[0]);
        vb2.drawRect(cc.p(cut, H / 2 - 62), cc.p(L + 600, H / 2 - 42), COL[1], 0, COL[1]);
        p.addChild(vb2, 5);
        this.label(pa + '% đoán', W / 2 - 290, H / 2 - 52, 13, cc.color(255, 255, 255), p, cc.color(0, 0, 0), 0, 6);
        this.label((100 - pa) + '% đoán', W / 2 + 290, H / 2 - 52, 13, cc.color(255, 255, 255), p, cc.color(0, 0, 0), 1, 6);
        this.label('tổng ' + tot + ' phiếu', W / 2, H / 2 - 52, 13, cc.color(255, 240, 200), p, cc.color(0, 0, 0), undefined, 6);   // giữa thanh: tổng, không dính phe nào
        if (!m.w) {
            var vr = (c.vote_reward || [])[r - 1] || [], rw = [];
            for (var q = 0; q < vr.length; q++) rw.push(this.rewardText(vr[q]));
            var me = Number(gamePlayer.id || 0), mine = me && (me === Number(m.a) || me === Number(m.b));
            var closeAt = Number((c.rounds || [])[r - 1]) - Number(c.close_s || 60), open = Number(c.now) < closeAt && !mine && !m.my;
            this.label(m.my ? 'Bạn đã đoán: ' + (VS[m.my === 'b' ? 1 : 0] || {}).name : (mine ? 'Trận của bạn — không được tự đoán' : 'Đoán đúng nhận ' + rw.join(' + ') + ' (cố định) · khoá lúc ' + this.cupClock(closeAt)),
                W / 2, H / 2 - 92, 15, cc.color(255, 230, 150), p, cc.color(0, 0, 0), undefined, 6);
            if (open) for (var k2 = 0; k2 < 2; k2++) {
                (function (sd, bx, nm) {
                    var vbtn = self.button('ĐOÁN ' + String(nm || '').slice(0, 12), bx, H / 2 - 150, 250, 56, function () {
                        this.request('RankedCupVote', [key, sd], function (c2) { this._cup = c2; this.closePopup(); this.drawCup(); this.showCupMatch(key); Ranked.flash('Đã dùng 1 phiếu — chờ kết quả lúc ' + this.cupClock(c2.rounds[r - 1])); });
                    }, 'blue', p, 18);
                    if (vbtn && sd === 'a') vbtn.setColor(cc.color(255, 150, 140));   // phe đỏ / phe xanh như thanh tỉ lệ
                })(k2 ? 'b' : 'a', W / 2 + (k2 ? 170 : -170), (VS[k2] || {}).name);
            }
            if (open) this.label('Còn ' + ((c.tickets || {}).left || 0) + ' phiếu', W / 2, H / 2 - 196, 13, cc.color(210, 210, 225), p, undefined, undefined, 6);
            return;
        }
        // đã đánh: từng ván + xem lại
        var g = m.g || [];
        for (var i = 0; i < g.length; i++) {
            (function (gi, gx) {
                var wn = (VS[gi.w === 'b' ? 1 : 0] || {}).name || '?';
                self.label('Ván ' + (gx + 1) + ': ' + String(wn).slice(0, 10) + ' thắng', W / 2 - 300 + gx * 300, H / 2 - 100, 14, COL[gi.w === 'b' ? 1 : 0], p, cc.color(0, 0, 0), undefined, 6);
                if (Number(gi.rec)) self.button('XEM LẠI', W / 2 - 300 + gx * 300, H / 2 - 140, 120, 40, function () {
                    this.request('RankedCupReplay', [key, gx], function (d) {
                        var atk = VS[gi.atk === 'b' ? 1 : 0] || {}, def = VS[gi.atk === 'b' ? 0 : 1] || {};
                        try { Ranked.playReplay(d.fight_data, 0, { player_name: def.name, fighter_id: def.pid }, null); this._leaving = true; }
                        catch (e) { Ranked.flash('Ván này không còn biên bản xem lại'); }
                    });
                }, 'blue', p, 15);
            })(g[i], i);
        }
        if (m.my) this.label(m.my === m.w ? 'Bạn ĐOÁN ĐÚNG — quà gửi thư sau chung kết' : 'Bạn đoán trật trận này', W / 2, H / 2 - 200, 15, m.my === m.w ? cc.color(140, 255, 160) : cc.color(255, 160, 140), p, undefined, undefined, 6);
    },
    showRules: function (page) {
        var d = this._info || {};
        var p = this.popup(940, 580, page ? 'LUẬT ĐẤU HẠNG · CHIẾN THUẬT' : 'LUẬT ĐẤU HẠNG');
        var t = d.tac || {};
        this.button(page ? '‹ LUẬT CHUNG' : 'CHIẾN THUẬT ›', this.W / 2, this.H / 2 - 254, 200, 44, function () { this.showRules(page ? 0 : 1); }, 'gold', p, 17);
        if (page) {
            var pc = function (v) { return Math.round((Number(v) || 0) * 100); }, cs = t.cards || [], cd = [];
            for (var c = 0; c < cs.length; c++) cd.push(cs[c].name + ' = ' + this.cardDesc(cs[c].id));
            var res = t.res || [];
            var nd = t.need || {};
            this.drawRuleLines(p, [
                '• NGŨ HÀNH: Hỏa > Phong > LÔI > Thổ > Thủy > Hỏa. Mỗi cặp ta khắc địch ⇒ cả đội +' + pc(t.el_step) + '% (tối đa +' + pc(t.el_cap) + '%). THỂ đứng ngoài vòng: không khắc, không bị khắc.',
                '• CỘNG HƯỞNG: 3/4/5 ninja cùng hệ ⇒ +' + pc(res[3]) + '/' + pc(res[4]) + '/' + pc(res[5]) + '% (Thể thêm +' + pc(t.res_the) + '%). Đủ 5 hệ của vòng ⇒ bị khắc chỉ thiệt ½.',
                '• DUYÊN: nhân vật của một duyên (Đội 7, Sannin, Hội Nghị Kage…) ĐỨNG CHUNG ĐỘI ⇒ +' + pc(t.bond2) + '–' + pc(t.bond3) + '% đúng loại chỉ số của duyên. Dây vàng nối ô = duyên đang kích hoạt.',
                '• KÌNH ĐỊCH ⚔ (Naruto–Sasuke, Hashirama–Madara, Kakashi–Gai…): ta có một người, địch có người kia ⇒ CẢ HAI +' + pc(t.rival) + '%.',
                '• NGỰA Ô ♞ (đổi mỗi tuần): ninja nhiều người nuôi nhưng ít ai chọn ⇒ +' + pc(t.dh_pct) + '%. Tâm Điểm bốc từ ninja ít dùng. Tổng chiến thuật tối đa +' + pc(t.cap) + '%.',
                '• BÍ THUẬT (gia vị): ' + cd.join('; ') + '. Ám Sát > Thiết Bích > Bão Táp > Ám Sát; lá thắng ×' + String(Number(t.card_win) || 1.5).replace('.', ',') + ', lá thua mất. Lá thủ úp — chưa chọn thì tự đổi mỗi ngày.',
                '• DANH HIỆU (người cao nhất 3 server khi hết mùa, đeo ★ cả mùa sau): Nhẫn Giả Tối Thượng (Top 1), Bất Bại (chuỗi ≥ ' + (nd[2] || 8) + '), Thợ Săn Tiền Thưởng (hạ ≥ ' + (nd[3] || 3) + ' Truy Nã), Bức Tường Thép (giữ thủ ≥ ' + (nd[4] || 10) + '), Lấy Yếu Thắng Mạnh (≥ ' + (nd[5] || 5) + ' thắng khi yếu hơn), Ngựa Ô (≥ ' + (nd[6] || 10) + ' thắng với 2 ♞).',
                '• META: ninja bị cấm / được chọn / thắng nhiều nhất toàn 3 server + hồ sơ của bạn.'
            ], 14);
            return;
        }
        var lines = [
            '• Mỗi mùa ' + Math.round((Number(d.end) - Number(d.start)) / 86400 || 14) + ' ngày. Leo bậc bằng RP: Hạ Nhẫn → Trung Nhẫn → Thượng Nhẫn → Ám Bộ → Kage → Truyền Thuyết.',
            '• ĐẤU HẠNG ⇒ ghép 1 đối thủ gần RP nhất. CẤM – CHỌN: xem kho 7 ninja của họ, cấm 2; họ cấm 2 trong 4 ninja mạnh nhất của bạn (đổi sau mỗi trận); bạn chọn 5 để khắc 5 con còn lại.',
            (function () {
                var bt = d.bo_t || [4, 5], tn = function (i) { var x = (d.tiers || [])[Number(i)]; return x ? x.name : '—'; };
                return '• LOẠT: từ ' + tn(bt[0]) + ' mỗi lần khiêu chiến là Bo3, từ ' + tn(bt[1]) + ' là Bo5 (1 lượt cho cả loạt). Ninja của bên THẮNG ván trước phải NGHỈ ván sau (thiếu người ⇒ con yếu nhất trở lại). RP chốt theo loạt, thắng trắng thêm RP; bỏ loạt hoặc treo quá ' + Math.round((Number(d.ser_ttl) || 3600) / 60) + ' phút (kể cả thoát game) ⇒ thua các ván còn lại. ' + Math.round((Number(d.ser_end) || 7200) / 3600) + ' giờ cuối mùa chỉ đánh Bo1.';
            })(),
            '• TÂM ĐIỂM (đổi mỗi ngày): 3 ninja +' + Math.round((Number(d.focus_mul) || 1.2) * 100 - 100) + '% chỉ số cho cả hai bên. Chuỗi thắng ≥ 5 bị TRUY NÃ.',
            '• Đối thủ là người thật mọi server; không ai gần RP ⇒ gặp Ảnh Phân Thân (mạnh theo đội bạn), thắng được ' + Math.round((d.ph_win_mul === undefined ? 0.75 : Number(d.ph_win_mul)) * 100) + '% RP.',
            '• Thắng cùng một người trong mùa: từ lần thứ 4 chỉ được ½ RP, từ lần thứ 7 được ¼ RP (phục thù không tính).',
            '• Thắng liên tiếp được thưởng chuỗi (+4/+8/+12 RP). Đã chạm bậc lớn nào thì RP không rơi dưới mốc bậc đó.',
            '• Bị đánh khi vắng mặt chỉ mất một nửa và tối đa 60 RP/ngày; phòng thủ thắng được tối đa 40 RP/ngày.',
            '• Bị đánh thua ⇒ PHỤC THÙ trong Nhật ký: thắng được ×1,25 RP (mỗi trận một lần).',
            '• ' + d.daily + ' lượt miễn phí/ngày, tích tối đa ' + d.stock_max + ' lượt. Mua thêm tối đa ' + d.buy_max + ' lượt/ngày.',
            '• Quà THĂNG BẬC: nhận một lần mỗi mùa trên Đường thăng bậc.',
            '• Quà CUỐI MÙA (thư) theo bậc CAO NHẤT mùa (cần ≥ 5 trận). Top 1–3 liên server: từ Kage, thắng ≥ ' + (d.top_min_real === undefined ? 5 : Number(d.top_min_real)) + ' người thật.',
            '• Mùa mới: RP = một nửa RP cũ (tối đa 825 — Ám Bộ III).'
        ];
        this.drawRuleLines(p, lines, 10);
    },
    // Ngắt dòng THEO TỪ (LabelTTF setDimensions cắt giữa chữ tiếng Việt), xếp dòng nối tiếp từ trên xuống.
    drawRuleLines: function (p, lines, gap) {
        var y = this.H / 2 + 222, max = 112;
        for (var i = 0; i < lines.length; i++) {
            var words = String(lines[i]).split(' '), out = [], cur = '';
            for (var w = 0; w < words.length; w++) {
                if (cur && (cur + ' ' + words[w]).length > max) { out.push(cur); cur = '  ' + words[w]; }
                else cur = cur ? cur + ' ' + words[w] : words[w];
            }
            if (cur) out.push(cur);
            var l = this.label(out.join('\n'), this.W / 2 - 430, y, 15, cc.color(235, 235, 245), p, undefined, 0, 5);
            l.setAnchorPoint(0, 1);
            y -= out.length * 19 + gap;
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
