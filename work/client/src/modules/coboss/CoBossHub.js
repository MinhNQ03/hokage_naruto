// J279b2 — CLIENT "HUYẾT NGUYỆT THẢO PHẠT" (boss đội, CoBoss).
// Dựng lại 17/11 sau khi bản WIP cũ (clone j279b) bị dọn mất. Bám đúng giao thức server J279a
// (work/server/coboss.js + handlers/zzz_coboss.js): 16 lệnh CoBoss*, push CoBossRoom / CoBossInvited / CoBossBattle.
//
// Phong cách: dùng ART SẴN CÓ trong game (khung/atlas/nút/đầu ninja) + nền tối; khi người dùng gửi bộ ảnh
// "Huyết Nguyệt" (work/tools/dsh/prompts/J279c_asset_brief_chatgpt.md) thì chỉ thay hàm draw*Frame.
// ES5 thuần (es5_check) — không arrow/let/const/template.
var CoBoss = {
    view: null,
    num: function (v) { return String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    offset: 0,              // serverNow(ms) - clientNow(ms) — đếm ngược playAt theo giờ server
    open: function () {
        if (gamePlayer && gamePlayer.level && gamePlayer.level < 40) {
            this.flash('Huyết Nguyệt Thảo Phạt mở từ cấp 40 (bạn đang cấp ' + gamePlayer.level + ')');
            return null;
        }
        this.preload();
        if (this.view) this.view.close();
        this.view = new CoBossHub();
        cc.director.getRunningScene().addChild(this.view, 10000);
        return this.view;
    },
    close: function () { if (this.view) this.view.close(); },
    // Số luật đang chạy (RuleVars cb_*), thiếu ⇒ mặc định.
    roomSize: function (info) {
        var n = Number((info && info.rules && info.rules.room_size) || CoBoss.rv('cb_room_size', 5));
        return Math.max(1, Math.min(8, n || 5));
    },
    rv: function (k, def) {
        try { var v = RuleText.vars; if (v && v[k] !== undefined && v[k] !== null) return v[k]; } catch (e) { /* chưa có vars */ }
        return def;
    },
    // Vào phòng theo mã (bấm dòng mời trong chat bang / thế giới).
    joinByCode: function (code) {
        code = String(code || '').replace(/\D/g, '');
        if (code.length !== 6) { this.flash('Mã phòng không hợp lệ'); return; }
        var hub = this.open();
        if (!hub) return;
        var tries = 0;
        var go = function () {   // hub vừa mở còn đang tải CoBossInfo ⇒ chờ xong lệnh đó rồi mới vào
            if (CoBoss.view !== hub) return;
            if (hub._pending && tries++ < 20) { hub.scheduleOnce(go, 0.4); return; }
            hub._pending = false;
            hub.request('CoBossJoin', [code]);
        };
        hub.scheduleOnce(go, 0.2);
    },
    flash: function (msg) {
        var scene = cc.director.getRunningScene();
        if (!scene) return;
        var lb = new cc.LabelTTF(String(msg), 'Arial', 22);
        lb.setPosition(cc.winSize.width / 2, cc.winSize.height * 0.68);
        lb.setColor(cc.color(255, 226, 170));
        lb.enableStroke(cc.color(40, 8, 10), 3);
        scene.addChild(lb, 100000);
        lb.runAction(cc.sequence(cc.delayTime(1.8), cc.fadeOut(0.5), cc.removeSelf()));
    },
    // Icon làng (thay icon "RAID BOSS" cũ — thiết kế: MỘT lối vào duy nhất).
    installEntry: function (layer) {
        // Chưa đủ cấp 40: KHÔNG hiện lối vào (server cũng chặn 43003).
        if (Number(CoBoss.rv('cb_enabled', 0)) !== 1) return;   // J324: công tắc phát hành (server coboss.enabled), chưa mở ⇒ ẩn lối vào
        var host = layer && layer.zhuangPanMenu;
        if (!host || host._cobossEntry) return;
        var children = host.getChildren();
        for (var i = 0; i < children.length; i++) children[i].setPositionX(children[i].getPositionX() + 105);
        var item = new cc.MenuItemSprite(this.iconSprite(false), this.iconSprite(true), function () { CoBoss.open(); }, layer);
        item.setPosition(0, 0);
        var size = item.getContentSize();
        item.setScale(0.8);   // J344: = nút lân cận (MainScene.js:1042/1055 setScale(0.8)); ảnh icon_lang 100x100, vòng tròn 81px ⇒ 65px như icon_libao
        host.addChild(item);
        host._cobossEntry = item;
    },
    iconSprite: function (pressed) {
        var sprite = cc.Sprite.create();
        sprite.setContentSize(cc.size(100, 100));
        // Icon làng: ổ khoá ảnh gói Huyết Nguyệt (vòng tròn trăng máu + kiếm chéo); thiếu ảnh ⇒ vẽ tay.
        var art = null;
        try { var icTex = cc.textureCache.addImage('res/huyet_nguyet/icon_lang.png'); if (icTex) art = cc.Sprite.create(icTex); } catch (eIc) { art = null; }
        if (art) {
            art.setPosition(50, 50);
            sprite.addChild(art);
        } else {
            var rim = cc.DrawNode.create();
            rim.drawDot(cc.p(50, 56), 46, cc.color(232, 85, 60));
            rim.drawDot(cc.p(50, 56), 42, cc.color(42, 10, 18));
            sprite.addChild(rim);
            var boss = Config.hero[17001] || Config.hero[16101];
            if (boss) {
                var portrait = cc.Sprite.create("#head_" + boss.icon + ".jpg");
                portrait.setColor(cc.color(196, 120, 150));
                portrait.setScale(64 / Math.max(portrait.width, portrait.height));
                portrait.setPosition(50, 56);
                sprite.addChild(portrait);
            }
        }
        var label = new cc.LabelTTF('HUYẾT NGUYỆT', 'Arial', 15);
        label.setPosition(50, 18);   // J344: đè đáy vòng tròn như nhãn in sẵn của icon lân cận
        label.setColor(cc.color(255, 205, 140));
        label.enableStroke(cc.color(52, 8, 14), 2);
        sprite.addChild(label);
        if (pressed) sprite.setColor(cc.color(185, 185, 185));
        return sprite;
    }
};

// Nạp trước ảnh Huyết Nguyệt (1 lần/lần chơi) — tránh sprite rỗng ở lần mở đầu (texture async).
// J321 — vùng chạm THẬT: onTouchBegan của cc.EventListener KHÔNG tự thử trúng ⇒ trước đây nút trên cùng (tab BXH)
// nuốt mọi cú chạm trong Hub. Chỉ nhận khi điểm chạm nằm trong hộp của `node` và cả chuỗi cha đang hiện.
// J436: nhãn server "S2·" trước tên người/phòng của server KHÁC (chỉ khi bật liên server; server mình không ghi).
CoBoss.svTag = function (info, sid) {
    var r = (info && info.rules) || {};
    sid = Number(sid) || 0;
    return (r.lsv && sid && sid !== Number(r.sid)) ? 'S' + sid + '·' : '';
};
CoBoss.touchHit = function (node, touch) {
    try {
        for (var n = node; n; n = n.getParent ? n.getParent() : null) {
            if (n.isVisible && !n.isVisible()) return false;
        }
        var p = node.convertToNodeSpace(touch.getLocation());
        var s = node.getContentSize();
        return p.x >= 0 && p.y >= 0 && p.x <= s.width && p.y <= s.height;
    } catch (e) { return false; }
};

// Chặn chạm xuyên lớp phủ (dim) để nút phía sau không bấm được khi đang mở popup/kết quả/luật.
CoBoss.blockTouch = function (node) {
    try {
        cc.eventManager.addListener({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function () { return true; },
            onTouchMoved: function () { },
            onTouchEnded: function () { }
        }, node);
    } catch (e) { /* bản engine cũ */ }
};

// T-icon: alias atlas item_1041 (Chìa sắt 10410) đăng ký 1 lần lúc vào làng (MainScene.onEnter) — idempotent,
// để túi/thư/shop vẽ được icon mà không cần mở Hub. Alias duy nhất chỉ có ở CoBoss (đã grep addSpriteFrame toàn src).
CoBoss.registerItemAliases = function () {
    var base = 'res/huyet_nguyet/';
    // Đồng bộ: frame item_1041 từ key_sat.png.
    try {
        var ktex = cc.textureCache.addImage(base + 'key_sat.png');
        if (ktex) {
            var ksf = new cc.SpriteFrame(ktex, cc.rect(0, 0, ktex.width || 96, ktex.height || 96));
            var kn = ['item_1041.jpg', 'item_1041.png', 'item_1041'];
            for (var kk = 0; kk < kn.length; kk++) if (!cc.spriteFrameCache.getSpriteFrame(kn[kk])) cc.spriteFrameCache.addSpriteFrame(ksf, kn[kk]);
        }
    } catch (eSf) { /* bỏ qua */ }
    try { if (typeof ShopBillingDisplay !== 'undefined') ShopBillingDisplay.registerArt(); } catch (eArt) { /* J337 */ }
};

CoBoss.preload = function () {
    if (this._preloaded) return;
    this._preloaded = true;
    var base = 'res/huyet_nguyet/';
    var files = ['bg_huyet_nguyet.png', 'khung_chinh.png', 'tieu_de_banner.png', 'tab_on.png', 'tab_off.png',
        'the_do_kho_1.png', 'the_do_kho_2.png', 'the_do_kho_3.png', 'the_do_kho_4.png', 'the_do_kho_khoa.png',
        'nut_chinh.png', 'nut_phu.png', 'nut_nguy.png', 'thanh_mau_boss.png', 'thanh_mau_fill.png',
        'icon_lang.png', 'boss_1.png', 'boss_2.png', 'boss_3.png', 'boss_4.png', 'boss_5.png',
        'ghe_trong.png', 'ghe_sang.png', 'popup_moi.png', 'huy_chuong_mvp.png', 'key_sat.png'];
    var list = [];
    for (var i = 0; i < files.length; i++) list.push(base + files[i]);
    CoBoss.registerItemAliases();
    try {
        cc.loader.load(list, function () {
            // ConfigData: item 10410 "Chìa sắt" có icon_id=1041 nhưng atlas KHÔNG có frame item_1041.jpg
            // ⇒ đăng ký frame alias từ ảnh sắt hoá để TÚI/THƯ/GIFTCODE cũng hiện icon (không chỉ Hub).
            try {
                var tex = cc.textureCache.getTextureForKey(base + 'key_sat.png');
                if (!tex) return;
                var sf = new cc.SpriteFrame(tex, cc.rect(0, 0, tex.width || 96, tex.height || 96));
                var names = ['item_1041.jpg', 'item_1041.png', 'item_1041'];
                for (var n = 0; n < names.length; n++) {
                    if (!cc.spriteFrameCache.getSpriteFrame(names[n])) cc.spriteFrameCache.addSpriteFrame(sf, names[n]);
                }
            } catch (e2) { /* engine cũ: bỏ qua, Hub vẫn có icon */ }
        });
    } catch (e) { /* bản cũ */ }
};

var CoBossHub = BaseLayer.extend({
    TABS: [['boss', 'BOSS'], ['room', 'PHÒNG'], ['invite', 'LỜI MỜI'], ['rank', 'BXH']],
    BOARD_W: 1024, BOARD_H: 576,

    ctor: function () {
        this._tab = 'boss';
        this._info = null;
        this._msg = 'Đang tải…';
        this._pending = false;
        this._rank = null;
        this._pick = null;           // mảng heroId đang chọn (tối đa quota)
        this._super();
    },

    initLayer: function () {
        this._super();
        this.drawShell();
        this.listenPush();
        this.request('CoBossInfo', []);
        this.scheduleOnce(function () { CoBoss.resumePending(); }, 0.1);   // J492: trận bắt đầu lúc Hub đóng
    },

    // ---------- khung ----------
    // Đường dẫn bộ ảnh "Huyết Nguyệt" (người dùng gửi 17/11); thiếu ảnh thì rơi về hình vẽ tay.
    IMG: 'res/huyet_nguyet/',

    // Kích thước GỐC của bộ ảnh (cc.Sprite vừa tạo có width=0 khi texture chưa nạp ⇒ không chia cho width).
    SIZES: {
        'bg_huyet_nguyet.png': [1024, 576], 'khung_chinh.png': [900, 475],
        'tieu_de_banner.png': [760, 150], 'tab_on.png': [200, 64], 'tab_off.png': [200, 64],
        'the_do_kho_1.png': [200, 120], 'the_do_kho_2.png': [200, 120],
        'the_do_kho_3.png': [200, 120], 'the_do_kho_4.png': [200, 120],
        'the_do_kho_khoa.png': [200, 120], 'nut_chinh.png': [240, 64], 'nut_phu.png': [240, 64],
        'nut_nguy.png': [240, 64], 'thanh_mau_boss.png': [640, 36], 'thanh_mau_fill.png': [640, 28],
        'icon_lang.png': [100, 100],
        // Bộ ảnh đợt 2 (17/11, người dùng gửi): boss vẽ sẵn + ghế + khung popup + huy chương MVP.
        'boss_1.png': [320, 360], 'boss_2.png': [320, 360], 'boss_3.png': [320, 360],
        'boss_4.png': [320, 360], 'boss_5.png': [320, 360],
        'ghe_trong.png': [220, 260], 'ghe_sang.png': [220, 260],
        'popup_moi.png': [640, 220], 'huy_chuong_mvp.png': [96, 96], 'key_sat.png': [96, 96]
    },
    BOSS_ORDER: [16101, 16201, 16301, 16401, 16501],

    pic: function (name, x, y, w, h, z, parent) {
        var sp = cc.Sprite.create(this.IMG + name);
        if (!sp) return null;
        var nat = this.SIZES[name] || [sp.width || 1, sp.height || 1];
        var sx = w ? w / nat[0] : (h ? h / nat[1] : 1);
        var sy = h ? h / nat[1] : sx;
        sp.setScale(sx, sy);
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, z || 0);
        return sp;
    },
    nine: function (name, x, y, w, h, inset, z, parent) {
        var sp = cc.Scale9Sprite.create(this.IMG + name);
        if (!sp) return null;
        try {
            var cs = sp.getContentSize();
            sp.setCapInsets(cc.rect(inset || 28, inset || 28, Math.max(1, cs.width - 2 * (inset || 28)), Math.max(1, cs.height - 2 * (inset || 28))));
            sp.setContentSize(w, h);
        } catch (e) { sp.setScale(w / sp.width, h / sp.height); }
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, z || 0);
        return sp;
    },

    drawShell: function () {
        var dim = new cc.LayerColor(cc.color(6, 2, 6, 215), cc.winSize.width, cc.winSize.height);
        this.addChild(dim, 0);
        var board = this._board = new cc.Node();
        CoBoss.auditRoot = board;
        board.setContentSize(this.BOARD_W, this.BOARD_H);
        board.setAnchorPoint(0.5, 0.5);
        board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
        board.setScale(Math.min(cc.winSize.width / this.BOARD_W, cc.winSize.height / this.BOARD_H) * 0.98);
        this.addChild(board, 1);

        // Ảnh nền + khung chính (đúng kích thước gói ảnh: 1024×576 và 900×475).
        this.pic('bg_huyet_nguyet.png', this.BOARD_W / 2, this.BOARD_H / 2, this.BOARD_W, this.BOARD_H, 0, board);
        var panel = this.pic('khung_chinh.png', this.BOARD_W / 2, 288, 900, 475, 1, board);
        if (!panel) {
            var bg = new cc.LayerColor(cc.color(24, 10, 16, 250), 900, 475);
            bg.setIgnoreAnchorPointForPosition(false);
            bg.setAnchorPoint(0.5, 0.5);
            bg.setPosition(this.BOARD_W / 2, 288);
            board.addChild(bg, 1);
        }
        // Banner tiêu đề (ảnh 760×150) + chữ vẽ đè (ảnh không có chữ để đổi ngôn ngữ được).
        this.pic('tieu_de_banner.png', this.BOARD_W / 2, 530, 560, 110, 4, board);
        var title = new cc.LabelTTF('HUYẾT NGUYỆT THẢO PHẠT', 'Arial', 30);
        title.setPosition(this.BOARD_W / 2, 532);
        title.setColor(cc.color(255, 232, 168));
        title.enableStroke(cc.color(52, 6, 10), 4);
        board.addChild(title, 6);
        var sub = new cc.LabelTTF('Boss đội · hợp kích 1–' + CoBoss.rv('cb_room_size', 5) + ' người', 'Arial', 14);
        sub.setPosition(this.BOARD_W / 2, 508);
        sub.setColor(cc.color(236, 196, 156));
        board.addChild(sub, 6);

        this._helpBtn = this.button('', 886, 505, 44, 38, function () { CoBoss.openRule(); }, 'phu');
        this.helpLabel = new cc.LabelTTF('?', 'Arial', 24);
        this.helpLabel.setPosition(886, 505);
        this.helpLabel.setColor(cc.color(255, 236, 186));
        board.addChild(this.helpLabel, 7);
        this._closeBtn = this.button('', 940, 505, 44, 38, function () { this.close(); }, 'nguy');
        var xl = new cc.LabelTTF('X', 'Arial', 22);
        xl.setPosition(940, 505);
        xl.setColor(cc.color(255, 236, 186));
        board.addChild(xl, 7);

        // 4 tab ảnh (tab_on / tab_off), nhãn vàng đè giữa.
        this._tabBtns = {};
        for (var i = 0; i < this.TABS.length; i++) {
            var t = this.TABS[i];
            this._tabBtns[t[0]] = this.tabButton(t[0], t[1], 246 + i * 178, 452);
        }
        this._msgLabel = new cc.LabelTTF(' ', 'Arial', 16);
        this._msgLabel.setPosition(this.BOARD_W / 2, 66);
        this._msgLabel.setColor(cc.color(255, 190, 120));
        board.addChild(this._msgLabel, 6);
        this._content = new cc.Node();
        board.addChild(this._content, 3);
    },

    // Nút ảnh của bộ Huyết Nguyệt (nut_chinh / nut_phu / nut_nguy) — trả NODE bọc ảnh + nhãn + vùng chạm.
    button: function (text, x, y, w, h, cb, kind, parent) {
        var self = this;
        var file = kind === 'nguy' ? 'nut_nguy.png' : (kind === 'phu' ? 'nut_phu.png' : 'nut_chinh.png');
        var node = new cc.Node();
        node.setPosition(x, y);
        node._cobossBtn = text || kind || 'btn';
        node._cobossBtnW = w; node._cobossBtnH = h;
        (parent || this._content || this._board).addChild(node, 4);
        var bg = cc.Sprite.create(this.IMG + file);
        if (bg) { bg.setContentSize(cc.size(240, 64)); bg.setScale(w / 240, h / 64); node.addChild(bg, 0); }
        if (text) {
            var label = new cc.LabelTTF(text, 'Arial', Math.max(13, Math.min(20, Math.floor(h * 0.44))));
            label.setPosition(0, 0);
            label.setColor(cc.color(255, 234, 186));
            label.enableStroke(cc.color(52, 10, 12), 2);
            node.addChild(label, 3);
        }
        // Vùng chạm riêng bằng LayerColor — KHÔNG dùng cc.Menu nữa (trên JSB có lúc không nhận touch
        // khi node nằm trong board bị scale ⇒ nút chết dù vẽ đúng).
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), w, h);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        hit.setPosition(0, 0);
        node.addChild(hit, 5);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            // J436b: chạy hành động khi THẢ TAY trên nút (như nút chuẩn), KHÔNG lúc chạm xuống. Trước đây X gọi close()
            // trong onTouchBegan ⇒ listener bị gỡ giữa lúc phát ⇒ engine (cả native lẫn web) KHÔNG nuốt chạm ⇒ chạm
            // lọt xuống làng (Waydroid 29/11: X Huyết Nguyệt ⇒ mở BXH Nạp). Nhận chạm lúc xuống ⇒ nút dưới không nhận.
            onTouchBegan: function (touch) {
                return CoBoss.touchHit(hit, touch);
            },
            onTouchEnded: function (touch) {
                if (CoBoss.touchHit(hit, touch) && typeof cb === 'function') cb.call(self);
            }
        }), hit);
        return node;
    },

    tabButton: function (key, label, x, y) {
        var self = this;
        var offTex = null, onTex = null;
        try { offTex = cc.textureCache.addImage(this.IMG + 'tab_off.png'); } catch (e1) { offTex = null; }
        try { onTex = cc.textureCache.addImage(this.IMG + 'tab_on.png'); } catch (e2) { onTex = null; }
        var offSp = offTex ? cc.Sprite.create(offTex) : cc.Sprite.create(this.IMG + 'tab_off.png');
        if (offSp) { offSp.setContentSize(cc.size(200, 64)); offSp.setScale(172 / 200, 56 / 64); offSp.setPosition(x, y); this._board.addChild(offSp, 3); }
        var onPic = null;
        if (onTex) { onPic = cc.Sprite.create(onTex); onPic.setContentSize(cc.size(200, 64)); onPic.setScale(172 / 200, 56 / 64); onPic.setPosition(x, y); this._board.addChild(onPic, 4); onPic.setVisible(false); }
        var txt = new cc.LabelTTF(label, 'Arial', 20);
        txt.setPosition(x, y);
        txt.setColor(cc.color(236, 208, 170));
        txt.enableStroke(cc.color(40, 8, 10), 2);
        this._board.addChild(txt, 5);
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 172, 56);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        hit.setPosition(x, y);
        this._board.addChild(hit, 6);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function (touch) {
                if (!self._content) return false;
                if (!CoBoss.touchHit(hit, touch)) return false;
                self._tab = key; self._pick = null; self.render();
                if (key === 'rank' && !self._rank) self.request('CoBossRank', [0]);
                if (key === 'room' && !self._rooms) self.request('CoBossList', [0], function (d) { self._rooms = d.rooms || []; self.render(); });
                return true;
            }
        }), hit);
        return { node: hit, on: onPic, off: offSp, txt: txt };
    },

    // ---------- gửi lệnh ----------
    request: function (cmd, args, cb) {
        if (this._pending) { this._msg = 'Chờ lệnh trước xong…'; this.showMsg(); return; }
        this._pending = true;
        this._msg = 'Đang xử lý…';
        this.showMsg();
        var self = this;
        var timeout = function () {
            if (self._closed || !self._pending) return;
            self._pending = false;
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            self._msg = 'Mất kết nối — thử lại.';
            self.render();
        };
        EventDispatcher.shared().addListener(cmd, function (command, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            if (self._closed) return;   // JSB: hub đã đóng khi gói về ⇒ không đụng node đã free
            self.unschedule(timeout);
            self._pending = false;
            if (pkgReader.getPkgError(packet)) {
                self._msg = (packet && packet.msg) || 'Không thực hiện được.';
                self.render();
                return;
            }
            var d = (packet && packet.data) || {};
            if (d.now) CoBoss.offset = Number(d.now) * 1000 - Date.now();
            self._msg = '';
            if (cb) cb(d);
            if (cmd === 'CoBossInfo') { self._info = d; }
            else if (cmd === 'CoBossRank') { self._rank = d; }
            else if (d.room) { self._info = self._info || {}; self._info.room = d.room; }
            self.render();
            // Sau mọi lệnh thay đổi phòng: đồng bộ lại số lượt/chỗ (1 truy vấn, không poll).
            if (cmd !== 'CoBossInfo' && cmd !== 'CoBossRank') self.request('CoBossInfo', []);
        }, this);
        Netty.shared().sendPackage(cmd, args || []);
        this.scheduleOnce(timeout, 12);
    },

    // Push từ server (không cần hỏi): CoBossRoom / CoBossInvited / CoBossBattle.
    listenPush: function () {
        var self = this;
        EventDispatcher.shared().addListener('CoBossRoom', function (cmd, packet) {
            var d = (packet && packet.data) || {};
            if (!d.room) return;
            self._info = self._info || {};
            if (self._info.room && Number(d.room.version) < Number(self._info.room.version)) return;   // gói cũ
            self._info.room = d.room;
            self.render();
        }, this);
        EventDispatcher.shared().addListener('CoBossBattle', function (cmd, packet) {
            self.showBattle((packet && packet.data) || {});
        }, this);
        EventDispatcher.shared().addListener('CoBossInvited', function (cmd, packet) {
            var d = (packet && packet.data) || {};
            var who = (d.from && d.from.name) || (typeof d.from === 'string' ? d.from : 'Bạn bè');
            self._msg = who + ' mời bạn đánh Huyết Nguyệt — xem tab LỜI MỜI.';
            self.showMsg();
        }, this);
    },

    showMsg: function () {
        var t = String(this._msg || '');
        // Thông báo "thiếu người" giữ 6 giây dù nhịp làm mới phòng xoá _msg.
        if (!t && this._stickyMsg && Date.now() - this._stickyMsg.at < 6000) t = this._stickyMsg.text;
        if (this._msgLabel) {
            this._msgLabel.setString(t);
            // Trong phòng: nâng dòng thông báo lên trên hàng nút (y 82) để không bị nút che.
            this._msgLabel.setPositionY((this._info && this._info.room) ? 112 : 66);
        }
    },

    // ---------- render ----------
    render: function () {
        if (!this._content) return;
        this._content.removeAllChildren(true);
        if (this._codeInput) this._codeInput.setVisible(false);
        for (var k in this._tabBtns) {
            if (!this._tabBtns.hasOwnProperty(k)) continue;
            var on = (k === this._tab);
            if (this._tabBtns[k].on) this._tabBtns[k].on.setVisible(on);
            if (this._tabBtns[k].txt) this._tabBtns[k].txt.setColor(on ? cc.color(255, 224, 150) : cc.color(226, 200, 176));
        }
        if (this._pending && !this._msg) this._msg = 'Đang xử lý…';
        this.showMsg();
        var room = this._info && this._info.room;
        if (room && this._roomSeen !== room.code) { this._roomSeen = room.code; this._tab = 'boss'; for (var kk in this._tabBtns) if (this._tabBtns.hasOwnProperty(kk)) { if (this._tabBtns[kk].on) this._tabBtns[kk].on.setVisible(kk === 'boss'); } }
        if (!room) this._roomSeen = null;
        if (room && this._tab === 'boss') this.renderRoom(room);
        else if (this._tab === 'boss') this.renderBoss();
        else if (this._tab === 'room') this.renderRooms();
        else if (this._tab === 'invite') this.renderInvites();
        else this.renderRank();
    },

    label: function (text, x, y, size, color, parent) {
        var n = new cc.LabelTTF(String(text), 'Arial', size || 17);
        n.setPosition(x, y);
        n.setColor(color || cc.color(240, 226, 200));
        (parent || this._content).addChild(n);
        return n;
    },

    head: function (heroId, quality, x, y, box, parent) {
        // Hero.getIconByHeroIdNQuality trả id trần (vd "10010") ⇒ phải thử cả dạng #head_<icon>.jpg.
        var cands = [];
        try {
            var ic = Hero.getIconByHeroIdNQuality(heroId, quality || 1);
            if (ic) { cands.push(String(ic)); if (String(ic).charAt(0) !== '#') cands.push('#' + ic); }
        } catch (ignore) { /* thử tiếp */ }
        var h = Config.hero[heroId];
        if (h) cands.push('#head_' + h.icon + '.jpg', 'head_' + h.icon + '.jpg');
        for (var i = 0; i < cands.length; i++) {
            var sp = cc.Sprite.create(cands[i]);
            if (sp && sp.width > 1 && sp.height > 1) {
                var size = Math.max(sp.width, sp.height);
                sp.setScale((box || 46) / size);
                sp.setPosition(x, y);
                (parent || this._content).addChild(sp);
                return sp;
            }
        }
        return null;
    },

    bossName: function () {
        var wk = this._info && this._info.week;
        return (wk && wk.boss && wk.boss.name) || 'Huyết Nguyệt';
    },

    showBattle: function (b) {
        // Trận đã chốt ở server: hiện đếm ngược tới playAt rồi phát replay chung; BỎ QUA = xem kết quả ngay.
        CoBoss.playBattle(b || {});
    },

    // Hiện armature nhân vật (boss/ninja) bằng DragonBones có sẵn của game.
    showArmature: function (id, x, y, scale) {
        var self = this, key = Number(id);
        if (!key || this._armatureId === key) return;
        this._armatureId = key;
        var clip = null;      // (ClippingNode + DrawNode stencil tô trắng trên web ⇒ không dùng; thu nhỏ art thay thế)
        cc.loader.load(['res/character/skeleton_' + key + '.json', 'res/character/texture_' + key + '.json',
            'res/character/texture_' + key + '.png'], function () {
            try {
                var arm = DragonBonesNode.create('skeleton_' + key, 'texture_' + key, 'character_' + key);
                if (!arm || self._closed || !self._content) return;
                arm.setScale(scale || 0.5);
                arm.setPosition(x, y);
                // Bounding box của DragonBones chỉ đúng SAU khi animation "wait" áp khung đầu ⇒ căn lại 2 nhịp.
                var recenter = function () {
                    try {
                        if (self._closed || !arm.getParent || !arm.getParent()) return false;
                        var bb = arm.getBoundingBox ? arm.getBoundingBox() : null;
                        if (bb && bb.width > 1 && bb.height > 1) {
                            arm.setPosition(x - (bb.x + bb.width / 2), y - (bb.y + bb.height / 2));
                            return true;
                        }
                    } catch (e) { /* bỏ */ }
                    return false;
                };
                arm.scheduleOnce(recenter, 0.25);
                arm.scheduleOnce(recenter, 0.9);
                (clip || self._content).addChild(arm, 0);
                arm.gotoAndPlay('wait');
            } catch (e) { /* thiếu armature ⇒ giữ vòng tròn */ }
        });
    },

    // ---------- tab BOSS ----------
    renderBoss: function () {
        var d = this._info;
        if (!d && this._msg) {
            // Lỗi server (vd chưa đủ cấp 40): hiện đúng thông báo thay vì "Đang tải…" mãi.
            this.label(this._msg, this.BOARD_W / 2, 300, 20, cc.color(255, 190, 120));
            return;
        }
        if (!d) { this.label('Đang tải…', 512, 300, 20); return; }
        var wk = d.week || {};
        // Cột trái: ảnh boss vẽ sẵn (đợt 2); thiếu ảnh ⇒ armature cũ.
        var bi = wk.boss ? (this.BOSS_ORDER.indexOf(Number(wk.boss.id)) + 1) : 0;
        var bossPic = bi ? this.pic('boss_' + bi + '.png', 215, 305, 210, 235, 1) : null;
        if (!bossPic && wk.boss) this.showArmature(wk.boss.id, 218, 250, 0.25);
        this.label(this.bossName(), 215, 172, 22, cc.color(255, 158, 130));
        this.label('BOSS TUẦN NÀY', 215, 154, 11, cc.color(214, 176, 146));
        // J394: khoảng mức có đội boss riêng lấy từ server (mức 5–8), không ghi cứng.
        var fx0 = 0, fx1 = 0, dfs0 = d.diffs || [];
        for (var fi = 0; fi < dfs0.length; fi++) if (dfs0[fi] && dfs0[fi].fixed) { var fid = Number(dfs0[fi].id); if (!fx0 || fid < fx0) fx0 = fid; if (fid > fx1) fx1 = fid; }
        if (fx0) this.label('Mức ' + fx0 + (fx1 > fx0 ? '–' + fx1 : '') + ': đội boss riêng', 215, 140, 10, cc.color(176, 150, 128));
        // Dải chân bảng: ninja cường hoá (trái) · chìa sắt + trợ giúp (giữa) — gọn trong khung.
        var sep = cc.DrawNode.create();
        sep.drawRect(cc.p(96, 118), cc.p(928, 118), cc.color(0, 0, 0, 0), 1, cc.color(120, 84, 44, 150));
        this._content.addChild(sep, 0);
        this.label('NINJA CƯỜNG HOÁ +' + (wk.bonus_pct || 20) + '%', 110, 104, 10, cc.color(255, 214, 140)).setAnchorPoint(0, 0.5);
        var heroes = wk.heroes || [];
        for (var i = 0; i < heroes.length; i++) this.head(heroes[i], 1, 122 + i * 32, 82, 22);
        this.pic('key_sat.png', 430, 104, 20, 20, 4);
        this.label('Chìa sắt: ' + (d.keys || 0) + '  (túi ' + (d.keys_bag || 0) + ' + ' + (d.keys_free || 0) + ' miễn phí hôm nay)  ·  Trận thắng thưởng còn ' + (d.turns && d.turns.rewardLeft !== undefined ? d.turns.rewardLeft : (d.reward_left !== undefined ? d.reward_left : '?')) + '/' + (d.reward_cap !== undefined ? d.reward_cap : CoBoss.rv('cb_reward_daily_cap', 5)),
            448, 104, 12, cc.color(255, 226, 160)).setAnchorPoint(0, 0.5);

        // Cột phải: thẻ độ khó 2×2 CỠ GỐC 180×108, LẬT TRANG ngang khi > 4 mức (J371, người dùng 22/11: "bấm qua
        // ngang… không cần nhồi hết vào 1 khung"). ◀ ▶ + chấm trang + vuốt ngang. BẤM THẺ = tạo phòng ở mức đó.
        this.label(this._solo ? 'ĐÁNH ĐƠN — bấm thẻ để đánh một mình' : 'CHỌN ĐỘ KHÓ (bấm thẻ để tạo phòng)', 690, 414, 13, this._solo ? cc.color(150, 236, 160) : cc.color(255, 214, 160));
        var diffs = d.diffs || [];
        var PER = 4, pages = Math.max(1, Math.ceil(diffs.length / PER));
        if (this._diffPage === undefined || this._diffPage === null) {
            // Mở lần đầu: trang có mức cao nhất đã mở (người đã qua mức 4 thấy ngay mức 5–6).
            var hi = 0;
            for (var u = 0; u < diffs.length; u++) if (diffs[u].unlocked) hi = u;
            this._diffPage = Math.floor(hi / PER);
        }
        var page = Math.max(0, Math.min(pages - 1, this._diffPage));
        this._diffPage = page;
        var CX0 = 585, CX1 = 795, CY0 = 340, CY1 = 196, CW = 180, CH = 108;
        for (var k = page * PER; k < Math.min(diffs.length, (page + 1) * PER); k++) {
            (function (self, df, idx) {
                var x = idx % 2 ? CX1 : CX0, y = Math.floor(idx / 2) ? CY1 : CY0;
                var fixed = !!(df.fixed && df.boss && df.boss.length);
                var file = !df.unlocked ? 'the_do_kho_khoa.png' : (Number(df.id) <= 4 ? ('the_do_kho_' + df.id + '.png') : 'the_do_kho_4.png');
                var card = self.pic(file, x, y, CW, CH, 1);
                // Mức 5/6 chưa có ảnh thẻ riêng ⇒ nhuộm ảnh mức 4 cho đọc ra "khó hơn".
                if (card && df.unlocked && Number(df.id) === 5) card.setColor(cc.color(200, 110, 210));
                if (card && df.unlocked && Number(df.id) >= 6) card.setColor(cc.color(210, 90, 95));
                if (df.unlocked) {
                    self.label('Mức ' + df.id, fixed ? x - 40 : x, y + 26, 16, cc.color(255, 236, 200));
                    if (fixed) {   // đội boss riêng: mặt boss ở góc phải trên thẻ
                        for (var bj = 0; bj < df.boss.length; bj++) self.head(df.boss[bj].id, 1, x + 70 - (df.boss.length - 1 - bj) * 25, y + 28, 22);
                    }
                    self.label(fixed ? df.boss.map(function (b) { return b.name; }).join(' + ') : ('HP ×' + df.hp_mul + ' · ATK ×' + df.atk_mul), x, y + 8, 11, cc.color(240, 228, 212));
                    var rw = df.reward || {};
                    // J431: chế độ ĐÁNH ĐƠN ⇒ thẻ hiện ĐÚNG quà đánh đơn (pct%, Chìa bạc ≥1, không Chìa vàng) — người chơi thấy trước khi bấm.
                    var so = d.solo || {}, soloOk = self._solo && Number(df.id) <= (Number(so.max_diff) || 0);
                    if (soloOk) {
                        var kp = (Number(so.pct) || 0) / 100;
                        rw = { gold: Math.floor((rw.gold || 0) * kp), stone: Math.floor((rw.stone || 0) * kp), key: 0, silver: Math.max(1, Math.floor((rw.silver || 0) * kp)) };
                    }
                    self.label('Vàng ' + CoBoss.num(rw.gold || 0) + ' · KC ' + CoBoss.num(rw.stone || 0), x, y - 8, 11, cc.color(255, 228, 176));
                    if (rw.key || rw.silver) self.label((rw.key ? 'Chìa khóa ×' + rw.key + ' · ' : '') + 'Chìa bạc ×' + (rw.silver || 0), x, y - 23, 11, cc.color(255, 228, 176));
                    if (self._solo) self.label(soloOk ? 'Đánh đơn · ' + (so.slots || 3) + ' ninja' : 'Mức cao — cần lập đội', x, y - 39, 11, soloOk ? cc.color(150, 236, 160) : cc.color(255, 150, 130));
                    else self.label('Cần ≥' + (Number(df.min_members) || 1) + ' người', x, y - 39, 11, cc.color(255, 206, 150));
                    if (card && self._solo && !soloOk) card.setOpacity(150);
                    var touch = cc.Sprite.create(res.Touming_png);
                    var btn = new cc.MenuItemSprite(touch, touch, function () {
                        if (self._swipeAt && Date.now() - self._swipeAt < 400) return;   // vừa vuốt lật trang ⇒ không tạo phòng
                        if (self._solo && !soloOk) { self._msg = 'Đánh Đơn chỉ mở ở mức 1–' + (Number(so.max_diff) || 0) + ' — mức ' + df.id + ' cần lập đội.'; self.showMsg(); return; }
                        self.request('CoBossCreate', [df.id, self._open ? 1 : 0, self._solo ? 1 : 0]);   // J431: [mức, công khai, đánh đơn]
                    }, self);
                    if (touch.width) btn.setScale(CW / touch.width, CH / touch.height);
                    var menu = new cc.Menu(btn);
                    menu.setPosition(x, y);
                    self._content.addChild(menu, 3);
                } else {
                    // Ảnh thẻ khoá có ổ khoá giữa thẻ ⇒ 1 dòng duy nhất ở đáy thẻ (không đè ổ khoá).
                    var hint = self.label('Mức ' + df.id + ' · thắng mức ' + (df.id - 1) + ' để mở', x, y - 40, 12, cc.color(255, 220, 190));
                    hint.setLocalZOrder(4); hint.enableStroke && hint.enableStroke(cc.color(40, 10, 10), 2);
                }
            })(this, diffs[k], k - page * PER);
        }
        if (pages > 1) {
            var me = this;
            var go = function (p) { me._diffPage = Math.max(0, Math.min(pages - 1, p)); me.render(); };
            // Chấm trang + nhãn khoảng mức, giữa 2 cột thẻ, dưới lưới (đáy thẻ 142 > dải chân 104).
            var lo = page * PER + 1, hiId = Math.min(diffs.length, (page + 1) * PER);
            this.label('Mức ' + lo + '–' + hiId + '   (' + (page + 1) + '/' + pages + ')', 690, 128, 11, cc.color(232, 202, 172));
            for (var pd = 0; pd < pages; pd++) {
                var dot = cc.DrawNode.create();
                dot.drawDot(cc.p(690 - (pages - 1) * 9 + pd * 18, 116), 4, pd === page ? cc.color(255, 206, 120) : cc.color(120, 90, 80));
                this._content.addChild(dot, 2);
            }
            // Mũi tên VẼ bằng DrawNode (không dùng ký tự ◀ ▶: font máy thật có thể thiếu glyph).
            var arrow = function (x, dir) {
                me.button('', x, 268, 34, 56, function () { go(page + dir); }, 'phu');
                var tri = cc.DrawNode.create();
                tri.drawPoly([cc.p(x - 6 * dir, 279), cc.p(x - 6 * dir, 257), cc.p(x + 7 * dir, 268)], cc.color(255, 226, 170), 1, cc.color(120, 60, 40));
                me._content.addChild(tri, 6);
            };
            if (page > 0) arrow(474, -1);
            if (page < pages - 1) arrow(906, 1);
            // Vuốt ngang trên vùng thẻ (không nuốt chạm ⇒ bấm thẻ vẫn chạy; vuốt > 60px thì lật trang).
            var swipe = new cc.Node();
            this._content.addChild(swipe, 5);
            var sx = 0, on = false;
            cc.eventManager.addListener(cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: false,
                onTouchBegan: function (t) {
                    var p = me._content.convertToNodeSpace(t.getLocation());
                    on = p.x > CX0 - CW / 2 - 20 && p.x < CX1 + CW / 2 + 20 && p.y > CY1 - CH / 2 && p.y < CY0 + CH / 2;
                    sx = t.getLocation().x;
                    return on;
                },
                onTouchEnded: function (t) {
                    if (!on) return;
                    var dx = t.getLocation().x - sx;
                    if (Math.abs(dx) > 60) { me._swipeAt = Date.now(); go(page + (dx < 0 ? 1 : -1)); }
                }
            }), swipe);
        }
        var turns = d.turns || {};
        var helpMax = (d.rules && d.rules.help_daily) || 10;
        this.label('Trợ giúp: ' + (turns.help || 0) + '/' + helpMax + '  ·  1 trận thưởng = ' + (d.key_cost || 1) + ' chìa',
            448, 86, 10, cc.color(232, 202, 172)).setAnchorPoint(0, 0.5);
        var self = this;
        // J431: xoay vòng CÔNG KHAI → RIÊNG → ĐÁNH ĐƠN (khi server mở Đánh Đơn) — đánh đơn chỉ khi CHỦ ĐỘNG chọn.
        var soloOn = !!(d.solo && Number(d.solo.max_diff) > 0);
        if (!soloOn) this._solo = false;
        this.button(this._solo ? 'ĐÁNH ĐƠN' : (this._open ? 'CÔNG KHAI' : 'RIÊNG'), 700, 80, 90, 26, function () {
            if (self._solo) { self._solo = false; self._open = true; }
            else if (self._open) self._open = false;
            else if (soloOn) self._solo = true;
            else self._open = true;
            self.render();
        }, 'phu');
        this.button('GHÉP NHANH', 830, 88, 150, 34, function () { self.request('CoBossQuick', [1]); });
        if (d.lastBattle) {
            this.label('Trận gần nhất: ' + (d.lastBattle.win ? 'THẮNG' : 'CHƯA HẠ') + ' · phá ' + (d.lastBattle.bossHpPct || 0) + '% máu boss',
                205, 121, 11, cc.color(255, 166, 128));
        }
    },

    // ---------- tab PHÒNG ----------
    renderRooms: function () {
        var self = this;
        this.label('Nhập mã phòng CÔNG KHAI · phòng riêng chỉ vào qua lời mời', 512, 392, 16, cc.color(255, 220, 160));
        if (!this._codeInput) {
            this._codeInput = new cc.EditBox(cc.size(220, 44), new cc.Scale9Sprite(UiRes.button_blue_up));
            this._codeInput.setFontSize(22);
            this._codeInput.setMaxLength(6);
            this._codeInput.setPlaceHolder('Mã phòng 6 số');
            this._board.addChild(this._codeInput, 4);
        }
        this._codeInput.setVisible(true);
        var inBg = new cc.LayerColor(cc.color(20, 8, 12, 230), 228, 48); inBg.setIgnoreAnchorPointForPosition(false); inBg.setAnchorPoint(0.5, 0.5); inBg.setPosition(430, 344); this._content.addChild(inBg, 1);
        var inLine = new cc.DrawNode(); inLine.drawRect(cc.p(316, 320), cc.p(544, 368), cc.color(0,0,0,0), 2, cc.color(214, 168, 96, 255)); this._content.addChild(inLine, 2);
        this._codeInput.setPosition(430, 344);
        this.button('VÀO PHÒNG', 640, 344, 170, 42, function () {
            var code = String(self._codeInput.getString() || '').replace(/\D/g, '');
            if (code.length !== 6) { self._msg = 'Mã phòng gồm 6 chữ số.'; self.showMsg(); return; }
            self.request('CoBossJoin', [code]);
        });
        this.button('LÀM MỚI', 838, 344, 130, 42, function () { self.request('CoBossList', [0], function (d) { self._rooms = d.rooms || []; }); });
        var rooms = this._rooms || [];
        this.label('Phòng đang mở: ' + rooms.length, 512, 300, 16, cc.color(220, 190, 160));
        for (var i = 0; i < Math.min(6, rooms.length); i++) {
            (function (self, r, idx) {
                var y = 262 - idx * 42;
                var bg = new cc.LayerColor(idx % 2 ? cc.color(40, 18, 26, 200) : cc.color(52, 22, 32, 200), 860, 36);
                bg.setIgnoreAnchorPointForPosition(false);
                bg.setAnchorPoint(0.5, 0.5);
                bg.setPosition(512, y);
                self._content.addChild(bg);
                self.label('#' + r.code + ' · ' + CoBoss.svTag(self._info, r.sid) + (r.host_name || 'Chủ phòng') + ' · ' + r.members + '/' + r.quota + ' người · Mức ' + r.diff, 260, y, 15, cc.color(240, 220, 190));
                self.button('VÀO', 890, y, 82, 30, function () { self.request('CoBossJoin', [r.code]); });
            })(this, rooms[i], i);
        }
        if (!rooms.length && !this._rooms) this.label('Bấm LÀM MỚI để tải danh sách phòng.', 512, 250, 15, cc.color(200, 176, 150));
    },

    // ---------- tab LỜI MỜI ----------
    renderInvites: function () {
        var self = this;
        var list = (this._info && this._info.invites) || [];
        this.label('Lời mời còn hạn: ' + list.length, 512, 372, 18, cc.color(255, 220, 160));
        for (var i = 0; i < Math.min(5, list.length); i++) {
            (function (self, inv, idx) {
                var y = 330 - idx * 56;
                var bg = new cc.LayerColor(cc.color(48, 20, 30, 220), 840, 48);
                bg.setIgnoreAnchorPointForPosition(false);
                bg.setAnchorPoint(0.5, 0.5);
                bg.setPosition(512, y);
                self._content.addChild(bg);
                var left = Math.max(0, Math.round(Number(inv.expireAt) - Date.now() / 1000 - (CoBoss.offset / 1000)));
                self.label((inv.from || 'Bạn bè') + ' mời đánh ' + (inv.boss || 'Boss') + ' · Mức ' + inv.diff + ' · còn ' + left + 's', 250, y, 16, cc.color(255, 226, 190));
                self.button('VÀO', 760, y, 88, 32, function () { self.request('CoBossJoin', [inv.code]); });
                self.button('TỪ CHỐI', 862, y, 110, 32, function () {
                    self.request('CoBossDecline', [inv.code], function () { self.request('CoBossInfo', []); });
                });
            })(this, list[i], i);
        }
    },

    rankDate: function (sec) {
        var t = Number(sec) * 1000;
        if (!t) return '—';
        var d = new Date(t + (CoBoss.offset || 0) + 7 * 3600000 + 30000);
        var hh = d.getUTCHours(), mm = d.getUTCMinutes();
        return d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + ' ' + (hh < 10 ? '0' + hh : hh) + ':' + (mm < 10 ? '0' + mm : mm);
    },
    rv: function (k, dflt) {
        return CoBoss.rv(k, dflt);
    },
    renderRank: function () {
        var r = this._rank;
        if (!r && this._msg) { this.label(this._msg, 512, 300, 18, cc.color(255, 190, 120)); return; }
        if (!r) { this.label('Đang tải bảng xếp hạng…', 512, 300, 18); return; }
        var rows = r.rows || [], self = r.self || {}, bands = r.bands || { b1: 3, b2: 10, b3: 50 };
        this.label(r.week < 0 ? 'BXH HUYẾT NGUYỆT — TUẦN TRƯỚC' : 'BXH HUYẾT NGUYỆT — TUẦN NÀY', 300, 400, 19, cc.color(255, 218, 158));
        this.label('Chốt: ' + this.rankDate(r.closesAt) + ' · ' + (r.total || 0) + ' người', 300, 376, 13, cc.color(214, 186, 160));
        // Danh sách hạng (trái).
        for (var i = 0; i < Math.min(10, rows.length); i++) {
            var row = rows[i], y = 344 - i * 30;
            var hot = Number(row.pid) === Number(gamePlayer.id);
            if (hot) {
                var hl = new cc.LayerColor(cc.color(120, 34, 40, 160), 420, 28);
                hl.setIgnoreAnchorPointForPosition(false);
                hl.setAnchorPoint(0.5, 0.5);
                hl.setPosition(300, y);
                this._content.addChild(hl, 0);
            }
            this.label('#' + row.rank, 110, y, 15, i < bands.b1 ? cc.color(255, 214, 120) : cc.color(226, 210, 190));
            this.label((row.name || ('#' + row.pid)).slice(0, 16), 210, y, 15, hot ? cc.color(255, 240, 200) : cc.color(238, 226, 210));
            this.label(CoBoss.num(row.score || row.point || 0) + ' đ', 350, y, 14, cc.color(238, 210, 170));
            this.label('Mức ' + (row.diff || 1), 452, y, 13, cc.color(206, 184, 160));
        }
        if (!rows.length) this.label('Chưa ai ghi điểm tuần này — đánh boss để lên bảng.', 300, 300, 15, cc.color(206, 190, 176));
        // Khung thưởng theo hạng (phải).
        this.label('THƯỞNG THEO HẠNG', 760, 400, 16, cc.color(255, 218, 158));
        var rows5 = [
            ['Hạng 1', 'cb_rank1_text', cc.color(255, 226, 160)],
            ['Hạng 2', 'cb_rank2_text', cc.color(255, 226, 160)],
            ['Hạng 3', 'cb_rank3_text', cc.color(255, 226, 160)],
            ['Hạng ' + this.rv('cb_rank_range4', '4–10'), 'cb_rank4_text', cc.color(238, 214, 180)],
            ['Hạng ' + this.rv('cb_rank_range5', '11–50'), 'cb_rank5_text', cc.color(214, 196, 176)]
        ];
        for (var ri = 0; ri < rows5.length; ri++) {
            this.label(rows5[ri][0], 548, 372 - ri * 26, 13, rows5[ri][2]).setAnchorPoint(0, 0.5);
            this.label(this.rv(rows5[ri][1], ''), 636, 372 - ri * 26, 11, rows5[ri][2]).setAnchorPoint(0, 0.5);
        }
        this.label('Quà gửi qua thư sau khi chốt kỳ.', 760, 236, 12, cc.color(200, 180, 166));
        // Hạng của tôi.
        this.label((self.rank ? 'Hạng của bạn: #' + self.rank : 'Hạng của bạn: chưa xếp hạng') + '  ·  ' + CoBoss.num(self.score || 0) + ' điểm  ·  Mức ' + (self.diff || 1),
            512, 148, 17, cc.color(255, 180, 140));
        var self2 = this;
        this.button('TUẦN NÀY', 400, 108, 150, 36, function () {
            self2._rank = null; self2.render();
            self2.request('CoBossRank', [0], function (d) { self2._rank = d; self2.render(); });
        }, 'phu');
        this.button('TUẦN TRƯỚC', 580, 108, 150, 36, function () {
            self2._rank = null; self2.render();
            self2.request('CoBossRank', [-1], function (d) { self2._rank = d; self2.render(); });
        }, 'phu');
    },

    // ---------- PHÒNG ----------
    meOf: function (room) {
        var list = (room && room.members) || [];
        for (var i = 0; i < list.length; i++) if (Number(list[i].pid) === Number(gamePlayer.id)) return { m: list[i], idx: i };
        return null;
    },

    renderRoom: function (room) {
        var self = this;
        var me = this.meOf(room);
        var idx = me ? me.idx : 0;
        var quota = (room.slots && room.slots[idx]) || 1;
        this.label('MÃ PHÒNG: ' + room.code, 400, 400, 26, cc.color(255, 208, 120));
        this.button('SAO CHÉP', 640, 400, 130, 34, function () {
            try {
                // J329: JSB không có navigator.clipboard ⇒ dùng WalletClipboard (Android ClipHelper / web execCommand, J143).
                var copied = (typeof WalletClipboard !== 'undefined' && WalletClipboard.supported() && WalletClipboard.copy(String(room.code)));
                if (!copied && typeof navigator !== 'undefined' && navigator && navigator.clipboard) { navigator.clipboard.writeText(String(room.code)); copied = true; }
                self._msg = copied ? 'Đã sao chép mã phòng ' + room.code : 'Mã phòng: ' + room.code;
            } catch (e) { self._msg = 'Mã phòng: ' + room.code; }
            self.showMsg();
        });
        var myKeys = (this._info && this._info.keys) || 0;
        // J332: hết chìa + hết lượt miễn phí ⇒ trận này là TRỢ GIÚP (server: mode=help khi keys < key_cost và còn lượt trợ giúp).
        var inf = this._info || {};
        var kc = Number(inf.key_cost) || 1, hMax = Number((inf.rules || {}).help_daily) || Number(CoBoss.rv('cb_help_daily', 10)) || 10;
        var hLeft = Number((inf.turns || {}).help) || 0;
        var rLeft = (inf.turns && inf.turns.rewardLeft !== undefined) ? Number(inf.turns.rewardLeft) : (inf.reward_left !== undefined ? Number(inf.reward_left) : 99);
        if (inf.keys !== undefined && Number(inf.keys) >= kc && rLeft <= 0) {   // J414: hết trần trận thưởng/ngày
            this.label(hLeft > 0
                ? 'Hôm nay đã đủ ' + CoBoss.rv('cb_reward_daily_cap', 5) + ' trận thắng nhận thưởng — vẫn có thể Trợ giúp (còn ' + hLeft + '/' + hMax + ' lượt)'
                : 'Hôm nay đã đủ ' + CoBoss.rv('cb_reward_daily_cap', 5) + ' trận thắng nhận thưởng và hết lượt trợ giúp', 512, 142, 15, cc.color(255, 176, 120));
        } else if (inf.keys !== undefined && Number(inf.keys) < kc) {
            this.label(hLeft > 0
                ? 'Hết chìa: trận này là TRỢ GIÚP (còn ' + hLeft + '/' + hMax + ' lượt) — quà nhỏ, cần góp ≥' + CoBoss.rv('cb_min_share_pct', '5%')
                : 'Hết chìa và hết lượt trợ giúp hôm nay (0/' + hMax + ') — không thể đánh', 512, 142, 15, cc.color(255, 176, 120));
        }
        var bu = room.boss_units, buNames = [];
        for (var bi2 = 0; bu && bi2 < bu.length; bi2++) if (bu[bi2] && bu[bi2].name) buNames.push(bu[bi2].name);
        this.label('Độ khó mức ' + room.diff + ' · ' + (buNames.length ? buNames.join(' + ') + ' · ' : '') + (room.solo ? 'Đánh Đơn' : (room.open ? 'Công khai' : 'Riêng') + ' · ' + room.members.length + '/' + (CoBoss.roomSize(this._info)) + ' người')
            , 512, 368, 15, cc.color(226, 190, 158));
        // Ghế theo room_size (luật server).
        var seatN = room.solo ? 1 : CoBoss.roomSize(this._info);   // J431: đánh đơn 1 ghế
        for (var i = 0; i < seatN; i++) {
            (function (self, room, i) {
                var x = 512 + (i - (seatN - 1) / 2) * Math.min(200, 880 / seatN), m = room.members[i];
                // Ghế vẽ sẵn: bản thường / bản phát sáng khi đã sẵn sàng.
                self.pic(m && m.ready ? 'ghe_sang.png' : 'ghe_trong.png', x, 245, 176, 176, 0);
                if (!m) { self.label('Trống', x, 262, 18, cc.color(150, 140, 146)); return; }
                // Avatar + khung + tên người tham gia (dùng đúng icon/frame của hồ sơ: attr.icon).
                var iid = Number(m.icon) || 0;
                var headName = null, frameName = null, fid = 0;
                try {
                    headName = iid ? gamePlayer.getIcon(iid) : null;
                    frameName = iid ? gamePlayer.getFrame(iid) : null;
                    fid = iid ? Math.floor(iid / 100000) : 0;
                } catch (eA) { headName = null; frameName = null; }
                if (!headName) { var h0 = (m.heroes || [])[0]; headName = h0 && Config.hero[h0.id] ? '#head_' + Config.hero[h0.id].icon + '.jpg' : '#head_10020.jpg'; }
                // Khung avatar: khung động (9xx) do LbReward lo; khung tĩnh 801..811 nạp từ res/avatar_frames.
                if (!fid) fid = 801;                       // người chơi chưa chọn khung ⇒ khung cơ bản, không để trống
                var fname = 'item_' + fid + '.png';
                if (fid >= 801 && fid <= 811 && !cc.spriteFrameCache.getSpriteFrame(fname)) {
                    try { cc.spriteFrameCache.addSpriteFrame(new cc.SpriteFrame('res/avatar_frames/' + fid + '.png', cc.rect(0, 0, 180, 180)), fname); } catch (eF) { /* thiếu ảnh */ }
                }
                if (!frameName) frameName = '#' + fname;
                // Ghép ảnh + khung ở CỠ THẬT cùng tâm rồi thu CẢ CỤM theo cỡ avatar (như MainScene.js:3671 / Đấu Trường):
                // scale riêng từng ảnh làm avatar lọt thỏm trong khung. getFrame lo cả khung động (LbReward).
                var av = cc.Sprite.create(headName);
                if (av && av.width > 1) {
                    var grp = cc.Node.create();
                    grp.setPosition(x, 282);
                    grp.addChild(av, 0);
                    var fr = cc.Sprite.create(frameName);
                    if (fr && fr.width > 1) grp.addChild(fr, 1);
                    grp.setScale(50 / Math.max(av.width, av.height));
                    self._content.addChild(grp, 3);
                }
                if (m.online) {
                    var dot = cc.DrawNode.create();
                    dot.drawDot(cc.p(x + 22, 296), 4, cc.color(79, 224, 176));
                    self._content.addChild(dot, 5);
                }
                self.label((Number(m.pid) === Number(room.host) ? '♛ ' : '') + CoBoss.svTag(self._info, m.sid) + String(m.name || ('#' + m.pid)).slice(0, 12), x, 246, 11,
                    Number(m.pid) === Number(room.host) ? cc.color(255, 214, 140) : cc.color(245, 228, 205));
                var heroes = m.heroes || [];
                var hn = Math.min(3, heroes.length);
                for (var h = 0; h < hn; h++) {   // đầu ninja + khung phẩm chất thật (server gửi q), như thẻ bảng chọn
                    var hc = Config.hero[heroes[h].id];
                    var hs = hc ? NumUnit.initImageTwo(x - (hn - 1) * 14 + h * 28, 224, '#head_' + hc.icon + '.jpg', '#head_quality_' + (Number(heroes[h].q) || 1) + '.png', self._content) : null;
                    if (hs) { hs.setScale(26 / Math.max(hs.width, hs.height)); hs.setLocalZOrder(3); }
                    else self.head(heroes[h].id, Number(heroes[h].q) || 1, x - (hn - 1) * 14 + h * 28, 224, 26);
                }
                // J430: đồng đội còn đang xem trận vừa đánh ⇒ ghi rõ (server mở khoá ngay khi người đó xem xong/bỏ qua).
                self.label(m.watching ? 'ĐANG XEM TRẬN' : (heroes.length ? (m.ready ? 'SẴN SÀNG' : 'Chưa sẵn sàng') : 'Chưa chọn ninja')
                    + (m.auto_ready ? ' · TỰ' : ''), x, 208, 11,
                    m.watching ? cc.color(255, 200, 90) : (m.ready ? cc.color(79, 224, 176) : cc.color(220, 180, 150)));
                self.label(heroes.length + '/' + (room.slots && room.slots[i] || 0) + ' ninja  ·  Chìa ' + (Number(m.keys) || 0), x, 194, 10, cc.color(214, 190, 166));
                if (Number(room.host) === Number(gamePlayer.id) && Number(m.pid) !== Number(gamePlayer.id)) {
                    self.button('MỜI RA', x + 52, 330, 72, 22, function () { self.request('CoBossKick', [m.pid]); }, 'phu');
                }
            })(this, room, i);
        }
        // Ninja của tôi + chọn.
        var heroes = (me && me.m.heroes) || [];
        this.label('Ninja của bạn (' + heroes.length + '/' + quota + ')', 220, 124, 14, cc.color(255, 220, 160));
        this.button('CHỌN NINJA', 330, 82, 140, 40, function () { self.openPicker(); });
        this.button(me && me.m.ready ? 'BỎ SẴN SÀNG' : 'SẴN SÀNG', 482, 82, 140, 40, function () {
            if (!me) return;
            self.request('CoBossReady', [me.m.ready ? 0 : 1, room.version]);
        });
        this.button('RỜI PHÒNG', 172, 82, 130, 40, function () { self.request('CoBossLeave', []); }, 'phu');
        // J430 (người dùng 28/11): ô tích "tự sẵn sàng" — bật thì hết mỗi trận server tự sẵn sàng lại (lưu theo người chơi).
        var autoOn = !!(me && me.m.auto_ready);
        this.button((autoOn ? '[X]' : '[  ]') + ' TỰ SẴN SÀNG', 530, 130, 150, 26, function () {
            if (!me) return;
            self.request('CoBossAutoReady', [autoOn ? 0 : 1]);
        }, autoOn ? undefined : 'phu');
        if (Number(room.host) === Number(gamePlayer.id)) {
            var need = Number(room.min_members) || 1;
            var few = room.members.length < need;
            // J356 (người dùng 20/11): trận trước chưa chiếu xong thì server khoá mở trận mới (`nextReadyAt`, GIÂY giờ server).
            var nrAt = Number(room.nextReadyAt) || 0;
            var nrWait = nrAt ? Math.max(0, Math.ceil(nrAt - (Date.now() + (CoBoss.offset || 0)) / 1000)) : 0;
            // J430: chỉ khoá khi CÒN người đang xem thật (server xoá nextReadyAt khi mọi người xem xong).
            var anyWatch = false;
            for (var wi = 0; wi < room.members.length; wi++) if (room.members[wi] && room.members[wi].watching) anyWatch = true;
            var locked = nrWait > 0 && anyWatch;
            this.button(locked ? 'CHỜ ' + nrWait + ' GIÂY' : (few ? 'CẦN ≥' + need + ' NGƯỜI' : 'BẮT ĐẦU'), 840, 360, 160, 42, function () {
                if (locked) {
                    self._msg = 'Đồng đội đang xem trận, chờ ' + nrWait + ' giây.';
                    self._stickyMsg = { at: Date.now(), text: self._msg };
                    self.showMsg();
                    return;
                }
                if (few) {
                    self._msg = 'Độ khó ' + room.diff + ' cần ít nhất ' + need + ' người (phòng đang có ' + room.members.length + ').';
                    self._stickyMsg = { at: Date.now(), text: self._msg };
                    self.showMsg();
                    return;
                }
                self.request('CoBossStart', []);
            }, (few || locked) ? 'phu' : undefined);
            // Còn khoá ⇒ vẽ lại mỗi giây để nhãn đếm ngược chạy (render() dựng lại `_content`, an toàn).
            // Một vòng hẹn giờ duy nhất: render() còn được gọi bởi push/poll ⇒ mỗi lần gọi lại hẹn thêm sẽ cộng dồn
            // nhiều vòng vẽ lại song song trong ~95 s chờ (giật trên máy yếu).
            if (locked && !this._nrTick) {
                this._nrTick = true;
                this.scheduleOnce(function () { self._nrTick = false; if (!self._closed) self.render(); }, 1);
            }
            this.button('ĐỔI MỨC', 880, 402, 160, 26, function () {
                var ds = (self._info && self._info.diffs) || [], nx = 0;
                for (var k = 1; k <= ds.length && !nx; k++) { var cand = (Number(room.diff) + k - 1) % ds.length + 1; for (var q = 0; q < ds.length; q++) if (Number(ds[q].id) === cand && ds[q].unlocked) nx = cand; }
                if (!nx || nx === Number(room.diff)) { self._msg = 'Chưa mở độ khó khác — thắng mức hiện tại để mở mức kế.'; self.showMsg(); return; }
                self.request('CoBossSetDiff', [nx]);
            });
        } else {
            this.label('Chờ chủ phòng bắt đầu', 864, 130, 15, cc.color(220, 190, 160));
        }
        var cdLeft = Math.max(0, (Number(this._inviteAt) || 0) + Number(CoBoss.rv('cb_invite_cd_sec', 30)) - Math.floor(Date.now() / 1000));
        function inv(ch) {
            if (Math.max(0, (Number(self._inviteAt) || 0) + Number(CoBoss.rv('cb_invite_cd_sec', 30)) - Math.floor(Date.now() / 1000)) > 0) {
                self._msg = 'Vừa mời — chờ ' + Math.max(0, (Number(self._inviteAt) || 0) + Number(CoBoss.rv('cb_invite_cd_sec', 30)) - Math.floor(Date.now() / 1000)) + ' giây rồi mời lại.';
                self.showMsg(); return;
            }
            self.request('CoBossInvite', [ch], function () { self._inviteAt = Math.floor(Date.now() / 1000); });
        }
        if (room.solo) {   // J431: phòng khoá — thay 2 nút mời bằng dòng luật quà đánh đơn
            var sp = (this._info && this._info.solo) || {};
            this.label('ĐÁNH ĐƠN · ' + ((room.slots || [])[0] || sp.slots || 3) + ' ninja · quà ' + (sp.pct || 60) + '% · không Chìa vàng', 780, 82, 13, cc.color(150, 236, 160));
        } else {
            // J436: GIỮ đủ kênh mời — Bang · Thế giới (server mình) · Liên SV (mọi server, chỉ khi bật liên server).
            var lsvInv = !!(this._info && this._info.rules && this._info.rules.lsv);
            var chans = [['MỜI BANG', 'guild'], ['MỜI THẾ GIỚI', 'world']];
            if (lsvInv) chans.push(['MỜI LIÊN SV', 'lsv']);
            var bw = lsvInv ? 136 : 150, x0 = lsvInv ? 632 : 700;
            chans.forEach(function (c, i) {
                this.button(cdLeft > 0 ? 'CHỜ ' + cdLeft + 's' : c[0], x0 + i * (bw + 10), 82, bw, 40, function () { inv(c[1]); }, 'phu');
            }, this);
        }
        if (room.autoAt) {
            var wait = Math.max(0, Number(room.autoAt) - Math.floor(Date.now() / 1000));
            this.label('Tự bắt đầu sau ' + wait + 's', 512, 178, 15, cc.color(255, 170, 120));
        }
    },

    openPicker: function (keepPick) {
        var self = this;
        if (this._closed) return;
        var room = this._info && this._info.room;
        if (!room) return;
        var me = this.meOf(room);
        var quota = (room.slots && room.slots[me ? me.idx : 0]) || 1;
        if (!keepPick || !this._pick) this._pick = ((me && me.m.heroes) || []).map(function (h) { return Number(h.id); });
        if (this._picker) this._picker.removeFromParent(true);
        var overlay = this._picker = new cc.LayerColor(cc.color(0, 0, 0, 235), this.BOARD_W, this.BOARD_H);
        overlay.setIgnoreAnchorPointForPosition(false);
        overlay.setAnchorPoint(0, 0);
        overlay.setPosition(0, 0);
        this._board.addChild(overlay, 20);
        CoBoss.blockTouch(overlay);

        // Khung 9-slice + dải tiêu đề + nút đóng — cùng bộ ảnh với GuildBossEmbattleView.
        var PW = Math.min(this.BOARD_W - 40, 860), PH = Math.min(this.BOARD_H - 16, 540);
        var cx = this.BOARD_W / 2, cy = this.BOARD_H / 2;
        var bg = NumUnit.initScale9Sprite(cx, cy, PW, PH, overlay, 2);
        var left = cx - PW / 2, top = cy + PH / 2, bottom = cy - PH / 2;
        var di = NumUnit.initScale9Sprite(cx, top - 36, 520, 44, overlay, 6);
        NumUnit.initImage(di.x - 190, di.y, UiRes.explain_zs, overlay);
        NumUnit.initImage(di.x + 190, di.y, UiRes.explain_zs, overlay).scaleX = -1;
        NumUnit.initLabel(cx, di.y, overlay, 28, 'Chọn ninja (tối đa ' + quota + ')');
        NumUnit.initBtnClose(cx + PW / 2 - 10, top - 10, overlay, function () {
            self.scheduleOnce(function () { if (self._picker) { self._picker.removeFromParent(true); self._picker = null; } }, 0);
        });

        // Danh sách ninja: phẩm chất giảm → cấp giảm → id.
        var heroes = [];
        var src = gamePlayer.getHeros || [];
        for (var k in src) heroes.push(src[k]);
        var qOf = function (h) { return Number((h.quality && h.quality.quality !== undefined) ? h.quality.quality : h.quality) || 1; };
        heroes.sort(function (a, b) {
            if (qOf(a) !== qOf(b)) return qOf(b) - qOf(a);
            if ((b.level || 0) !== (a.level || 0)) return (b.level || 0) - (a.level || 0);
            return Number(a.id) - Number(b.id);
        });
        var byId = {};
        heroes.forEach(function (h) { byId[Number(h.id)] = h; });

        var cnt = NumUnit.initLabel(left + 36, top - 80, overlay, 22, '', cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);
        var stripH = 110, listTop = top - 100, listBottom = bottom + stripH + 14;
        var sw = PW - 50, sh = listTop - listBottom;
        var scroll = ccui.ScrollView.create();
        scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // Native (JSB): cắt STENCIL để lọt chữ LabelTTF của hàng đã cuộn khuất ⇒ cắt SCISSOR (cắt mọi node).
        scroll.setClippingEnabled(true);
        if (ccui.Layout.CLIPPING_SCISSOR !== undefined) scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        scroll.setTouchEnabled(true);
        scroll.setSize(cc.size(sw, sh));
        scroll.setPosition(cx - sw / 2, listBottom);
        overlay.addChild(scroll, 3);

        var cellW = 112, cellH = 136, cols = Math.max(1, Math.floor(sw / cellW));
        var x0 = (sw - cols * cellW) / 2 + cellW / 2;
        var cards = {};
        var tabSel = Hero.TROOP_ALL, query = '';
        var fold = function (t) {
            t = String(t || '').toLowerCase();
            try { t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* engine không có normalize */ }
            return t.replace(/đ/g, 'd');
        };
        var nameOf = function (hero) { return String((Config.hero[hero.id] && Config.hero[hero.id].name) || (hero.config && hero.config.name) || hero.name || hero.id); };
        var typeOf = function (hero) { var t = hero.type !== undefined ? hero.type : (hero.config && hero.config.type); return Number(t); };
        var buildList;

        var strip = []; // ô đội đã chọn
        var refresh = function () {
            for (var id in cards) {
                var on = self._pick.indexOf(Number(id)) >= 0;
                cards[id].grey.setVisible(on);
                cards[id].tick.setVisible(on);
            }
            cnt.setString('Đã chọn ' + self._pick.length + '/' + quota);
            for (var i = 0; i < strip.length; i++) {
                var s = strip[i];
                if (s.head) { s.head.removeFromParent(true); s.head = null; }
                var h = byId[self._pick[i]];
                if (h && i < self._pick.length) {
                    s.head = NumUnit.initImageTwo(s.x, s.y, '#head_' + Hero.getHeroAwakenIconId(h) + '.jpg', '#head_quality_' + qOf(h) + '.png', overlay);
                    s.head.setScale(0.66);
                    s.head.setLocalZOrder(5);
                } else if (self._pick[i] !== undefined) {
                    s.head = NumUnit.initLabel(s.x, s.y, overlay, 14, String(self._pick[i]));
                }
            }
        };
        var toggle = function (id) {
            var at = self._pick.indexOf(id);
            if (at >= 0) self._pick.splice(at, 1);
            else if (self._pick.length >= quota) { self._msg = 'Ô của bạn chỉ có ' + quota + ' ninja.'; self.showMsg(); return; }
            else self._pick.push(id);
            refresh();
        };

        // Tab hàng (như EmbattlePanel: tap_up / tap_down + PkTeamSet_tabName01..04) và ô tìm tên.
        var tabNames = [LANSTR.PkTeamSet_tabName01, LANSTR.PkTeamSet_tabName02, LANSTR.PkTeamSet_tabName03, LANSTR.PkTeamSet_tabName04];
        var tabNodes = [];
        var tabY = top - 80, tabW = 96, tabX0 = left + 210, right0 = left + PW - 30;
        var syncTabs = function () { tabNodes.forEach(function (t, ti) { t.dn.setVisible(tabSel === Hero.TROOP_ALL + ti); t.up.setVisible(tabSel !== Hero.TROOP_ALL + ti); }); };
        tabNames.forEach(function (nmTab, ti) {
            // Cùng ảnh tab_off/tab_on với các tab BOSS/PHÒNG/LỜI MỜI/BXH của màn này (tap_up/tap_down là tab DỌC có mũi, nằm ngang bị méo).
            var tabH = 40;
            var up = cc.Sprite.create(self.IMG + 'tab_off.png'), dn = cc.Sprite.create(self.IMG + 'tab_on.png');
            [up, dn].forEach(function (sp) { sp.setContentSize(cc.size(200, 64)); sp.setScale(tabW / 200, tabH / 64); });
            var node = new cc.Node();
            node.setPosition(tabX0 + ti * (tabW + 6), tabY);
            node.addChild(up, 0); node.addChild(dn, 1);
            var tl = new cc.LabelTTF(nmTab, 'Arial', 18);
            tl.setColor(cc.color(236, 208, 170));
            tl.enableStroke(cc.color(40, 8, 10), 2);
            node.addChild(tl, 3);
            overlay.addChild(node, 6);
            var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), tabW, tabH);
            hit.setIgnoreAnchorPointForPosition(false);
            hit.setAnchorPoint(0.5, 0.5);
            node.addChild(hit, 4);
            cc.eventManager.addListener(cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true,
                onTouchBegan: function (touch) {
                    if (!CoBoss.touchHit(hit, touch)) return false;
                    if (tabSel !== Hero.TROOP_ALL + ti) { tabSel = Hero.TROOP_ALL + ti; syncTabs(); buildList(); }
                    return true;
                }
            }), hit);
            tabNodes.push({ up: up, dn: dn });
        });
        syncTabs();
        try {
            // EditBox native KHÔNG theo scale của cha (board.setScale) ⇒ chữ vẽ lệch mép. Bọc trong nút bù scale để
            // EditBox có scale thế giới = 1, kích thước/cỡ chữ nhân bs ⇒ nhìn y như cũ nhưng native vẽ đúng.
            var bs = self._board.getScale() || 1;
            var boxWrap = new cc.Node();
            boxWrap.setPosition(right0 - 100, tabY);
            boxWrap.setScale(1 / bs);
            overlay.addChild(boxWrap, 7);
            var box = cc.EditBox.create(cc.size(Math.round(210 * bs), Math.round(50 * bs)), cc.Scale9Sprite.createWithSpriteFrameName('chat_text_frame.png', cc.rect(15, 15, 10, 10)));
            box.setPosition(0, 0);
            box.setMaxLength(20);
            box.setPlaceHolder('');
            box.setFont(font.font_name, Math.round(26 * bs));
            if (box.setPlaceholderFont) box.setPlaceholderFont(font.font_name, Math.round(24 * bs));
            box.setFontColor(cc.color(0, 0, 0, 0));   // cocos 3.12 native vẽ chữ ô (khi không gõ) dính mép trên-trái ⇒ ẩn, dùng nhãn riêng căn giữa
            // native: phím Enter để lại ký tự xuống dòng ⇒ gộp khoảng trắng + cắt 2 đầu. Gõ tìm ⇒ tìm trên TẤT CẢ hàng.
            var onText = function (sender, text) { var t = String(text === undefined ? (box.getString ? box.getString() : '') : text).replace(/\s+/g, ' ').replace(/^ | $/g, ''); if (t !== query) { query = t; if (t && tabSel !== Hero.TROOP_ALL) { tabSel = Hero.TROOP_ALL; syncTabs(); } buildList(); } };
            // Nhãn riêng căn giữa ô: từ khoá (đen) hoặc gợi ý (xám). Chỉ dựa vào editBoxTextChanged (chạy cả native lẫn web).
            var qLbl = new cc.LabelTTF('Tìm ninja…', 'Arial', 22);
            qLbl.setAnchorPoint(0, 0.5);
            qLbl.setPosition(right0 - 100 - 105 + 16, tabY);
            overlay.addChild(qLbl, 8);
            var showQ = function () { qLbl.setString(query || 'Tìm ninja…'); qLbl.setColor(query ? cc.color(30, 20, 20) : cc.color(140, 140, 140)); };
            showQ();
            var onT = function (sender, text) { onText(sender, text); showQ(); };
            box.setDelegate({
                editBoxTextChanged: onT,
                editBoxReturn: function (sender) { onT(sender); qLbl.setVisible(true); },
                editBoxEditingDidBegin: function () { if (!cc.sys.isNative) qLbl.setVisible(false); },   // web: ô HTML hiện chữ khi gõ ⇒ tránh chữ đôi; native gõ trong hộp Android, DidEnd có thể không bắn ⇒ không ẩn
                editBoxEditingDidEnd: function (sender) { onT(sender); qLbl.setVisible(true); }
            });
            boxWrap.addChild(box);
        } catch (e) { /* engine không có EditBox */ }

        buildList = function () {
        scroll.removeAllChildren();
        cards = {};
        var q = fold(query);
        var list = heroes.filter(function (h) { return (tabSel === Hero.TROOP_ALL || typeOf(h) === tabSel) && (!q || fold(nameOf(h)).indexOf(q) >= 0); });
        var innerH = Math.max(sh, Math.ceil(list.length / cols) * cellH + 10);
        scroll.setInnerContainerSize(cc.size(sw, innerH));
        if (!list.length) NumUnit.initLabel(sw / 2, sh / 2, scroll, 22, heroes.length ? 'Không có ninja phù hợp' : 'Chưa có ninja nào', cc.color(200, 200, 200, 255));
        list.forEach(function (hero, i) {
            var id = Number(hero.id);
            var x = x0 + (i % cols) * cellW, y = innerH - 6 - cellH / 2 - Math.floor(i / cols) * cellH;
            var frame = '#head_quality_' + qOf(hero) + '.png';
            var btn = NumUnit.initButtonUI('#head_' + Hero.getHeroAwakenIconId(hero) + '.jpg', '#head_' + Hero.getHeroAwakenIconId(hero) + '.jpg', function () { toggle(id); }, self);
            btn.setPosition(x, y + 16);
            btn.setScale(0.88);
            scroll.addChild(btn, 1);
            NumUnit.initImage(btn.width / 2, btn.height / 2, frame, btn, 1);
            var lv = NumUnit.initImage(14, 14, UiRes.team_level, btn, 3);
            lv.scale = 0.8;
            NumUnit.initLabel(lv.width / 2, lv.height / 2, lv, 26, String(hero.level || 1));
            var grey = cc.Sprite.create();
            grey.setTextureRect(cc.rect(0, 0, btn.width, btn.height));
            grey.setColor(cc.color(0, 0, 0, 255));
            grey.setOpacity(110);
            grey.setAnchorPoint(0, 0);
            grey.setPosition(0, 0);
            btn.addChild(grey, 4);
            grey.setVisible(false);
            var tick = NumUnit.initImage(btn.width - 20, btn.height / 2 - 20, MapRes.icon_choosed, btn, 5);
            tick.setVisible(false);
            var nm = nameOf(hero);
            NumUnit.initLabel(x, y - 50, scroll, 16, nm, cc.color(235, 222, 200, 255));
            cards[id] = { grey: grey, tick: tick };
        });
        refresh();
        };

        // Dải ninja đã chọn (chạm để bỏ chọn).
        var stripY = bottom + stripH / 2 + 4, gap = Math.min(76, (PW - 330) / Math.max(1, quota));
        var sx = left + 50;
        for (var q = 0; q < quota; q++) {
            (function (q) {
                var slot = NumUnit.initScale9Sprite(sx + q * gap, stripY, 66, 66, overlay, 3);
                strip.push({ x: slot.x, y: slot.y, head: null });
                var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 66, 66);
                hit.setIgnoreAnchorPointForPosition(false);
                hit.setAnchorPoint(0.5, 0.5);
                hit.setPosition(slot.x, slot.y);
                overlay.addChild(hit, 7);
                cc.eventManager.addListener(cc.EventListener.create({
                    event: cc.EventListener.TOUCH_ONE_BY_ONE,
                    swallowTouches: true,
                    onTouchBegan: function (touch) {
                        if (!CoBoss.touchHit(hit, touch)) return false;
                        if (q < self._pick.length) { self._pick.splice(q, 1); refresh(); }
                        return true;
                    }
                }), hit);
            })(q);
        }
        buildList();
        this.button('CHỌN XONG', right(), stripY, 170, 40, function () {
            self.scheduleOnce(function () {
                if (self._picker) { self._picker.removeFromParent(true); self._picker = null; }
                self.request('CoBossSelect', self._pick.slice());
            }, 0);
        }, 'chinh', overlay);
        function right() { return cx + PW / 2 - 110; }
    },

    close: function () {
        this._closed = true;
        if (this._picker) { this._picker.removeFromParent(true); this._picker = null; }
        try { EventDispatcher.shared().removeListenerByDelgate(this); } catch (e) { /* chưa đăng ký */ }
        this.unscheduleAllCallbacks();
        if (CoBoss.view === this) CoBoss.view = null;
        this.removeFromParent(true);
    },

    onExit: function () {
        this._closed = true;
        if (CoBoss.view === this) CoBoss.view = null;   // đổi cảnh (vào replay) ⇒ không giữ tham chiếu node đã rời cảnh
        try { EventDispatcher.shared().removeListenerByDelgate(this); } catch (e) { /* bỏ */ }
        this.unscheduleAllCallbacks();
        this._super();
    }

});

// ---------- KẾT QUẢ (bản gọn; bản đầy đủ hiệu ứng ở vòng sau) ----------
// Lý do không nhận quà / thưởng đồng đội (trường server: reason, share, team_bonus_pct).
CoBoss.reasonText = function (r, d) {
    var parts = [], sh = r.share !== undefined ? Math.round(Number(r.share) * 10) / 10 : null;
    var minPct = CoBoss.rv('cb_min_share_pct', '5%');
    // J356c: góp dưới mức = 1 LƯỢT TRỢ GIÚP, không phải "không nhận gì" (server gửi cờ as_help).
    if (r.reason === 'low_share') parts.push('Đóng góp ' + (sh === null ? '' : sh + '% ') + '< ' + minPct + (r.as_help ? ': tính là lượt trợ giúp (có hoàn lượt)' : ': đã hết lượt trợ giúp hôm nay, chỉ hoàn lượt'));
    else if (r.reason === 'low_hp') parts.push('Trận thua, phá quá ít máu boss: không nhận quà');
    else if (r.reason) parts.push(String(r.reason));
    var bn = r.bonus || {};
    if (Number(bn.team_pct) > 0) parts.push('Thưởng đồng đội +' + bn.team_pct + '%');
    if (bn.full_room) parts.push('Đủ phòng +' + CoBoss.rv('cb_full_room_bonus_pct', ''));
    if (r.points) parts.push('Điểm BXH +' + r.points);
    return parts.join('  ·  ');
};
// J332: tên quà theo config game (Activity.getRewardName: Config.item/…); thiếu ⇒ chữ cũ.
CoBoss.rewardName = function (x) {
    var t = Number(x.type), nm = '';
    try { nm = Activity.getRewardName(x, 'active') || ''; } catch (e) { nm = ''; }
    if (!nm) {
        var it = (typeof Config !== 'undefined' && Config.item) ? Config.item[x.item_id] : null;
        nm = (it && it.name) || '';
    }
    if (!nm) nm = (t === 3 ? 'Vàng' : (t === 4 ? 'KC' : (t === 12 ? 'Bí kíp #' + x.item_id : (x.item_id ? 'Vật phẩm #' + x.item_id : 'Vật phẩm'))));
    return nm;
};
CoBoss.rewardText = function (list, sep) {
    return (list || []).map(function (x) { return CoBoss.rewardName(x) + ' ' + (Number(x.type) === 3 || Number(x.type) === 4 ? '' : '×') + CoBoss.num(x.amount); }).join(sep).replace(/ {2,}/g, ' ');
};
CoBoss.openResult = function (d) {
    if (!d || d.fail) return;
    var IMG = CoBossHub.prototype.IMG;
    var dim = new cc.LayerColor(cc.color(0, 0, 0, 185), cc.winSize.width, cc.winSize.height);
    CoBoss.blockTouch(dim);
    var board = new cc.Node();
    board.setContentSize(940, 560);
    board.setAnchorPoint(0.5, 0.5);
    board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
    board.setScale(Math.min(cc.winSize.width / 960, cc.winSize.height / 580) * 0.98);
    dim.addChild(board);
    CoBoss.auditRoot = board;
    var fill = new cc.LayerColor(cc.color(22, 8, 12, 250), 880, 500);
    fill.setIgnoreAnchorPointForPosition(false);
    fill.setAnchorPoint(0.5, 0.5);
    fill.setPosition(470, 280);
    board.addChild(fill, 0);
    var frame = cc.Sprite.create(IMG + 'khung_chinh.png');
    if (frame) { frame.setScale(920 / 900, 500 / 475); frame.setPosition(470, 280); board.addChild(frame, 1); }
    var banner = cc.Sprite.create(IMG + 'tieu_de_banner.png');
    if (banner) { banner.setScale(520 / 760, 104 / 150); banner.setPosition(470, 470); board.addChild(banner, 2); }
    var win = !!d.win;
    var title = new cc.LabelTTF(win ? 'CHIẾN THẮNG' : 'CHƯA HẠ ĐƯỢC BOSS', 'Arial', 32);
    title.setPosition(470, 472);
    title.setColor(win ? cc.color(255, 226, 160) : cc.color(255, 138, 120));
    title.enableStroke(cc.color(28, 4, 8), 4);
    board.addChild(title, 3);
    // Thanh máu boss: ảnh rãnh + ảnh máu (co theo % đã phá).
    var pct = Math.max(0, Math.min(100, Number(d.bossHpPct) || 0));
    var hpBg = cc.Sprite.create(IMG + 'thanh_mau_boss.png');
    if (hpBg) { hpBg.setScale(600 / 640, 30 / 36); hpBg.setPosition(470, 418); board.addChild(hpBg); }
    var hpFill = cc.Sprite.create(IMG + 'thanh_mau_fill.png');
    if (hpFill) {
        hpFill.setAnchorPoint(0, 0.5);
        hpFill.setScale((576 / Math.max(1, hpFill.width)) * (pct / 100), 22 / Math.max(1, hpFill.height));
        hpFill.setPosition(470 - 300 + 12, 418);
        board.addChild(hpFill);
    }
    var totalDmg = 0;
    for (var q = 0; q < (d.rows || []).length; q++) totalDmg += Number(d.rows[q].dmg) || 0;
    var hpTxt = new cc.LabelTTF('Máu boss đã phá: ' + pct + '%  ·  Tổng sát thương: ' + CoBoss.num(totalDmg), 'Arial', 16);
    hpTxt.setPosition(470, 392);
    hpTxt.setColor(cc.color(244, 220, 176));
    board.addChild(hpTxt);
    // J332: xếp theo sát thương giảm dần (MVP lên đầu khi bằng nhau); mọi dòng có số hạng.
    var rows = (d.rows || []).map(function (x, ix) { return { r: x, ix: ix }; }).sort(function (A, B) {
        var da = Number(A.r.dmg) || 0, db = Number(B.r.dmg) || 0;
        if (db !== da) return db - da;
        if (!!B.r.mvp !== !!A.r.mvp) return B.r.mvp ? 1 : -1;
        return A.ix - B.ix;
    }).map(function (o) { return o.r; });
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i], y = 356 - i * 58;   // J324: bước 48 + dòng phụ ở y-22 (trước: 52 / y-33 đè dòng kế)
        var line = new cc.LabelTTF('#' + (i + 1) + '  ' + (r.name || '') + '  ·  ' + CoBoss.num(r.dmg) + ' sát thương  ·  ' + (r.pct || 0) + '%'
            + (r.mode === 'help' ? '  ·  trợ giúp (không tốn chìa)' : ''), 'Arial', 17);
        line.setAnchorPoint(0, 0.5);
        line.setPosition(320, y);
        if (r.mvp) {
            var medal = cc.Sprite.create(IMG + 'huy_chuong_mvp.png');
            if (medal) { medal.setScale(34 / 96); medal.setPosition(288, y); board.addChild(medal); }
        }
        line.setColor(r.mvp ? cc.color(255, 214, 140) : cc.color(236, 220, 200));
        board.addChild(line);
        var note = CoBoss.reasonText(r, d);
        var per = (d.rewards && (d.rewards[String(r.pid)] || d.rewards[Number(r.pid)])) || [];
        // J332: quà theo TÊN, xuống dòng trong khung (rộng 540) — không tràn mép phải.
        var sub = (per.length ? '+ ' + CoBoss.rewardText(per, ' · ') + (note ? '\n' : '') : '') + (note || '');
        if (sub) {
            var pl = new cc.LabelTTF(sub, 'Arial', 13, cc.size(540, 0), cc.TEXT_ALIGNMENT_LEFT);
            pl.setAnchorPoint(0, 1);
            pl.setPosition(340, y - 13);
            pl.setColor(per.length ? cc.color(186, 206, 190) : cc.color(255, 170, 130));
            board.addChild(pl);
        }
    }
    var rw = (d.rewards && (d.rewards[gamePlayer.id] || d.rewards[String(gamePlayer.id)])) || [];
    var text = CoBoss.rewardText(rw, '  ·  ');
    var reward = new cc.LabelTTF('Thưởng của bạn: ' + (text || 'không có'), 'Arial', 16);
    reward.setPosition(470, 108);
    reward.setColor(cc.color(255, 206, 148));
    board.addChild(reward);
    // J332: lượt trợ giúp còn lại sau trận (CoBossInfo: turns.help, rules.help_daily) — chỉ hiện khi trận của mình là trợ giúp.
    CoBoss._resClosed = false;
    var meRow = null;
    for (var mi = 0; mi < rows.length; mi++) if (Number(rows[mi].pid) === Number(gamePlayer.id)) meRow = rows[mi];
    if (meRow && meRow.mode === 'help') {
        var hl = new cc.LabelTTF('Trận TRỢ GIÚP (không tốn chìa) — quà nhỏ', 'Arial', 15, cc.size(760, 0), cc.TEXT_ALIGNMENT_CENTER);
        hl.setPosition(470, 140);
        hl.setColor(cc.color(255, 176, 120));
        board.addChild(hl);
        var infoL = function (cmd, packet) {
            EventDispatcher.shared().removeListenerByDelgate(CoBoss, 'CoBossInfo');
            if (pkgReader.getPkgError(packet) || CoBoss._resClosed) return;   // JSB: bảng đã đóng ⇒ không đụng node đã free
            var di = (packet && packet.data) || {};
            var mx = Number((di.rules || {}).help_daily) || Number(CoBoss.rv('cb_help_daily', 10)) || 10;
            hl.setString('Trận TRỢ GIÚP (không tốn chìa) — quà nhỏ · còn ' + (Number((di.turns || {}).help) || 0) + '/' + mx + ' lượt trợ giúp hôm nay');
        };
        EventDispatcher.shared().addListener('CoBossInfo', infoL, CoBoss);
        Netty.shared().sendPackage('CoBossInfo', []);
    }
    function btn(label, x, cb, kind) {
        window.__resButtons = window.__resButtons || [];
        var file = kind === 'phu' ? 'nut_phu.png' : 'nut_chinh.png';
        var bg = cc.Sprite.create(IMG + file);
        if (bg) { bg.setScale(200 / 240, 46 / 64); bg.setPosition(x, 62); board.addChild(bg); }
        var item = new cc.MenuItemFont(label, cb);
        item.setFontSize(20);
        var hole = new cc.Node();
        hole.setPosition(x, 62);
        hole._cobossBtn = label; hole._cobossBtnW = 200; hole._cobossBtnH = 46;
        board.addChild(hole, 4);
        window.__resButtons.push(hole);
        var menu = new cc.Menu(item);
        menu.setPosition(x, 62);
        board.addChild(menu, 2);
    }
    // J324b: kết quả mở trong ReplayScene ⇒ ĐÓNG / VỀ PHÒNG phải đưa người chơi về LÀNG (MainScene), không để kẹt ở cảnh replay.
    var goVillage = function (reopen) {
        var sc = cc.director.getRunningScene();
        var inVillage = false;
        try { inVillage = (typeof MainScene !== 'undefined') && (sc instanceof MainScene); } catch (e) { inVillage = false; }
        CoBoss._resClosed = true;
        dim.removeFromParent(true);
        if (inVillage) { if (reopen) CoBoss.open(); return; }
        CoBoss._reopen = !!reopen;
        Loading.loadRes(res_main, function () { cc.director.runScene(new MainScene()); });
    };
    btn('VỀ PHÒNG', 360, function () { goVillage(true); });
    btn('ĐÓNG', 580, function () { goVillage(false); }, 'phu');
    cc.director.getRunningScene().addChild(dim, 10010);
};

CoBoss.invites = [];
CoBoss.popup = null;
CoBoss.installInviteWatcher = function (layer) {
    CoBoss.installBattleWatcher();
    if (this._watched) return;
    this._watched = true;
    var self = this;
    EventDispatcher.shared().addListener('CoBossInvited', function (cmd, packet) {
        var d = (packet && packet.data) || {};
        if (!d || !d.code) return;
        self.invites.push(d);
        self.showNextInvite();
    }, layer);
};
// J492 (06/12 id17 web): push CoBossBattle trước chỉ nghe khi Hub ĐANG MỞ ⇒ phòng tự sẵn sàng bắt đầu lúc người chơi
// đang ở màn khác (luyện ninja/đổi bí kíp) là mất trận, mở Hub thấy "ĐANG XEM TRẬN" mà không vào được tới khi hết hạn.
// Nghe toàn cục (delegate CoBoss, sống suốt phiên): Hub đóng ⇒ giữ trận + báo; mở Hub ⇒ resumePending phát/xem kết quả.
CoBoss.installBattleWatcher = function () {
    if (this._bw) return;
    this._bw = true;
    EventDispatcher.shared().addListener('CoBossBattle', function (cmd, packet) {
        var d = (packet && packet.data) || {};
        if (!d.battleId || !d.fightData) return;
        if (CoBoss.view && !CoBoss.view._closed) return;           // Hub đang mở ⇒ Hub tự phát
        if (Number(CoBoss._playedId) === Number(d.battleId)) return;
        CoBoss.pendingBattle = d;
        try { NumUnit.prompts('Trận Huyết Nguyệt đang chiếu — mở Huyết Nguyệt để vào xem.'); } catch (e) { /* bỏ */ }
    }, CoBoss);
};
CoBoss.resumePending = function () {
    var d = this.pendingBattle;
    this.pendingBattle = null;
    if (!d) return;
    var id = Number(d.battleId) || 0;
    if (!id || Number(this._playedId) === id) return;
    var pa = Number(d.playAt) || 0;
    if (pa && pa < 1e11) pa *= 1000;
    var len = 0;
    try { len = Number(JSON.parse(d.fightData).maxframetime) || 0; } catch (e) { /* bỏ */ }
    if (pa && len && Date.now() + (this.offset || 0) > pa + len) { this.finishBattle(id); return; }   // đã chiếu xong ⇒ kết quả
    this.playBattle(d);
};
CoBoss.showNextInvite = function () {
    var self = this;
    if (this.popup) return;
    // Bỏ lời mời đã hết hạn.
    var nowSec = Date.now() / 1000 + this.offset / 1000;
    while (this.invites.length && Number(this.invites[0].expireAt) <= nowSec) this.invites.shift();
    if (!this.invites.length) return;
    var inv = this.invites[0];
    var scene = cc.director.getRunningScene();
    var dim = new cc.LayerColor(cc.color(0, 0, 0, 110), cc.winSize.width, cc.winSize.height);
    dim._cobossInviteDim = true;
    CoBoss.blockTouch(dim);
    scene.addChild(dim, 10019);
    var node = new cc.Node();
    node.setPosition(cc.winSize.width / 2, cc.winSize.height + 130);
    scene.addChild(node, 10020);
    this.popup = node;
    var IMG = CoBossHub.prototype.IMG;

    // Khung popup vẽ sẵn (640×220); thiếu ảnh ⇒ nền tối dự phòng.
    var frame = cc.Sprite.create(IMG + 'popup_moi.png');
    if (frame) { frame.setScale(640 / 640, 220 / 220); node.addChild(frame, 0); }
    else {
        var bg = new cc.LayerColor(cc.color(38, 12, 20, 248), 560, 150);
        bg.setIgnoreAnchorPointForPosition(false);
        bg.setAnchorPoint(0.5, 0.5);
        node.addChild(bg, 0);
    }

    var title = new cc.LabelTTF((inv.from && inv.from.name ? inv.from.name : 'Bạn bè') + ' mời bạn đánh ' + (inv.boss || 'Huyết Nguyệt'),
        'Arial', 18);
    title.setPosition(0, 48);
    title.setColor(cc.color(255, 230, 190));
    node.addChild(title, 2);
    var sub = new cc.LabelTTF('Độ khó mức ' + inv.diff + ' · phòng #' + inv.code, 'Arial', 14);
    sub.setPosition(0, 26);
    if (typeof inv.boss === 'string' && inv.boss) {
        sub.setString('Độ khó mức ' + inv.diff + ' · ' + inv.boss + ' · phòng #' + inv.code);
        if (sub.width > 560) sub.setScale(560 / sub.width);
    }
    sub.setColor(cc.color(232, 196, 160));
    node.addChild(sub, 2);

    // Thanh thời gian còn lại (ảnh thanh máu boss cho đồng bộ).
    var total = Math.max(1, Math.round(Number(inv.expireAt) - nowSec));
    var barBg = cc.Sprite.create(IMG + 'thanh_mau_boss.png');
    if (barBg) { barBg.setScale(420 / 640, 20 / 36); barBg.setPosition(-8, 2); node.addChild(barBg, 2); }
    var bar = cc.Sprite.create(IMG + 'thanh_mau_fill.png');
    if (bar) { bar.setAnchorPoint(0, 0.5); bar.setScale(400 / 640, 12 / 28); bar.setPosition(-218, 2); node.addChild(bar, 3); }
    var ttl = new cc.LabelTTF(total + 's', 'Arial', 12);
    ttl.setPosition(232, 2);
    ttl.setColor(cc.color(255, 206, 170));
    node.addChild(ttl, 3);

    function mkBtn(text, x, cb, kind) {
        var b = new cc.Node();
        b.setPosition(x, -56);
        b._cobossBtn = text; b._cobossBtnW = 150; b._cobossBtnH = 42;
        node.addChild(b, 4);
        var art = cc.Sprite.create(IMG + (kind === 'nguy' ? 'nut_nguy.png' : 'nut_chinh.png'));
        if (art) { art.setScale(150 / 240, 42 / 64); b.addChild(art, 0); }
        var touch = cc.Sprite.create(res.Touming_png);
        var item = new cc.MenuItemSprite(touch, touch, cb, self);
        if (touch.width) item.setScale(150 / touch.width, 42 / touch.height);
        // J370: cc.Menu mặc định nằm ở TÂM MÀN (winSize/2) ⇒ thiếu setPosition(0,0) thì vùng bấm lệch nửa màn so với
        // ảnh nút ⇒ VÀO/TỪ CHỐI của popup mời "bấm không ăn" trên web + iOS + Android.
        var menu = new cc.Menu(item);
        menu.setPosition(0, 0);
        b.addChild(menu, 1);
        var lb = new cc.LabelTTF(text, 'Arial', 17);
        lb.setColor(cc.color(255, 234, 190));
        lb.enableStroke(cc.color(52, 10, 12), 2);
        b.addChild(lb, 2);
    }
    var close = function () {
        if (dim) dim.removeFromParent(true);
        if (self.popup) self.popup.removeFromParent(true);
        self.popup = null;
        self.showNextInvite();
    };
    mkBtn('VÀO', -85, function () {
        var code = inv.code;
        self.invites.shift();
        close();
        // J370: Hub vừa mở còn chờ CoBossInfo ⇒ request Join ngay bị chặn "Chờ lệnh trước xong…" (không vào phòng);
        // joinByCode chờ lệnh đó xong rồi mới Join (và không văng khi chưa đủ cấp: open() trả null).
        CoBoss.joinByCode(code);
    }, 'chinh');
    mkBtn('TỪ CHỐI', 85, function () {
        var code = inv.code;
        self.invites.shift();
        close();
        Netty.shared().sendPackage('CoBossDecline', [code]);
    }, 'nguy');

    node.runAction(cc.EaseBackOut.create(cc.moveTo(0.3, cc.p(cc.winSize.width / 2, cc.winSize.height - 130))));
    self._inviteSec = total;
    self._inviteTick = function () {
        self._inviteSec -= 1;
        if (!self.popup || self.popup !== node) return;
        if (self._inviteSec <= 0) { close(); return; }
        ttl.setString(self._inviteSec + 's');
        if (bar) { bar.setScaleX((400 / 640) * Math.max(0, self._inviteSec / total)); }
    };
    node.schedule(function () { self._inviteTick(); }, 1);
};

// ---------- LUẬT (chữ + số lấy từ RuleVars: cb_*) ----------
CoBoss.RULE_TEXT =
    "★ HIỂU NHANH\n" +
    "• Chìa sắt = VÉ vào trận có thưởng: mỗi trận tốn {cb_key_cost} chìa. Mỗi ngày tặng {cb_daily_reward} miễn phí (làm mới lúc {cb_day_reset_text}).\n" +
    "• Mỗi ngày tối đa {cb_reward_daily_cap} trận THẮNG nhận thưởng (cả lượt miễn phí lẫn chìa túi; THUA không mất chìa và không tính vào trần); đủ rồi vẫn Trợ giúp được, chìa còn nguyên cho ngày sau.\n• Quà gốc mỗi trận thắng: {cb_reward_tier_list}.\n" +
    "• Mức 7+: Vĩ thú miễn khống chế (choáng, băng, ngủ, hoá đá, câm, trói, đẩy lùi, kéo); phải dồn sát thương.\n" +
    "• Hết chìa vẫn đánh được kiểu TRỢ GIÚP ({cb_help_daily} lượt/ngày): {cb_help_reward}; cứ {cb_key_help_every} lượt trợ giúp được +1 Chìa sắt. Trợ giúp không có điểm BXH.\n" +
    "• Mỗi người mang {cb_per_member_slots} ninja (tối đa {cb_room_size} người/phòng). Số người tối thiểu: {cb_min_members_list}.\n" +
    "• LIÊN SERVER: {cb_lsv}. Phòng/ghép nhanh/mời Liên SV gồm người mọi server (nhãn S1/S2… trước tên). Quà, chìa, trần trận như nhau; điểm BXH cộng về server của bạn, BXH và quà BXH vẫn riêng từng server.\n" +
    "• ĐÁNH ĐƠN (vắng người): bấm nút CÔNG KHAI/RIÊNG tới ĐÁNH ĐƠN rồi bấm thẻ mức 1–{cb_solo_max_diff}. Một mình mang {cb_solo_slots} ninja, phòng khoá; quà = {cb_solo_reward_pct} quà thắng thường (vẫn có Chìa bạc + Hoa Hồng, KHÔNG Chìa vàng, điểm BXH giảm cùng tỉ lệ). Vẫn tốn Chìa sắt và tính vào trần trận/ngày.\n" +
    "• Độ khó càng cao, phòng càng đông thì quà càng nhiều ⇒ LỢI NHẤT là lập phòng đủ người đánh độ khó cao.\n\n" +
    "★ VÍ DỤ QUÀ 1 TRẬN THẮNG (người góp sát thương trung bình)\n" +
    "• {cb_ex_solo}\n" +
    "• {cb_ex_full}\n\n" +
    "★ QUÀ TÍNH THẾ NÀO\n" +
    "• Quà gốc tăng theo độ khó: vàng, KC, Hoa Hồng × độ khó; Chìa bạc ({cb_reward_silver_list}); Chìa vàng mỗi người khi thắng ({cb_reward_gold_key_list}), số cố định, không nhân thưởng phòng.\n" +
    "• THẮNG: mọi thành viên (chế độ thưởng, có gây sát thương) nhận CÙNG MỘT phần quà cố định theo mức độ khó — người góp ít vẫn nhận đủ, đồng đội mạnh có thể gánh. Phòng từ 2 người: góp dưới {cb_min_share_pct} tổng sát thương (hoặc 0 sát thương) thì TÍNH LÀ 1 LƯỢT TRỢ GIÚP: còn lượt trợ giúp trong ngày ({cb_help_daily} lượt) thì nhận quà trợ giúp ({cb_help_cells_text}) và mốc +1 Chìa sắt mỗi {cb_key_help_every} lượt như trận trợ giúp; đã hết lượt trợ giúp thì không có quà. Luôn được HOÀN LƯỢT (hoàn cả Chìa sắt nếu trận đó trả bằng chìa).\n" +
    "• Cộng thêm cho cả phòng: mỗi người thêm +{cb_team_bonus_pct}, phòng đủ người +{cb_full_room_bonus_pct}; thắng lần đầu mỗi mức +{cb_reward_first_pct} và +{cb_first_win_silver} Chìa bạc × độ khó (riêng người đó). MVP chỉ là huy chương, không thêm quà. Điểm BXH vẫn tính theo sát thương (hệ số {cb_reward_contrib}).\n" +
    "• THUA: KHÔNG mất lượt/Chìa sắt (hoàn lại; chìa túi hoàn qua thư). Không có quà thua; còn lượt Trợ giúp hôm nay thì trận thua tính là 1 lượt trợ giúp và nhận quà trợ giúp. Không điểm BXH.\n" +
    "• Quà gửi vào thư. Bấm BỎ QUA khi xem trận vẫn nhận đủ.\n" +
    "• XEM TRẬN: bật Tự sẵn sàng thì trận có thể bắt đầu khi bạn đang ở màn khác (luyện ninja, đổi bí kíp…) — game báo \"Trận Huyết Nguyệt đang chiếu\"; mở lại Huyết Nguyệt để vào xem tiếp. Trận đã chiếu xong thì hiện ngay bảng kết quả. Không xem vẫn được tính trận và nhận quà đủ.\n\n" +
    "★ BẢNG XẾP HẠNG TUẦN\n" +
    "• Điểm mỗi trận thắng ({cb_rank_point_list}) × hệ số sát thương; mỗi ngày chỉ tính {cb_rank_daily_count} trận điểm cao nhất. Chốt {cb_rank_close_text}.\n" +
    "• Hạng 1: {cb_rank1_text}\n" +
    "• Hạng 2: {cb_rank2_text}\n" +
    "• Hạng 3: {cb_rank3_text}\n" +
    "• Hạng {cb_rank_range4}: {cb_rank4_text}\n" +
    "• Hạng {cb_rank_range5}: {cb_rank5_text}\n\n" +
    "★ ĐẶC TÍNH VĨ THÚ\n" +
    "• Ngũ Vĩ Kokuo: chạy nhanh, hồi chiêu nhanh, né 40% đòn vật lý thường khi chưa bị khống chế; bị khống chế thì chịu thêm 20% sát thương. ⇒ Khống chế rồi dồn sát thương / dùng chakra.\n" +
    "• Lục Vĩ Saiken: kẻ đánh trúng nó dính Axit (tối đa 5 tầng; mỗi tầng mỗi lượt mất 2% máu tối đa, chậm 8%); giải trừ bất lợi xoá Axit. ⇒ Mang ninja giải trừ/hồi máu.\n" +
    "• Thất Vĩ Chōmei: né 45% đòn đơn mục tiêu (đòn diện rộng không né được); đòn của nó làm mục tiêu Mù 2 lượt (đánh trượt thêm 30%). ⇒ Dùng chiêu diện rộng.\n" +
    "• Bát Vĩ Gyūki: hồi 4% máu mỗi lượt (giảm 70% nếu dính giảm hồi máu); trên 50% máu thì đòn mạnh hơn 15% và có 25% làm mục tiêu khựng. Dưới 50% máu: cứ 3 lượt tụ Vĩ Thú Ngọc rồi nổ 10% máu tối đa cả đội — khống chế nó lúc đang tụ sẽ huỷ đòn nổ. ⇒ Giữ khống chế cho lúc nó tụ.\n" +
    "• Cửu Vĩ Kurama: hồi chiêu nhanh 20%, đòn xuyên khiên mạnh hơn 25% vào mục tiêu không có khiên; cứ 2 lượt nổ 12% máu tối đa cả đội (có khiên/miễn thương chỉ chịu một nửa). ⇒ Mang khiên/giảm sát thương.\n\n" +
    "★ CHI TIẾT KHÁC\n" +
    "• Mở từ cấp {cb_open_lv}. Phòng tối đa {cb_room_size} người; {cb_slots_text} (tổng tối đa {cb_slots} ninja cả phòng).\n" +
    "• Boss theo độ khó ({cb_diff_list}); máu gốc {cb_boss_hp}; hệ số công boss {cb_diff_atk_text}, hệ số thủ boss {cb_diff_def_text}. Thắng độ khó nào thì mở độ khó đó; vào phòng người khác được đánh độ khó cao hơn mức mình đã mở.\n" +
    "• Mỗi tuần đổi boss; nhóm ninja cường hoá của tuần +{cb_week_bonus_pct} sát thương.\n" +
    "• Trận do server chốt, cả phòng xem chung sau {cb_play_delay_sec} giây.\n" +
    "• Mời qua kênh Bang hoặc Thế giới (1 lần/{cb_invite_cd_sec} giây, hết hạn sau {cb_invite_ttl_sec} giây); bấm dòng mời trong chat để vào phòng. Phòng không hoạt động {cb_room_idle_sec} giây tự giải tán. Mỗi người chỉ ở 1 phòng, không trùng ninja.\n" +
    "• Kiếm thêm Chìa sắt: trợ giúp, sự kiện, giftcode.";
CoBoss.openRule = function () {
    var scene = cc.director.getRunningScene();
    var dim = new cc.LayerColor(cc.color(0, 0, 0, 190), cc.winSize.width, cc.winSize.height);
    dim._cobossRule = true;
    CoBoss.blockTouch(dim);
    scene.addChild(dim, 10030);
    var board = new cc.Node();
    board.setContentSize(900, 500);
    board.setAnchorPoint(0.5, 0.5);
    board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
    board.setScale(Math.min(cc.winSize.width / 940, cc.winSize.height / 560) * 0.98);
    dim.addChild(board);
    CoBoss.auditRoot = board;
    var bg = new cc.LayerColor(cc.color(26, 10, 16, 252), 900, 500);
    bg.setIgnoreAnchorPointForPosition(false);
    bg.setAnchorPoint(0.5, 0.5);
    bg.setPosition(450, 250);
    board.addChild(bg);
    var rim = cc.DrawNode.create();
    rim.drawRect(cc.p(8, 8), cc.p(892, 492), cc.color(0, 0, 0, 0), 2, cc.color(242, 196, 106));
    board.addChild(rim);
    var title = new cc.LabelTTF('THỂ LỆ HUYẾT NGUYỆT THẢO PHẠT', 'Arial', 26);
    title.setPosition(450, 458);
    title.setColor(cc.color(255, 150, 120));
    title.enableStroke(cc.color(40, 6, 10), 3);
    board.addChild(title);
    var text = CoBoss.RULE_TEXT;
    try { if (typeof RuleText !== 'undefined' && RuleText.fmt) text = RuleText.fmt(text); } catch (e) { /* dùng chuỗi gốc */ }
    // Luật dài (có ví dụ quà + BXH) ⇒ khung CUỘN dọc; SCISSOR như danh sách ninja (JSB lọt chữ khi STENCIL).
    var bw = 860, bh = 330;
    var body = new cc.LabelTTF(text, 'Arial', 14, cc.size(bw - 10, 0), cc.TEXT_ALIGNMENT_LEFT);
    body.setColor(cc.color(238, 224, 206));
    var ch = Math.max(bh, Math.ceil(body.getContentSize().height) + 6);
    var scroll = ccui.ScrollView.create();
    scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
    scroll.setClippingEnabled(true);
    if (ccui.Layout.CLIPPING_SCISSOR !== undefined) scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
    scroll.setTouchEnabled(true);
    scroll.setBounceEnabled(true);
    scroll.setSize(cc.size(bw, bh));
    scroll.setInnerContainerSize(cc.size(bw, ch));
    scroll.setPosition(450 - bw / 2, 424 - bh);
    body.setAnchorPoint(0, 1);
    body.setPosition(5, ch - 2);
    scroll.addChild(body);
    board.addChild(scroll, 2);
    CoBoss.ruleScroll = scroll;
    // Badge chìa sắt (icon + chữ) cạnh nút ĐÓNG — đồng bộ với Hub/Phòng.
    var kbIcon = cc.Sprite.create(CoBossHub.prototype.IMG + 'key_sat.png');
    if (kbIcon) { kbIcon.setScale(26 / 96); kbIcon.setPosition(300, 66); board.addChild(kbIcon, 3); }
    var kbText = new cc.LabelTTF('Chìa sắt = vé vào trận nhận thưởng · hết chìa vẫn Trợ giúp miễn phí', 'Arial', 13);
    kbText.setAnchorPoint(0, 0.5);
    kbText.setPosition(318, 66);
    kbText.setColor(cc.color(255, 226, 160));
    board.addChild(kbText, 3);
    var close = new cc.MenuItemFont('ĐÓNG', function () { dim.removeFromParent(true); }, this);
    close.setFontSize(20);
    var menu = new cc.Menu(close);
    menu.setPosition(450, 34);
    board.addChild(menu);
};

// ---------- PHÁT TRẬN (ReplayScene có sẵn, chung nhịp playAt của server) ----------
// J371d — replay dựng đội từ chuỗi `bm` KHÔNG kèm bí kíp (cuộn Thông Linh Thuật 140103/140201/140203 gọi Thông Linh
// Thú 18003–18005) ⇒ NumUnit.prepareLoadingRes không biết mà nạp model thú ⇒ thú gọi ra giữa trận không có hình
// (BaseCharacter.init ném lỗi setPosition null). Nạp model CHỈ của đơn vị triệu hồi CÓ trong replay (id xuất hiện
// trong fightData) — không nạp cả 27 model mỗi lần (nặng trên máy thật). Danh sách ứng viên tính 1 lần.
CoBoss.summonRes = function (text) {
    if (!CoBoss._summonCand) {
        var cand = {};
        try {
            for (var id in Config.skill) {
                var cfg = Config.skill[id];
                if (!cfg || !cfg.getValByKey) continue;
                for (var n = 1; n <= 3; n++) {
                    if (cfg.getValByKey('var_' + n + '_effect') != SKILLEFFECT_CALL) continue;
                    var hid = Number(cfg.getValByKey('var_' + n + '_base'));
                    var h = Config.hero[hid];
                    if (h && h.icon) cand[hid] = h.icon;
                }
            }
        } catch (e) { /* thiếu Config ⇒ không nạp thêm */ }
        CoBoss._summonCand = cand;
    }
    var out = [], seen = {}, beast = false, t = String(text || '');
    for (var k in CoBoss._summonCand) {
        var ic = CoBoss._summonCand[k];
        if (seen[ic] || !new RegExp('(^|[^0-9])' + k + '([^0-9]|$)').test(t)) continue;
        seen[ic] = 1;
        out.push('res/character/skeleton_' + ic + '.json', 'res/character/texture_' + ic + '.json', 'res/character/texture_' + ic + '.png');
        if (Number(ic) >= 18001 && Number(ic) <= 18003) beast = true;
    }
    // Thông Linh Thú dùng CHUNG hiệu ứng chiêu skeleton_effect_18001–18003 (vd chiêu 25017 của cả Gamabunta lẫn
    // Ichikishima) ⇒ có thú nào thì nạp đủ 3 bộ (tệp có sẵn trong gói).
    if (beast) for (var e = 18001; e <= 18003; e++) out.push('res/character/texture_effect_' + e + '.json', 'res/character/texture_effect_' + e + '.png', 'res/character/skeleton_effect_' + e + '.json');
    return out;
};

CoBoss.playBattle = function (data) {
    this.lastBattle = data;                          // cho click kiểm biết đã nhận push CoBossBattle
    window.__cbBattle = { at: Date.now(), id: data && data.battleId };
    try {
        var replay = JSON.parse(data.fightData);
        if (!replay.bm || !(replay.maxframetime > 0)) throw Error('replay rỗng');
        var bm = BattleModle.getModleFromString(replay.bm.split(','));
        bm.atk_name = 'Đội Huyết Nguyệt';
        bm.def_name = 'Huyết Nguyệt · Mức ' + (data.diff || 1);
        bm.atk_lv = bm.def_lv = 1;
        var rpd = new ReplayData(bm);
        rpd.data = replay;
        bm.replaydata = rpd;
        bm.result = replay.result;
        var paRaw = Number(data.playAt) || 0;
        bm._coboss = { playAt: paRaw && paRaw < 1e11 ? paRaw * 1000 : paRaw, battleId: Number(data.battleId) || 0 };
        bm.resetForReplay();
        CoBoss.installReplay();
        var bg = Cache.pkBg || 'res/background/bg_1001.jpg';
        Loading.loadRes(NumUnit.prepareLoadingRes([bm]).concat(CoBoss.summonRes(data.fightData)).concat(res_fight).concat([bg]), function () {
            CoBoss._playedId = bm._coboss.battleId;   // J459: đã tới màn trận ⇒ watchPlay không mở kết quả đè
            var scene = new ReplayScene();
            scene.setReplayData(bg, bm, false);
            cc.director.runScene(scene);
        });
        CoBoss.watchPlay(bm._coboss.battleId);
    } catch (e) {
        CoBoss.diagPlay('err', data && data.battleId, String(e && e.message || e));
        NumUnit.prompts('Không mở được trận Huyết Nguyệt — vào lại phòng để xem kết quả.');
    }
};
// J459: 10 s sau push mà vẫn không ở màn trận/màn tải ⇒ báo diag + mở thẳng bảng kết quả (người chơi luôn biết thắng/thua).
CoBoss.diagPlay = function (stage, battleId, msg) {
    try {
        var s = cc.director.getRunningScene();
        Netty.shared().sendPackage('ClientDiag', { k: 'cbplay', st: stage, id: Number(battleId) || 0, m: String(msg || '').slice(0, 200), run: (s && s.constructor && s.constructor.name) || '', ls: !!Loading.loadscene, ver: (cc.sys && cc.sys.os) + ' ' + (cc.sys && cc.sys.browserType) });
    } catch (e) { /* diag không được làm hỏng luồng */ }
};
CoBoss.watchPlay = function (battleId) {
    var t0 = Date.now();
    var timer = function () {
        var s = cc.director.getRunningScene();
        if (Number(CoBoss._playedId) === Number(battleId) || s instanceof ReplayScene || (CoBoss.lastBattle && Number(CoBoss.lastBattle.battleId) !== Number(battleId))) return;
        if (s && s === Loading.loadscene && Date.now() - t0 < 30000) { setTimeout(timer, 2000); return; }   // còn đang tải
        CoBoss.diagPlay('stuck', battleId, 'loadscene=' + !!Loading.loadscene);
        CoBoss.finishBattle(battleId);
    };
    setTimeout(timer, 10000);
};
CoBoss.installReplay = function () {
    if (ReplayLayer.prototype._cobossInstalled) return;
    ReplayLayer.prototype._cobossInstalled = true;
    var ready = ReplayLayer.prototype.onDataReady, render = ReplayLayer.prototype.render, end = ReplayLayer.prototype.onBattleEnd;
    ReplayLayer.prototype.onDataReady = function () {
        this.timepoint = 0;
        this._cbT0 = undefined;
        this._cbClock = undefined;
        this.endViewadded = false;
        ready.apply(this, arguments);
        if (this.bm && this.bm._coboss) {
            this._cobossLabel = new cc.LabelTTF('Đang chờ đồng đội…', 'Arial', 24);
            this._cobossLabel.setPosition(cc.winSize.width / 2, cc.winSize.height - 100);
            this.addChild(this._cobossLabel, 999);
            var self = this;
            var skip = new cc.MenuItemFont('BỎ QUA', function () {
                CoBoss.finishBattle(self.bm._coboss.battleId);
            }, this);
            skip.setFontSize(20);
            var menu = new cc.Menu(skip);
            menu.setPosition(cc.winSize.width - 90, cc.winSize.height - 46);
            this.addChild(menu, 1000);
        }
    };
    ReplayLayer.prototype.render = function (dt) {
        var cb = this.bm && this.bm._coboss;
        if (!cb) return render.apply(this, arguments);
        this.renderView(dt);
        this._characterLayer.updateZOrder(dt);
        var max = this.bm.replaydata.data.maxframetime, steps = 0;
        var wait = cb.playAt - Date.now() - CoBoss.offset;
        if (wait > 0) { this._cbClock = 0; } else { if (this._cbClock === undefined || this._cbClock === null) this._cbClock = Math.min(-wait, 2000); else this._cbClock += Math.max(0, dt || 0) * 1000; }
        var target = Math.min(max, Math.floor(this._cbClock / 16) * 16);
        if (this._cobossLabel) {
            this._cobossLabel.setVisible(wait > 0);
            if (wait > 0) this._cobossLabel.setString('Bắt đầu sau ' + Math.ceil(wait / 1000) + ' giây');
        }
        while (this.timepoint + 16 <= target && steps++ < 240) {
            this.timepoint += 16;
            if (this._cbT0 === undefined) this._cbT0 = this._time;
            this._time = Math.max(0, this._cbT0 - this.timepoint);
            this.refreshPosHpMp();
            this.dispatchAction();
        }
        this.onCountdown();
        if (this._cbClock >= max && this.timepoint + 16 > max && !this.endViewadded) {
            this.endViewadded = true;
            this.onBattleEnd();
        }
    };
    ReplayLayer.prototype.onBattleEnd = function () {
        if (!this.bm || !this.bm._coboss) return end.apply(this, arguments);
        this.unschedule(this.render);
        this.battleEnded = true;
        try { BattleManager.shared().setSpeed(1); } catch (eS) { /* bản cũ không có */ }
        CoBoss.finishBattle(this.bm._coboss.battleId);
    };
};
CoBoss.finishBattle = function (battleId) {
    window.__cbFinish = { at: Date.now(), id: battleId };
    if (!battleId) return;
    var id = Number(battleId);
    var done = false;
    var listener = function (cmd, packet) {
        if (done) return;
        done = true;
        EventDispatcher.shared().removeListenerByDelgate(CoBoss, 'CoBossResult');
        if (pkgReader.getPkgError(packet)) { NumUnit.prompts('Chưa lấy được kết quả trận — thử lại.'); return; }
        CoBoss.openResult((packet && packet.data) || {});
    };
    EventDispatcher.shared().addListener('CoBossResult', listener, CoBoss);
    Netty.shared().sendPackage('CoBossResult', [id]);
    cc.director.getScheduler().schedule(function () {
        if (done) return;
        done = true;
        EventDispatcher.shared().removeListenerByDelgate(CoBoss, 'CoBossResult');
    }, CoBoss, 12, 0, 0, false);
};
