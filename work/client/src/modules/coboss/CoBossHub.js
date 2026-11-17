// J279b2 — CLIENT "HUYẾT NGUYỆT THẢO PHẠT" (boss đội, CoBoss).
// Dựng lại 17/11 sau khi bản WIP cũ (clone j279b) bị dọn mất. Bám đúng giao thức server J279a
// (work/server/coboss.js + handlers/zzz_coboss.js): 16 lệnh CoBoss*, push CoBossRoom / CoBossInvited / CoBossBattle.
//
// Phong cách: dùng ART SẴN CÓ trong game (khung/atlas/nút/đầu ninja) + nền tối; khi người dùng gửi bộ ảnh
// "Huyết Nguyệt" (work/tools/dsh/prompts/J279c_asset_brief_chatgpt.md) thì chỉ thay hàm draw*Frame.
// ES5 thuần (es5_check) — không arrow/let/const/template.
var CoBoss = {
    view: null,
    offset: 0,              // serverNow(ms) - clientNow(ms) — đếm ngược playAt theo giờ server
    open: function () {
        if (this.view) this.view.close();
        this.view = new CoBossHub();
        cc.director.getRunningScene().addChild(this.view, 10000);
        return this.view;
    },
    close: function () { if (this.view) this.view.close(); },
    // Icon làng (thay icon "RAID BOSS" cũ — thiết kế: MỘT lối vào duy nhất).
    installEntry: function (layer) {
        var host = layer && layer.zhuangPanMenu;
        if (!host || host._cobossEntry) return;
        var children = host.getChildren();
        for (var i = 0; i < children.length; i++) children[i].setPositionX(children[i].getPositionX() + 105);
        var item = new cc.MenuItemSprite(this.iconSprite(false), this.iconSprite(true), function () { CoBoss.open(); }, layer);
        item.setPosition(0, 0);
        var size = item.getContentSize();
        item.setScale(72 / Math.max(size.width, size.height));
        host.addChild(item);
        host._cobossEntry = item;
    },
    iconSprite: function (pressed) {
        var boss = Config.hero[17001] || Config.hero[16101];
        var sprite = cc.Sprite.create();
        sprite.setContentSize(cc.size(100, 100));
        var rim = cc.DrawNode.create();
        rim.drawDot(cc.p(50, 56), 46, cc.color(232, 85, 60));
        rim.drawDot(cc.p(50, 56), 42, cc.color(42, 10, 18));
        sprite.addChild(rim);
        if (boss) {
            var portrait = cc.Sprite.create("#head_" + boss.icon + ".jpg");
            portrait.setColor(cc.color(196, 120, 150));
            portrait.setScale(64 / Math.max(portrait.width, portrait.height));
            portrait.setPosition(50, 56);
            sprite.addChild(portrait);
        }
        // Trăng máu nhỏ phía sau tạo nhận diện "Huyết Nguyệt".
        var moon = cc.DrawNode.create();
        moon.drawDot(cc.p(72, 82), 12, cc.color(232, 85, 60, 210));
        sprite.addChild(moon);
        var label = new cc.LabelTTF('HUYẾT NGUYỆT', 'Arial', 17);
        label.setPosition(50, -8);
        label.setColor(cc.color(255, 205, 140));
        label.enableStroke(cc.color(52, 8, 14), 2);
        sprite.addChild(label);
        if (pressed) sprite.setColor(cc.color(185, 185, 185));
        return sprite;
    }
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
    },

    // ---------- khung ----------
    drawShell: function () {
        var dim = new cc.LayerColor(cc.color(8, 4, 8, 210), cc.winSize.width, cc.winSize.height);
        this.addChild(dim, 0);
        var board = this._board = new cc.Node();
        board.setContentSize(this.BOARD_W, this.BOARD_H);
        board.setAnchorPoint(0.5, 0.5);
        board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
        board.setScale(Math.min(cc.winSize.width / this.BOARD_W, cc.winSize.height / this.BOARD_H) * 0.98);
        this.addChild(board, 1);

        // Nền tối + viền vàng (thay ảnh bg_huyet_nguyet.png khi người dùng gửi asset).
        var bg = new cc.LayerColor(cc.color(24, 10, 16, 250), 1004, 560);
        bg.setIgnoreAnchorPointForPosition(false);
        bg.setAnchorPoint(0.5, 0.5);
        bg.setPosition(this.BOARD_W / 2, this.BOARD_H / 2);
        board.addChild(bg, 0);
        var rim = cc.DrawNode.create();
        rim.drawRect(cc.p(18, 16), cc.p(988, 544), cc.color(0, 0, 0, 0), 2, cc.color(120, 82, 34));
        rim.drawRect(cc.p(22, 20), cc.p(984, 540), cc.color(0, 0, 0, 0), 1, cc.color(242, 196, 106));
        board.addChild(rim, 1);

        // Tiêu đề (khi có tieu_de_banner.png thì đổi sang Sprite của ảnh đó).
        // Dải nền tối sau tiêu đề (khi có tieu_de_banner.png thì thay bằng ảnh đó).
        var banner = new cc.LayerColor(cc.color(18, 7, 11, 255), 760, 46);
        banner.setIgnoreAnchorPointForPosition(false);
        banner.setAnchorPoint(0.5, 0.5);
        banner.setPosition(this.BOARD_W / 2, this.BOARD_H - 26);
        board.addChild(banner, 4);
        var title = new cc.LabelTTF('HUYẾT NGUYỆT THẢO PHẠT', 'Arial', 34);
        title.setPosition(this.BOARD_W / 2, this.BOARD_H - 26);
        title.setColor(cc.color(255, 96, 88));
        title.enableStroke(cc.color(40, 6, 10), 4);
        board.addChild(title, 6);
        var sub = new cc.LabelTTF('Boss đội · hợp kích 1–3 người', 'Arial', 15);
        sub.setPosition(this.BOARD_W / 2, this.BOARD_H - 52);
        sub.setColor(cc.color(226, 186, 150));
        board.addChild(sub, 5);

        this._helpBtn = this.button('?', this.BOARD_W - 96, this.BOARD_H - 34, 44, 44, function () { CoBoss.openRule(); });
        this._closeBtn = this.button('', this.BOARD_W - 40, this.BOARD_H - 34, 44, 44, function () { this.close(); });
        var x = new cc.LabelTTF('X', 'Arial', 24);
        x.setPosition(0, 0);
        x.setColor(cc.color(46, 18, 8));
        this._closeBtn.addChild(x);

        // Tabs.
        this._tabBtns = {};
        for (var i = 0; i < this.TABS.length; i++) {
            var t = this.TABS[i];
            this._tabBtns[t[0]] = this.tabButton(t[0], t[1], 220 + i * 190, this.BOARD_H - 96);
        }
        this._msgLabel = new cc.LabelTTF(' ', 'Arial', 16);
        this._msgLabel.setPosition(this.BOARD_W / 2, 22);
        this._msgLabel.setColor(cc.color(255, 175, 96));
        board.addChild(this._msgLabel, 6);
        this._content = new cc.Node();
        board.addChild(this._content, 3);
    },

    // Nút chữ dùng ảnh nút sẵn có của game; nhãn vàng viền nâu như các màn khác.
    button: function (text, x, y, w, h, cb) {
        var up = resPlist.button_long_up, down = resPlist.button_long_down;
        // Trả về NODE bọc menu + nhãn (cc.Menu chỉ nhận MenuItem — không add nhãn vào menu được).
        var node = new cc.Node();
        node.setPosition(x, y);
        (this._content || this._board).addChild(node);
        var btn = new cc.MenuItemSprite(cc.Sprite.create(up), cc.Sprite.create(down), cb, this);
        var menu = new cc.Menu(btn);
        node.addChild(menu);
        var size = btn.getContentSize();
        if (size.width && size.height) btn.setScale(w / size.width, h / size.height);
        if (text) {
            var label = new cc.LabelTTF(text, 'Arial', Math.max(13, Math.min(20, Math.floor(h * 0.42))));
            label.setPosition(0, 0);
            label.setColor(cc.color(255, 236, 190));
            label.enableStroke(cc.color(58, 30, 10), 2);
            node.addChild(label);
        }
        return node;
    },

    tabButton: function (key, label, x, y) {
        var self = this;
        var bg = new cc.LayerColor(cc.color(48, 18, 26, 240), 176, 34);
        bg.setIgnoreAnchorPointForPosition(false);
        bg.setAnchorPoint(0.5, 0.5);
        bg.setPosition(x, y);
        this._board.addChild(bg);
        var txt = new cc.LabelTTF(label, 'Arial', 18);
        txt.setPosition(88, 17);
        txt.setColor(cc.color(226, 196, 170));
        bg.addChild(txt);
        var hit = new cc.MenuItemSprite(cc.Sprite.create(res.Touming_png), cc.Sprite.create(res.Touming_png), function () {
            self._tab = key; self._pick = null; self.render();
            if (key === 'rank' && !self._rank) self.request('CoBossRank', [0]);
            if (key === 'room' && !self._rooms) self.request('CoBossList', [0], function (d) { self._rooms = d.rooms || []; self.render(); });
        }, this);
        var menu = new cc.Menu(hit);
        menu.setPosition(88, 17);
        bg.addChild(menu);
        return { bg: bg, txt: txt };
    },

    // ---------- gửi lệnh ----------
    request: function (cmd, args, cb) {
        if (this._pending) { this._msg = 'Chờ lệnh trước xong…'; this.showMsg(); return; }
        this._pending = true;
        this._msg = 'Đang xử lý…';
        this.showMsg();
        var self = this;
        var timeout = function () {
            if (!self._pending) return;
            self._pending = false;
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            self._msg = 'Mất kết nối — thử lại.';
            self.render();
        };
        EventDispatcher.shared().addListener(cmd, function (command, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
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

    showMsg: function () { if (this._msgLabel) this._msgLabel.setString(String(this._msg || '')); },

    // ---------- render ----------
    render: function () {
        if (!this._content) return;
        this._content.removeAllChildren(true);
        for (var k in this._tabBtns) {
            if (!this._tabBtns.hasOwnProperty(k)) continue;
            var on = (k === this._tab);
            this._tabBtns[k].bg.setColor(on ? cc.color(120, 26, 34, 250) : cc.color(48, 18, 26, 240));
            this._tabBtns[k].txt.setColor(on ? cc.color(255, 220, 150) : cc.color(210, 176, 152));
        }
        if (this._pending && !this._msg) this._msg = 'Đang xử lý…';
        this.showMsg();
        var room = this._info && this._info.room;
        if (room) this.renderRoom(room);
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

    head: function (heroId, quality, x, y, box) {
        var icon = null;
        try { icon = Hero.getIconByHeroIdNQuality(heroId, quality || 1); } catch (ignore) { icon = null; }
        if (!icon) { var h = Config.hero[heroId]; icon = h ? '#head_' + h.icon + '.jpg' : null; }
        if (!icon) return null;
        var sp = cc.Sprite.create(icon);
        var size = Math.max(1, Math.max(sp.width, sp.height));
        sp.setScale((box || 46) / size);
        sp.setPosition(x, y);
        this._content.addChild(sp);
        return sp;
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
        cc.loader.load(['res/character/skeleton_' + key + '.json', 'res/character/texture_' + key + '.json',
            'res/character/texture_' + key + '.png'], function () {
            try {
                var arm = DragonBonesNode.create('skeleton_' + key, 'texture_' + key, 'character_' + key);
                if (!arm || !self._content) return;
                arm.setScale(scale || 0.5);
                var bb = null;
                try { bb = arm.getBoundingBox ? arm.getBoundingBox() : null; } catch (e) { bb = null; }
                if (bb && bb.width > 1) arm.setPosition(x - (bb.x + bb.width / 2), y - (bb.y + bb.height / 2));
                else arm.setPosition(x, y);
                self._content.addChild(arm, -1);
                arm.gotoAndPlay('wait');
            } catch (e) { /* thiếu armature ⇒ giữ vòng tròn */ }
        });
    },

    // ---------- tab BOSS ----------
    renderBoss: function () {
        var d = this._info;
        if (!d) { this.label('Đang tải…', 512, 300, 20); return; }
        var wk = d.week || {};
        // Ảnh boss lớn: đầu boss phóng to + vòng trăng máu (thay boss_1..5.png khi có asset).
        var ring = cc.DrawNode.create();
        ring.drawDot(cc.p(258, 300), 96, cc.color(232, 85, 60, 150));
        ring.drawDot(cc.p(258, 300), 88, cc.color(30, 10, 20));
        this._content.addChild(ring);
        // Boss là nhân vật armature (character/texture_<id>) — hiện đứng "wait" như sảnh boss.
        if (wk.boss) this.showArmature(wk.boss.id, 258, 268, 0.42);
        this.label(this.bossName(), 258, 168, 24, cc.color(255, 150, 120));
        this.label('Boss tuần này', 258, 142, 15, cc.color(214, 180, 150));
        // Dải ninja cường hoá tuần.
        this.label('Ninja cường hoá +' + (wk.bonus_pct || 0) + '% sát thương', 258, 112, 15, cc.color(255, 214, 140));
        var heroes = wk.heroes || [];
        for (var i = 0; i < heroes.length; i++) this.head(heroes[i], 1, 158 + i * 38, 80, 34);
        // 4 thẻ độ khó.
        var diffs = d.diffs || [];
        for (var k = 0; k < diffs.length; k++) {
            (function (self, df, idx) {
                var x = 462 + idx * 128;
                var card = new cc.LayerColor(df.unlocked ? cc.color(58, 26, 34, 245) : cc.color(32, 24, 28, 245), 112, 150);
                card.setIgnoreAnchorPointForPosition(false);
                card.setAnchorPoint(0.5, 0.5);
                card.setPosition(x, 292);
                self._content.addChild(card);
                var rim = cc.DrawNode.create();
                rim.drawRect(cc.p(x - 56, 217), cc.p(x + 56, 367), cc.color(0, 0, 0, 0), 2,
                    df.unlocked ? [cc.color(242, 196, 106), cc.color(242, 196, 106), cc.color(160, 40, 40), cc.color(160, 40, 40)][idx % 4] : cc.color(96, 88, 92));
                self._content.addChild(rim);
                self.label('Mức ' + df.id, x, 340, 19, df.unlocked ? cc.color(255, 220, 150) : cc.color(140, 132, 136));
                self.label('HP ×' + df.hp_mul, x, 314, 14, cc.color(226, 190, 158));
                self.label('ATK ×' + df.atk_mul, x, 294, 14, cc.color(226, 190, 158));
                var rw = df.reward || {};
                self.label('Vàng ' + (rw.gold || 0), x, 262, 13, cc.color(240, 214, 150));
                self.label('KC ' + (rw.stone || 0) + (rw.key ? ' · Chìa ' + rw.key : ''), x, 244, 13, cc.color(240, 214, 150));
                if (!df.unlocked) {
                    self.label('Thắng mức ' + (df.id - 1), x, 230, 12, cc.color(186, 176, 180));
                } else {
                    var btn = self.button('TẠO', x, 226, 76, 28, function () { self.request('CoBossCreate', [df.id, self._open ? 1 : 0]); });
                    btn.setTag(df.id);
                }
            })(this, diffs[k], k);
        }
        var turns = d.turns || {};
        this.label('Thưởng ' + (turns.left || 0) + '/' + (turns.reward_max || 3) + ' · Trợ giúp ' + (turns.help || 0) + '/' + (turns.help_max || 10), 520, 180, 15, cc.color(226, 196, 170));
        this.label('Phòng ' + (this._open ? 'CÔNG KHAI (bấm để đổi)' : 'RIÊNG (bấm để đổi)'), 520, 156, 15, cc.color(255, 214, 140));
        var self = this;
        var toggle = new cc.MenuItemSprite(cc.Sprite.create(res.Touming_png), cc.Sprite.create(res.Touming_png), function () { self._open = !self._open; self.render(); }, this);
        toggle.setPosition(520, 156); toggle.setScale(3.4, 1.2);
        this._content.addChild(new cc.Menu(toggle));
        this.button('GHÉP NHANH', 748, 168, 190, 42, function () { self.request('CoBossQuick', [1]); });
        this.label('Mỗi người 1 phòng · tối đa ' + ((d.rules && d.rules.room_size) || 3) + ' người · ' + ((d.rules && d.rules.slots) || 5) + ' ô ninja', 512, 72, 15, cc.color(210, 176, 152));
        if (d.lastBattle) {
            this.label('Trận gần nhất: ' + (d.lastBattle.win ? 'THẮNG' : 'CHƯA HẠ') + ' · phá ' + (d.lastBattle.bossHpPct || 0) + '% máu boss', 512, 48, 15, cc.color(255, 160, 120));
        }
    },

    // ---------- tab PHÒNG ----------
    renderRooms: function () {
        var self = this;
        this.label('Nhập mã phòng của bạn bè', 512, 392, 18, cc.color(255, 220, 160));
        if (!this._codeInput) {
            this._codeInput = new cc.EditBox(cc.size(220, 44), new cc.Scale9Sprite(UiRes.button_blue_up));
            this._codeInput.setFontSize(22);
            this._codeInput.setMaxLength(6);
            this._codeInput.setPlaceHolder('Mã phòng 6 số');
            this._content.addChild(this._codeInput);
        }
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
                self.label('#' + r.code + ' · ' + (r.host_name || 'Chủ phòng') + ' · ' + r.members + '/' + r.quota + ' người · Mức ' + r.diff, 260, y, 15, cc.color(240, 220, 190));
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

    renderRank: function () {
        var r = this._rank;
        if (!r) { this.label('Đang tải bảng xếp hạng…', 512, 300, 18); return; }
        var rows = r.rows || [];
        this.label('Huyết Nguyệt — tuần này', 512, 392, 20, cc.color(255, 220, 160));
        for (var i = 0; i < Math.min(8, rows.length); i++) {
            var row = rows[i], y = 360 - i * 36;
            this.label('#' + row.rank + '  ' + (row.name || '') + '  ·  ' + (row.point || 0) + ' điểm  ·  Mức ' + (row.diff || 1),
                512, y, 16, i < 3 ? cc.color(255, 214, 140) : cc.color(236, 220, 200));
        }
        if (r.self) this.label('Hạng của bạn: #' + r.self.rank + ' · ' + (r.self.point || 0) + ' điểm', 512, 96, 16, cc.color(255, 170, 130));
        var rw = r.rewards || [];
        if (rw.length) this.label('Thưởng hạng: ' + rw.length + ' mốc — xem màn Luật', 512, 70, 14, cc.color(220, 190, 160));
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
                if (navigator && navigator.clipboard) navigator.clipboard.writeText(String(room.code));
                self._msg = 'Đã sao chép mã phòng ' + room.code;
            } catch (e) { self._msg = 'Mã phòng: ' + room.code; }
            self.showMsg();
        });
        this.label('Độ khó mức ' + room.diff + ' · ' + (room.open ? 'Công khai' : 'Riêng') + ' · ' + room.members.length + '/' + ((this._info && this._info.rules && this._info.rules.room_size) || 3) + ' người',
            512, 368, 16, cc.color(226, 190, 158));
        // 3 ghế.
        for (var i = 0; i < 3; i++) {
            (function (self, room, i) {
                var x = 248 + i * 264, m = room.members[i];
                var seat = new cc.LayerColor(m ? cc.color(56, 24, 34, 245) : cc.color(30, 16, 22, 230), 220, 196);
                seat.setIgnoreAnchorPointForPosition(false);
                seat.setAnchorPoint(0.5, 0.5);
                seat.setPosition(x, 262);
                self._content.addChild(seat);
                var rim = cc.DrawNode.create();
                rim.drawRect(cc.p(x - 110, 164), cc.p(x + 110, 360), cc.color(0, 0, 0, 0), 2,
                    m && m.ready ? cc.color(79, 224, 176) : cc.color(150, 106, 52));
                self._content.addChild(rim);
                if (!m) { self.label('Trống', x, 262, 18, cc.color(150, 140, 146)); return; }
                self.label((Number(m.pid) === Number(room.host) ? '♛ ' : '') + (m.name || ('#' + m.pid)), x, 330, 17,
                    Number(m.pid) === Number(room.host) ? cc.color(255, 214, 140) : cc.color(240, 224, 200));
                var heroes = m.heroes || [];
                for (var h = 0; h < Math.min(3, heroes.length); h++) self.head(heroes[h].id, 1, x - 56 + h * 56, 284, 56);
                self.label(heroes.length ? (m.ready ? 'SẴN SÀNG' : 'Chưa sẵn sàng') : 'Chưa chọn ninja', x, 232, 15,
                    m.ready ? cc.color(79, 224, 176) : cc.color(220, 180, 150));
                self.label(heroes.length + '/' + (room.slots && room.slots[i] || 0) + ' ninja', x, 206, 13, cc.color(200, 176, 150));
                if (Number(room.host) === Number(gamePlayer.id) && Number(m.pid) !== Number(gamePlayer.id)) {
                    self.button('MỜI RA', x + 66, 182, 96, 26, function () { self.request('CoBossKick', [m.pid]); });
                }
            })(this, room, i);
        }
        // Ninja của tôi + chọn.
        var heroes = (me && me.m.heroes) || [];
        this.label('Ninja của bạn (' + heroes.length + '/' + quota + ')', 512, 140, 16, cc.color(255, 220, 160));
        for (var k = 0; k < heroes.length; k++) this.head(heroes[k].id, 1, 372 + k * 46, 112, 42);
        this.button('CHỌN NINJA', 512, 68, 180, 42, function () { self.openPicker(); });
        this.button(me && me.m.ready ? 'BỎ SẴN SÀNG' : 'SẴN SÀNG', 700, 68, 180, 42, function () {
            if (!me) return;
            self.request('CoBossReady', [me.m.ready ? 0 : 1, room.version]);
        });
        this.button('RỜI PHÒNG', 150, 68, 150, 42, function () { self.request('CoBossLeave', []); });
        if (Number(room.host) === Number(gamePlayer.id)) {
            this.button('BẮT ĐẦU', 864, 112, 160, 46, function () { self.request('CoBossStart', []); });
            this.button('ĐỔI MỨC', 864, 52, 160, 34, function () {
                self.request('CoBossSetDiff', [room.diff % 4 + 1]);
            });
        } else {
            this.label('Chờ chủ phòng bắt đầu', 864, 84, 15, cc.color(220, 190, 160));
        }
        this.button('MỜI GUILD', 300, 120, 150, 34, function () { self.request('CoBossInvite', ['guild']); });
        if (room.autoAt) {
            var wait = Math.max(0, Number(room.autoAt) - Math.floor(Date.now() / 1000));
            this.label('Tự bắt đầu sau ' + wait + 's', 512, 186, 15, cc.color(255, 170, 120));
        }
    },

    openPicker: function () {
        var self = this;
        var room = this._info && this._info.room;
        if (!room) return;
        var me = this.meOf(room);
        var quota = (room.slots && room.slots[me ? me.idx : 0]) || 1;
        this._pick = ((me && me.m.heroes) || []).map(function (h) { return Number(h.id); });
        if (this._picker) this._picker.removeFromParent(true);
        var overlay = this._picker = new cc.LayerColor(cc.color(0, 0, 0, 180), this.BOARD_W, this.BOARD_H);
        overlay.setIgnoreAnchorPointForPosition(false);
        overlay.setAnchorPoint(0, 0);
        overlay.setPosition(0, 0);
        this._board.addChild(overlay, 20);
        var panel = new cc.LayerColor(cc.color(30, 14, 20, 250), 760, 420);
        panel.setIgnoreAnchorPointForPosition(false);
        panel.setAnchorPoint(0.5, 0.5);
        panel.setPosition(this.BOARD_W / 2, this.BOARD_H / 2);
        overlay.addChild(panel);
        var title = new cc.LabelTTF('Chọn tối đa ' + quota + ' ninja', 'Arial', 20);
        title.setPosition(380, 390);
        title.setColor(cc.color(255, 220, 160));
        panel.addChild(title);
        var heroes = (gamePlayer.getHeros || []);
        for (var i = 0; i < Math.min(30, heroes.length); i++) {
            (function (self, hero, i) {
                var x = 60 + (i % 6) * 120, y = 320 - Math.floor(i / 6) * 84;
                var icon = cc.Sprite.create(Hero.getIconByHeroIdNQuality(hero.id, hero.quality || 1) || '#head_10010.jpg');
                icon.setScale(64 / Math.max(icon.width, icon.height));
                icon.setPosition(x, y);
                panel.addChild(icon);
                var name = new cc.LabelTTF(String(hero.name || hero.id), 'Arial', 12);
                name.setPosition(x, y - 40);
                name.setColor(cc.color(230, 214, 190));
                panel.addChild(name);
                var mark = new cc.LabelTTF(self._pick.indexOf(Number(hero.id)) >= 0 ? '✔' : '', 'Arial', 22);
                mark.setPosition(x + 26, y + 26);
                mark.setColor(cc.color(90, 230, 160));
                panel.addChild(mark);
                var hit = new cc.MenuItemSprite(cc.Sprite.create(res.Touming_png), cc.Sprite.create(res.Touming_png), function () {
                    var id = Number(hero.id), at = self._pick.indexOf(id);
                    if (at >= 0) self._pick.splice(at, 1);
                    else if (self._pick.length >= quota) { self._msg = 'Ô của bạn chỉ có ' + quota + ' ninja.'; self.showMsg(); return; }
                    else self._pick.push(id);
                    panel.removeFromParent(true);
                    self._picker = null;
                    self.openPicker();
                }, self);
                var menu = new cc.Menu(hit);
                menu.setPosition(x, y);
                menu.setScale(1.4, 1.4);
                panel.addChild(menu);
            })(this, heroes[i], i);
        }
        var ok = new cc.MenuItemFont('CHỌN XONG', function () {
            overlay.removeFromParent(true);
            self._picker = null;
            self.request('CoBossSelect', self._pick.slice());
        }, this);
        ok.setFontSize(20);
        var menu = new cc.Menu(ok);
        menu.setPosition(380, 34);
        panel.addChild(menu);
    },

    close: function () {
        if (this._picker) { this._picker.removeFromParent(true); this._picker = null; }
        try { EventDispatcher.shared().removeListenerByDelgate(this); } catch (e) { /* chưa đăng ký */ }
        this.unscheduleAllCallbacks();
        if (CoBoss.view === this) CoBoss.view = null;
        this.removeFromParent(true);
    },

    onExit: function () {
        try { EventDispatcher.shared().removeListenerByDelgate(this); } catch (e) { /* bỏ */ }
        this.unscheduleAllCallbacks();
        this._super();
    }

});

// ---------- KẾT QUẢ (bản gọn; bản đầy đủ hiệu ứng ở vòng sau) ----------
CoBoss.openResult = function (d) {
    if (!d || d.fail) return;
    var self = this;
    var dim = new cc.LayerColor(cc.color(0, 0, 0, 170), cc.winSize.width, cc.winSize.height);
    var board = new cc.Node();
    board.setContentSize(900, 520);
    board.setAnchorPoint(0.5, 0.5);
    board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
    board.setScale(Math.min(cc.winSize.width / 940, cc.winSize.height / 560) * 0.98);
    dim.addChild(board);
    var bg = new cc.LayerColor(cc.color(26, 10, 16, 252), 900, 520);
    bg.setIgnoreAnchorPointForPosition(false);
    bg.setAnchorPoint(0.5, 0.5);
    bg.setPosition(450, 260);
    board.addChild(bg);
    var win = !!d.win;
    var title = new cc.LabelTTF(win ? 'CHIẾN THẮNG' : 'CHƯA HẠ ĐƯỢC BOSS', 'Arial', 40);
    title.setPosition(450, 440);
    title.setColor(win ? cc.color(255, 220, 140) : cc.color(255, 120, 110));
    title.enableStroke(cc.color(30, 4, 8), 4);
    board.addChild(title);
    var hp = new cc.LabelTTF('Máu boss đã phá: ' + (d.bossHpPct || 0) + '%', 'Arial', 20);
    hp.setPosition(450, 392);
    hp.setColor(cc.color(240, 214, 170));
    board.addChild(hp);
    var rows = d.rows || [];
    for (var i = 0; i < Math.min(6, rows.length); i++) {
        var r = rows[i], y = 340 - i * 40;
        var line = new cc.LabelTTF((r.mvp ? '♛ ' : '') + '#' + (i + 1) + '  ' + (r.name || '') + '  ·  ' + (r.dmg || 0) + ' sát thương  ·  ' + (r.pct || 0) + '%',
            'Arial', 18);
        line.setPosition(450, y);
        line.setColor(r.mvp ? cc.color(255, 214, 140) : cc.color(236, 220, 200));
        board.addChild(line);
    }
    var rw = (d.rewards && (d.rewards[gamePlayer.id] || d.rewards[String(gamePlayer.id)])) || [];
    var text = rw.map(function (x) { return '#' + x.item_id + '×' + x.amount; }).join('  ');
    var reward = new cc.LabelTTF('Thưởng: ' + (text || 'không có'), 'Arial', 17);
    reward.setPosition(450, 78);
    reward.setColor(cc.color(255, 200, 140));
    board.addChild(reward);
    function btn(label, x, cb) {
        var item = new cc.MenuItemFont(label, cb);
        item.setFontSize(20);
        var menu = new cc.Menu(item);
        menu.setPosition(x, 32);
        board.addChild(menu);
    }
    btn('VỀ PHÒNG', 330, function () { dim.removeFromParent(true); CoBoss.open(); });
    btn('ĐÓNG', 570, function () { dim.removeFromParent(true); });
    cc.director.getRunningScene().addChild(dim, 10010);
};

// =====================================================================================
// POPUP LỜI MỜI TOÀN CỤC + LUẬT + PHÁT TRẬN
// =====================================================================================
// Hàng đợi lời mời: server đẩy CoBossInvited (code, from{pid,name}, boss, diff, expireAt). Popup hiện ở
// MỌI màn (gắn listener toàn cục 1 lần ở MainScene.onEnter), nhiều lời mời xếp hàng, hết hạn tự ẩn.
CoBoss.invites = [];
CoBoss.popup = null;
CoBoss.installInviteWatcher = function (layer) {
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
CoBoss.showNextInvite = function () {
    var self = this;
    if (this.popup) return;
    // Bỏ lời mời đã hết hạn.
    var nowSec = Date.now() / 1000 + this.offset / 1000;
    while (this.invites.length && Number(this.invites[0].expireAt) <= nowSec) this.invites.shift();
    if (!this.invites.length) return;
    var inv = this.invites[0];
    var scene = cc.director.getRunningScene();
    var node = new cc.Node();
    node.setPosition(cc.winSize.width / 2, cc.winSize.height + 90);
    scene.addChild(node, 10020);
    this.popup = node;
    var bg = new cc.LayerColor(cc.color(38, 12, 20, 248), 560, 120);
    bg.setIgnoreAnchorPointForPosition(false);
    bg.setAnchorPoint(0.5, 0.5);
    node.addChild(bg);
    var rim = cc.DrawNode.create();
    rim.drawRect(cc.p(-280, -60), cc.p(280, 60), cc.color(0, 0, 0, 0), 2, cc.color(242, 196, 106));
    node.addChild(rim);
    // Đầu người mời (cùng server, chỉ có tên — dùng đầu ninja mặc định nếu không có id).
    var title = new cc.LabelTTF((inv.from && inv.from.name ? inv.from.name : 'Bạn bè') + ' mời bạn đánh ' + (inv.boss || 'Huyết Nguyệt'),
        'Arial', 19);
    title.setPosition(0, 32);
    title.setColor(cc.color(255, 230, 190));
    node.addChild(title);
    var sub = new cc.LabelTTF('Độ khó mức ' + inv.diff + ' · phòng #' + inv.code, 'Arial', 15);
    sub.setPosition(0, 8);
    sub.setColor(cc.color(226, 186, 150));
    node.addChild(sub);
    // Thanh đếm thời gian còn lại (server: invite_ttl_sec).
    var total = Math.max(1, Math.round(Number(inv.expireAt) - nowSec));
    var bar = new cc.LayerColor(cc.color(120, 30, 36), 460, 8);
    bar.setIgnoreAnchorPointForPosition(false);
    bar.setAnchorPoint(0, 0.5);
    bar.setPosition(-230, -18);
    node.addChild(bar);
    var ttl = new cc.LabelTTF('60s', 'Arial', 13);
    ttl.setPosition(200, -18);
    ttl.setColor(cc.color(255, 170, 130));
    node.addChild(ttl);
    function btn(label, x, cb) {
        var item = new cc.MenuItemFont(label, cb);
        item.setFontSize(18);
        var menu = new cc.Menu(item);
        menu.setPosition(x, -42);
        node.addChild(menu);
    }
    var close = function () {
        if (self.popup) self.popup.removeFromParent(true);
        self.popup = null;
        self.showNextInvite();
    };
    btn('VÀO', -80, function () {
        var code = inv.code;
        self.invites.shift();
        close();
        CoBoss.open().request('CoBossJoin', [code]);
    });
    btn('TỪ CHỐI', 90, function () {
        var code = inv.code;
        self.invites.shift();
        close();
        Netty.shared().sendPackage('CoBossDecline', [code]);
    });
    // Trượt xuống + đếm ngược; hết hạn tự đóng.
    node.runAction(cc.EaseBackOut.create(cc.moveTo(0.3, cc.p(cc.winSize.width / 2, cc.winSize.height - 90))));
    self._inviteSec = total;
    self._inviteTick = function () {
        self._inviteSec -= 1;
        if (!self.popup || self.popup !== node) return;
        if (self._inviteSec <= 0) { close(); return; }
        ttl.setString(self._inviteSec + 's');
        bar.setScaleX(Math.max(0, self._inviteSec / total));
    };
    node.schedule(function () { self._inviteTick(); }, 1);
};

// ---------- LUẬT (chữ + số lấy từ RuleVars: cb_*) ----------
CoBoss.RULE_TEXT =
    "1. Mở từ cấp {cb_open_lv}. Phòng tối đa {cb_room_size} người, chia ô ninja {cb_slots_text}.\n" +
    "2. Mỗi ngày {cb_daily_reward} lượt nhận thưởng + {cb_help_daily} lượt trợ giúp ({cb_help_reward}). Làm mới 05:00.\n" +
    "3. Bốn độ khó: máu boss ×{cb_diff_hp_text}, công ×{cb_diff_atk_text}. Thắng mức trước mới mở mức sau.\n" +
    "4. Mỗi tuần đổi boss và +{cb_week_bonus_pct} sát thương cho nhóm ninja cường hoá. Máu boss gốc {cb_boss_hp}.\n" +
    "5. Trận do server chốt; cả phòng xem chung sau {cb_play_delay_sec} giây. Bấm BỎ QUA vẫn nhận đủ thưởng.\n" +
    "6. Thưởng = gốc × tỉ lệ đóng góp ({cb_reward_contrib}); thua vẫn có thưởng nếu phá ≥ {cb_reward_min_hp_pct} máu boss.\n" +
    "7. MVP +{cb_reward_mvp_pct} thưởng; lần đầu thắng mỗi độ khó +{cb_reward_first_pct}. Quà gửi vào thư.\n" +
    "8. BXH chốt {cb_rank_close_text}; mốc hạng {cb_rank_bands}, thưởng {cb_rank_reward_gold} vàng + {cb_rank_reward_stone} kim cương.\n" +
    "9. Mời bạn/guild tối đa 1 lần/{cb_invite_cd_sec} giây; lời mời hết hạn sau {cb_invite_ttl_sec} giây. Phòng không hoạt động {cb_room_idle_sec} giây tự giải tán.\n" +
    "10. Mỗi người chỉ ở MỘT phòng; không trùng ninja trong phòng.";
CoBoss.openRule = function () {
    var scene = cc.director.getRunningScene();
    var dim = new cc.LayerColor(cc.color(0, 0, 0, 190), cc.winSize.width, cc.winSize.height);
    dim._cobossRule = true;
    scene.addChild(dim, 10030);
    var board = new cc.Node();
    board.setContentSize(900, 500);
    board.setAnchorPoint(0.5, 0.5);
    board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
    board.setScale(Math.min(cc.winSize.width / 940, cc.winSize.height / 560) * 0.98);
    dim.addChild(board);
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
    var body = new cc.LabelTTF(text, 'Arial', 17, cc.size(800, 380), cc.TEXT_ALIGNMENT_LEFT);
    body.setAnchorPoint(0.5, 1);
    body.setPosition(450, 420);
    body.setColor(cc.color(238, 224, 206));
    board.addChild(body);
    var close = new cc.MenuItemFont('ĐÓNG', function () { dim.removeFromParent(true); }, this);
    close.setFontSize(20);
    var menu = new cc.Menu(close);
    menu.setPosition(450, 34);
    board.addChild(menu);
};

// ---------- PHÁT TRẬN (ReplayScene có sẵn, chung nhịp playAt của server) ----------
CoBoss.playBattle = function (data) {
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
        bm._coboss = { playAt: Number(data.playAt) || 0, battleId: Number(data.battleId) || 0 };
        bm.resetForReplay();
        CoBoss.installReplay();
        var bg = Cache.pkBg || 'res/background/bg_1001.jpg';
        Loading.loadRes(NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]), function () {
            var scene = new ReplayScene();
            scene.setReplayData(bg, bm, false);
            cc.director.runScene(scene);
        });
    } catch (e) {
        NumUnit.prompts('Không mở được trận Huyết Nguyệt — vào lại phòng để xem kết quả.');
    }
};
CoBoss.installReplay = function () {
    if (ReplayLayer.prototype._cobossInstalled) return;
    ReplayLayer.prototype._cobossInstalled = true;
    var ready = ReplayLayer.prototype.onDataReady, render = ReplayLayer.prototype.render, end = ReplayLayer.prototype.onBattleEnd;
    ReplayLayer.prototype.onDataReady = function () {
        this.timepoint = 0;
        this.endViewadded = false;
        ready.apply(this, arguments);
        if (this.bm && this.bm._coboss) {
            if (this._btn_speed) this._btn_speed.setVisible(false);
            try { BattleManager.shared().setSpeed(1); } catch (e) { /* bản cũ không có */ }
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
        var elapsed = Math.max(0, Date.now() + CoBoss.offset - cb.playAt), max = this.bm.replaydata.data.maxframetime;
        var target = Math.min(max, Math.floor(elapsed / 16) * 16), steps = 0;
        if (this._cobossLabel) {
            var wait = cb.playAt - Date.now() - CoBoss.offset;
            this._cobossLabel.setVisible(wait > 0);
            if (wait > 0) this._cobossLabel.setString('Bắt đầu sau ' + Math.ceil(wait / 1000) + ' giây');
        }
        while (this.timepoint + 16 <= target && steps++ < 240) {
            this.timepoint += 16;
            this._time = Math.max(0, max - this.timepoint);
            this.refreshPosHpMp();
            this.dispatchAction();
        }
        this.onCountdown();
        if (elapsed >= max && this.timepoint + 16 > max && !this.endViewadded) {
            this.endViewadded = true;
            this.onBattleEnd();
        }
    };
    ReplayLayer.prototype.onBattleEnd = function () {
        if (!this.bm || !this.bm._coboss) return end.apply(this, arguments);
        this.unschedule(this.render);
        this.battleEnded = true;
        CoBoss.finishBattle(this.bm._coboss.battleId);
    };
};
CoBoss.finishBattle = function (battleId) {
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
