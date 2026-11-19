// J339 — HIỆU ỨNG MÙA Ở LÀNG (SeasonFx): mùa đông tuyết trắng rơi; mùa sau (Tết) chỉ đổi preset cánh hoa.
// Điều khiển từ server: tunables nhóm `season.*` ⇒ RuleVars `season_theme` (0 tắt / 1 Giáng sinh / 2 Tết,
// ĐÃ tính theo khung ngày server), `season_density` (0…120 hạt), `season_overlay` (0/1 lớp ảnh phủ làng).
//
// Quy ước hiệu năng (bắt buộc):
//  - Mỗi hạt là MỘT cc.DrawNode con của MỘT layer riêng, vẽ 1 lần lúc tạo ⇒ trong game chỉ setPosition/setRotation.
//  - Cả layer chỉ có MỘT scheduleUpdate (không runAction cho từng hạt), hạt rơi quá đáy ⇒ đặt lại lên đỉnh,
//    KHÔNG tạo/huỷ node.
//  - Layer nằm ở z=7: trên nền làng (scrollView z3, layer_top z4) và DƯỚI toàn bộ HUD/nút/popup (z≥8).
//    Layer KHÔNG có touch listener ⇒ không chặn chạm.
//  - Khi có lớp/popup toàn màn che làng hoặc MainScene không còn là scene đang chạy ⇒ ẩn layer + dừng di
//    chuyển. Rời màn (onExit) ⇒ unschedule + gỡ sạch.
// ES5 thuần (client chạy cả web và JSB iOS/Android) — không arrow/let/const/template, không dùng node sau
// removeFromParent (đặt null ngay).
var SeasonFx = {
    Z: 7,               // trên nền làng, dưới HUD (tagMain.PLAYER_ICON = 8)
    FILES: { 1: "res/season/xmas_overlay.png", 2: "res/season/tet_overlay.png" },

    // Số luật đang chạy (RuleVars), thiếu ⇒ mặc định.
    rv: function (k, def) {
        try {
            var v = RuleText.vars;
            if (v && v[k] !== undefined && v[k] !== null) return v[k];
        } catch (e) { /* chưa có vars */ }
        return def;
    },

    // Gọi nhiều nhịp (0,6/1,8/4/8 s sau onEnter) — idempotent: cùng cấu hình thì thôi.
    install: function (host) {
        if (!host || typeof host.addChild !== "function") return null;
        var st = host._seasonFx;
        if (!st) {
            st = host._seasonFx = { layer: null, parts: null, theme: 0, density: 0, overlay: 0, paused: false, overlayNode: null, snow: null };
        }
        var theme = Number(this.rv("season_theme", 0)) || 0;
        if (theme !== 1 && theme !== 2) theme = 0;
        var density = Number(this.rv("season_density", 60));
        if (!(density >= 0)) density = 0;
        density = Math.min(120, Math.floor(density));
        var overlay = Number(this.rv("season_overlay", 0)) === 1 ? 1 : 0;

        if (st.layer && st.theme === theme && st.density === density && st.overlay === overlay) return st.layer;
        this.teardown(host);
        if (theme === 0) return null;                 // mùa tắt ⇒ không dựng gì
        if (density === 0 && overlay === 0) return null;

        var self = this;
        var layer = cc.Layer.create();                // cc.Layer thường: không đăng ký touch ⇒ không chặn chạm
        layer.setVisible(true);
        host.addChild(layer, this.Z);
        layer._host = host;
        layer._parts = [];
        layer._gate = 0;

        var win = cc.winSize;
        var n = Math.min(120, density);
        for (var i = 0; i < n; i++) layer._parts.push(this.makeParticle(layer, theme, win, i));

        layer.update = function (dt) { self.tick(layer, dt); };
        layer.scheduleUpdate();

        st.layer = layer;
        st.parts = layer._parts;
        st.theme = theme;
        st.density = density;
        st.overlay = overlay;
        st.paused = false;
        if (overlay) this.attachOverlay(host, layer, theme);
        if (theme === 1 && overlay === 1) { this.applySnow(host, layer); this.preloadAtlas(); }
        return layer;
    },

    teardown: function (host) {
        var st = host && host._seasonFx;
        if (!st) return;
        this.restoreSnow(st);
        if (st.overlayNode) {
            try { st.overlayNode.removeFromParent(); } catch (e) { /* đã gỡ */ }
            st.overlayNode = null;
        }
        var layer = st.layer;
        st.layer = null;
        st.parts = null;
        st.theme = 0;
        st.paused = false;
        st.overlay = 0;
        if (layer) {
            try { layer.unscheduleUpdate(); } catch (e2) { /* chưa schedule */ }
            layer._parts = null;
            layer.update = null;
            layer._host = null;
            try { layer.removeFromParent(); } catch (e3) { /* đã gỡ */ }
        }
    },


    // ---------- J340: ảnh tuyết thay texture công trình/nền (cùng cỡ ảnh gốc ⇒ vùng bấm không đổi) ----------
    // manifest.json: { "<khung gốc>": "<file>.png" }. Chỉ công trình là cc.Sprite/ccui.Button thường; công trình
    // DragonBones (Bang Hội, Cột Truyền, Tháp, Thất Lạc, Khoáng Sản, Bí Bảo, Lục Đạo…) bỏ qua: JSB dùng C++ dgb, không đổi slot được từ JS.
    DIR: "res/season/xmas/",
    snowTargets: function (host) {
        return [
            { key: "mainbg_mail", node: host.mail_area, btn: 1, frame: "mainbg_mail.png" },
            { key: "mainbg_school", node: host.school_area, btn: 1, frame: "mainbg_school.png" },
            { key: "mainbg_shadow", node: host.shadow_pk_area, btn: 1, frame: "mainbg_shadow.png" },
            { key: "mainbg_mission", node: host.mission_area, btn: 1, frame: "mainbg_mission.png" },
            { key: "mainbg_fight", node: host.pk_area, btn: 0 },
            { key: "mainbg_land_1", node: host.scene_land_1, btn: 0 },
            { key: "mainbg_land_2", node: host.scene_land_2, btn: 0 },
            { key: "scene_mountain", node: host._scene_sea, btn: 0 }
        ];
    },
    // ---------- J341: atlas DragonBones bản tuyết (res/season/xmas/texture_mainscene_<x>.json + .png) ----------
    // Dựng armature ĐỌC atlas lúc tạo ⇒ đổi mùa khi đang ở làng chỉ có tác dụng ở lần vào làng kế tiếp.
    // Native: MainScene.onEnter huỷ Cocos2dxFactory ⇒ cache sạch, buildArmature đọc đúng json/png ở đường dẫn truyền vào.
    // Chưa có RuleVars (đầu phiên) ⇒ dùng cờ lần chơi trước trong localStorage để nạp sớm, kịp lần vào làng ĐẦU TIÊN.
    FLAG: "season_snow_atlas",
    atlasWanted: function () {
        var v = null;
        try { v = RuleText.vars; } catch (e) { v = null; }
        if (v && v.season_theme !== undefined) return Number(v.season_theme) === 1 && Number(v.season_overlay) === 1;
        try { return cc.sys.localStorage.getItem(this.FLAG) === "1"; } catch (e2) { return false; }
    },
    saveFlag: function () {
        try {
            var v = RuleText.vars;
            if (v && v.season_theme !== undefined) cc.sys.localStorage.setItem(this.FLAG, (Number(v.season_theme) === 1 && Number(v.season_overlay) === 1) ? "1" : "0");
        } catch (e) { /* không có localStorage */ }
    },
    preloadAtlas: function () {
        this.saveFlag();
        if (!this.atlasWanted() || this._atlState) return;
        this._atlState = 1; this._atlReady = {};
        var self = this, D = this.DIR;
        cc.loader.loadJson(D + "atlas_list.json", function (err, list) {
            if (err || !list || !list.length) { self._atlState = 0; return; }
            var files = [], i;
            for (i = 0; i < list.length; i++) files.push(D + "texture_mainscene_" + list[i] + ".json", D + "texture_mainscene_" + list[i] + ".png");
            cc.loader.load(files, function () {
                for (var j = 0; j < list.length; j++) self._atlReady[list[j]] = 1;
                self._atlState = 2;
            });
        });
    },
    // textureFile dạng "res/character/texture_mainscene_<x>.json" ⇒ bản tuyết nếu bật và đã nạp xong.
    atlasFor: function (textureFile) {
        if (!this.atlasWanted()) return textureFile;
        if (this._atlState !== 2) { this.preloadAtlas(); return textureFile; }
        var m = /texture_mainscene_([a-z_]+)\.json$/.exec(textureFile);
        if (m && this._atlReady[m[1]]) { this._atlUsed = (this._atlUsed || 0) + 1; return this.DIR + "texture_mainscene_" + m[1] + ".json"; }
        return textureFile;
    },
    applySnow: function (host, layer) {
        var st = host._seasonFx, self = this;
        if (!st || st.snow) return;
        st.snow = { items: [], gone: false };
        var snow = st.snow;
        cc.loader.loadJson(this.DIR + "manifest.json", function (err, man) {
            if (err || !man || snow.gone || st.layer !== layer) return;
            var targets = self.snowTargets(host), files = [], i;
            for (i = 0; i < targets.length; i++) if (man[targets[i].key]) files.push(self.DIR + man[targets[i].key]);
            if (!files.length) return;
            cc.loader.load(files, function () {
                if (snow.gone || st.layer !== layer) return;   // đã tắt/rời màn trong lúc nạp
                for (var j = 0; j < targets.length; j++) {
                    var t = targets[j];
                    if (man[t.key]) self.swapOne(snow, t, self.DIR + man[t.key]);
                }
            });
        });
    },
    swapOne: function (snow, t, file) {
        var node = t.node;
        try {
            if (!node || !cc.sys.isObjectValid(node)) return;
            if (t.btn) {
                // ccui.Button: nạp lại 3 trạng thái bằng file; gốc = tên khung plist
                node.loadTextures(file, file, file, ccui.Widget.LOCAL_TEXTURE);
                snow.items.push({ node: node, btn: 1, frame: t.frame });
            } else {
                var tex = cc.textureCache.getTextureForKey(file);
                if (!tex) return;
                var orig = node.getSpriteFrame ? node.getSpriteFrame() : node.displayFrame();
                var sz = tex.getContentSize ? tex.getContentSize() : { width: tex.width, height: tex.height };
                node.setSpriteFrame(new cc.SpriteFrame(tex, cc.rect(0, 0, sz.width, sz.height)));
                snow.items.push({ node: node, btn: 0, orig: orig });
            }
        } catch (e) { cc.log("SeasonFx snow " + t.key + ": " + e); }
    },
    restoreSnow: function (st) {
        var snow = st && st.snow;
        if (!snow) return;
        snow.gone = true;
        st.snow = null;
        for (var i = 0; i < snow.items.length; i++) {
            var it = snow.items[i];
            try {
                if (!it.node || !cc.sys.isObjectValid(it.node)) continue;
                if (it.btn) it.node.loadTextures(it.frame, it.frame, "", ccui.Widget.PLIST_TEXTURE);
                else if (it.orig) it.node.setSpriteFrame(it.orig);
            } catch (e) { cc.log("SeasonFx restore: " + e); }
        }
    },

    // ---------- hạt ----------
    makeParticle: function (layer, theme, win, idx) {
        var r = 2.2 + (idx % 3) * 1.3;                        // 3 cỡ: 2.2 / 3.5 / 4.8
        var alpha = 120 + Math.floor(Math.random() * 111);    // 120…230
        var node = cc.DrawNode.create();
        if (theme === 2) {
            // Tết: cánh mai vàng / đào hồng nhạt — vẽ bằng code, không cần ảnh.
            var petal = Math.random() < 0.5 ? cc.color(255, 214, 64, alpha) : cc.color(255, 176, 200, alpha);
            this.drawPetal(node, r * 1.3, petal);
        } else {
            var white = cc.color(255, 255, 255, alpha);
            if (r < 2.6) node.drawDot(cc.p(0, 0), 1.5, white); // hạt nhỏ: chấm
            else this.drawFlake(node, r, white);
        }
        layer.addChild(node);
        var p = {
            node: node,
            x: Math.random() * win.width,
            y: Math.random() * (win.height + 60),
            vy: 30 + Math.random() * 50,                      // 30…80 px/s
            amp: 8 + Math.random() * 18,                      // biên lắc ngang
            phase: Math.random() * Math.PI * 2,
            ps: 0.4 + Math.random() * 0.7,                    // tốc độ lắc (rad/s)
            rs: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 15) // xoay chậm (độ/s)
        };
        node.setPosition(p.x, p.y);
        node.setRotation(Math.random() * 360);
        return p;
    },

    // Bông tuyết 6 cánh: 6 tia + 2 cặp nhánh mỗi tia (giống bông tuyết vẽ tay).
    drawFlake: function (node, r, color) {
        var i, k, a, x, y, t, l, bx, by;
        for (i = 0; i < 6; i++) {
            a = i * Math.PI / 3;
            x = Math.cos(a) * r;
            y = Math.sin(a) * r;
            node.drawSegment(cc.p(0, 0), cc.p(x, y), 1, color);
            for (k = 1; k <= 2; k++) {
                t = k === 1 ? 0.55 : 0.8;
                l = r * (k === 1 ? 0.42 : 0.3);
                bx = Math.cos(a) * r * t;
                by = Math.sin(a) * r * t;
                node.drawSegment(cc.p(bx, by), cc.p(bx + Math.cos(a + 0.7) * l, by + Math.sin(a + 0.7) * l), 1, color);
                node.drawSegment(cc.p(bx, by), cc.p(bx + Math.cos(a - 0.7) * l, by + Math.sin(a - 0.7) * l), 1, color);
            }
        }
    },

    // Cánh hoa 5 cánh (hình giọt) cho preset Tết.
    drawPetal: function (node, r, color) {
        var i, a, pts;
        for (i = 0; i < 5; i++) {
            a = i * Math.PI * 2 / 5 - Math.PI / 2;
            pts = [
                cc.p(0, 0),
                cc.p(Math.cos(a - 0.36) * r * 0.85, Math.sin(a - 0.36) * r * 0.85),
                cc.p(Math.cos(a) * r, Math.sin(a) * r),
                cc.p(Math.cos(a + 0.36) * r * 0.85, Math.sin(a + 0.36) * r * 0.85)
            ];
            node.drawPoly(pts, color, 0, color);
        }
        node.drawDot(cc.p(0, 0), Math.max(0.8, r * 0.16), cc.color(255, 150, 40, 220));
    },

    // ---------- một nhịp cho CẢ layer ----------
    tick: function (layer, dt) {
        var host = layer._host;
        if (!host) return;
        if (dt > 0.12) dt = 0.12;                 // tab bị treo/lag ⇒ không nhảy cóc
        // Kiểm 4 lần/giây: có bị lớp toàn màn che không (rẻ hơn nhiều so với mỗi khung).
        layer._gate -= dt;
        if (layer._gate <= 0) {
            layer._gate = 0.25;
            var hidden = this.covered(host);
            var st = host._seasonFx;
            if (st) st.paused = hidden;
            if (layer.isVisible() === hidden) layer.setVisible(!hidden);
        }
        var st2 = host._seasonFx;
        if (!st2 || !layer.isVisible()) return;   // đang che/màn khác ⇒ đứng yên
        var parts = layer._parts;
        if (!parts) return;
        var win = cc.winSize;
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            p.phase += p.ps * dt;
            p.y -= p.vy * dt;
            if (p.y < -24) {                      // quá đáy ⇒ tái dùng node, đặt lại lên đỉnh
                p.y = win.height + 8 + Math.random() * 40;
                p.x = Math.random() * win.width;
                p.phase = Math.random() * Math.PI * 2;
            }
            p.node.setPosition(p.x + Math.sin(p.phase) * p.amp, p.y);
            p.node.setRotation(p.node.getRotation() + p.rs * dt);
        }
    },

    // Che làng khi: scene đang chạy không phải scene chứa làng, hoặc có MÀN PHỦ đang mở.
    // Màn phủ nhận đúng như bộ test click vẫn đếm (work/tools/click/open.js OVERLAY_JS): mọi lớp con của
    // BaseLayer đều có `_bgLayer` (utils/BaseLayer.js:26); popup nổi của MainScene mang tag 250.
    covered: function (host) {
        var scene = null;
        try {
            scene = cc.director.getRunningScene();
            if (!scene || host.getParent() !== scene) return true;
        } catch (e) { return false; }
        var hit = false;
        var self = host._seasonFx ? host._seasonFx.layer : null;
        (function walk(n) {
            if (hit || !n || typeof n.getChildren !== "function" || n === self) return;
            var ch = n.getChildren();
            for (var i = 0; i < ch.length; i++) {
                var c = ch[i];
                if (!c || c === self) continue;
                if ((!c.isVisible || c.isVisible()) && c._bgLayer) { hit = true; return; }
                walk(c);
            }
        })(scene);
        // Popup nổi của MainScene (MainScene.popupTag = 250) là lớp con trực tiếp của làng.
        try {
            var pop = host.getChildByTag && host.getChildByTag(250);
            if (pop && (!pop.isVisible || pop.isVisible()) && pop.isRunning && pop.isRunning()) hit = true;
        } catch (e2) { /* bỏ qua */ }
        return hit;
    },

    // Lớp ảnh phủ (tuyết trên mái…): phủ ĐÚNG khung nền làng đang dùng. Thiếu ảnh ⇒ bỏ qua êm.
    attachOverlay: function (host, layer, theme) {
        var bg1 = host.scene_land_1;
        var bg2 = host.scene_land_2;
        var parent = bg1 && bg1.getParent ? bg1.getParent() : null;
        if (!parent || !bg2) return;
        var file = this.FILES[theme];
        if (!file) return;
        var st = host._seasonFx;
        var self = this;
        cc.loader.load([file], function () {
            if (!st || st.layer !== layer) return;      // đã gỡ trong lúc nạp
            try {
                var tex = cc.textureCache.getTextureForKey(file);
                if (!tex) return;                        // ảnh chưa có ⇒ im lặng
                var w = bg1.width + bg2.width - 2;
                var h = bg1.height;
                var sp = cc.Sprite.create(tex);
                var sw = sp.getContentSize().width;
                var sh = sp.getContentSize().height;
                if (!sw || !sh) return;
                sp.setAnchorPoint(0, 0);
                sp.setPosition(0, 0);
                sp.setScaleX(w / sw);
                sp.setScaleY(h / sh);
                parent.addChild(sp, 5);                  // ngay trên 2 ảnh nền đất, dưới mọi thứ khác
                st.overlayNode = sp;
            } catch (e) { cc.log("SeasonFx overlay: " + e); }
        });
    }
};
