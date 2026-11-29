// J425d Cây Thông Ước Nguyện — màn RIÊNG, mở từ tab CÂY THÔNG của Lễ Hội Tuyết Trắng (server: xmas_tree.js,
// lệnh XmasTree*). Bố cục riêng (docs/design/xmas/V5_CAY_THONG.md §3.6, không theo game khác):
//   giữa  = cây trên quảng trường làng; CÂY CHÍNH LÀ THANH TIẾN ĐỘ: 12 mốc (cấp 5…60) treo thành quả châu, đạt cấp thì sáng,
//           bấm quả châu để nhận (cả nhánh Vé); gốc cây = chậu Nước Tuyết + Tưới ×1 / ×10 / Hết + "Bỏ qua hoạt ảnh".
//   trái  = Cây Làng (quà chung cả server) + Nước hôm nay (nguồn/trần — chỉ đường cày cho người không nạp).
//   phải  = cấp cây + bảo hiểm quà hiếm + quà có thể rơi; mép phải = tab con Mua Nước · Tưới giúp · Vé · Hái Sao · BXH.
// Ảnh: client/res/xmas/tree (tools/xmas/tree_slice.py từ ảnh Gemini). Kế thừa XmasHub để dùng chung pic/panel/label/
// button/bar/rays/pulse (cùng kiểu chạm LayerColor, không cc.Menu) — đã qua Waydroid ở Hub.
var XmasTree = XmasHub.extend({
    SIZES: (function () {
        var o = {}, k, base = XmasHub.prototype.SIZES;
        for (k in base) if (base.hasOwnProperty(k)) o[k] = base[k];
        var t = { 'tree/bar_off.png': [360, 110], 'tree/bar_on.png': [360, 122], 'tree/btn_blue.png': [200, 83], 'tree/btn_dark.png': [160, 66], 'tree/btn_dblue.png': [200, 84], 'tree/btn_gold.png': [260, 66], 'tree/btn_grey.png': [200, 84], 'tree/can.png': [150, 117], 'tree/can_tilt.png': [148, 150], 'tree/card_gold.png': [116, 200], 'tree/card_ice.png': [121, 200], 'tree/card_lock.png': [120, 200], 'tree/chk_off.png': [47, 48], 'tree/chk_on.png': [56, 54], 'tree/drop.png': [33, 48], 'tree/drop_big.png': [83, 96], 'tree/drop_dim.png': [62, 64], 'tree/drop_off.png': [61, 64], 'tree/drop_on.png': [63, 64], 'tree/gift_pair.png': [300, 171], 'tree/hex.png': [54, 60], 'tree/ico_buy.png': [71, 76], 'tree/ico_help.png': [71, 76], 'tree/ico_pass.png': [72, 76], 'tree/ico_rank.png': [71, 76], 'tree/ico_water.png': [72, 76], 'tree/medal_1.png': [47, 64], 'tree/medal_2.png': [50, 64], 'tree/medal_3.png': [50, 64], 'tree/panel_ice.png': [560, 391], 'tree/pass_off.png': [300, 148], 'tree/pass_on.png': [300, 151], 'tree/rank_panel.png': [285, 440], 'tree/rank_ribbon.png': [420, 89], 'tree/row.png': [470, 81], 'tree/row_me_glow.png': [470, 86], 'tree/scene_bg.jpg': [1024, 576], 'tree/splash.png': [120, 66], 'tree/stage1.png': [203, 300], 'tree/stage2.png': [267, 360], 'tree/stage3.png': [356, 420], 'tree/stage4.png': [353, 440], 'tree/star_header.png': [420, 145], 'tree/star_wish.png': [90, 90], 'tree/tub.png': [330, 143] };
        for (k in t) if (t.hasOwnProperty(k)) o[k] = t[k];
        var ow = [41, 41, 41, 28, 37, 38, 43, 36, 36, 41, 29, 30], fw = [38, 38, 38, 28, 36, 36, 42, 35, 35, 39, 23, 30];
        for (var n = 0; n < 12; n++) { var s = (n < 10 ? '0' : '') + n; o['tree/orn_on_' + s + '.png'] = [ow[n], 72]; o['tree/orn_off_' + s + '.png'] = [fw[n], 72]; }
        var fx = ['pour', 6, 'wish', 6, 'star', 6, 'puff', 4];
        for (var f = 0; f < fx.length; f += 2) for (var j = 0; j < fx[f + 1]; j++) o['tree/fx_' + fx[f] + '_' + j + '.png'] = [112, 112];
        return o;
    })(),
    CX: 512, BASE_Y: 112,                          // tâm ngang + đáy cây (đứng sau chậu nước)
    STAGE_H: [0, 330, 355, 375, 395],              // cây lớn dần theo giai đoạn; giai đoạn 1 đủ cao để 12 châu không chen (Chrome 29/11: 250 px ⇒ đè nhau)
    // Tán lá đo trên ảnh (tools/xmas: dò điểm xanh lá, 29/11): [đỉnh tán, đáy tán] tính từ ĐỈNH ảnh, nửa bề rộng / bề rộng ảnh.
    CANOPY: [null, [0.12, 0.64, 0.44], [0.13, 0.76, 0.47], [0.13, 0.76, 0.47], [0.22, 0.90, 0.46]],
    // 12 mốc treo theo hình rắn bò từ gốc lên ngọn: [v: 0 đáy tán → 1 đỉnh, u: −1 trái … 1 phải]
    ORN: [[0.10, -0.74], [0.10, -0.25], [0.10, 0.25], [0.10, 0.74], [0.36, 0.58], [0.36, 0], [0.36, -0.58],
        [0.59, -0.52], [0.59, 0], [0.59, 0.52], [0.81, 0.42], [0.81, -0.42]],
    SRC_NAME: { login: 'Đăng nhập', quest: 'Nhiệm vụ ngày', stamina: 'Tiêu thể lực', battle: 'Chiến đấu', help: 'Tưới giúp bang', helped: 'Được tưới giúp', pass: 'Vé Cây Thông' },
    SKIP_KEY: 'xmasTreeSkipAnim',

    ctor: function (hub) {
        // BaseLayer.ctor gọi initLayer NGAY ⇒ gán trường trước _super.
        this._hub = hub || null;
        this._busy = false;
        this._pop = null;
        this._page = {};
        this._choice = {};
        this._skip = false;
        try { this._skip = cc.sys.localStorage.getItem(this.SKIP_KEY) === '1'; } catch (e) { this._skip = false; }
        this._super('tree');
    },
    initLayer: function () {
        BaseLayer.prototype.initLayer.call(this);
        // Hub phía dưới bị che kín ⇒ ẩn để khỏi vẽ (lớp tuyết + 6 tab) suốt lúc mở cây; đóng cây thì hiện lại.
        if (this._hub && this._hub.setVisible) this._hub.setVisible(false);
        this.drawShell();
        this.request('XmasTreeInfo', []);
        this.schedule(this.tick, 1);
    },

    // ---------- vẽ cơ bản riêng của Cây ----------
    // Nút ảnh Cây Thông: kind blue | grey | gold | dark. Chạm LayerColor (không cc.Menu), khoá khi đang chạy hoạt ảnh.
    tbtn: function (text, x, y, w, h, cb, kind, parent, size) {
        var self = this, node = new cc.Node();
        node.setPosition(x, y);
        node._xmasBtn = text;
        (parent || this._content).addChild(node, 8);
        var file = { blue: 'tree/btn_blue.png', grey: 'tree/btn_grey.png', gold: 'tree/btn_gold.png', dark: 'tree/btn_dark.png' }[kind || 'blue'];
        if (!this.pic(file, 0, 0, w, h, 0, node)) {
            var lc = new cc.LayerColor(kind === 'grey' ? cc.color(110, 116, 128) : (kind === 'gold' ? cc.color(230, 176, 60) : cc.color(40, 120, 220)), w, h);
            lc.setIgnoreAnchorPointForPosition(false); lc.setAnchorPoint(0.5, 0.5); node.addChild(lc, 0);
        }
        if (text) {
            var lb = new cc.LabelTTF(text, 'Arial', size || Math.max(13, Math.min(19, Math.floor(h * 0.4))));
            lb.setColor(kind === 'gold' ? cc.color(78, 36, 6) : (kind === 'grey' ? cc.color(232, 236, 244) : cc.color(255, 255, 255)));
            try { if (kind !== 'gold') lb.enableStroke(kind === 'grey' ? cc.color(60, 64, 76) : cc.color(10, 44, 110), 2); } catch (e) { /* */ }
            Xmas.fit(lb, w - 22);
            node.addChild(lb, 3);
        }
        this.hitArea(0, 0, w, h, cb, node, 5, node);
        return node;
    },
    // Vùng chạm trong suốt; press = node co lại (nếu có). Không nhận chạm khi Hub đóng / đang hoạt ảnh.
    hitArea: function (x, y, w, h, cb, parent, z, press) {
        var self = this, hit = new cc.LayerColor(cc.color(0, 0, 0, 0), w, h);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        hit.setPosition(x, y);
        (parent || this._content).addChild(hit, z || 9);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function (touch) {
                if (self._closed || self._busy || !Xmas.touchHit(hit, touch)) return false;
                if (press) press.setScale(0.94);
                return true;
            },
            onTouchEnded: function (touch) {
                if (press) press.setScale(1);
                if (self._closed || self._busy || !Xmas.touchHit(hit, touch)) return;
                if (typeof cb === 'function') cb.call(self, touch);   // J425g: cb nhận touch (vd chọn châu gần nhất)
            },
            onTouchCancelled: function () { if (press) press.setScale(1); }
        }), hit);
        return hit;
    },
    // Ô quà: dữ liệu cây dùng mã ActiveItem gốc (1 vật phẩm · 3 vàng · 5 thể lực) ⇒ KHÔNG đổi 5→4 như reward() của Hub.
    treward: function (r, x, y, scale, parent) {
        var data = { type: Number(r.type), item_id: Number(r.item_id), amount: Number(r.amount) }, cell = null;
        try { cell = new ActiveItem(data); } catch (e) { cell = null; }
        if (!cell) { this.label(this.rname(r) + ' ×' + Xmas.num(r.amount), x, y, 13, null, parent, 110); return null; }
        cell.setAnchorPoint(0, 0);
        cell.setPosition(x, y);
        cell.setScale(scale || 0.6);
        (parent || this._content).addChild(cell, 7);
        return cell;
    },
    rname: function (r) {
        var t = Number(r.type);
        if (t === 3) return 'Vàng';
        if (t === 4) return 'Kim cương';
        if (t === 5) return 'Thể lực';
        var it = Config.item && Config.item[Number(r.item_id)];
        return it ? it.name : ('Vật phẩm ' + r.item_id);
    },
    rtext: function (list) {
        var out = [];
        for (var i = 0; i < (list || []).length; i++) out.push(this.rname(list[i]) + ' ×' + Xmas.num(list[i].amount));
        return out.join(', ');
    },
    rewardRow: function (rows, cx, y, scale, gap, parent) {
        var n = (rows || []).length;
        for (var j = 0; j < n; j++) this.treward(rows[j], cx + (j - (n - 1) / 2) * gap, y, scale, parent);
    },
    leftLabel: function (text, x, y, size, color, parent, maxW) {
        var lb = this.label(text, x, y, size, color, parent, maxW);
        lb.setAnchorPoint(0, 0.5);
        return lb;
    },
    rightLabel: function (text, x, y, size, color, parent, maxW) {
        var lb = this.label(text, x, y, size, color, parent, maxW);
        lb.setAnchorPoint(1, 0.5);
        return lb;
    },
    redDot: function (x, y, parent) {
        var dot = new cc.DrawNode();
        dot.drawDot(cc.p(x, y), 7, cc.color(240, 50, 50));
        (parent || this._content).addChild(dot, 12);
        return dot;
    },

    // ---------- khung ----------
    drawShell: function () {
        var dim = new cc.LayerColor(cc.color(4, 8, 20, 230), cc.winSize.width, cc.winSize.height);
        this.addChild(dim, 0);
        Xmas.blockTouch(dim);
        var board = this._board = new cc.Node();
        board.setContentSize(this.BOARD_W, this.BOARD_H);
        board.setAnchorPoint(0.5, 0.5);
        board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
        board.setScale(Math.min(cc.winSize.width / this.BOARD_W, cc.winSize.height / this.BOARD_H) * 0.98);
        this.addChild(board, 1);
        if (!this.pic('tree/scene_bg.jpg', 512, 288, 1024, 576, 0, board)) {
            var g = new cc.LayerGradient(cc.color(10, 18, 44), cc.color(40, 78, 140));
            g.setContentSize(1024, 576);
            board.addChild(g, 0);
        }
        Xmas.addSnow(board, 2, 1024, 576);
        var title = this.label('CÂY THÔNG ƯỚC NGUYỆN', 512, 552, 30, cc.color(255, 236, 170), board, 480, 6);
        try { title.enableStroke(cc.color(20, 70, 40), 4); } catch (e) { /* */ }
        this._sub = this.label(' ', 512, 524, 15, cc.color(214, 236, 255), board, 520, 6);
        this._curNode = new cc.Node();
        board.addChild(this._curNode, 6);
        this.button('?', 920, 548, 46, 42, function () { if (!this._busy) this.openRule(); }, 'gold', board);
        this.button('X', 978, 548, 46, 42, function () { this.close(); }, 'red', board);
        this._msgLabel = this.label(' ', 512, 14, 15, cc.color(255, 214, 140), board, 760, 9);
        this._content = new cc.Node();
        board.addChild(this._content, 3);
    },
    request: function (cmd, args, cb) {
        if (this._pending) { this.setMsg('Chờ lệnh trước xong…'); return; }
        this._pending = true;
        this.setMsg('Đang xử lý…');
        var self = this;
        var timeout = function () {
            if (self._closed || !self._pending) return;
            self._pending = false;
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            self.setMsg('Mất kết nối — thử lại.');
        };
        EventDispatcher.shared().addListener(cmd, function (command, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            if (self._closed) return;
            self.unschedule(timeout);
            self._pending = false;
            if (pkgReader.getPkgError(packet)) { self.setMsg((packet && packet.msg) || 'Không thực hiện được.'); return; }
            var d = (packet && packet.data) || {};
            self._msg = '';
            if (d.phase) self._info = d;
            if (cb) cb.call(self, d); else self.render();
        }, this);
        Netty.shared().sendPackage(cmd, args || []);
        this.scheduleOnce(timeout, 12);
    },
    // Ngày game (YYYYMMDD) đổi lúc 05:00 giờ VN ⇒ mốc ms UTC.
    dayMs: function (ymd, addDays) {
        ymd = Number(ymd) || 0;
        return Date.UTC(Math.floor(ymd / 10000), Math.floor(ymd / 100) % 100 - 1, ymd % 100 + (addDays || 0), 5 - 7);
    },
    tick: function () {
        var i = this._info;
        if (!i || !this._sub) return;
        var now = Date.now() + Xmas.offset, t;
        if (i.phase === 'teaser') t = 'Mở sau ' + Xmas.timeLeft((this.dayMs(i.from) - now) / 1000);
        else if (i.phase === 'open') t = 'Cấp ' + i.level + '/' + i.maxLevel + ' · ' + (i.stageName || '') + ' · còn ' + Xmas.timeLeft((this.dayMs(i.to, 1) - now) / 1000);
        else if (i.phase === 'closed') t = 'Mùa Cây Thông đã kết thúc';
        else t = ' ';
        this._sub.setString(t);
    },

    // ---------- vẽ ----------
    render: function () {
        if (!this._content || this._closed) return;
        this._content.removeAllChildren(true);
        this.setMsg(this._msg);
        this.renderCurrency();
        var i = this._info;
        if (!i) return;
        if (i.phase === 'off') { this.label('Cây Thông Ước Nguyện chưa mở', 512, 300, 26); return; }
        this.tick();
        this.drawTree();
        this.drawBase();
        this.drawLeft();
        this.drawRight();
        this.drawSide();
        if (i.deny) {
            this.panel(512, 300, 560, 70, 20);
            this.label(i.deny, 512, 300, 20, cc.color(255, 226, 160), null, 520, 21);
        }
        if (this._pop && this._pop.fn) this._pop.fn.call(this);   // popup đang mở vẽ lại theo dữ liệu mới (giữ trang)
    },
    renderCurrency: function () {
        var c = this._curNode;
        if (!c) return;
        c.removeAllChildren(true);
        var i = this._info || {};
        this.pic('tree/drop_on.png', 32, 548, 34, 34, 1, c);
        this.leftLabel(Xmas.num(i.water || 0) + ' Nước', 54, 548, 18, cc.color(210, 240, 255), c, 120);
        if (i.level >= i.maxLevel || i.wishPts > 0) {
            this.pic('tree/star_wish.png', 196, 548, 34, 34, 1, c);
            this.leftLabel(Xmas.num(i.wishPts || 0) + ' Điểm Ước', 218, 548, 18, cc.color(255, 232, 160), c, 140);
        }
    },
    pad2: function (n) { return (n < 10 ? '0' : '') + n; },
    // Cây + 12 quả châu mốc. Châu: tắt (chưa đạt) · sáng nhấp nháy + tia sáng (nhận được) · sáng + dấu tích (đã nhận).
    drawTree: function () {
        var i = this._info, self = this, st = Math.max(1, Math.min(4, Number(i.stage) || 1));
        var H = this.STAGE_H[st], name = 'tree/stage' + st + '.png', nat = this.SIZES[name], W = H * nat[0] / nat[1];
        var cx = this.CX, by = this.BASE_Y;
        var glow = new cc.DrawNode();   // quầng sáng ấm dưới gốc
        glow.drawDot(cc.p(cx, by + 8), W * 0.42, cc.color(255, 220, 140, 40));
        this._content.addChild(glow, 1);
        this.pic(name, cx, by + H / 2, 0, H, 2);
        var cp = this.CANOPY[st], top = by + H * (1 - cp[0]), bot = by + H * (1 - cp[1]), half = W * cp[2];
        var oh = Math.max(40, H * 0.14);
        var ms = i.milestones || [], pt = i.passTrack || [], nextK = -1, orn = [];
        this._orn = null;
        for (var q = 0; q < ms.length; q++) if (!ms[q].reached) { nextK = q; break; }
        for (var k = 0; k < Math.min(12, ms.length); k++) {
            (function (k) {
                var m = ms[k], p = pt[k], v = self.ORN[k][0], u = self.ORN[k][1];
                var y = bot + (top - bot) * v, x = cx + u * half * (1 - v) * 0.92;
                var passReady = !!(i.pass && p && p.reached && !p.claimed);
                var ready = m.reached && (!m.claimed || passReady);
                if (ready) self.rays(x, y, oh * 1.9, 3);
                var sp = self.pic('tree/orn_' + (m.reached ? 'on' : 'off') + '_' + self.pad2(k) + '.png', x, y, 0, oh, 4);
                if (ready && sp) self.pulse(sp, 1.12);
                if (m.claimed && !passReady) self.pic('tick.png', x + oh * 0.26, y - oh * 0.28, 16, 16, 5);
                // Nhãn chỉ ở châu ĐANG NHẬN ĐƯỢC ("NHẬN") và mốc KẾ TIẾP ("cấp N") — 12 nhãn số làm rối tán cây; chi tiết ở popup.
                if (ready) { var nb = self.label('NHẬN', x, y - oh * 0.66, 12, cc.color(255, 236, 140), null, 60, 6); try { nb.enableStroke(cc.color(120, 40, 0), 3); } catch (e) { /* */ } }
                else if (k === nextK) self.label('cấp ' + m.lv, x, y - oh * 0.66, 12, cc.color(214, 236, 255), null, 60, 6);
                orn.push([x, y, k]);
            })(k);
        }
        // J425g: MỘT vùng chạm cho cả tán, chọn châu GẦN NHẤT trong bán kính châu. 12 vùng chữ nhật (oh×oh+8) cũ
        // CHỒNG nhau (châu cách 38 px, vùng 55 px) ⇒ chạm mép một châu mở nhầm mốc châu bên cạnh (quét chạm web 6/66 sai).
        if (orn.length) {
            var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, rad = oh * 0.75;
            for (var o = 0; o < orn.length; o++) { x0 = Math.min(x0, orn[o][0]); x1 = Math.max(x1, orn[o][0]); y0 = Math.min(y0, orn[o][1]); y1 = Math.max(y1, orn[o][1]); }
            this._orn = { pts: orn, rad: rad };
            this.hitArea((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 + rad * 2, y1 - y0 + rad * 2, function pickOrn(touch) {
                var k2 = self.nearOrn(touch);
                if (k2 >= 0) self.openMilestone(k2);
            }, null, 9);
        }
    },
    // Châu gần điểm chạm nhất (toạ độ _content), -1 nếu không châu nào trong bán kính.
    nearOrn: function (touch) {
        var O = this._orn;
        if (!O || !touch || !this._content) return -1;
        var p = this._content.convertToNodeSpace(touch.getLocation()), best = -1, bd = O.rad * O.rad;
        for (var n = 0; n < O.pts.length; n++) {
            var dx = O.pts[n][0] - p.x, dy = O.pts[n][1] - p.y, d = dx * dx + dy * dy;
            if (d <= bd) { bd = d; best = O.pts[n][2]; }
        }
        return best;
    },
    // Gốc cây: chậu Nước Tuyết + bình tưới + Tưới ×1/×10/Hết + Bỏ qua hoạt ảnh.
    drawBase: function () {
        var i = this._info, self = this, per = Number(i.waterPerTurn) || 10, turns = Math.floor((i.water || 0) / per);
        this.pic('tree/tub.png', this.CX, 70, 250, 0, 6);
        this.pic('tree/can.png', this.CX - 150, 96, 0, 54, 6);
        this.label(Xmas.num(i.water || 0) + ' Nước', this.CX, 92, 18, cc.color(236, 250, 255), null, 150, 7);
        this.label(per + ' Nước = 1 lượt', this.CX, 72, 12, cc.color(200, 228, 255), null, 150, 7);
        var dead = !!i.deny;
        var hetN = Math.min(100, turns);
        this.tbtn('TƯỚI ×1', 316, 62, 150, 58, function () { this.water(1); }, !dead && turns >= 1 ? 'blue' : 'grey');
        this.tbtn('TƯỚI ×10', 708, 62, 150, 58, function () { this.water(10); }, !dead && turns >= 10 ? 'blue' : 'grey');
        this.tbtn(hetN > 1 ? 'TƯỚI HẾT ×' + hetN : 'TƯỚI HẾT', 870, 62, 160, 58, function () { this.water('max'); }, !dead && turns >= 2 ? 'gold' : 'grey', null, 16);
        // Bỏ qua hoạt ảnh (lưu từng máy)
        this.pic(this._skip ? 'tree/chk_on.png' : 'tree/chk_off.png', 40, 120, 24, 24, 6);
        this.leftLabel('Bỏ qua hoạt ảnh', 58, 120, 13, cc.color(220, 234, 255), null, 140);
        this.hitArea(100, 120, 160, 30, function () {
            self._skip = !self._skip;
            try { cc.sys.localStorage.setItem(self.SKIP_KEY, self._skip ? '1' : '0'); } catch (e) { /* */ }
            self.render();
        }, null, 9);
    },
    // Trái: Cây Làng (chung server) + Nước hôm nay (nguồn cày).
    drawLeft: function () {
        var i = this._info, self = this, v = i.village || {}, list = v.milestones || [];
        // Cây Làng
        this.panel(166, 452, 304, 118, 2);
        this.label('CÂY LÀNG · cả server', 166, 496, 15, cc.color(255, 226, 150), null, 280);
        var vals = [], can = false;
        for (var a = 0; a < list.length; a++) { vals.push(list[a].target); if (list[a].can) can = true; }
        if (list.length) {
            var tr = this.track(vals, v.total || 0, 30, 270);
            this.bar(166, 462, 272, 12, tr.ratio);
            for (var b = 0; b < list.length; b++) {
                var r = list[b], img = r.claimed ? 'tree/drop_on.png' : (r.can ? 'tree/drop_on.png' : (r.reached ? 'tree/drop_dim.png' : 'tree/drop_off.png'));
                var mk = this.pic(img, tr.xs[b], 462, 26, 26, 4);
                if (r.can && mk) this.pulse(mk, 1.15);
                if (r.claimed) this.pic('tick.png', tr.xs[b] + 8, 456, 14, 14, 5);
            }
        }
        this.label('Server ' + Xmas.num(v.total || 0) + (vals.length ? ' / ' + Xmas.num(vals[vals.length - 1]) : '') + ' · Bạn góp ' + Xmas.num(v.mine || 0), 166, 430, 13, cc.color(214, 232, 255), null, 290);
        this.label('bấm để xem quà ›', 166, 410, 11, cc.color(170, 196, 236), null, 200);
        if (can) this.redDot(306, 500);
        this.hitArea(166, 452, 304, 118, function () { self.openVillage(); }, null, 8);
        // Nước hôm nay
        this.panel(166, 262, 304, 236, 2);
        this.label('NƯỚC HÔM NAY', 166, 362, 16, cc.color(255, 226, 150), null, 280);
        var src = i.sources || [], y = 334;
        for (var s = 0; s < src.length; s++) {
            var q = src[s], full = q.cap > 0 && q.got >= q.cap;
            var nm = this.SRC_NAME[q.key] || q.key;
            this.leftLabel(nm, 36, y, 14, cc.color(226, 238, 255), null, 150);
            var val = q.key === 'pass' && !i.pass ? 'cần Vé' : (Xmas.num(q.got) + '/' + Xmas.num(q.cap));
            this.rightLabel(val, 296, y, 14, full ? cc.color(140, 236, 150) : cc.color(255, 236, 190), null, 110);
            y -= 26;
        }
        this.label('Nước hoạt động (tính BXH): ' + Xmas.num(i.active || 0), 166, y - 2, 12, cc.color(180, 210, 250), null, 290);
    },
    // Phải: cấp cây + bảo hiểm + quà có thể rơi.
    drawRight: function () {
        var i = this._info;
        this.panel(830, 440, 212, 150, 2);
        var lv = this.label('CẤP ' + i.level + '/' + i.maxLevel, 830, 488, 24, cc.color(255, 230, 150), null, 200);
        try { lv.enableStroke(cc.color(30, 80, 40), 3); } catch (e) { /* */ }
        this.label(i.stageName || '', 830, 462, 14, cc.color(200, 240, 210), null, 200);
        var need = Number(i.xpNext) || 0, inLv = (Number(i.xp) || 0) - (Number(i.xpCum) || 0);
        this.bar(830, 440, 184, 12, need > 0 ? inLv / Math.max(1, inLv + need) : 1);
        this.label(need > 0 ? 'Còn ' + Xmas.num(need) + ' EXP lên cấp ' + (i.level + 1) : 'Cây đã đạt cấp tối đa', 830, 418, 12, cc.color(214, 232, 255), null, 200);
        var left = Math.max(0, (Number(i.pityMax) || 0) - (Number(i.pity) || 0));
        this.label('Quà hiếm chắc chắn sau ≤ ' + left + ' lượt', 830, 396, 12, cc.color(255, 214, 150), null, 200);
        // Quà có thể rơi ở cấp hiện tại (hiếm trước)
        this.panel(830, 258, 212, 196, 2);
        this.label('QUÀ KHI TƯỚI', 830, 340, 15, cc.color(255, 226, 150), null, 200);
        var pool = (i.giftPool || []).slice().sort(function (a, b) { return (b.rare ? 1 : 0) - (a.rare ? 1 : 0); });
        for (var k = 0; k < Math.min(6, pool.length); k++) {
            var x = 768 + (k % 3) * 62, y = 298 - Math.floor(k / 3) * 74;
            if (pool[k].rare) this.rays(x, y, 70, 2);
            this.treward(pool[k], x, y, 0.5);
        }
        this.label('★ tia sáng = quà hiếm', 830, 178, 11, cc.color(190, 210, 240), null, 200);
    },
    // Mép phải: tab con.
    SIDE: [['buy', 'tree/ico_buy.png', 'MUA NƯỚC'], ['help', 'tree/ico_help.png', 'TƯỚI GIÚP'], ['pass', 'tree/ico_pass.png', 'VÉ CÂY'],
        ['star', 'tree/star_wish.png', 'HÁI SAO'], ['rank', 'tree/ico_rank.png', 'BXH']],
    drawSide: function () {
        var self = this, i = this._info;
        for (var n = 0; n < this.SIDE.length; n++) {
            (function (s, y) {
                var ic = self.pic(s[1], 984, y, 0, 56, 6);
                self.label(s[2], 984, y - 36, 11, cc.color(236, 244, 255), null, 76, 7);
                if (self.sideRed(s[0])) self.redDot(1008, y + 24);
                // Chưa có Vé: cho thấy GIÁ TRỊ thật đang chờ (số mốc Vé đã đạt) — không ép, không đếm ngược giả.
                if (s[0] === 'pass' && !i.pass && !i.deny) {
                    var waiting = 0;
                    for (var w = 0; w < (i.passTrack || []).length; w++) if (i.passTrack[w].reached) waiting++;
                    if (waiting > 0) {
                        var bg = new cc.DrawNode();
                        bg.drawRect(cc.p(950, y + 18), cc.p(1018, y + 38), cc.color(200, 40, 40, 235), 1, cc.color(255, 220, 120));
                        self._content.addChild(bg, 11);
                        self.label('+' + waiting + ' quà chờ', 984, y + 28, 11, cc.color(255, 246, 210), null, 66, 12);
                    }
                }
                self.hitArea(984, y - 6, 70, 76, function () { self.openSide(s[0]); }, null, 9, ic);
            })(this.SIDE[n], 462 - n * 82);
        }
    },
    sideRed: function (k) {
        var i = this._info, j;
        if (!i || i.deny) return false;
        if (k === 'help') {
            var h = i.help || {};
            if (!h.guild || h.given >= h.cap) return false;
            for (j = 0; j < (h.list || []).length; j++) if (!h.list[j].helped && h.list[j].ok) return true;
            return false;
        }
        if (k === 'pass') {
            if (!i.pass) return false;
            for (j = 0; j < (i.passTrack || []).length; j++) if (i.passTrack[j].reached && !i.passTrack[j].claimed) return true;
            return false;
        }
        if (k === 'star') {
            for (j = 0; j < (i.starShop || []).length; j++) if (i.starShop[j].left > 0 && i.wishPts >= i.starShop[j].cost) return true;
            return false;
        }
        return false;
    },
    openSide: function (k) {
        if (k === 'buy') this.openBuy();
        else if (k === 'help') { this._helpLog = false; this.openHelp(); }
        else if (k === 'pass') this.openPass();
        else if (k === 'star') this.openStar();
        else if (k === 'rank') this.openRank();
    },

    // ---------- tưới ----------
    water: function (n) {
        var i = this._info, self = this;
        if (!i || this._busy || this._pending) return;
        if (i.deny) { Xmas.flash(i.deny); return; }
        var per = Number(i.waterPerTurn) || 10, have = Math.floor((i.water || 0) / per);
        var turns = n === 'max' ? Math.min(100, have) : n;
        if (turns < 1 || have < turns) {
            this.setMsg('Chưa đủ Nước Tuyết — làm nhiệm vụ, chiến đấu, tưới giúp bang hoặc Mua Nước (mép phải).');
            return;
        }
        var lv0 = i.level, st0 = i.stage;
        var rid = 'w' + Date.now() + '_' + Math.floor(Math.random() * 1e6);   // gửi lại cùng mã ⇒ server không trừ 2 lần
        this.request('XmasTreeWater', [turns, rid], function (d) {
            var done = function () {
                if (self._closed) return;
                self._busy = false;
                self.render();
                self.afterWater(d, lv0, st0);
            };
            if (self._skip) { done(); return; }
            self._busy = true;
            try { self.playWater(d, st0, done); } catch (e) { cc.log('[xmastree] hoạt ảnh lỗi: ' + e); done(); }
        });
    },
    frames: function (tag, n) {
        var out = [];
        for (var k = 0; k < n; k++) {
            var tex = cc.textureCache.addImage(Xmas.IMG + 'tree/fx_' + tag + '_' + k + '.png');
            if (tex) out.push(new cc.SpriteFrame(tex, cc.rect(0, 0, 112, 112)));
        }
        return out;
    },
    fxSprite: function (tag, n, x, y, size, delay, parent, z) {
        var fr = this.frames(tag, n);
        if (!fr.length) return null;
        var sp = new cc.Sprite(fr[0]);
        sp.setPosition(x, y);
        sp.setScale(size / 112);
        sp.setVisible(false);
        parent.addChild(sp, z || 3);
        sp.runAction(cc.sequence(cc.delayTime(delay), cc.show(), cc.animate(new cc.Animation(fr, 0.08)), cc.removeSelf()));
        return sp;
    },
    // Bình nghiêng rót trên ngọn → giọt rơi → bắn nước ở gốc → (lên cấp) vòng sao ước. ~1,3 s, chạm bị khoá.
    playWater: function (d, st0, done) {
        var self = this, L = new cc.Node(), st = Math.max(1, Math.min(4, Number(st0) || 1)), H = this.STAGE_H[st];
        this._board.addChild(L, 40);
        var tx = this.CX + 70, ty = this.BASE_Y + H * 0.92;
        var can = this.pic('tree/can_tilt.png', tx + 140, ty + 60, 0, 92, 4, L);
        if (can) { can.setOpacity(0); can.runAction(cc.spawn(cc.fadeIn(0.15), cc.moveTo(0.25, cc.p(tx + 62, ty + 34)))); }
        this.fxSprite('pour', 6, tx + 4, ty - 26, 96, 0.25, L, 3);
        for (var k = 0; k < 6; k++) {
            var dr = this.pic('tree/drop.png', this.CX + (k - 2.5) * 30, ty - 20, 0, 18, 3, L);
            if (!dr) continue;
            dr.setVisible(false);
            dr.runAction(cc.sequence(cc.delayTime(0.35 + k * 0.05), cc.show(), cc.moveTo(0.45, cc.p(dr.getPositionX(), this.BASE_Y + 20)).easing(cc.easeIn(2)), cc.removeSelf()));
        }
        var sp = this.pic('tree/splash.png', this.CX, this.BASE_Y + 4, 140, 0, 5, L);
        if (sp) { sp.setVisible(false); sp.setOpacity(255); sp.runAction(cc.sequence(cc.delayTime(0.8), cc.show(), cc.spawn(cc.scaleBy(0.35, 1.3), cc.fadeOut(0.35)))); }
        var t = 1.2;
        if (Number(d.levelUps) > 0) {
            this.fxSprite('wish', 6, this.CX, this.BASE_Y + H * 0.55, 300, 0.9, L, 6);
            t = 1.45;
        }
        L.runAction(cc.sequence(cc.delayTime(t), cc.callFunc(function () { L.removeFromParent(true); done(); })));
    },
    afterWater: function (d, lv0, st0) {
        var i = this._info, msg = [];
        var lvNow = Number(i.level) || lv0;   // lệnh ghi trả info() (level), không có trường lv riêng
        if (Number(d.levelUps) > 0) msg.push('Cây lên cấp ' + lvNow + '!');
        if (Number(i.stage) > Number(st0)) Xmas.flash('Cây lớn lên: ' + (i.stageName || ''));
        var newMs = 0;
        for (var k = 0; k < (i.milestones || []).length; k++) {
            var lv = i.milestones[k].lv;
            if (lv > lv0 && lv <= lvNow) newMs += 1;
        }
        if (newMs) msg.push('Có ' + newMs + ' mốc mới — bấm quả châu sáng trên cây để nhận');
        if (msg.length) this.setMsg(msg.join(' · '));
        var got = d.got || [];
        if (got.length > 3) this.openGot(got, 'QUÀ TƯỚI ×' + Math.round((d.spent || 0) / (Number(i.waterPerTurn) || 10)));
        else if (got.length) Xmas.flash('Nhận: ' + this.rtext(got));
    },
    afterAction: function (d) {
        this.render();
        if (d.frame) Xmas.flash('Nhận khung động vĩnh viễn: ' + (d.frame === 910 ? 'Khung Sao Ước Nguyện' : (d.frame === 909 ? 'Khung Đèn Thông' : '#' + d.frame)) + '!');
        else if ((d.got || []).length) Xmas.flash('Nhận: ' + this.rtext(d.got));
    },

    // ---------- popup ----------
    popup: function (title, w, h, fn) {
        this.closePop();
        var self = this, layer = new cc.Node();
        var dim = new cc.LayerColor(cc.color(0, 0, 0, 170), 1024, 576);
        layer.addChild(dim);
        Xmas.blockTouch(dim);
        this._board.addChild(layer, 50);
        this.panel(512, 288, w, h, 1, layer);
        var t = this.label(title, 512, 288 + h / 2 - 32, 21, cc.color(255, 230, 160), layer, w - 140, 6);
        try { t.enableStroke(cc.color(20, 60, 30), 3); } catch (e) { /* */ }
        this.button('X', 512 + w / 2 - 36, 288 + h / 2 - 32, 44, 40, function () { self.closePop(); }, 'red', layer);
        this._pop = { node: layer, fn: fn || null };
        return layer;
    },
    closePop: function () {
        if (this._pop) { var n = this._pop.node; this._pop = null; n.removeFromParent(true); }
    },
    pager: function (key, total, per, y, L) {
        var pages = Math.max(1, Math.ceil(total / per)), p = Math.min(this._page[key] || 0, pages - 1);
        this._page[key] = p;
        if (pages > 1) {
            var self = this, fn = this._pop && this._pop.fn;
            this.tbtn('‹', 420, y, 56, 40, function () { self._page[key] = Math.max(0, p - 1); if (fn) fn.call(self); }, p > 0 ? 'blue' : 'grey', L, 22);
            this.label('Trang ' + (p + 1) + '/' + pages, 512, y, 15, cc.color(226, 238, 255), L, 120);
            this.tbtn('›', 604, y, 56, 40, function () { self._page[key] = Math.min(pages - 1, p + 1); if (fn) fn.call(self); }, p < pages - 1 ? 'blue' : 'grey', L, 22);
        }
        return p;
    },
    openGot: function (got, title) {
        var L = this.popup(title || 'NHẬN ĐƯỢC', 660, 330, null);
        var per = 6, rows = Math.ceil(got.length / per);
        for (var k = 0; k < got.length && k < 12; k++) {
            var row = Math.floor(k / per), n = Math.min(per, got.length - row * per), col = k % per;
            this.treward(got[k], 512 + (col - (n - 1) / 2) * 96, (rows > 1 ? 330 : 296) - row * 96, 0.75, L);
        }
        var self = this;
        this.tbtn('NHẬN', 512, 166, 160, 52, function () { self.closePop(); }, 'blue', L);
    },
    // Mốc cấp (bấm quả châu): quà thường (hoặc chọn 1) + khung + nhánh Vé.
    openMilestone: function (k) {
        var i = this._info, self = this, m = (i.milestones || [])[k], p = (i.passTrack || [])[k];
        if (!m) return;
        var L = this.popup('MỐC CẤP ' + m.lv + (m.name && !m.choose ? ' · ' + m.name : ''), 700, 440, function () { this.openMilestone(k); });
        var stateTxt = m.claimed ? 'Đã nhận' : (m.reached ? 'Đã đạt — nhận ngay!' : 'Cây cần đạt cấp ' + m.lv + ' (hiện ' + i.level + ')');
        this.label(stateTxt, 512, 430, 15, m.reached && !m.claimed ? cc.color(140, 236, 150) : cc.color(214, 232, 255), L, 600);
        var choice = this._choice[m.lv];
        if (m.choose) {
            this.label('Chọn 1 phần quà:', 512, 404, 14, cc.color(255, 226, 150), L, 400);
            var n = m.choose.length;
            for (var j = 0; j < n; j++) {
                (function (j) {
                    var x = 512 + (j - (n - 1) / 2) * 200, on = choice === j;
                    var box = new cc.DrawNode();
                    box.drawRect(cc.p(x - 92, 284), cc.p(x + 92, 392), on ? cc.color(60, 110, 60, 220) : cc.color(14, 30, 66, 220), on ? 3 : 1.5, on ? cc.color(255, 220, 110) : cc.color(120, 150, 200));
                    L.addChild(box, 3);
                    self.label(m.choose[j].name, x, 376, 13, on ? cc.color(255, 236, 170) : cc.color(226, 238, 255), L, 176);
                    self.rewardRow(m.choose[j].rewards, x, 326, 0.55, 66, L);
                    if (!m.claimed) self.hitArea(x, 338, 184, 108, function () { self._choice[m.lv] = j; self.openMilestone(k); }, L, 9);
                })(j);
            }
        } else {
            this.rewardRow(m.rewards, 512, 340, 0.75, 96, L);
        }
        if (m.cosmetic) this.label('+ ' + m.cosmetic.replace(/\s*\(\d+\)$/, '') + ' (khung động vĩnh viễn)', 512, 268, 14, cc.color(255, 214, 120), L, 620);
        var kind = m.claimed ? 'grey' : (m.reached ? 'blue' : 'grey');
        var txt = m.claimed ? 'ĐÃ NHẬN' : (m.reached ? 'NHẬN' : 'CHƯA ĐẠT');
        this.tbtn(txt, 512, 232, 170, 52, function () {
            if (m.claimed || !m.reached) return;
            if (m.choose && (choice === undefined || choice === null)) { this.setMsg('Chọn 1 phần quà trước khi nhận'); Xmas.flash('Chọn 1 phần quà trước'); return; }
            this.request('XmasTreeClaim', ['ms', m.lv, m.choose ? choice : ''], function (d) { this.afterAction(d); });
        }, kind, L);
        // Nhánh Vé
        var line = new cc.DrawNode();
        line.drawSegment(cc.p(190, 198), cc.p(834, 198), 1, cc.color(226, 180, 90, 160));
        L.addChild(line, 3);
        this.pic(i.pass ? 'tree/pass_on.png' : 'tree/pass_off.png', 262, 140, 130, 0, 3, L);
        this.leftLabel('NHÁNH VÉ CÂY THÔNG', 340, 176, 14, cc.color(255, 214, 120), L, 260);
        if (p) this.rewardRow(p.rewards, 470, 132, 0.55, 70, L);
        var pk, pt;
        if (!i.pass) { pk = 'gold'; pt = 'MUA VÉ'; }
        else if (!p) { pk = 'grey'; pt = '—'; }
        else if (p.claimed) { pk = 'grey'; pt = 'ĐÃ NHẬN'; }
        else if (!p.reached) { pk = 'grey'; pt = 'CHƯA ĐẠT'; }
        else { pk = 'blue'; pt = 'NHẬN'; }
        this.tbtn(pt, 748, 140, 150, 48, function () {
            if (!i.pass) { this.openPass(); return; }
            if (!p || p.claimed || !p.reached) return;
            this.request('XmasTreeClaim', ['pass', p.lv], function (d) { this.afterAction(d); });
        }, pk, L);
    },
    openVillage: function () {
        var i = this._info, self = this, v = i.village || {}, list = v.milestones || [];
        var L = this.popup('CÂY LÀNG — quà chung cả server', 760, 470, function () { this.openVillage(); });
        this.label('Tổng Nước hoạt động cả server: ' + Xmas.num(v.total || 0) + ' · Bạn đã góp: ' + Xmas.num(v.mine || 0), 512, 448, 15, cc.color(214, 232, 255), L, 700);
        this.label('Server đạt mốc + bạn tự góp đủ mức tối thiểu ⇒ nhận (chống ăn theo). Nước mua không tính.', 512, 426, 12, cc.color(180, 206, 246), L, 700);
        for (var k = 0; k < list.length; k++) {
            (function (r, y) {
                self.panel(512, y, 700, 58, 2, L);
                self.leftLabel('Mốc ' + r.idx + ': ' + Xmas.num(r.target), 176, y + 10, 15, cc.color(255, 230, 160), L, 170);
                self.leftLabel('bạn cần góp ≥ ' + Xmas.num(r.min_active), 176, y - 12, 12, (v.mine || 0) >= r.min_active ? cc.color(140, 236, 150) : cc.color(255, 190, 150), L, 170);
                self.rewardRow(r.rewards, 470, y - 2, 0.42, 58, L);
                var kind = r.claimed ? 'grey' : (r.can ? 'blue' : 'grey');
                var txt = r.claimed ? 'ĐÃ NHẬN' : (r.can ? 'NHẬN' : (r.reached ? 'GÓP THÊM' : 'CHƯA ĐẠT'));
                self.tbtn(txt, 790, y, 130, 44, function () {
                    if (!r.can) return;
                    self.request('XmasTreeClaim', ['village', r.idx], function (d) { this.afterAction(d); });
                }, kind, L, 15);
            })(list[k], 378 - k * 64);
        }
    },
    openBuy: function () {
        var i = this._info, self = this, b = i.buy || {};
        var L = this.popup('MUA NƯỚC TUYẾT', 700, 410, function () { this.openBuy(); });
        this.label('Mỗi lượt mua = +' + (Number(i.waterPerTurn) || 10) + ' Nước (1 lượt tưới). Giá tăng theo lượt trong ngày, làm mới 05:00.', 512, 420, 13, cc.color(214, 232, 255), L, 640);
        this.label('Nước mua chỉ nuôi cây CỦA BẠN — không tính BXH và Cây Làng.', 512, 400, 12, cc.color(255, 206, 150), L, 640);
        if (!b.enabled) { this.label('Tạm đóng mua Nước', 512, 300, 20, cc.color(255, 220, 160), L); return; }
        var rows = [['kc', 'KIM CƯƠNG', { type: 4, item_id: 0, amount: 1 }], ['gold', 'VÀNG', { type: 3, item_id: 0, amount: 1 }]];
        for (var k = 0; k < rows.length; k++) {
            (function (kind, name, icon, y) {
                var s = b[kind] || {}, left = (s.max || 0) - (s.used || 0);
                self.panel(512, y, 620, 100, 2, L);
                var ic = self.treward(icon, 250, y, 0.6, L);
                if (ic) Xmas.hideAmount(ic);
                self.leftLabel(name + ' · lượt hôm nay ' + (s.used || 0) + '/' + (s.max || 0), 300, y + 22, 16, cc.color(255, 230, 160), L, 300);
                var price = kind === 'kc' ? Xmas.num(s.next) + ' KC' : Xmas.gold(s.next) + ' vàng';
                self.leftLabel(left > 0 ? 'Lượt kế: ' + price : 'Hết lượt hôm nay', 300, y, 14, cc.color(226, 238, 255), L, 300);
                var lad = (s.ladder || []).map(function (v) { return kind === 'kc' ? Xmas.num(v) : Xmas.gold(v); }).join(' · ');
                self.leftLabel(lad, 300, y - 24, 11, cc.color(170, 196, 236), L, 300);
                self.tbtn(left > 0 ? 'MUA ' + price : 'HẾT LƯỢT', 720, y, 160, 50, function () {
                    if (left <= 0) return;
                    self.request('XmasTreeBuy', [kind, 1], function () { this.render(); Xmas.flash('+' + (Number(this._info.waterPerTurn) || 10) + ' Nước Tuyết'); });
                }, left > 0 ? 'gold' : 'grey', L, 15);
            })(rows[k][0], rows[k][1], rows[k][2], 320 - k * 118);
        }
    },
    openHelp: function () {
        var i = this._info, self = this, h = i.help || {};
        var log = this._helpLog;
        var L = this.popup(log ? 'AI ĐÃ TƯỚI GIÚP BẠN' : 'TƯỚI GIÚP CÙNG BANG', 720, 470, function () { this.openHelp(); });
        // J439: nút chuyển Lịch sử ↔ danh sách tưới giúp (góc trái trên popup).
        if (h.by) this.tbtn(log ? '‹ TƯỚI GIÚP' : 'LỊCH SỬ (' + h.by.length + ')', 272, 486, 140, 38, function () {
            self._helpLog = !log; self._page.helplog = 0; self.openHelp();
        }, 'blue', L, 14);
        if (log) { this.helpLog(h, L); return; }
        this.label('Hôm nay đã tưới giúp ' + (h.given || 0) + '/' + (h.cap || 0) + ' · được giúp ' + (h.received || 0) + ' lượt. Mỗi lượt: CẢ HAI cùng +1 Nước (tính BXH).', 512, 446, 13, cc.color(214, 232, 255), L, 660);
        if (!h.guild) { this.label('Vào bang hội để tưới giúp thành viên cùng bang.', 512, 300, 18, cc.color(255, 220, 160), L, 600); return; }
        var list = (h.list || []).slice().sort(function (a, b) {
            var sa = a.helped ? 2 : (a.ok ? 0 : 1), sb = b.helped ? 2 : (b.ok ? 0 : 1);
            return sa - sb || b.lv - a.lv;
        });
        if (!list.length) { this.label('Bang chưa có thành viên khác.', 512, 300, 18, cc.color(255, 220, 160), L, 600); return; }
        var per = 6, p = this.pager('help', list.length, per, 90, L);
        for (var k = p * per; k < Math.min(list.length, p * per + per); k++) {
            (function (m, y) {
                self.panel(512, y, 640, 46, 2, L);
                self.leftLabel(m.name, 210, y, 16, cc.color(236, 244, 255), L, 280);
                self.leftLabel('Lv ' + m.lv, 500, y, 14, cc.color(190, 214, 250), L, 80);
                var kind, txt;
                if (m.helped) { kind = 'grey'; txt = 'ĐÃ TƯỚI'; }
                else if (!m.ok) { kind = 'grey'; txt = 'CHƯA ĐỦ CẤP'; }
                else if ((h.given || 0) >= (h.cap || 0)) { kind = 'grey'; txt = 'HẾT LƯỢT'; }
                else { kind = 'blue'; txt = 'TƯỚI GIÚP'; }
                self.tbtn(txt, 742, y, 140, 40, function () {
                    if (kind !== 'blue') return;
                    self.request('XmasTreeHelp', [m.pid], function () { this.render(); Xmas.flash('Đã tưới giúp ' + m.name + ' · +1 Nước'); });
                }, kind, L, 14);
            })(list[k], 392 - (k - p * per) * 52);
        }
    },
    // J439: lịch sử người đã tưới giúp mình (server giữ 7 ngày gần nhất, mới nhất trước).
    helpLog: function (h, L) {
        var self = this, by = h.by || [];
        var dayName = function (d) {
            if (d === h.today) return 'Hôm nay';
            var t = new Date(Math.floor(h.today / 10000), Math.floor(h.today / 100) % 100 - 1, h.today % 100 - 1);
            if (d === t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate()) return 'Hôm qua';
            return ('0' + (d % 100)).slice(-2) + '/' + ('0' + (Math.floor(d / 100) % 100)).slice(-2);
        };
        this.label('7 ngày gần nhất · mỗi lượt được giúp: bạn +1 Nước (tính BXH)', 512, 446, 13, cc.color(214, 232, 255), L, 660);
        if (!by.length) { this.label('Chưa có ai tưới giúp bạn. Rủ bạn cùng bang tưới giúp nhau nhé!', 512, 300, 17, cc.color(255, 220, 160), L, 600); return; }
        var per = 6, p = this.pager('helplog', by.length, per, 90, L);
        for (var k = p * per; k < Math.min(by.length, p * per + per); k++) {
            (function (r, y) {
                self.panel(512, y, 640, 46, 2, L);
                self.leftLabel(dayName(r.d), 210, y, 15, r.d === h.today ? cc.color(255, 230, 160) : cc.color(180, 196, 226), L, 110);
                self.leftLabel(r.name, 330, y, 16, cc.color(236, 244, 255), L, 280);
                self.leftLabel('+1 Nước', 690, y, 15, cc.color(140, 220, 255), L, 120);
            })(by[k], 392 - (k - p * per) * 52);
        }
    },
    passPack: function () {
        var i = this._info, hub = this._hub, packs = hub && hub._info && hub._info.packs;
        for (var k = 0; k < (packs || []).length; k++) if (Number(packs[k].goods_id) === Number(i.passGoods)) return packs[k];
        return null;
    },
    openPass: function () {
        var i = this._info, self = this, track = i.passTrack || [];
        var L = this.popup('VÉ CÂY THÔNG', 800, 480, function () { this.openPass(); });
        this.pic(i.pass ? 'tree/pass_on.png' : 'tree/pass_off.png', 262, 384, 230, 0, 3, L);
        this.label(i.pass ? 'ĐÃ CÓ VÉ' : 'CHƯA CÓ VÉ', 262, 314, 17, i.pass ? cc.color(140, 236, 150) : cc.color(255, 214, 140), L, 220);
        // J439d: ghi rõ KC kèm Vé (gói = KC theo giá + quyền lợi) — trước chỉ ghi Nước/nhánh quà ⇒ người chơi tưởng $200 không có KC.
        var pk0 = this.passPack(), kc = 0;
        for (var q = 0; pk0 && q < (pk0.drops || []).length; q++) if (Number(pk0.drops[q].type) === 5 && !Number(pk0.drops[q].item_id)) kc += Number(pk0.drops[q].amount) || 0;
        var lines = ['+' + (i.passDaily || 0) + ' Nước mỗi ngày', 'Nhánh quà Vé ở 12 mốc', 'Mua trễ vẫn nhận mốc đã qua', 'Không bán sức mạnh'];
        if (kc) lines.unshift('Tặng ngay ' + Xmas.num(kc) + ' KC');
        for (var a = 0; a < lines.length; a++) this.label('• ' + lines[a], 262, 284 - a * 22, 13, a === 0 && kc ? cc.color(255, 220, 120) : cc.color(214, 232, 255), L, 230);
        if (!i.pass) {
            var pk = this.passPack();
            this.tbtn(pk ? 'MUA VÉ $' + pk.usd : 'MUA VÉ', 262, 152, 190, 54, function () {
                var p2 = self.passPack();
                if (!p2) { self.setMsg('Chưa tải được giá Vé — đóng rồi mở lại Lễ Hội'); return; }
                self.buyPass(p2);
            }, 'gold', L, 18);
        }
        var per = 6, p = this.pager('pass', track.length, per, 70, L);
        for (var k = p * per; k < Math.min(track.length, p * per + per); k++) {
            (function (r, y) {
                self.panel(640, y, 440, 50, 2, L);
                self.leftLabel('Cấp ' + r.lv, 436, y, 15, r.reached ? cc.color(255, 230, 160) : cc.color(180, 196, 226), L, 70);
                self.rewardRow(r.rewards, 590, y, 0.4, 52, L);
                var kind, txt;
                if (r.claimed) { kind = 'grey'; txt = 'ĐÃ NHẬN'; }
                else if (!r.reached) { kind = 'grey'; txt = 'CHƯA ĐẠT'; }
                else if (!i.pass) { kind = 'grey'; txt = 'CẦN VÉ'; }
                else { kind = 'blue'; txt = 'NHẬN'; }
                self.tbtn(txt, 790, y, 104, 40, function () {
                    if (kind !== 'blue') return;
                    self.request('XmasTreeClaim', ['pass', r.lv], function (d) { this.afterAction(d); });
                }, kind, L, 14);
            })(track[k], 398 - (k - p * per) * 54);
        }
    },
    // Mua Vé bằng ví (như XmasHub.buyPack) rồi hỏi lại trạng thái cây.
    buyPass: function (pk) {
        var self = this;
        if (!pk.on_sale) { Xmas.flash(pk.left <= 0 ? 'Đã mua Vé' : 'Vé chưa mở bán'); return; }
        if (this._pending) return;
        this._pending = true;
        Loading.add();
        EventDispatcher.shared().addListener(SVRCMD.CreateOrder, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.CreateOrder);
            Loading.remove();
            self._pending = false;
            if (self._closed) return;
            if (pkgReader.getPkgError(data)) { self.setMsg((data && data.msg) || 'Không mua được Vé'); return; }
            var reply = data.data || {}, bal = Number(reply.balance);
            if (isFinite(bal) && bal >= 0) gamePlayer.wallet_balance = bal;
            if (Number(reply.paid) === 1) {
                Xmas.flash('Mua Vé Cây Thông thành công!');
                EventDispatcher.shared().dispatchEvent(EventConst.rechargeSuccessUpdate);
                self.request('XmasTreeInfo', []);
            } else if (Number(reply.paid) === 0) {
                self.addChild(new WalletPayView(reply), 20);   // ví thiếu ⇒ popup chuyển khoản (J136)
            }
        }, self);
        Netty.shared().sendPackage(SVRCMD.CreateOrder, [pk.goods_id, Cache.sdk_channelId ? Cache.sdk_channelId : gameFrom]);
    },
    openStar: function () {
        var i = this._info, self = this, shop = i.starShop || [];
        var L = this.popup('HÁI SAO ƯỚC', 800, 470, function () { this.openStar(); });
        this.pic('tree/star_header.png', 512, 452, 380, 0, 2, L);
        this.pic('tree/star_wish.png', 404, 420, 30, 30, 4, L);
        this.leftLabel('Điểm Ước: ' + Xmas.num(i.wishPts || 0), 424, 420, 17, cc.color(255, 236, 170), L, 220);
        this.label(i.level >= i.maxLevel ? 'Mỗi lượt tưới = 1 Điểm Ước · giới hạn đổi theo tuần' : 'Cây đạt cấp ' + i.maxLevel + ' thì mỗi lượt tưới = 1 Điểm Ước', 512, 392, 12, cc.color(200, 222, 250), L, 640);
        var n = Math.min(6, shop.length);
        for (var k = 0; k < n; k++) {
            (function (it, x) {
                var out = it.left <= 0, rare = it.cost >= 8, can = !out && (i.wishPts || 0) >= it.cost;
                self.label(it.name, x, 360, 12, cc.color(236, 244, 255), L, 108);
                self.pic(out ? 'tree/card_lock.png' : (rare ? 'tree/card_gold.png' : 'tree/card_ice.png'), x, 262, 0, 160, 2, L);
                if (!out) { var c = self.treward(it.rewards[0] || { type: 1, item_id: 0, amount: 0 }, x, 283, 0.5, L); if (c) Xmas.hideAmount(c); }
                self.label('★ ' + it.cost, x, 202, 14, cc.color(70, 40, 10), L, 90, 8);
                self.label('còn ' + it.left + '/' + it.week + ' tuần', x, 166, 12, out ? cc.color(255, 170, 150) : cc.color(200, 222, 250), L, 110);
                self.tbtn('ĐỔI', x, 132, 92, 38, function () {
                    if (!can) { if (!out) self.setMsg('Không đủ Điểm Ước (cần ' + it.cost + ')'); return; }
                    self.request('XmasTreeExchange', [it.id, 1], function (d) { this.afterAction(d); });
                }, can ? 'blue' : 'grey', L, 15);
            })(shop[k], 512 + (k - (n - 1) / 2) * 118);
        }
    },
    openRank: function () {
        if (this._pending) return;
        this.request('XmasTreeRank', [], function (d) { this._rank = d.rank || { list: [], mine: 0, myActive: 0 }; this.drawRank(); });
    },
    drawRank: function () {
        var i = this._info, self = this, R = this._rank || { list: [] }, list = R.list || [];
        var L = this.popup('BXH GÓP NƯỚC (server)', 860, 490, function () { this.drawRank(); });
        var meId = Number(gamePlayer && gamePlayer.id);
        var per = 7, p = this.pager('rank', list.length, per, 82, L);
        if (!list.length) this.label('Chưa ai góp Nước hoạt động', 380, 300, 16, cc.color(214, 232, 255), L, 400);
        for (var k = p * per; k < Math.min(list.length, p * per + per); k++) {
            (function (q, y) {
                var me = Number(q.pid) === meId;
                self.pic(me ? 'tree/row_me_glow.png' : 'tree/row.png', 380, y, 470, 46, 2, L);
                if (q.rank <= 3) self.pic('tree/medal_' + q.rank + '.png', 168, y, 0, 40, 4, L);
                else self.label('#' + q.rank, 168, y, 16, cc.color(40, 70, 120), L, 50, 5);
                self.leftLabel(q.name + '  Lv' + q.lv, 200, y, 15, me ? cc.color(255, 240, 180) : cc.color(30, 50, 90), L, 300);
                self.rightLabel(Xmas.num(q.active), 600, y, 16, me ? cc.color(255, 240, 180) : cc.color(30, 70, 140), L, 110);
            })(list[k], 418 - (k - p * per) * 48);
        }
        this.label(R.mine ? 'Hạng của bạn: #' + R.mine + ' · ' + Xmas.num(R.myActive) + ' Nước' : 'Bạn chưa có hạng (' + Xmas.num(R.myActive || 0) + ' Nước hoạt động)', 380, 116, 14, cc.color(255, 230, 160), L, 440);
        // Quà cuối mùa
        this.label('QUÀ CUỐI MÙA (thư)', 760, 446, 15, cc.color(255, 226, 150), L, 200);
        var rr = i.rankRewards || [];
        for (var a = 0; a < Math.min(5, rr.length); a++) {
            var r = rr[a], y = 404 - a * 76;
            this.label(r.from === r.to ? 'Top ' + r.from : 'Top ' + r.from + '–' + r.to, 760, y + 22, 13, cc.color(236, 244, 255), L, 180);
            this.rewardRow(r.rewards.slice(0, 3), 760, y - 6, 0.36, 46, L);
            if (r.frame) this.label('+ khung động ' + (r.frame === 910 ? 'Sao Ước' : 'Đèn Thông'), 760, y - 30, 11, cc.color(255, 214, 120), L, 180);
        }
    },
    openRule: function () {
        var i = this._info;
        if (!i || i.phase === 'off') return;
        var L = this.popup('LUẬT CÂY THÔNG ƯỚC NGUYỆN', 820, 500, null);
        var per = Number(i.waterPerTurn) || 10;
        var lines = [
            '• Nhận Nước Tuyết mỗi ngày: đăng nhập, nhiệm vụ ngày, tiêu thể lực, chiến đấu, tưới giúp cùng bang (mỗi nguồn có trần/ngày — xem bảng NƯỚC HÔM NAY).',
            '• ' + per + ' Nước = 1 lượt tưới = EXP cây + 1 món quà theo cấp cây. ' + (i.pityMax || 25) + ' lượt không ra quà hiếm thì lượt kế chắc chắn hiếm.',
            '• Cây lên cấp mở 12 mốc treo trên cây (cấp 5 → ' + i.maxLevel + '): bấm quả châu đang sáng để nhận. Cấp 30: Khung Đèn Thông, cấp 60: Khung Sao Ước Nguyện (khung động vĩnh viễn).',
            '• Sau cấp ' + i.maxLevel + ': mỗi lượt tưới = 1 Điểm Ước, đổi quà ở Hái Sao (giới hạn theo tuần).',
            '• Nước HOẠT ĐỘNG (không tính Nước mua và Nước từ Vé) cộng vào Cây Làng (quà chung cả server — cần tự góp đủ mức) và BXH góp Nước (top 10 nhận quà thư cuối mùa).',
            '• Mua Nước bằng KC hoặc vàng: giá tăng theo lượt trong ngày, tối đa ' + ((i.buy && i.buy.kc && i.buy.kc.max) || 10) + ' lượt mỗi loại, làm mới 05:00.',
            '• Vé Cây Thông: +' + (i.passDaily || 0) + ' Nước/ngày + nhánh quà Vé ở mọi mốc (mua muộn vẫn nhận lại mốc đã qua).',
            '• Hết mùa: Nước còn lại tự tưới, mốc và quà Cây Làng chưa bấm tự nhận.'
        ];
        var body = new cc.LabelTTF(lines.join('\n'), 'Arial', 15, cc.size(740, 0), cc.TEXT_ALIGNMENT_LEFT);
        body.setAnchorPoint(0.5, 1);
        body.setPosition(512, 488);
        body.setColor(cc.color(230, 240, 255));
        L.addChild(body, 3);
        if (body.getContentSize().height > 360) body.setScale(360 / body.getContentSize().height);
        var self = this;
        this.tbtn('ĐÓNG', 512, 82, 160, 48, function () { self.closePop(); }, 'blue', L);
    },
    close: function () {
        if (this._closed) return;
        var hub = this._hub;
        XmasHub.prototype.close.call(this);
        XmasTree.release();
        if (hub && !hub._closed) {
            if (hub.setVisible) hub.setVisible(true);
            hub.request('XmasInfo', []);   // Vé mua / mốc nhận trong cây ⇒ Hub (QUÀ LỄ, chấm đỏ tab) cập nhật
        }
    },
    onExit: function () {
        var hub = this._hub;
        if (hub && !hub._closed && hub.setVisible) hub.setVisible(true);   // rời màn kiểu khác (đổi scene) vẫn trả Hub
        XmasHub.prototype.onExit.call(this);
    }
});
// Danh sách ảnh để nạp TRƯỚC khi dựng (như Xmas.open — Sprite tạo khi texture chưa về bị sai cỡ trên html5).
XmasTree.FILES = (function () {
    var out = [], s = XmasTree.prototype.SIZES;
    for (var k in s) if (s.hasOwnProperty(k) && k.indexOf('tree/') === 0) out.push(Xmas.IMG + k);
    return out;
})();
// Trả ~15 MB texture của cây khi đóng (bài học J424: lag iOS do bộ nhớ texture, không do số node). Lần mở sau nạp lại.
XmasTree.release = function () {
    try {
        for (var k = 0; k < XmasTree.FILES.length; k++) cc.textureCache.removeTextureForKey(XmasTree.FILES[k]);
        XmasTree._loaded = false;
    } catch (e) { cc.log('[xmastree] release: ' + e); }
};
XmasTree.open = function (hub) {
    var go = function () {
        if (hub && hub._closed) return;
        cc.director.getRunningScene().addChild(new XmasTree(hub), 10001);
    };
    if (XmasTree._loaded) { go(); return; }
    Loading.add();
    try {
        cc.loader.load(XmasTree.FILES, function () { Loading.remove(); XmasTree._loaded = true; go(); });
    } catch (e) { Loading.remove(); go(); }
};
