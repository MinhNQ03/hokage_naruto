// J339 — HIỆU ỨNG MÙA Ở LÀNG (SeasonFx): mùa đông tuyết trắng rơi; mùa sau (Tết) chỉ đổi preset cánh hoa.
// CẤU TRÚC FILE: (1) hằng/bảng theme→thư mục (DIRS); (2) install/teardown dựng & gỡ layer; (3) J340/J341 tuyết đổi
// texture công trình + atlas DragonBones (snowTargets…restoreSnow); (4) hạt 3 lớp xa/giữa/gần + gió + lấp lánh
// (LAYERS, makeParticle, stepWind, tick); (5) covered = ẩn khi có popup; (6) attachOverlay = ảnh phủ làng.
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
    ROOT: "res/season/",
    DIRS: { 1: "xmas", 2: "tet" },   // theme ⇒ thư mục tài nguyên res/season/<tên>/ và <tên>_overlay.png
    dirFor: function (theme) { return this.ROOT + this.DIRS[theme] + "/"; },
    overlayFor: function (theme) { return this.DIRS[theme] ? this.ROOT + this.DIRS[theme] + "_overlay.png" : null; },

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
        layer._wind = { cur: 0, from: 0, to: 0, t: 0, dur: 2 + Math.random() * 3 };
        layer._tex = this.bakeAtlas(layer, theme);
        for (var i = 0; i < n; i++) layer._parts.push(this.makeParticle(layer, theme, win, i, n));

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
        // J399: mùa đông ⇒ chạm/kéo làng bung tuyết (Xmas.addTapSnow — cùng hàm sự kiện Lễ Hội, gắn một lần mỗi làng)
        if (theme === 1) { try { if (typeof Xmas !== "undefined") Xmas.addTapSnow(host); } catch (eT) { cc.log("SeasonFx tap: " + eT); } }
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
            layer._tex = null;
            layer._rt = null;
            layer.update = null;
            layer._host = null;
            try { layer.removeFromParent(); } catch (e3) { /* đã gỡ */ }
        }
    },


    // ---------- J340: ảnh tuyết thay texture công trình/nền (cùng cỡ ảnh gốc ⇒ vùng bấm không đổi) ----------
    // manifest.json: { "<khung gốc>": "<file>.png" }. Chỉ công trình là cc.Sprite/ccui.Button thường; công trình
    // DragonBones (Bang Hội, Cột Truyền, Tháp, Thất Lạc, Khoáng Sản, Bí Bảo, Lục Đạo…) bỏ qua: JSB dùng C++ dgb, không đổi slot được từ JS.
    snowTargets: function (host) {
        return [
            { key: "mainbg_mail", node: host.mail_area, btn: 1, frame: "mainbg_mail.png" },
            { key: "mainbg_school", node: host.school_area, btn: 1, frame: "mainbg_school.png" },
            { key: "mainbg_shadow", node: host.shadow_pk_area, btn: 1, frame: "mainbg_shadow.png" },
            { key: "mainbg_mission", node: host.mission_area, btn: 1, frame: "mainbg_mission.png" },
            { key: "mainbg_fight", node: host.pk_area, btn: 0 },
            { key: "mainbg_land_1", node: host.scene_land_1, btn: 0 },
            { key: "mainbg_land_2", node: host.scene_land_2, btn: 0 },
            { key: "scene_mountain", node: host._scene_sea, btn: 0 },
            // J399: lấp chỗ còn thiếu (tools/season/winter_fill.py): trời đêm cực quang, cỏ trước + tượng Boruto phủ băng
            { key: "scene_sky", node: host._scene_sky, btn: 0 },
            { key: "mainbg_grass_1", node: host._grass_up1, btn: 0 },
            { key: "mainbg_grass_2", node: host._grass_up2, btn: 0 },
            { key: "mainbg_boren", node: host.shop_bo, btn: 0 }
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
        var self = this, D = this.dirFor(1);
        cc.loader.loadJson(D + "atlas_list.json", function (err, list) {
            if (err || !list || !list.length) { self._atlState = 0; return; }
            var files = [], i;
            for (i = 0; i < list.length; i++) files.push(D + "texture_" + list[i] + ".json", D + "texture_" + list[i] + ".png");
            try { if (typeof DragonBonesNode !== "undefined" && DragonBonesNode.preLowMem) DragonBonesNode.preLowMem(files); } catch (e) {}   // J451: atlas lớn 1 lần đọc
            cc.loader.load(files, function () {
                for (var j = 0; j < list.length; j++) self._atlReady[list[j]] = 1;
                self._atlState = 2;
            });
        });
    },
    // textureFile dạng "res/character/texture_mainscene_<x>.json" ⇒ bản tuyết nếu bật và đã nạp xong.
    atlasFor: function (textureFile) {
        if (!this.atlasWanted()) return textureFile;
        if (cc.sys.isNative && typeof jsb !== "undefined" && jsb.fileUtils) {
            var mn = /texture_((?:mainscene_)?[a-z0-9_]+)\.json$/.exec(textureFile);
            if (mn) { var pj = this.dirFor(1) + "texture_" + mn[1] + ".json";
                if (jsb.fileUtils.isFileExist(pj) && jsb.fileUtils.isFileExist(pj.replace(/\.json$/, ".png"))) { this._atlUsed = (this._atlUsed || 0) + 1; return pj; } }
            return textureFile;
        }
        if (this._atlState !== 2) { this.preloadAtlas(); return textureFile; }
        var m = /texture_((?:mainscene_)?[a-z0-9_]+)\.json$/.exec(textureFile);   // khoá = tên đầy đủ; chỉ stem có trong atlas_list.json mới được đổi
        if (m && this._atlReady[m[1]]) { this._atlUsed = (this._atlUsed || 0) + 1; return this.dirFor(1) + "texture_" + m[1] + ".json"; }
        return textureFile;
    },
    applySnow: function (host, layer) {
        var st = host._seasonFx, self = this;
        if (!st || st.snow) return;
        st.snow = { items: [], gone: false };
        var snow = st.snow;
        cc.loader.loadJson(this.dirFor(1) + "manifest.json", function (err, man) {
            if (err || !man || snow.gone || st.layer !== layer) return;
            var targets = self.snowTargets(host), files = [], i;
            for (i = 0; i < targets.length; i++) if (man[targets[i].key]) files.push(self.dirFor(1) + man[targets[i].key]);
            if (!files.length) return;
            cc.loader.load(files, function () {
                if (snow.gone || st.layer !== layer) return;   // đã tắt/rời màn trong lúc nạp
                for (var j = 0; j < targets.length; j++) {
                    var t = targets[j];
                    if (man[t.key]) self.swapOne(snow, t, self.dirFor(1) + man[t.key]);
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

    // ---------- hạt: 3 lớp chiều sâu (xa/giữa/gần) ----------
    // LAYERS: tỉ lệ số hạt, cỡ, vận tốc rơi (px/s), alpha, biên lắc, hệ số gió (lớp gần bị gió cuốn mạnh hơn).
    LAYERS: [
        { share: 0.40, r: [2.0, 3.2], vy: [16, 32],  a: [80, 140],  amp: [4, 9],   wind: 0.5, halo: 0 },
        { share: 0.35, r: [3.6, 5.4], vy: [38, 65],  a: [140, 210], amp: [8, 16],  wind: 1.0, halo: 0 },
        { share: 0.25, r: [6.0, 9.0], vy: [85, 130], a: [110, 190], amp: [12, 24], wind: 1.5, halo: 1 }
    ],
    rnd: function (r) { return r[0] + Math.random() * (r[1] - r[0]); },

    // Dựng sẵn hình hạt MỘT LẦN vào 1 RenderTexture (dải 5 ô 32x32) ⇒ mỗi hạt là cc.Sprite cùng texture (tự gộp
    // draw call), thay vì mỗi hạt một DrawNode. Lỗi/không hỗ trợ ⇒ trả null, makeParticle quay về DrawNode.
    // Ô: 0 bông 6 cánh (r=14) | 1 hạt mềm (quầng 14, lõi 6) | 2 lấp lánh (tia 14) | 3 cánh vàng | 4 cánh hồng.
    CELL: 32,
    bakeAtlas: function (layer, theme) {
        // WEB (20/11): trên WebGL của trình duyệt RenderTexture.begin/visit/end KHÔNG vẽ DrawNode ra texture (dải ô gần như
        // trống ⇒ tuyết mờ gần như không thấy). Web quay về DrawNode từng hạt (đã kiểm: rõ như native). Native giữ nguyên.
        if (!cc.sys.isNative) return null;
        try {
            var C = this.CELL, i, dn, rt = cc.RenderTexture.create(C * 5, C);
            if (!rt || !rt.getSprite) return null;
            var cells = [];
            for (i = 0; i < 5; i++) {
                dn = cc.DrawNode.create();
                dn.setPosition(C * i + C / 2, C / 2);
                if (i === 0) this.drawFlake(dn, 14, cc.color(255, 255, 255, 255));
                else if (i === 1) { dn.drawDot(cc.p(0, 0), 14, cc.color(235, 245, 255, 72)); dn.drawDot(cc.p(0, 0), 6, cc.color(255, 255, 255, 255)); }
                else if (i === 2) {
                    dn.drawDot(cc.p(0, 0), 4, cc.color(255, 255, 255, 240));
                    dn.drawSegment(cc.p(-14, 0), cc.p(14, 0), 0.9, cc.color(220, 240, 255, 210));
                    dn.drawSegment(cc.p(0, -14), cc.p(0, 14), 0.9, cc.color(220, 240, 255, 210));
                } else this.drawPetal(dn, 13, i === 3 ? cc.color(255, 214, 64, 255) : cc.color(255, 176, 200, 255));
                cells.push(dn);
            }
            rt.begin();
            for (i = 0; i < cells.length; i++) cells[i].visit();
            rt.end();
            layer._rt = rt;                                    // chỉ giữ tham chiếu để texture sống; KHÔNG addChild (tránh vẽ dải ra màn)
            return rt.getSprite().getTexture();
        } catch (e) { cc.log("SeasonFx bake: " + e); return null; }
    },
    cellSprite: function (layer, cell) {
        var C = this.CELL, sp = cc.Sprite.create(layer._tex, cc.rect(cell * C, 0, C, C));
        return sp;
    },

    makeParticle: function (layer, theme, win, idx, n) {
        // idx → lớp theo tỉ lệ cố định (xa trước, gần sau) để tổng đúng n.
        var f = (idx + 0.5) / n, li = 0, acc = this.LAYERS[0].share;
        while (f > acc && li < this.LAYERS.length - 1) { li++; acc += this.LAYERS[li].share; }
        var L = this.LAYERS[li];
        var r = this.rnd(L.r), alpha = Math.floor(this.rnd(L.a));
        var node = null, kind = 0;                             // kind: 0 bông 6 cánh, 1 hạt mềm, 2 lấp lánh, 3 cánh hoa
        var roll = Math.random(), tex = layer._tex, cell, sc;
        if (theme === 2) { kind = 3; cell = Math.random() < 0.5 ? 3 : 4; sc = r * 1.3 / 13; }
        else if (roll < 0.05) { kind = 2; cell = 2; sc = r / 10; }                       // ~5% lấp lánh
        else if (roll < 0.40 || r < 3.2) { kind = 1; cell = 1; sc = r * 1.7 / 14; }      // hạt mềm: lõi + quầng mờ
        else { kind = 0; cell = 0; sc = r / 14; }                                        // bông 6 cánh sắc nét
        if (tex) {
            node = this.cellSprite(layer, cell);
            node.setScale(sc);
            node.setOpacity(alpha);
        } else {                                               // dự phòng: vẽ DrawNode (mỗi hạt một node)
            node = cc.DrawNode.create();
            var white = cc.color(255, 255, 255, alpha);
            if (kind === 3) this.drawPetal(node, r * 1.3, cell === 3 ? cc.color(255, 214, 64, alpha) : cc.color(255, 176, 200, alpha));
            else if (kind === 2) {
                node.drawDot(cc.p(0, 0), r * 0.4, cc.color(255, 255, 255, 235));
                node.drawSegment(cc.p(-r * 1.4, 0), cc.p(r * 1.4, 0), 0.9, cc.color(220, 240, 255, 200));
                node.drawSegment(cc.p(0, -r * 1.4), cc.p(0, r * 1.4), 0.9, cc.color(220, 240, 255, 200));
            } else if (kind === 1) {
                node.drawDot(cc.p(0, 0), r * 1.7, cc.color(235, 245, 255, Math.floor(alpha * 0.28)));
                node.drawDot(cc.p(0, 0), r * 0.75, white);
            } else this.drawFlake(node, r, white);
        }
        layer.addChild(node, li);
        var p = {
            node: node, kind: kind, wind: L.wind, r: r, sc: sc, sprite: !!tex,
            x: Math.random() * win.width,
            y: Math.random() * (win.height + 60),
            vy: this.rnd(L.vy),
            amp: this.rnd(L.amp),
            phase: Math.random() * Math.PI * 2,
            ps: 0.4 + Math.random() * 0.7,                     // tốc độ lắc (rad/s)
            rs: (kind === 0 || kind === 3) ? (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 12) : 0, // xoay chậm (độ/s)
            tw: Math.random() * Math.PI * 2                    // pha nhấp nháy
        };
        node.setPosition(p.x, p.y);
        node.setRotation(Math.random() * 360);
        return p;
    },

    // Gió toàn cục: đích mới mỗi 6–12 s trong -40…+40 px/s (30% lặng gió), nội suy mượt (smoothstep).
    stepWind: function (w, dt) {
        w.t += dt;
        if (w.t >= w.dur) {
            w.from = w.to;
            w.to = Math.random() < 0.3 ? 0 : (Math.random() * 80 - 40);
            w.t = 0;
            w.dur = 6 + Math.random() * 6;
        }
        var k = w.t / w.dur;
        w.cur = w.from + (w.to - w.from) * (k * k * (3 - 2 * k));
        return w.cur;
    },

    // Bông tuyết 6 cánh: 6 tia + 2 cặp nhánh mỗi tia.
    drawFlake: function (node, r, color) {
        var i, k, a, x, y, t, l, bx, by;
        for (i = 0; i < 6; i++) {
            a = i * Math.PI / 3;
            x = Math.cos(a) * r;
            y = Math.sin(a) * r;
            node.drawSegment(cc.p(0, 0), cc.p(x, y), 0.9, color);
            for (k = 1; k <= 2; k++) {
                t = k === 1 ? 0.5 : 0.78;
                l = r * (k === 1 ? 0.4 : 0.28);
                bx = Math.cos(a) * r * t;
                by = Math.sin(a) * r * t;
                node.drawSegment(cc.p(bx, by), cc.p(bx + Math.cos(a + 0.8) * l, by + Math.sin(a + 0.8) * l), 0.8, color);
                node.drawSegment(cc.p(bx, by), cc.p(bx + Math.cos(a - 0.8) * l, by + Math.sin(a - 0.8) * l), 0.8, color);
            }
        }
        node.drawDot(cc.p(0, 0), Math.max(0.7, r * 0.16), color);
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
        var win = cc.winSize, W = win.width, H = win.height;
        var wind = this.stepWind(layer._wind, dt);
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            p.phase += p.ps * dt;
            p.y -= p.vy * dt;
            p.x += wind * p.wind * dt;
            if (p.x < -20) p.x += W + 40; else if (p.x > W + 20) p.x -= W + 40;
            if (p.y < -16) {                      // quá đáy ⇒ tái dùng node, đặt lại ở trên đỉnh (ngoài màn)
                p.y = H + p.r * 2 + Math.random() * 50;
                p.x = Math.random() * W;
                p.phase = Math.random() * Math.PI * 2;
            }
            p.node.setPosition(p.x + Math.sin(p.phase) * p.amp, p.y);
            if (p.rs) p.node.setRotation(p.node.getRotation() + p.rs * dt);
            if (p.kind === 2) {                   // lấp lánh: nhịp opacity + co nhẹ
                p.tw += dt * 3.2;
                var tw = 0.5 + 0.5 * Math.sin(p.tw);
                p.node.setOpacity(Math.floor(60 + 195 * tw));
                p.node.setScale(p.sc * (0.7 + 0.5 * tw));
            }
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
        var file = this.overlayFor(theme);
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
