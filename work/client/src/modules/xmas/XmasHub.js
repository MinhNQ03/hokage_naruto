/**
 * J366 Lễ Hội Tuyết Trắng — màn Hub (Lịch Tuyết · Nhiệm Vụ · Tiệm Tất · Vòng Quay · Quà Lễ).
 * Server: handlers/zzz_xmas.js (XmasInfo + lệnh ghi trả lại TOÀN BỘ info ⇒ vẽ lại một lần).
 * Luật cứng rút từ Huyết Nguyệt (docs/design/xmas/BUILD.md):
 *  - KHÔNG dùng cc.Menu: nút = LayerColor trong suốt + touch listener + Xmas.touchHit (nút trong board scale
 *    trên JSB không nhận chạm khi dùng Menu).
 *  - Gói về khi Hub đã đóng ⇒ bỏ qua (this._closed), không đụng node đã free (Invalid Native Object).
 *  - Ảnh thiếu ⇒ vẽ hình thay thế, không để sprite rỗng; chữ dài ⇒ co cỡ chữ (Xmas.fit).
 * Ảnh: res/xmas/ (bộ TẠM từ tools/xmas/gen_hub_art.py; ảnh Gemini thay đúng tên file).
 */
var Xmas = {
    view: null,
    IMG: 'res/xmas/',
    offset: 0,
    // 2.000.000 -> '2tr', 250.000 -> '250k' (nút giá vàng)
    gold: function (v) {
        v = Number(v) || 0;
        if (v >= 1e6) return String(Math.round(v / 1e5) / 10).replace('.', ',') + 'tr';
        if (v >= 1e3) return Math.round(v / 100) / 10 + 'k';
        return String(v);
    },
    num: function (v) { return String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    FILES: ['hub_bg.jpg', 'panel9.png', 'tab_on.png', 'tab_off.png', 'btn_red.png', 'btn_gold.png', 'btn_gray.png',
        'cell_lock.png', 'cell_ready.png', 'cell_done.png', 'cell_big_lock.png', 'cell_big_ready.png', 'cell_big_done.png',
        'bar_bg.png', 'bar_fill.png', 'tick.png', 'lock.png', 'cur_sock.png', 'cur_choco.png', 'icon_lang.png', 'showcase.png', 'rays.png', 'pack_red.png', 'pack_green.png', 'pack_blue.png', 'pack_gold.png', 'mascot.png', 'skin_haku_full.png', 'snow_dot.png', 'snow_flake.png'],
    // Nạp TRƯỚC toàn bộ ảnh rồi mới dựng Hub: Scale9/Sprite tạo khi texture chưa về (html5 nạp async) bị
    // đặt lại kích thước khi ảnh về ⇒ khung sai cỡ ở lần mở đầu (cùng lớp lỗi CoBoss.preload).
    open: function (tab) {
        var self = this, list = [];
        for (var i = 0; i < this.FILES.length; i++) list.push(this.IMG + this.FILES[i]);
        var go = function () {
            if (self.view) self.view.close();
            self.view = new XmasHub(tab);
            cc.director.getRunningScene().addChild(self.view, 10000);
        };
        if (this._loaded) { go(); return; }
        try { cc.loader.load(list, function () { self._loaded = true; go(); }); } catch (e) { go(); }
    },
    flash: function (msg) {
        var scene = cc.director.getRunningScene();
        if (!scene) return;
        // J425f: có NỀN tối (chữ trần từng đè lên chữ của popup bên dưới — ảnh Waydroid "Mua Nước").
        var lb = new cc.LabelTTF(String(msg), 'Arial', 22);
        lb.setColor(cc.color(255, 236, 190));
        lb.enableStroke(cc.color(10, 20, 50), 3);
        var ls = lb.getContentSize(), bw = ls.width + 44, bh = ls.height + 18;
        var box = new cc.Node();
        box.setCascadeOpacityEnabled(true);
        var bg = new cc.LayerColor(cc.color(8, 18, 42, 215), bw, bh);
        bg.setPosition(-bw / 2, -bh / 2);
        box.addChild(bg);
        var line = new cc.LayerColor(cc.color(255, 214, 120, 230), bw, 2);
        line.setPosition(-bw / 2, -bh / 2);
        box.addChild(line);
        box.addChild(lb);
        var k = Math.min(1, cc.winSize.width * 0.9 / bw);
        box.setPosition(cc.winSize.width / 2, cc.winSize.height * 0.7);
        box.setScale(k * 0.85);
        scene.addChild(box, 100001);
        box.runAction(cc.sequence(cc.scaleTo(0.12, k * 1.04), cc.scaleTo(0.08, k), cc.delayTime(1.6), cc.fadeOut(0.45), cc.removeSelf()));
    },
    // Ẩn nhãn "×N" tự vẽ của ActiveItem (khi bảng tự ghi số lượng to, rõ hơn bên cạnh icon).
    hideAmount: function (cell) {
        try {
            var ch = cell ? cell.getChildren() : [];
            for (var i = 0; i < ch.length; i++) {
                var str = ch[i] && ch[i].getString ? String(ch[i].getString()) : '';
                if (str.charAt(0) === '×') ch[i].setVisible(false);
            }
        } catch (e) {}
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
    // Co cỡ chữ cho vừa bề rộng (không tràn khung).
    fit: function (label, maxW) {
        try {
            var size = label.getFontSize();
            while (label.getContentSize().width > maxW && size > 11) { size -= 1; label.setFontSize(size); }
        } catch (e) { /* bỏ qua */ }
        return label;
    },
    itemName: function (r) {
        var t = Number(r.type), id = Number(r.item_id);
        if (t === 3) return 'Vàng';
        if (t === 4 || t === 5) return 'Kim cương';
        var it = Config.item && Config.item[id];
        return it ? it.name : ('Vật phẩm ' + id);
    },
    rewardText: function (list) {
        var out = [];
        for (var i = 0; i < (list || []).length; i++) out.push(Xmas.itemName(list[i]) + ' ×' + Xmas.num(list[i].amount));
        return out.join(', ');
    },
    timeLeft: function (sec) {
        sec = Math.max(0, Math.floor(sec));
        var d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
        return d > 0 ? d + ' ngày ' + h + ' giờ' : (h > 0 ? h + ' giờ ' + m + ' phút' : m + ' phút');
    },
    // Tuyết rơi (code, không plist): 2 lớp xa/gần, tổng <= 100 hạt. Lỗi ở đâu bỏ qua, không bao giờ crash.
    addSnow: function (parent, z, w, h) {
        try {
            if (!parent || parent._xmasSnow) return null;
            var root = new cc.Node();
            // JSB: cc.ParticleSnow không khởi tạo được bằng new + setter (SIGSEGV native, J366 Waydroid) ⇒ native dùng sprite + action.
            if (cc.sys.isNative) {
                var one = function (tex, size, life, op) {
                    var sp = cc.Sprite.create(Xmas.IMG + tex);
                    if (!sp) return;
                    var tw = sp.getContentSize().width || size, x = Math.random() * w, d = life * (0.7 + Math.random() * 0.6), y0 = h * Math.random();
                    sp.setScale(size * (0.6 + Math.random() * 0.8) / tw);
                    sp.setOpacity(Math.round(255 * op));
                    sp.setPosition(x, y0);
                    var fall = function () {
                        sp.setPosition(x, h + 10);
                        sp.runAction(cc.sequence(cc.moveTo(d, cc.p(x + (Math.random() - 0.5) * 60, -10)), cc.callFunc(fall)));
                    };
                    sp.runAction(cc.sequence(cc.moveTo(d * (y0 + 10) / (h + 20), cc.p(x, -10)), cc.callFunc(fall)));
                    root.addChild(sp);
                };
                var flake = function (tex, n, size, life, op) { for (var i = 0; i < n; i++) one(tex, size, life, op); };
                flake('snow_dot.png', 25, 6, 9, 0.55);
                flake('snow_flake.png', 15, 14, 6, 0.9);
                parent.addChild(root, z || 0);
                parent._xmasSnow = root;
                return root;
            }
            var mk = function (tex, n, size, life, speed, op, sway, scl) {
                var p = new cc.ParticleSnow();
                p.setTotalParticles(n);
                p.setTexture(cc.textureCache.addImage(Xmas.IMG + tex));
                p.setPosVar(cc.p(w / 2, 0));
                p.setPosition(w / 2, h + 10);
                p.setGravity(cc.p(sway, -10));
                p.setSpeed(speed); p.setSpeedVar(speed * 0.3);
                p.setAngle(-90); p.setAngleVar(8);
                p.setLife(life); p.setLifeVar(life * 0.2);
                p.setStartSize(size); p.setStartSizeVar(size * 0.4);
                p.setEndSize(size); p.setEndSizeVar(0);
                p.setEmissionRate(n / life);
                p.setStartColor(cc.color(255, 255, 255, Math.round(255 * op)));
                p.setStartColorVar(cc.color(0, 0, 0, 0));
                p.setEndColor(cc.color(255, 255, 255, Math.round(255 * op * 0.6)));
                p.setEndColorVar(cc.color(0, 0, 0, 0));
                p.setStartSpin(0); p.setStartSpinVar(180); p.setEndSpin(scl ? 180 : 0); p.setEndSpinVar(0);
                p.setPositionType(cc.PARTICLE_TYPE_FREE);
                root.addChild(p);
            };
            mk('snow_dot.png', 50, 5, h / 45, 45, 0.55, 0, 0);          // xa: nhỏ, chậm, mờ
            mk('snow_flake.png', 30, 12, h / 80, 80, 0.9, 12, 1);        // gần: lớn hơn, đung đưa nhẹ
            parent.addChild(root, z || 0);
            parent._xmasSnow = root;
            return root;
        } catch (e) { cc.log('Xmas snow: ' + e); return null; }
    },
    // J399 — chạm làng ⇒ bung tuyết (theo bản tham khảo 1.0.3.78 NrNoelLobby: chạm = chùm bung, kéo = rắc thêm).
    // J402 — tối ưu (người chơi báo bấm trễ từ 1.0.7.111; đo Waydroid: +3 ms/chạm trên PC, hạt bung cả SAU màn Ninja/Học thuật):
    //  (1) z TAP_Z=5: trên cảnh làng (scrollView z3, layer_top z4) DƯỚI mọi màn mở trên làng (tagMain ≥ 8: Ninja 10, Học thuật/
    //      Shop 20, …, BaseLayer nuốt chạm) ⇒ màn mở ra tự chặn chạm tới tuyết, hạt không bao giờ vẽ đè giao diện.
    //  (2) hạt = cc.ParticleSystem tạo từ plist (tools/xmas/tap_particles.py; create(plist) an toàn JSB — chỉ new+setter mới
    //      SIGSEGV, J366), POOL dùng lại: mỗi chạm = setPosition + resetSystem (C++ mô phỏng), 0 sprite/action JS, 0 rác GC.
    //  Không tạo được hạt (gói nóng thiếu plist…) ⇒ dự phòng sprite+action cũ, 6 hạt/chạm.
    TAP_MAX: 90,
    TAP_Z: 5,
    TAP_POOL: 6,
    TAP_FILES: ['tap_burst.plist', 'tap_spark.plist', 'tap_trail.plist', 'tap_flake.png', 'tap_sparkle.png'],
    addTapSnow: function (parent) {
        try {
            if (!parent || parent._xmasTap) return null;
            var root = new cc.Node(), self = this, last = null, fx = null, bi = 0, trailOn = false;
            parent.addChild(root, this.TAP_Z);
            parent._xmasTap = root;
            var alive = function () { return !cc.sys.isObjectValid || cc.sys.isObjectValid(root); };
            // dựng pool LƯỜI ở lần chạm đầu (không tốn gì lúc vào làng nếu người chơi không chạm). Web: plist phải có trong cc.loader.
            var build = function () {
                if (fx) return fx;
                fx = { ok: false };
                var mk = function (name) {
                    var ps = cc.ParticleSystem.create(self.IMG + name);
                    if (!ps) throw new Error('no ' + name);
                    ps.stopSystem();
                    root.addChild(ps);
                    return ps;
                };
                var go = function () {
                    try {
                        if (!alive()) return;
                        var b = [], s = [], i;
                        for (i = 0; i < self.TAP_POOL; i++) {
                            b.push(mk('tap_burst.plist')); b[i].setEmissionRate(2000);   // cả chùm ra trong khung đầu (duration 0.05)
                            s.push(mk('tap_spark.plist')); s[i].setEmissionRate(2000);
                        }
                        fx.burst = b; fx.spark = s; fx.trail = mk('tap_trail.plist'); fx.ok = true;
                    } catch (e) { cc.log('Xmas tap fx: ' + e); fx.ok = false; fx.fallback = true; }
                };
                if (!cc.sys.isNative && !cc.loader.getRes(self.IMG + 'tap_burst.plist')) {
                    var list = self.TAP_FILES.map(function (f) { return self.IMG + f; });
                    try { cc.loader.load(list, function () { go(); }); } catch (e) { fx.fallback = true; }
                } else go();
                return fx;
            };
            var burst = function (p) {
                var f = build();
                if (f.ok) {
                    var k = bi; bi = (bi + 1) % f.burst.length;
                    f.burst[k].setPosition(p); f.burst[k].resetSystem();
                    f.spark[k].setPosition(p); f.spark[k].resetSystem();
                } else if (f.fallback && alive()) {
                    for (var i = 0; i < 6 && root.getChildrenCount() < self.TAP_MAX; i++) self._tapFlake(root, p, i === 0);
                }
            };
            var stopTrail = function () { if (trailOn && fx && fx.ok) { trailOn = false; try { fx.trail.stopSystem(); } catch (e) { /* */ } } };
            cc.eventManager.addListener(cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: false,
                onTouchBegan: function (t) {
                    try { last = root.convertToNodeSpace(t.getLocation()); burst(last); } catch (e) { /* */ }
                    return true;
                },
                onTouchMoved: function (t) {
                    try {
                        var p = root.convertToNodeSpace(t.getLocation());
                        if (fx && fx.ok) {
                            if (!trailOn) { if (last && cc.pDistance(p, last) < 12) return; trailOn = true; fx.trail.setPosition(p); fx.trail.resetSystem(); }
                            else fx.trail.setPosition(p);
                        } else if (!last || cc.pDistance(p, last) >= 45) { last = p; if (fx && fx.fallback && root.getChildrenCount() < self.TAP_MAX) self._tapFlake(root, p, false); }
                    } catch (e) { /* */ }
                },
                onTouchEnded: function () { stopTrail(); },
                onTouchCancelled: function () { stopTrail(); }
            }), root);
            // dựng pool sẵn 2 s sau khi vào làng (khung hình rảnh) ⇒ lần chạm ĐẦU cũng không giật (đo: dựng lúc chạm = 37 ms/1 lần)
            try { root.scheduleOnce(function () { try { build(); } catch (eB) { /* */ } }, 2); } catch (eS) { /* */ }
            return root;
        } catch (e) { cc.log('Xmas tap snow: ' + e); return null; }
    },
    // một hạt: bung ra theo hướng ngẫu nhiên (lệch lên) rồi rơi đung đưa, xoay, mờ dần; hạt đầu chùm = ánh lấp lánh
    _tapFlake: function (root, p, spark) {
        var sp = cc.Sprite.create(this.IMG + (spark ? 'tap_sparkle.png' : (Math.random() < 0.7 ? 'tap_flake.png' : 'snow_dot.png')));
        if (!sp) return;
        var tw = sp.getContentSize().width || 24;
        sp.setPosition(p);
        if (spark) {
            sp.setScale(36 / tw);
            sp.setOpacity(230);
            sp.runAction(cc.sequence(cc.spawn(cc.scaleTo(0.35, 80 / tw), cc.fadeOut(0.35)), cc.removeSelf()));
            root.addChild(sp, 1);
            return;
        }
        var size = 9 + Math.random() * 13, a = Math.PI * (0.05 + Math.random() * 0.9) + (Math.random() < 0.25 ? Math.PI : 0);
        var r = 30 + Math.random() * 45, dx = Math.cos(a) * r, dy = Math.sin(a) * r * 0.8;
        var t2 = 1.4 + Math.random() * 1.0, fallY = -(90 + Math.random() * 110), sway = (Math.random() - 0.5) * 70;
        sp.setScale(size / tw);
        sp.setRotation(Math.random() * 360);
        sp.setOpacity(0);
        sp.runAction(cc.sequence(
            cc.spawn(cc.moveBy(0.3, cc.p(dx, dy)).easing(cc.easeOut(2.5)), cc.fadeTo(0.12, 240)),
            cc.spawn(cc.moveBy(t2, cc.p(sway, fallY)), cc.rotateBy(t2, (Math.random() < 0.5 ? -1 : 1) * (90 + Math.random() * 180)),
                cc.sequence(cc.delayTime(t2 * 0.45), cc.fadeOut(t2 * 0.55))),
            cc.removeSelf()));
        root.addChild(sp);
    },
    removeSnow: function (parent) {
        try { if (parent && parent._xmasSnow) { parent._xmasSnow.removeFromParent(true); parent._xmasSnow = null; } } catch (e) { /* */ }
    },
    // Icon làng: hỏi XmasInfo (lệnh đọc) một lần; phase khác off mới hiện.
    // J469: icon tạo NGAY từ RuleVars (xmas_on/xmas_min_lv, có trước khi vào làng) — như Huyết Nguyệt, không chờ XmasInfo.
    // XmasInfo chỉ còn lo chấm đỏ: gói mất/về chậm không làm mất icon.
    entryOn: function () {
        return Number(CoBoss.rv('xmas_on', 0)) === 1 && Number(gamePlayer.team_lv) >= Number(CoBoss.rv('xmas_min_lv', 0));
    },
    // Gọi mỗi khung (MainScene.updateZhuanPanPos): chưa có icon trên hàng hiện tại ⇒ gắn.
    ensureEntry: function (layer) {
        var host = layer && layer.zhuangPanMenu;
        if (!host || host._xmasEntry || host._xmasFail || !this.entryOn()) return;
        try {
            this.addEntry(layer, host);
            this.addSnow(layer, 3, cc.winSize.width, cc.winSize.height);
            this.addTapSnow(layer);
            this.refreshEntry(host, false);
        } catch (e) { host._xmasFail = true; cc.log('Xmas entry: ' + e); }
    },
    // Quay lại làng ⇒ làm mới chấm đỏ.
    installEntry: function (layer) {
        var host = layer && layer.zhuangPanMenu;
        if (host && host._xmasEntry) this.refreshEntry(host, false);
        else this.ensureEntry(layer);
    },
    addEntry: function (layer, host) {
        if (host._xmasEntry) return;
        var children = host.getChildren();
        for (var i = 0; i < children.length; i++) children[i].setPositionX(children[i].getPositionX() + 105);
        var mk = function (pressed) {
            var sp = cc.Sprite.create();
            sp.setContentSize(cc.size(100, 100));
            var art = null;
            try { var tex = cc.textureCache.addImage(Xmas.IMG + 'icon_lang.png'); if (tex) art = cc.Sprite.create(tex); } catch (e) { art = null; }
            if (art) { art.setPosition(50, 52); sp.addChild(art); }
            else { var dn = cc.DrawNode.create(); dn.drawDot(cc.p(50, 52), 42, cc.color(40, 90, 170)); sp.addChild(dn); }
            var lb = new cc.LabelTTF('LỄ HỘI TUYẾT', 'Arial', 14);
            lb.setPosition(50, 16);
            lb.setColor(cc.color(255, 240, 200));
            lb.enableStroke(cc.color(14, 26, 70), 2);
            sp.addChild(lb);
            if (pressed) sp.setColor(cc.color(185, 185, 185));
            return sp;
        };
        var item = new cc.MenuItemSprite(mk(false), mk(true), function () { Xmas.open(); }, layer);
        item.setPosition(0, 0);
        item.setScale(0.8);
        host.addChild(item);
        host._xmasEntry = item;
        // J425e: chấm đỏ = ĐÚNG ảnh của Điểm danh/Hoạt động (UiRes.icon_red, góc trên phải như mark_sign_in).
        var dot = NumUnit.initImage(85, 85, UiRes.icon_red, item, 10);
        if (dot) dot.setVisible(false);
        this._entryDot = dot;
        this._entryHost = host;
        var self = this;
        host.schedule(function () { self.refreshEntry(host, true); }, 300);   // 05:00 làm mới ngày, Nước sau trận… khi đứng ở làng
    },
    // Hỏi lại XmasInfo cho chấm đỏ (lệnh đọc). Một lần/lượt, cách nhau ≥ 15 s; không hỏi khi Hub đang mở (Hub tự báo noteInfo).
    refreshEntry: function (host, periodic) {
        if (!host || !host._xmasEntry || this.view) return;
        var now = Date.now();
        if (host._xmasRefreshing && now - host._xmasRefAt < 15000) return;   // gói trả lời mất ⇒ hết 15 s được hỏi lại
        if (!Netty.shared().isConnected()) return;
        if (!periodic && host._xmasRefAt && now - host._xmasRefAt < 15000) return;
        host._xmasRefAt = now;
        host._xmasRefreshing = true;
        var self = this;
        EventDispatcher.shared().removeListenerByDelgate(host, 'XmasInfo');
        EventDispatcher.shared().addListener('XmasInfo', function (cmd, packet) {
            EventDispatcher.shared().removeListenerByDelgate(host, 'XmasInfo');
            host._xmasRefreshing = false;
            if (pkgReader.getPkgError(packet)) return;
            self.noteInfo((packet && packet.data) || {});
        }, host);
        Netty.shared().sendPackage('XmasInfo', []);
    },
    // Chấm đỏ của TỪNG tab — MỘT nguồn cho tab trong Hub và icon ngoài làng (ngoài đỏ ⇔ trong có tab đỏ).
    tabRed: function (i, k) {
        if (!i || i.phase === 'off') return false;
        var any = function (list) { for (var j = 0; j < (list || []).length; j++) if (list[j].state === 1) return true; return false; };
        if (k === 'cal') return any(i.calendar);
        if (k === 'task') return any(i.tasks) || !!(i.task_all && i.task_all.state === 1);
        if (k === 'wheel') return !!i.wheel && any(i.wheel.milestones);
        if (k === 'race') { var w = (i.race_me && i.race_me.weeks) || []; for (var n = 0; n < w.length; n++) if (any(w[n].ms)) return true; return false; }
        if (k === 'gift') return !!i.recharge && any(i.recharge.tiers);
        if (k === 'tree') return !!(i.tree && i.tree !== 'off' && i.tree_red && typeof XmasTree !== 'undefined');
        return false;
    },
    anyRed: function (i) {
        var keys = ['cal', 'task', 'wheel', 'race', 'gift', 'tree'];
        for (var n = 0; n < keys.length; n++) if (this.tabRed(i, keys[n])) return true;
        return false;
    },
    // Mọi XmasInfo (và kết quả lệnh Xmas* trả info đầy đủ) ⇒ cập nhật chấm đỏ icon làng.
    noteInfo: function (d) {
        if (!d || !d.phase) return;
        var dot = this._entryDot;
        if (!dot) return;
        try {
            if (cc.sys.isNative && cc.sys.isObjectValid && !cc.sys.isObjectValid(dot)) { this._entryDot = null; return; }   // menu làng đã dựng lại
            dot.setVisible(this.anyRed(d));
        } catch (e) { this._entryDot = null; }
    }
};

var XmasHub = BaseLayer.extend({
    // J425d: 'tree' = mở màn RIÊNG Cây Thông Ước Nguyện (XmasTree.js), chỉ hiện khi XmasInfo.tree có pha (server mới).
    TABS: [['cal', 'LỊCH TUYẾT'], ['task', 'NHIỆM VỤ'], ['shop', 'TIỆM TẤT'], ['wheel', 'VÒNG QUAY'], ['gift', 'QUÀ LỄ'], ['race', 'ĐUA TUYẾT'], ['tree', 'CÂY THÔNG']],
    BOARD_W: 1024, BOARD_H: 576,
    // Kích thước GỐC ảnh (sprite mới tạo có width 0 khi texture chưa nạp ⇒ không chia cho width).
    SIZES: { 'hub_bg.jpg': [1024, 576], 'tab_on.png': [180, 58], 'tab_off.png': [180, 58],
        'btn_red.png': [220, 64], 'btn_gold.png': [220, 64], 'btn_gray.png': [220, 64],
        'cell_lock.png': [120, 140], 'cell_ready.png': [120, 140], 'cell_done.png': [120, 140],
        'cell_big_lock.png': [120, 140], 'cell_big_ready.png': [120, 140], 'cell_big_done.png': [120, 140],
         'tick.png': [64, 64], 'lock.png': [48, 48],
        'cur_sock.png': [80, 80], 'cur_choco.png': [80, 80],
        'pack_red.png': [186, 220], 'pack_green.png': [186, 220], 'pack_blue.png': [186, 220], 'pack_gold.png': [186, 220], 'mascot.png': [300, 400], 'panel9.png': [300, 200],
        'showcase.png': [360, 150], 'skin_haku_full.png': [182, 420], 'rays.png': [256, 256] },

    ctor: function (tab) {
        this._tab = tab || 'cal';
        this._info = null;
        this._msg = 'Đang tải…';
        this._pending = false;
        this._closed = false;
        this._super();
    },
    initLayer: function () {
        this._super();
        this.drawShell();
        this.request('XmasInfo', []);
        this.schedule(this.tick, 1);
    },

    // ---------- vẽ cơ bản ----------
    pic: function (name, x, y, w, h, z, parent) {
        var sp = null;
        try { var tex = cc.textureCache.addImage(Xmas.IMG + name); if (tex) sp = cc.Sprite.create(tex); } catch (e) { sp = null; }
        if (!sp) return null;
        var nat = this.SIZES[name] || [sp.width || 1, sp.height || 1];
        var sx = w ? w / nat[0] : (h ? h / nat[1] : 1);
        var sy = h ? h / nat[1] : sx;
        sp.setScale(sx, sy);
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, z || 0);
        return sp;
    },
    panel: function (x, y, w, h, z, parent) {
        var sp = null;
        // Hàng MỎNG (< 130 px): khung có hoa văn góc ~60 px không cắt 9 mảnh được ⇒ dải tối + viền vàng mảnh.
        if (h < 130) {
            var strip = new cc.Node();
            strip.setPosition(x, y);
            var dn = new cc.DrawNode();
            var pts = [cc.p(-w / 2, -h / 2), cc.p(w / 2, -h / 2), cc.p(w / 2, h / 2), cc.p(-w / 2, h / 2)];
            dn.drawPoly(pts, cc.color(12, 26, 62, 215), 1.5, cc.color(226, 180, 90, 255));
            strip.addChild(dn);
            (parent || this._content).addChild(strip, z || 0);
            return strip;
        }
        try { sp = cc.Scale9Sprite.create(Xmas.IMG + 'panel9.png'); } catch (e) { sp = null; }
        if (sp) {
            try { sp.setCapInsets(cc.rect(64, 64, 172, 72)); sp.setContentSize(w, h); } catch (e2) { sp.setScale(w / 300, h / 200); }
            sp.setPosition(x, y);
        } else {
            sp = new cc.LayerColor(cc.color(18, 34, 76, 235), w, h);
            sp.setIgnoreAnchorPointForPosition(false);
            sp.setAnchorPoint(0.5, 0.5);
            sp.setPosition(x, y);
        }
        (parent || this._content).addChild(sp, z || 0);
        return sp;
    },
    label: function (text, x, y, size, color, parent, maxW, z) {
        var n = new cc.LabelTTF(String(text), 'Arial', size || 17);
        n.setPosition(x, y);
        n.setColor(color || cc.color(236, 244, 255));
        try { n.enableStroke(cc.color(8, 16, 44), 2); } catch (e) { /* html5 cũ */ }
        if (maxW) Xmas.fit(n, maxW);
        (parent || this._content).addChild(n, z || 6);
        return n;
    },
    // Nút: ảnh + nhãn + vùng chạm LayerColor (KHÔNG cc.Menu). kind: red | gold | gray.
    button: function (text, x, y, w, h, cb, kind, parent) {
        var self = this;
        var node = new cc.Node();
        node.setPosition(x, y);
        node._xmasBtn = text;
        (parent || this._content).addChild(node, 8);
        var file = kind === 'gold' ? 'btn_gold.png' : (kind === 'gray' ? 'btn_gray.png' : 'btn_red.png');
        var bg = this.pic(file, 0, 0, w, h, 0, node);
        if (!bg) {
            var c = kind === 'gold' ? cc.color(230, 170, 60) : (kind === 'gray' ? cc.color(100, 108, 124) : cc.color(196, 40, 52));
            var lc = new cc.LayerColor(c, w, h);
            lc.setIgnoreAnchorPointForPosition(false); lc.setAnchorPoint(0.5, 0.5);
            node.addChild(lc, 0);
        }
        if (text) {
            var lb = new cc.LabelTTF(text, 'Arial', Math.max(13, Math.min(20, Math.floor(h * 0.42))));
            lb.setColor(kind === 'gold' ? cc.color(70, 30, 6) : cc.color(255, 246, 226));
            try { if (kind !== 'gold') lb.enableStroke(cc.color(60, 8, 12), 2); } catch (e) { /* */ }
            Xmas.fit(lb, w - 14);
            node.addChild(lb, 3);
        }
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), w, h);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        node.addChild(hit, 5);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function (touch) {
                if (self._closed || !Xmas.touchHit(hit, touch)) return false;
                node.setScale(0.94);
                return true;
            },
            onTouchEnded: function (touch) {
                node.setScale(1);
                if (self._closed || !Xmas.touchHit(hit, touch)) return;
                if (typeof cb === 'function') cb.call(self);
            },
            onTouchCancelled: function () { node.setScale(1); }
        }), hit);
        return node;
    },
    reward: function (r, x, y, scale, parent) {
        var data = { type: Number(r.type) === 5 ? 4 : Number(r.type), item_id: Number(r.item_id), amount: Number(r.amount) };
        var cell = null;
        try { cell = new ActiveItem(data); } catch (e) { cell = null; }
        if (!cell) {
            this.label(Xmas.itemName(r) + ' ×' + Xmas.num(r.amount), x, y, 14, null, parent, 110);
            return null;
        }
        // ActiveItem là cc.Layer cỡ màn hình: điểm neo giữa màn ⇒ thu nhỏ bị trôi. Neo (0,0) = tâm icon.
        cell.setAnchorPoint(0, 0);
        cell.setPosition(x, y);
        cell.setScale(scale || 0.8);
        (parent || this._content).addChild(cell, 7);
        return cell;
    },
    // Thanh tiến độ: ảnh giữ tỉ lệ gốc ⇒ kéo giãn 9 mảnh theo chiều ngang (2 đầu tròn không méo).
    bar9: function (name, x, y, w, h, z, parent) {
        var sp = null;
        try {
            sp = cc.Scale9Sprite.create(Xmas.IMG + name);
            var cs = sp.getContentSize(), cap = Math.min(Math.floor(cs.width / 2) - 1, Math.floor(cs.height * 0.7));
            sp.setCapInsets(cc.rect(cap, 0, Math.max(1, cs.width - 2 * cap), cs.height));
            sp.setContentSize(Math.max(w, 2 * cap + 2), cs.height);
            sp.setScale(1, h / cs.height);
        } catch (e) { sp = null; }
        if (!sp) return null;
        sp.setAnchorPoint(0, 0.5);
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, z || 2);
        return sp;
    },
    // Rãnh tự vẽ (rãnh ảnh trùng màu nền hàng ⇒ vô hình) + phần tô sọc kẹo (ảnh Gemini, 9 mảnh).
    bar: function (x, y, w, h, ratio, parent) {
        var dn = new cc.DrawNode(), l = x - w / 2, b = y - h / 2 - 2, t = y + h / 2 + 2;
        dn.drawPoly([cc.p(l, b), cc.p(l + w, b), cc.p(l + w, t), cc.p(l, t)], cc.color(6, 12, 32, 235), 1.5, cc.color(236, 192, 96, 255));
        (parent || this._content).addChild(dn, 2);
        ratio = Math.max(0, Math.min(1, ratio || 0));
        if (ratio > 0.001) {
            var fw = Math.max(h * 1.6, (w - 6) * ratio);
            if (!this.bar9('bar_fill.png', l + 3, y, fw, h, 3, parent)) {
                var lf = new cc.LayerColor(cc.color(250, 190, 70), fw, h); lf.setPosition(l + 3, y - h / 2); (parent || this._content).addChild(lf, 3);
            }
        }
    },


    // Trục mốc chia ĐỀU (mốc 10/30 hay 25$/2500$ không đè chữ): x của mốc thứ k và tỉ lệ thanh theo đoạn.
    track: function (vals, cur, x0, w) {
        var n = vals.length, xs = [], ratio = 0;
        for (var k = 0; k < n; k++) xs.push(x0 + w * (k + 1) / n);
        for (var j = 0; j < n; j++) {
            var lo = j === 0 ? 0 : vals[j - 1], hi = vals[j];
            if (cur >= hi) { ratio = (j + 1) / n; continue; }
            ratio = (j + Math.max(0, cur - lo) / Math.max(1, hi - lo)) / n;
            break;
        }
        return { xs: xs, ratio: Math.min(1, ratio) };
    },

    // ---------- điểm nhấn: tia sáng xoay, bệ trưng quà, nhấp nháy ----------
    rays: function (x, y, size, z, parent) {
        var r = this.pic('rays.png', x, y, size, size, z || 1, parent);
        if (!r) return null;
        try { r.setBlendFunc(cc.SRC_ALPHA, cc.ONE); } catch (e) { /* engine cũ: trộn thường */ }
        r.runAction(cc.repeatForever(cc.rotateBy(10, 360)));
        return r;
    },
    pulse: function (node, amp) {
        if (!node) return node;
        var a = amp || 1.07, s0 = node.getScale();
        node.runAction(cc.repeatForever(cc.sequence(cc.scaleTo(0.55, s0 * a), cc.scaleTo(0.55, s0))));
        return node;
    },
    bob: function (node) {
        if (!node) return node;
        node.runAction(cc.repeatForever(cc.sequence(cc.moveBy(1.1, cc.p(0, 6)).easing(cc.easeSineInOut()), cc.moveBy(1.1, cc.p(0, -6)).easing(cc.easeSineInOut()))));
        return node;
    },
    // Ảnh đầu ninja (skin) — thử đủ kiểu tên sprite (bài học J279b6: id trần ⇒ sprite rỗng).
    heroHead: function (heroId, x, y, box, parent) {
        var h = Config.hero && Config.hero[heroId], sp = null;
        var names = h ? ['#head_' + h.icon + '.jpg', '#head_' + h.icon + '.png'] : [];
        for (var k = 0; k < names.length && !sp; k++) {
            try { if (cc.spriteFrameCache.getSpriteFrame(names[k].slice(1))) sp = cc.Sprite.create(names[k]); } catch (e) { sp = null; }
        }
        if (!sp) return null;
        sp.setScale(box / Math.max(sp.width || box, sp.height || box));
        sp.setPosition(x, y);
        (parent || this._content).addChild(sp, 8);
        return sp;
    },
    // Ô TRƯNG BÀY quà đỉnh: tia sáng xoay + bệ + quà nhấp nhô + tên. what = {reward} | {skin:[heroId]} | {text}
    showcase: function (x, y, title, what, sub) {
        this.rays(x, y + 70, 250, 1);
        this.pic('showcase.png', x, y - 10, 220, 92, 2);
        var holder = new cc.Node();
        holder.setPosition(x, y + 66);
        this._content.addChild(holder, 7);
        var shown = null;
        if (what.skin) {
            shown = Number(what.skin[0]) === 10190 ? this.pic('skin_haku_full.png', 0, 8, 0, 148, 1, holder) : null;   // Haku Đêm Tuyết: tranh toàn thân
            if (!shown) shown = this.heroHead(what.skin[0], 0, 0, 96, holder);
            if (!shown) shown = this.label('SKIN', 0, 0, 26, cc.color(255, 220, 140), holder);
        } else if (what.reward) shown = this.reward(what.reward, 0, 6, 1.15, holder);
        this.bob(holder);
        var t = this.label(title, x, y + 142, 18, cc.color(255, 228, 150), null, 220, 8);
        try { t.enableStroke(cc.color(110, 20, 20), 3); } catch (e) { /* */ }
        if (sub) this.label(sub, x, y - 62, 14, cc.color(210, 230, 255), null, 230, 8);
        return holder;
    },
    // Hiển thị quà "đại diện" của một dòng: ưu tiên món KHÔNG phải Tất (để 14 ô lịch không cùng một icon).
    mainReward: function (rows) {
        var sock = this._info && this._info.socks_id;
        for (var k = 0; k < (rows || []).length; k++) if (Number(rows[k].item_id) !== Number(sock)) return rows[k];
        return (rows || [])[0];
    },

    drawShell: function () {
        var self = this;
        var dim = new cc.LayerColor(cc.color(4, 8, 20, 210), cc.winSize.width, cc.winSize.height);
        this.addChild(dim, 0);
        Xmas.blockTouch(dim);
        var board = this._board = new cc.Node();
        Xmas.auditRoot = board;
        board.setContentSize(this.BOARD_W, this.BOARD_H);
        board.setAnchorPoint(0.5, 0.5);
        board.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
        board.setScale(Math.min(cc.winSize.width / this.BOARD_W, cc.winSize.height / this.BOARD_H) * 0.98);
        this.addChild(board, 1);
        if (!this.pic('hub_bg.jpg', 512, 288, 1024, 576, 0, board)) {
            var g = new cc.LayerGradient(cc.color(10, 18, 44), cc.color(40, 78, 140));
            g.setContentSize(1024, 576);
            board.addChild(g, 0);
        }
        Xmas.addSnow(board, 2, 1024, 576);
        var title = this.label('LỄ HỘI TUYẾT TRẮNG', 512, 548, 32, cc.color(255, 236, 170), board, 520, 6);
        try { title.enableStroke(cc.color(120, 14, 24), 4); } catch (e) { /* */ }
        this._sub = this.label(' ', 512, 518, 15, cc.color(206, 230, 255), board, 520, 6);
        // tiền mùa (góc trái trên)
        this._curNode = new cc.Node();
        board.addChild(this._curNode, 6);
        this.button('?', 920, 546, 46, 42, function () { this.openRule(); }, 'gold', board);
        this.button('X', 978, 546, 46, 42, function () { this.close(); }, 'red', board);
        // tab dọc bên trái
        this._tabBtns = {};
        // 7 tab: bước 58 (cũ 64 cho 6 tab) ⇒ tab cuối y=108, không đè linh vật (y 2..86).
        for (var i = 0; i < this.TABS.length; i++) this._tabBtns[this.TABS[i][0]] = this.tabButton(this.TABS[i][0], this.TABS[i][1], 96, 456 - i * 58);
        this.panel(606, 262, 812, 446, 1, board);
        var mascot = this.pic('mascot.png', 96, 44, 0, 84, 2, board);
        if (mascot) this.bob(mascot);
        this._msgLabel = this.label(' ', 606, 24, 16, cc.color(255, 214, 140), board, 780, 9);
        this._content = new cc.Node();
        board.addChild(this._content, 3);
    },
    tabButton: function (key, text, x, y) {
        var self = this, board = this._board;
        var off = this.pic('tab_off.png', x, y, 172, 54, 2, board);
        var on = this.pic('tab_on.png', x, y, 172, 54, 3, board);
        if (on) on.setVisible(false);
        var txt = this.label(text, x, y, 19, cc.color(226, 236, 255), board, 150, 5);
        var dot = new cc.DrawNode();
        dot.drawDot(cc.p(x + 76, y + 20), 8, cc.color(240, 50, 50));
        dot.setVisible(false);
        board.addChild(dot, 6);
        var hit = new cc.LayerColor(cc.color(0, 0, 0, 0), 172, 54);
        hit.setIgnoreAnchorPointForPosition(false);
        hit.setAnchorPoint(0.5, 0.5);
        hit.setPosition(x, y);
        board.addChild(hit, 7);
        if (key === 'tree') { if (off) off.setVisible(false); txt.setVisible(false); hit.setVisible(false); }   // hiện khi có XmasInfo.tree
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function (touch) {
                if (self._closed || !Xmas.touchHit(hit, touch)) return false;
                if (key === 'tree') { XmasTree.open(self); return true; }   // màn riêng, Hub giữ tab đang xem
                self._tab = key;
                if (key === 'race') self.loadRace();
                self.render();
                return true;
            }
        }), hit);
        return { on: on, off: off, txt: txt, dot: dot, hit: hit };
    },

    // ---------- lệnh ----------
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
            if (pkgReader.getPkgError(packet)) {
                self.setMsg((packet && packet.msg) || 'Không thực hiện được.');
                return;
            }
            var d = (packet && packet.data) || {};
            if (cmd.indexOf('Xmas') === 0 && d.phase) {
                if (d.now) Xmas.offset = Number(d.now) * 1000 - Date.now();
                self._info = d;
                if (cmd.indexOf('XmasTree') !== 0) Xmas.noteInfo(d);   // nhận quà xong ⇒ chấm đỏ ngoài làng tắt ngay
                self._msg = '';
                if (d.got && d.got.length) self.showGot(d.got, d.skin);
                self.render();
            }
            if (cb) cb.call(self, d);
        }, this);
        Netty.shared().sendPackage(cmd, args || []);
        this.scheduleOnce(timeout, 12);
    },
    setMsg: function (t) { this._msg = t || ''; if (this._msgLabel) { this._msgLabel.setString(this._msg || ' '); Xmas.fit(this._msgLabel, 780); } },
    showGot: function (got, skin) {
        var t = 'Nhận: ' + Xmas.rewardText(got);
        if (skin === 1) t += ' + Skin Haku – Đêm Tuyết!';
        if (skin === 2) t += ' · Skin Haku được GIỮ CHỖ, tự nhận khi Skin mở';
        Xmas.flash(t);
    },
    tick: function () {
        if (!this._info || !this._sub) return;
        var now = (Date.now() + Xmas.offset) / 1000, i = this._info, t = '';
        if (i.phase === 'teaser') t = 'Mở sau ' + Xmas.timeLeft(i.open_at - now);
        else if (i.phase === 'open') t = 'Còn ' + Xmas.timeLeft(i.end_at - now) + ' · Tiệm mở tới ' + Xmas.timeLeft(i.shop_end_at - now);
        else if (i.phase === 'shop') t = 'Lễ Hội đã kết thúc · Tiệm Tất còn ' + Xmas.timeLeft(i.shop_end_at - now);
        else t = 'Lễ Hội đã kết thúc';
        this._sub.setString(t);
    },

    // ---------- render ----------
    render: function () {
        if (!this._content || this._closed) return;
        this._content.removeAllChildren(true);
        var i = this._info;
        for (var k in this._tabBtns) {
            if (!this._tabBtns.hasOwnProperty(k)) continue;
            var b = this._tabBtns[k], on = k === this._tab;
            if (k === 'tree') {
                var show = !!(i && i.tree && i.tree !== 'off' && typeof XmasTree !== 'undefined');
                if (b.off) b.off.setVisible(show);
                b.txt.setVisible(show); b.hit.setVisible(show); b.dot.setVisible(show && Xmas.tabRed(i, 'tree'));
                if (show) b.txt.setColor(cc.color(200, 255, 210));
                continue;
            }
            if (b.on) b.on.setVisible(on);
            b.txt.setColor(on ? cc.color(255, 240, 200) : cc.color(200, 216, 244));
            b.dot.setVisible(!!(i && this.hasRed(k)));
        }
        this.setMsg(this._msg);
        this.renderCurrency();
        if (!i) return;
        if (i.phase === 'off') { this.label('Lễ Hội Tuyết Trắng chưa mở', 606, 262, 26); return; }
        this.tick();
        if (this._tab === 'cal') this.renderCal();
        else if (this._tab === 'task') this.renderTask();
        else if (this._tab === 'shop') this.renderShop();
        else if (this._tab === 'wheel') this.renderWheel();
        else if (this._tab === 'race') this.renderRace();
        else this.renderGift();
    },
    // chấm đỏ: có thứ nhận được ngay
    hasRed: function (k) { return Xmas.tabRed(this._info, k); },   // J425e: dùng chung với icon làng (Đua Tuyết: MỌI tuần còn quà)
    renderCurrency: function () {
        var c = this._curNode;
        if (!c) return;
        c.removeAllChildren(true);
        var i = this._info || {};
        var put = function (self, img, val, x) {
            var ic = self.pic(img, x, 548, 32, 32, 1, c);
            self.label(Xmas.num(val), x + 46, 548, 18, cc.color(255, 240, 210), c, 70);
        };
        put(this, 'cur_sock.png', i.socks, 40);
        put(this, 'cur_choco.png', i.choco, 160);
        if (i.ice_id && this._tab === 'shop') {   // J410: Băng Tinh (chỉ ở tab Tiệm — hết chỗ ở các tab khác)
            this.reward({ type: 1, item_id: i.ice_id, amount: 1 }, 262, 532, 0.42, c);
            this.label(Xmas.num(i.ice), 322, 548, 18, cc.color(190, 235, 255), c, 70);
        }
    },

    // --- LỊCH TUYẾT: 14 ô, ô n mở khi đã đăng nhập n ngày trong mùa ---
    renderCal: function () {
        var i = this._info, self = this;
        this.label('Đã đăng nhập ' + Math.min(14, i.days) + '/14 ngày', 606, 466, 19, cc.color(255, 236, 190), null, 600);
        this.label('lỡ ngày không mất ô', 606, 444, 13, cc.color(190, 210, 240), null, 400);
        for (var n = 0; n < i.calendar.length; n++) {
            (function (c, idx) {
                var col = idx % 7, row = Math.floor(idx / 7);
                var x = 262 + col * 115, y = 330 - row * 186;
                var st = c.state === 2 ? 'done' : (c.state === 1 ? 'ready' : 'lock');
                if (st === 'ready') self.rays(x, y + 10, 190, 1);
                var cellPic = self.pic((c.big ? 'cell_big_' : 'cell_') + st + '.png', x, y, 108, 126, 2);
                if (!cellPic) self.panel(x, y, 108, 126, 2);
                if (st === 'ready') self.pulse(cellPic, 1.04);
                self.label('NGÀY ' + c.day, x, y + 74, 15, c.big ? cc.color(255, 214, 110) : cc.color(236, 244, 255), null, 100);
                var rw = self.mainReward(c.rewards);
                if (rw && st !== 'lock') self.reward(rw, x, y + 2, 0.62);
                else if (rw) { var ic = self.reward(rw, x, y + 2, 0.55); if (ic) ic.setOpacity(150); }
                if (c.rewards.length > 1) self.label('+' + (c.rewards.length - 1), x + 40, y + 44, 13, cc.color(255, 236, 170), null, 40);
                if (st === 'ready') self.pulse(self.button('NHẬN', x, y - 80, 92, 34, function () { this.request('XmasClaimDay', [c.day]); }, 'gold'), 1.06);
            })(i.calendar[n], n);
        }
    },

    // --- NHIỆM VỤ NGÀY ---
    renderTask: function () {
        var i = this._info, self = this;
        this.label('NHIỆM VỤ HÔM NAY', 606, 466, 19, cc.color(255, 236, 190), null, 600);
        this.label('làm mới lúc 5:00', 606, 444, 13, cc.color(190, 210, 240), null, 400);
        // J414b: chặng 2–3 + dòng Người Tuyết có tới 8 dòng ⇒ chia trang 5 dòng (không nhồi, không đè chân trang).
        var PER = 5, pages = Math.max(1, Math.ceil(i.tasks.length / PER));
        this._taskPage = Math.max(0, Math.min(pages - 1, this._taskPage || 0));
        var tp = this._taskPage, shownT = i.tasks.slice(tp * PER, tp * PER + PER);
        if (pages > 1) {
            this.label((tp + 1) + '/' + pages, 606, 40, 15, cc.color(220, 235, 255), null, 80);
            this.button('<', 540, 40, 60, 34, function () { this._taskPage = (tp + pages - 1) % pages; this.render(); }, 'gray');
            this.button('>', 672, 40, 60, 34, function () { this._taskPage = (tp + 1) % pages; this.render(); }, 'gray');
        }
        for (var n = 0; n < shownT.length; n++) {
            (function (t, idx) {
                var y = 410 - idx * 58;
                self.panel(606, y, 760, 52, 2);
                self.label(t.name, 330, y + 8, 17, null, null, 300).setAnchorPoint(0, 0.5);
                self.label(t.progress + '/' + t.target, 330, y - 12, 14, cc.color(190, 214, 250), null, 120).setAnchorPoint(0, 0.5);
                self.bar(560, y - 12, 180, 12, t.progress / t.target);
                self.pic('cur_sock.png', 718, y, 30, 30, 6);
                self.label('+' + t.socks, 756, y, 18, cc.color(255, 230, 160), null, 60);
                if (t.state === 2) self.pic('tick.png', 900, y, 40, 40, 7);
                else if (t.state === 1) self.pulse(self.button('NHẬN', 900, y, 110, 40, function () { this.request('XmasClaimTask', [t.id]); }, 'gold'), 1.05);
                else self.button('CHƯA XONG', 900, y, 110, 40, function () { Xmas.flash('Hoàn thành: ' + t.name); }, 'gray');
            })(shownT[n], n);
        }
        var nReal = i.tasks.filter(function (t) { return t.id !== 99; }).length;   // dòng Người Tuyết (99) không tính quà làm đủ
        var a = i.task_all, y2 = 118;
        this.label('Xong cả ' + nReal + ' nhiệm vụ: ' + Xmas.rewardText(a.rewards), 500, y2, 17, cc.color(255, 220, 150), null, 520);
        if (a.state === 2) this.pic('tick.png', 900, y2, 40, 40, 7);
        else this.button('NHẬN THÊM', 900, y2, 130, 40, function () { this.request('XmasClaimTask', [0]); }, a.state === 1 ? 'gold' : 'gray');
    },

    // --- TIỆM TẤT: quà đỉnh trưng bên trái, các món khác lưới bên phải ---
    renderShop: function () {
        var i = this._info, self = this, top = null, rest = [];
        for (var k = 0; k < i.shop.length; k++) { if (i.shop[k].top && !top) top = i.shop[k]; else rest.push(i.shop[k]); }
        if (i.phase === 'shop') this.label('Lễ Hội đã kết thúc — tiêu nốt Tất trước khi tiệm đóng', 606, 466, 16, cc.color(255, 200, 120), null, 700);
        var have = function (it) { return it.cost_item ? Number(i.ice) || 0 : i.socks; };
        var unit = function (it) { return it.cost_item ? ' Băng Tinh' : ' Tất'; };
        var buy = function (it) {
            if (it.owned) { Xmas.flash('Bạn đã sở hữu skin này'); return; }
            if (it.left === 0) { Xmas.flash('Đã đổi hết lượt'); return; }
            if (it.cost_gold && it.cost_gold.length) { self.request('XmasShopBuy', [it.id, 1]); return; }   // vàng: server kiểm + báo thiếu
            if (have(it) < it.cost) { Xmas.flash('Không đủ' + (it.cost_item ? ' Băng Tinh' : ' Tất Giáng Sinh') + ' (cần ' + Xmas.num(it.cost) + ')'); return; }
            self.request('XmasShopBuy', [it.id, 1]);
        };
        var can = function (it) { return it.left !== 0 && !it.owned && (it.cost_gold && it.cost_gold.length ? true : have(it) >= it.cost) && (i.phase === 'open' || i.phase === 'shop'); };
        if (i.ice_rule) this.label(i.ice_rule, 606, 440, 12, cc.color(190, 235, 255), null, 700);
        // Phân trang: 6 ô/trang (giữ cỡ ô gốc)
        var PER = 6, pages = Math.max(1, Math.ceil(rest.length / PER));
        this._shopPage = Math.max(0, Math.min(pages - 1, this._shopPage || 0));
        var page = this._shopPage, shown = rest.slice(page * PER, page * PER + PER);
        if (pages > 1) {
            this.label((page + 1) + '/' + pages, 606, 40, 15, cc.color(220, 235, 255), null, 80);
            this.button('<', 540, 40, 60, 34, function () { this._shopPage = (page + pages - 1) % pages; this.render(); }, 'gray');
            this.button('>', 672, 40, 60, 34, function () { this._shopPage = (page + 1) % pages; this.render(); }, 'gray');
        }
        if (top) {
            this.showcase(322, 250, 'QUÀ ĐỈNH', { reward: top.rewards[0] }, top.name);
            var bt = this.button(Xmas.num(top.cost) + unit(top), 322, 120, 170, 46, function () { buy(top); }, top.left === 0 ? 'gray' : (can(top) ? 'gold' : 'red'));
            if (can(top)) this.pulse(bt, 1.05);
            this.label(top.left === 0 ? 'Đã đổi' : ('Còn ' + top.left + '/' + top.limit), 322, 86, 13, cc.color(190, 214, 250), null, 180);
        }
        for (var n = 0; n < shown.length; n++) {
            (function (it, idx) {
                var col = idx % 3, row = Math.floor(idx / 3);
                var x = 540 + col * 180, y = 344 - row * 196;
                self.panel(x, y, 168, 184, 2);
                self.label(it.name, x, y + 70, 15, cc.color(255, 244, 220), null, 154);
                if (it.skin) {
                    var cf = it.skin_card ? String(it.skin_card).replace(/^#/, '') : '', card = null;
                    try { if (cf && (/^res\//.test(cf) || cc.spriteFrameCache.getSpriteFrame(cf))) { card = /^res\//.test(cf) ? cc.Sprite.create(cf) : cc.Sprite.create('#' + cf); } } catch (e) { card = null; }
                    if (card) { card.setScale(96 / Math.max(card.width || 96, card.height || 96)); card.setPosition(x, y + 22); self._content.addChild(card, 8); }
                    else if (!self.heroHead(it.skin[0], x, y + 22, 80)) self.label('SKIN', x, y + 22, 22, cc.color(255, 220, 140));
                    self.label('Skin', x - 54, y + 56, 12, cc.color(255, 214, 110));
                } else if (it.rewards[0]) self.reward(it.rewards[0], x, y + 18, 0.78);
                var left = it.owned ? 'Đã sở hữu' : it.limit ? ('Còn ' + it.left + '/' + it.limit + (it.per === 'day' ? ' hôm nay' : '')) : 'Không giới hạn';
                self.label(left, x, y - 34, 12, cc.color(190, 214, 250), null, 156);
                self.button(it.cost_gold && it.cost_gold.length ? (Xmas.gold(it.gold_price) + ' vàng') : (it.owned ? 'Đã sở hữu' : Xmas.num(it.cost) + unit(it)), x, y - 64, 132, 38, function () { buy(it); }, can(it) ? 'gold' : 'gray');
            })(shown[n], n);
        }
    },

    // --- VÒNG QUAY: skin trưng bên trái, nút quay + bảo hiểm bên phải, mốc tích luỹ bên dưới ---
    renderWheel: function () {
        var i = this._info, w = i.wheel, self = this, ms = w.milestones;
        var skinM = null;
        for (var q = 0; q < ms.length; q++) if (ms[q].skin) skinM = ms[q];
        if (skinM) this.showcase(322, 292, 'SKIN HAKU – ĐÊM TUYẾT', { skin: skinM.skin }, 'Quay đủ ' + skinM.spins + ' lượt');
        this.label('ĐÃ QUAY', 700, 440, 15, cc.color(190, 210, 240), null, 200);
        this.label(Xmas.num(w.spins) + ' lượt', 700, 410, 30, cc.color(255, 240, 200), null, 260);
        if (i.pity && i.pity.every) this.label('Còn ' + i.pity.left + ' lượt nữa chắc chắn trúng QUÀ LỚN', 700, 376, 15, cc.color(255, 200, 120), null, 330);
        var go = this.button('QUAY NGAY', 700, 330, 220, 56, function () { this.openWheel(); }, i.phase === 'open' ? 'red' : 'gray');
        if (i.phase === 'open' && i.choco > 0) this.pulse(go, 1.05);
        this.label('Có ' + Xmas.num(i.choco) + ' Chocolate · 1 lượt = 1 viên, x10 = 9', 700, 294, 13, cc.color(210, 226, 250), null, 330);
        var cb = i.choco_buy || {}, cg = i.choco_buy_gold || {};
        this.label('Hôm nay: ' + (cb.used || 0) + '/' + (cb.cap || 0) + ' (KC) · ' + (cg.used || 0) + '/' + (cg.cap || 0) + ' (vàng)', 700, 276, 13, cc.color(255, 214, 140), null, 330);
        // Hai hàng mua: KC (+1 giá viên kế, +10 tổng giá 10 viên kế) và VÀNG (đếm riêng). Hết trần/tắt bán/ngoài mùa ⇒ nút xám.
        var buyRow = function (info, isGold, y) {
            var left = Math.max(0, (info.cap || 0) - (info.used || 0)), ok = info.on && left > 0 && i.phase === 'open';
            var fmt = function (v) { return isGold ? Xmas.gold(v) + ' vàng' : Xmas.num(v) + ' KC'; };
            var unit = isGold ? 'vàng' : 'KC';
            var tryBuy = function (n) {
                if (!info.on) { Xmas.flash('Hiện không bán Chocolate bằng ' + unit); return; }
                if (left <= 0) { Xmas.flash('Hôm nay đã mua đủ ' + info.cap + ' Chocolate bằng ' + unit); return; }
                if (n > left) { Xmas.flash('Hôm nay chỉ còn mua được ' + left + ' viên'); return; }
                self.request('XmasBuyChoco', isGold ? [n, 1] : [n]);
            };
            self.button('+1 Chocolate · ' + (left > 0 ? fmt(info.price || 0) : 'hết lượt'), 640, y, 210, 34, function () { tryBuy(1); }, ok ? 'gold' : 'gray');
            self.button('+' + (info.n10 || 10) + ' · ' + (left > 0 ? fmt(info.price10 || 0) : '—'), 836, y, 170, 34, function () { tryBuy(info.n10 || 10); }, ok ? 'gold' : 'gray');
        };
        buyRow(cb, false, 246);
        buyRow(cg, true, 208);
        // mốc tích luỹ (chia đều)
        var sv = [];
        for (var k = 0; k < ms.length; k++) sv.push(ms[k].spins);
        var tr = this.track(sv, w.spins, 236, 700);
        this.bar(606, 158, 700, 14, tr.ratio);
        for (var n = 0; n < ms.length; n++) {
            (function (m, x) {
                x -= 70;
                self.label(m.spins + ' lượt', x, 181, 13, cc.color(255, 230, 170), null, 80);
                var y = 100;
                self.pic(m.state === 2 ? 'cell_done.png' : (m.state === 1 ? 'cell_ready.png' : 'cell_lock.png'), x, y, 84, 98, 2);
                if (m.skin) { if (!self.heroHead(m.skin[0], x, y + 4, 50)) self.label('SKIN', x, y + 4, 16, cc.color(255, 210, 120)); }
                else if (m.rewards[0]) self.reward(m.rewards[0], x, y + 4, 0.5);
                if (m.state === 1) self.pulse(self.button('NHẬN', x, y - 58, 80, 28, function () { this.request('XmasClaimSpin', [m.spins]); }, 'gold'), 1.06);
            })(ms[n], tr.xs[n]);
        }
    },
    // --- ĐUA TUYẾT: BXH tuần (điểm = lượt quay), quà hạng, mốc cho mọi người ---
    raceWeek: function () {
        var r = this._race, m = this._info && this._info.race_me;
        if (!m || !m.weeks) return null;
        var idx = r && r.idx ? r.idx : m.cur;
        for (var k = 0; k < m.weeks.length; k++) if (m.weeks[k].idx === idx) return m.weeks[k];
        return m.weeks[0] || null;
    },
    loadRace: function () {
        this.request('XmasRace', [], function (d) {
            this._race = (d && d.race) || null;
            this.render();
        });
    },
    renderRace: function () {
        var self = this, r = this._race, i = this._info;
        this.label('ĐUA TUYẾT', 606, 470, 22, cc.color(255, 236, 190), null, 400);
        if (!r || r.phase === 'off' || !r.rows) { this.label(r ? 'Đua Tuyết chưa mở' : 'Đang tải bảng xếp hạng…', 606, 262, 20, cc.color(190, 210, 240)); return; }
        var d = function (t) { var x = new Date(t * 1000 + 7 * 3600 * 1000); return x.getUTCDate() + '/' + (x.getUTCMonth() + 1); };
        var now = (Date.now() + Xmas.offset) / 1000;
        var live = now >= r.start && now < r.end;
        this.label('Tuần ' + d(r.start) + ' – ' + d(r.end - 1) + ' · ' + (live ? 'kết thúc sau ' + Xmas.timeLeft(r.end - now) : (now < r.start ? 'bắt đầu sau ' + Xmas.timeLeft(r.start - now) : 'đã chốt, quà gửi qua thư')), 606, 446, 14, cc.color(190, 210, 240), null, 700);
        // Trái: top 10
        this.label('TOP ' + r.rows.length + ' · điểm = lượt quay', 330, 418, 15, cc.color(255, 214, 140), null, 250);
        for (var n = 0; n < 10; n++) {
            var row = r.rows[n], y = 392 - n * 25;
            this.label('#' + (n + 1), 214, y, 14, cc.color(255, 230, 170), null, 40).setAnchorPoint(0, 0.5);
            this.label(row ? row.name : '—', 250, y, 14, cc.color(row ? 236 : 130, row ? 244 : 150, row ? 255 : 180), null, 140).setAnchorPoint(0, 0.5);
            this.label(row ? Xmas.num(row.spins) : '', 440, y, 14, cc.color(255, 240, 200), null, 70).setAnchorPoint(1, 0.5);
        }
        var me = r.me || {};
        this.label(me.rank ? 'Bạn: hạng #' + me.rank + ' · ' + Xmas.num(me.spins) + ' lượt' : 'Bạn: ' + Xmas.num(me.spins) + ' lượt · cần ' + r.min + ' lượt để có hạng', 330, 130, 15, cc.color(160, 240, 190), null, 270);
        // Phải: quà hạng
        this.label('QUÀ HẠNG (gửi thư cuối tuần)', 740, 418, 15, cc.color(255, 214, 140), null, 330);
        var rw = r.rewards || [];
        for (var q = 0; q < rw.length && q < 6; q++) {
            (function (t, yy) {
                self.panel(740, yy, 330, 42, 2);
                self.label(t.rank_start === t.rank_end ? 'Hạng ' + t.rank_start : 'Hạng ' + t.rank_start + '-' + t.rank_end, 612, yy, 14, cc.color(255, 230, 170), null, 80).setAnchorPoint(0, 0.5);
                // Icon căn GIỮA hàng, số lượng (gọn "8k") ngay bên phải icon; ẩn số nhỏ của ActiveItem (trùng, lòi khỏi hàng).
                for (var z = 0; z < t.items.length && z < 3; z++) {
                    var it = t.items[z], ix = 694 + z * 76;
                    var cell = self.reward(it, ix, yy, 0.34);
                    Xmas.hideAmount(cell);
                    self.label('×' + Xmas.gold(it.amount), ix + 19, yy, 15, cc.color(255, 240, 200), null, 52).setAnchorPoint(0, 0.5);
                }
            })(rw[q], 388 - q * 46);
        }
        this.label('Hạng 1-' + (r.frame_ranks || 3) + ': KHUNG BĂNG VƯƠNG vĩnh viễn', 740, 108, 14, cc.color(255, 200, 120), null, 330);
        // Dưới: mốc cho mọi người (tuần đang xem)
        var wk = this.raceWeek();
        if (!wk) return;
        var ms = wk.ms || [];
        if (wk.unit === 'pt') this.label('Điểm Tuyết = lượt quay + 5 × trận Huyết Nguyệt thắng (tối đa 3/ngày)', 606, 36, 12, cc.color(190, 214, 250), null, 700);
        for (var k = 0; k < ms.length; k++) {
            (function (m, x) {
                var y = 62;
                self.label(m.spins + (wk.unit === 'pt' ? ' điểm: ' : ' lượt: ') + Xmas.rewardText(m.rewards), x, y + 14, 12, cc.color(255, 230, 170), null, 250);
                if (m.state === 2) self.pic('tick.png', x, y - 14, 30, 30, 7);
                else if (m.state === 1) self.pulse(self.button('NHẬN', x, y - 14, 90, 28, function () { this.request('XmasRaceClaim', [wk.idx, m.spins]); }, 'gold'), 1.06);
                else self.label(Xmas.num(wk.unit === 'pt' ? wk.pts : wk.spins) + '/' + m.spins, x, y - 14, 13, cc.color(190, 214, 250), null, 100);
            })(ms[k], 340 + k * 262);
        }
    },
    openWheel: function () {
        var i = this._info, self = this, id = i.wheel.id;
        if (i.phase !== 'open') { Xmas.flash('Vòng quay chỉ mở trong Lễ Hội'); return; }
        Loading.add();
        EventDispatcher.shared().addListener(SVRCMD.LuckyInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.LuckyInfo);
            if (pkgReader.getPkgError(data) || self._closed) { Loading.remove(); return; }
            var lotteryData = { basic: data.data.luckys[id], items: data.data.items[id], consume: null };
            EventDispatcher.shared().addListener(SVRCMD.PlayerLuckyInfo, function (cmd2, d2) {
                EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.PlayerLuckyInfo);
                Loading.remove();
                if (pkgReader.getPkgError(d2) || self._closed) return;
                lotteryData.consume = d2.data;
                var layer = new LotteryView(lotteryData);
                // Đóng màn quay ⇒ Hub hỏi lại XmasInfo (lượt quay/mốc/Chocolate mới).
                var oldExit = layer.onExit;
                layer.onExit = function () {
                    if (oldExit) oldExit.apply(layer, arguments);
                    if (!self._closed) self.scheduleOnce(function () { self.request('XmasInfo', []); }, 0.1);
                };
                cc.director.getRunningScene().addChild(layer, 10001);
            }, self);
            Netty.shared().sendPackage(SVRCMD.PlayerLuckyInfo, [id]);
        }, self);
        Netty.shared().sendPackage(SVRCMD.LuckyInfo, [id]);
    },

    // --- QUÀ LỄ: gói nạp ví + Tích Nạp Lễ Hội ---
    renderGift: function () {
        var i = this._info, self = this;
        var first = i.packs.length && i.packs[0].first_double;
        // Khung vừa 4 thẻ (x 306..906, mép khung ~1010); gói thứ 5 từng tràn ra x=1106 ngoài màn ⇒ chia trang, giữ cỡ gốc.
        // J439: Vé Cây Thông (tree_pass) là battle-pass của Cây Thông ⇒ chỉ bán ở tab Vé trong XmasTree (passPack đọc i.packs gốc), không chen vào Gói Lễ Hội.
        var list = i.packs.filter(function (pk) { return !pk.tree_pass; });
        var PER = 4, pages = Math.max(1, Math.ceil(list.length / PER));
        var tx = pages > 1 ? 520 : 606, tw = pages > 1 ? 440 : 600;   // chừa chỗ bộ chuyển trang bên phải tiêu đề
        if (first) this.pulse(this.label('★ GÓI ĐẦU TIÊN: ×2 CHOCOLATE (tặng tối đa +' + (i.packs[0].first_cap || 0) + ') ★', tx, 466, 19, cc.color(255, 214, 100), null, tw), 1.04);
        else this.label('GÓI LỄ HỘI', tx, 466, 19, cc.color(255, 236, 190), null, tw);
        this._packPage = Math.max(0, Math.min(pages - 1, this._packPage || 0));
        var pg = this._packPage, shown = list.slice(pg * PER, pg * PER + PER);
        if (pages > 1) {
            this.label((pg + 1) + '/' + pages, 906, 466, 15, cc.color(220, 235, 255), null, 80);
            this.button('<', 846, 466, 56, 34, function () { this._packPage = (pg + pages - 1) % pages; this.render(); }, 'gray');
            this.button('>', 966, 466, 56, 34, function () { this._packPage = (pg + 1) % pages; this.render(); }, 'gray');
        }
        for (var n = 0; n < shown.length; n++) {
            (function (pk, idx, k) {
                var x = 606 + (k - (shown.length - 1) / 2) * 200, y = 330;
                if (!self.pic('pack_' + ['green', 'red', 'blue', 'gold'][idx % 4] + '.png', x, y, 186, 220, 2)) self.panel(x, y, 186, 220, 2);
                self.label(pk.name, x, y + 91, 16, cc.color(255, 244, 220), null, 168);
                if (pk.tag) self.label(pk.tag, x, y + 68, 13, cc.color(255, 196, 120), null, 160);
                for (var r = 0; r < Math.min(4, pk.drops.length); r++) {
                    var dx = x - 44 + (r % 2) * 88, dy = y + 22 - Math.floor(r / 2) * 64;
                    var dr = pk.drops[r];
                    if (first && Number(dr.item_id) === Number(i.choco_id)) dr = { type: dr.type, item_id: dr.item_id, amount: dr.amount + Math.min(dr.amount, pk.first_cap || dr.amount) };
                    self.reward(dr, dx, dy, 0.58);
                }
                if (pk.drops.length > 4) self.label('+' + (pk.drops.length - 4) + ' quà', x + 62, y + 48, 13, cc.color(255, 220, 150), null, 60);
                var left = pk.per === 'day' ? (pk.left > 0 ? 'Hôm nay còn ' + pk.left : 'Mai mua lại') : ('Còn ' + pk.left + '/' + pk.limit);
                self.label(left, x, y - 82, 13, cc.color(190, 214, 250), null, 170);
                self.button((pk.usd % 1 ? pk.usd.toFixed(2) : String(pk.usd)) + '$', x, y - 110, 140, 40, function () { this.buyPack(pk); }, pk.on_sale ? 'gold' : 'gray');
            })(shown[n], pg * PER + n, n);
        }
        // Tích Nạp Lễ Hội
        var rc = i.recharge, tiers = rc.tiers, maxU = tiers.length ? tiers[tiers.length - 1].usd : 1;
        this.label('TÍCH NẠP LỄ HỘI: ' + Xmas.num(rc.usd) + '$', 330, 170, 18, cc.color(255, 230, 160), null, 300).setAnchorPoint(0, 0.5);
        this.label('tính mọi gói/thẻ mua bằng ví trong thời gian Lễ Hội', 740, 170, 13, cc.color(190, 210, 240), null, 420);
        var uv = [];
        for (var q = 0; q < tiers.length; q++) uv.push(tiers[q].usd);
        var tk = this.track(uv, rc.usd, 236, 700);
        this.bar(606, 136, 700, 14, tk.ratio);
        for (var t = 0; t < tiers.length; t++) {
            (function (tr, x) {
                x -= 58;
                self.label(tr.usd + '$', x, 112, 14, cc.color(255, 230, 170), null, 70);
                var desc = tr.skin ? 'Skin Haku' : (tr.rewards[0] ? Xmas.itemName(tr.rewards[0]) + ' ×' + tr.rewards[0].amount : '');
                self.label(desc, x, 90, 12, cc.color(200, 220, 250), null, 104);
                if (tr.state === 2) self.pic('tick.png', x, 62, 30, 30, 9);
                else if (tr.state === 1) self.button('NHẬN', x, 62, 80, 30, function () { this.request('XmasClaimRecharge', [tr.usd]); }, 'gold');
            })(tiers[t], tk.xs[t]);
        }
    },
    buyPack: function (pk) {
        var self = this;
        if (!pk.on_sale) { Xmas.flash(pk.left <= 0 ? 'Đã mua hết lượt gói này' : 'Gói chưa mở bán'); return; }
        if (this._pending) return;
        this._pending = true;
        Loading.add();
        EventDispatcher.shared().addListener(SVRCMD.CreateOrder, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.CreateOrder);
            Loading.remove();
            self._pending = false;
            if (self._closed) return;
            if (pkgReader.getPkgError(data)) { self.setMsg((data && data.msg) || 'Không mua được gói'); return; }
            var reply = data.data || {};
            var bal = Number(reply.balance);
            if (isFinite(bal) && bal >= 0) gamePlayer.wallet_balance = bal;
            if (Number(reply.paid) === 1) {
                Xmas.flash('Mua ' + pk.name + ' thành công!');
                EventDispatcher.shared().dispatchEvent(EventConst.rechargeSuccessUpdate);
                self.request('XmasInfo', []);
            } else if (Number(reply.paid) === 0) {
                self.addChild(new WalletPayView(reply), 20);   // ví thiếu ⇒ popup chuyển khoản (J136)
            }
        }, self);
        Netty.shared().sendPackage(SVRCMD.CreateOrder, [pk.goods_id, Cache.sdk_channelId ? Cache.sdk_channelId : gameFrom]);
    },

    // --- Luật (sinh từ dữ liệu server; tỉ lệ vòng quay công khai) ---
    openRule: function () {
        var i = this._info;
        if (!i || i.phase === 'off') return;
        var self = this;
        var layer = new cc.Node();
        var dim = new cc.LayerColor(cc.color(0, 0, 0, 170), 1024, 576);
        layer.addChild(dim);
        Xmas.blockTouch(dim);
        this._board.addChild(layer, 50);
        this.panel(512, 288, 800, 480, 1, layer);
        this.label('LUẬT LỄ HỘI TUYẾT TRẮNG', 512, 500, 24, cc.color(255, 230, 160), layer, 600);
        var lines = [
            '• Lịch Tuyết: mỗi NGÀY đăng nhập trong mùa mở 1 ô (14 ô). Ô 14 = Khung Tuyết Hoa.',
            '• Nhiệm vụ ngày làm mới lúc 5:00. Xong đủ ' + i.tasks.filter(function (t) { return t.id !== 99; }).length + ' nhiệm vụ nhận thêm Chocolate.',
            '• Tiệm Tất mở tới hết ngày Tiệm đóng; Tất/Chocolate dư vẫn nằm trong túi.',
            '• Vòng Quay: 1 Chocolate/lượt (x10 = 9). Cứ ' + i.pity.every + ' lượt chắc chắn trúng quà lớn.',
            '• Mua Chocolate bằng KC theo bậc (từ ' + i.choco_buy.price + ' KC/viên, giá tăng dần, tối đa ' + i.choco_buy.cap + ' viên/ngày) hoặc bằng vàng (tối đa ' + ((i.choco_buy_gold || {}).cap || 0) + ' viên/ngày, đếm riêng).',
            '• Đua Tuyết: điểm = số lượt quay trong tuần (T2–CN); từ ' + ((i.race_me || {}).min || 30) + ' lượt có hạng, top 10 nhận quà thư cuối tuần, mốc nhận cho mọi người.',
            '• 3 skin mùa: Haku Đêm Tuyết (quay 150 lượt hoặc Tích Nạp $2.000) · Toneri Tuyết Rơi (1.600 Tất ở Tiệm hoặc Tích Nạp $1.000) · Boruto Băng Tuyết (80 Băng Tinh ở Tiệm).',
            '• Băng Tinh: thắng Huyết Nguyệt mức 5+ (có tiêu chìa; mức 9 được 2), tối đa 3/ngày; cũng có trong gói Lễ Hội.',
            '• Gói Lễ Hội mua bằng ví; tính vào Tích Nạp Lễ Hội, EXP VIP và BXH Nạp.',
            '• Tỉ lệ ô vòng quay:'
        ];
        var cells = (i.wheel && i.wheel.cells) || [];
        var row = '';
        for (var c = 0; c < cells.length; c++) {
            row += Xmas.itemName(cells[c]) + ' ×' + cells[c].amount + ': ' + cells[c].pct + '%' + (c % 3 === 2 ? '\n' : '   ·   ');
        }
        var body = new cc.LabelTTF(lines.join('\n') + '\n' + row, 'Arial', 15, cc.size(740, 0), cc.TEXT_ALIGNMENT_LEFT);
        body.setAnchorPoint(0.5, 1);
        body.setPosition(512, 470);
        body.setColor(cc.color(230, 240, 255));
        layer.addChild(body, 3);
        if (body.getContentSize().height > 380) body.setScale(380 / body.getContentSize().height);
        this.button('ĐÓNG', 512, 78, 160, 44, function () { layer.removeFromParent(true); }, 'red', layer);
    },

    close: function () {
        if (this._closed) return;
        this._closed = true;
        EventDispatcher.shared().removeListenerByDelgate(this);
        if (Xmas.view === this) Xmas.view = null;
        this.removeFromParent(true);
    },
    onExit: function () {
        this._closed = true;
        EventDispatcher.shared().removeListenerByDelgate(this);
        if (Xmas.view === this) Xmas.view = null;
        this._super();
    }
});
