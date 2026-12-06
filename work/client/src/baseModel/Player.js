/**
 * Created with JetBrains WebStorm.
 * User: a2xm
 * Date: 14-6-3
 * Time: 14:17
 * To change this template use File | Settings | File Templates.
 */
// T185 — khung/avatar ĐỘNG quà top 1 BXH Nạp (khung 901) / Lực chiến (khung 902, avatar 9001/9002).
// Ảnh: res/lb_reward/lb_frames|lb_avatars (.plist/.png, nạp ở LogoScene) + lb_glow.png. Mọi chỗ vẽ avatar/khung
// đều đi qua getIcon/getFrame ⇒ tên "#item_901.png" / "#head_9001.jpg" là KHUNG ẢNH ALIAS (bản sao khung đầu);
// cc.Sprite.setSpriteFrame được bọc: gặp alias ⇒ chạy cc.Animate lặp, rời màn (onExit) ⇒ dừng + gỡ lớp lửa.
// Trần 6 sprite động cùng lúc (mỗi màn ≤ 2); lớp lửa (fade/scale) chỉ cho sprite động ĐẦU TIÊN.
// T207: JSB autorelease cc.Animation ⇒ c.anim/c.miniAnim phải retain (khung MINI đứng im trên iPhone).
// J208: trên JSB, override `sp.onEnter` gán ĐÈ LÊN INSTANCE không được C++ gọi lại ⇒ khung không bao giờ _begin
// (và onExit không gọi ⇒ _active giữ sprite đã huỷ, isRunning()/stopActionByTag trên wrapper chết ném
// "Invalid Native Object"). Nguồn web (frameworks/cocos2d-html5/cocos2d/core/base-nodes/CCNode.js:1518
// `onEnter: function () { ... _arrayMakeObjectsPerformSelector(children, onEnter) ... }`) chỉ chứng minh web.
// Mã JSB (scripting/js-bindings) KHÔNG có trong repo ⇒ chưa xác định bằng nguồn engine.
// Cách chắc chắn cho cả hai: MỘT bộ quét toàn cục bằng scheduler (0,25 s) làm đường CHÍNH; onEnter/onExit chỉ
// còn là đường nhanh trên web. Mọi lời gọi method trên sprite đều qua _valid/_alive + try/catch từng sprite.
var LbReward = {
    CFG: {
        f901: {kind: "frame", id: 901, prefix: "lbf_nap_", n: 12, dt: 0.1, alias: "item_901.png", hole: [97, 115], mini: "lbm_nap_", name: "TOP NẠP SERVER", board: "Nạp", what: "khung", fit: 296},
        f902: {kind: "frame", id: 902, prefix: "lbf_srv_", n: 4, dt: 0.14, alias: "item_902.png", hole: [114, 103], off: [6.5, -4.5], mini: "lbm_srv_", name: "TOP LỰC CHIẾN", board: "Lực chiến", what: "khung", fit: 227},
        // J283: quà mốc $800 "Nạp Mỗi Ngày" — MỞ VĨNH VIỄN (server misc.framesOwned).
        // J285: ảnh mới lỗ GẦN VUÔNG (238x204, lỗ 123x103) — lỗ lệch tâm ảnh nên dùng `off` (px ảnh, y hướng lên).
        // `fit` = cạnh lớn của ảnh khung (ô Đổi khung dùng khi sprite chưa kịp có kích thước).
        f903: {kind: "frame", id: 903, prefix: "lbf_n800_", n: 9, dt: 0.16, alias: "item_903.png", hole: [123, 103], off: [2, -25], mini: "lbm_n800_", name: "TOP NẠP", board: "Nạp", what: "khung", fit: 238,
            tip: "Nạp đủ $800 trong sự kiện Nạp Mỗi Ngày để mở VĨNH VIỄN khung này."},
        // J366: khung 904 "Khung Băng Vương" (sự kiện Lễ Hội Tuyết Trắng) — 9 khung lấp lánh, lỗ 104x102 lệch tâm (tools/xmas/frame904.py).
        f904: {kind: "frame", id: 904, prefix: "lbf_ice_", n: 9, dt: 0.16, alias: "item_904.png", hole: [104, 102], off: [-0.5, -11.5], mini: "lbm_ice_", name: "Khung Băng Vương", board: "Sự kiện", what: "khung", fit: 176,
            tip: "Phần thưởng Lễ Hội Tuyết Trắng."},
        // J399: khung động 905–908 phối màu riêng (tools/dynhead/frames.py, nguồn chuỗi khung bản tham khảo 1.0.3.78) + vệt sáng/lấp lánh.
        // k = hệ số ô (thay STATIC_K): khung có cánh/trang trí rộng vẫn giữ LỖ vừa avatar. sheet = plist riêng, nạp LƯỜI ở ensure (native)
        // / nạp nền ở LogoScene (web) ⇒ không tốn bộ nhớ khi người chơi chưa có khung.
        f905: {kind: "frame", id: 905, prefix: "lbf_tulo_", n: 20, dt: 1 / 12, alias: "item_905.png", hole: [103, 102], off: [1.0, 2.0], k: 1.4, mini: "lbm_tulo_", sheet: "res/lb_reward/lb_fx_905.plist", name: "Khung Tử Lôi", fit: 140, tip: "Khung động giới hạn — nhận qua sự kiện và quà đặc biệt."},
        f906: {kind: "frame", id: 906, prefix: "lbf_hna_", n: 36, dt: 1 / 12, alias: "item_906.png", hole: [99, 94], off: [0.5, 1.5], k: 1.79, mini: "lbm_hna_", sheet: "res/lb_reward/lb_fx_906.plist", name: "Khung Huyết Ấn", fit: 165, tip: "Khung động giới hạn — nhận qua sự kiện và quà đặc biệt."},
        f907: {kind: "frame", id: 907, prefix: "lbf_lhp_", n: 20, dt: 1 / 12, alias: "item_907.png", hole: [97, 96], off: [-1.5, -3.5], k: 2.337, mini: "lbm_lhp_", sheet: "res/lb_reward/lb_fx_907.plist", name: "Khung Lam Phượng", fit: 220, tip: "Khung động giới hạn — nhận qua sự kiện và quà đặc biệt."},
        f908: {kind: "frame", id: 908, prefix: "lbf_dtt_", n: 30, dt: 1 / 12, alias: "item_908.png", hole: [110, 88], off: [0.0, -7.0], k: 1.657, mini: "lbm_dtt_", sheet: "res/lb_reward/lb_fx_908.plist", name: "Khung Đêm Tuyết Trắng", fit: 143, tip: "Khung động giới hạn — nhận qua sự kiện và quà đặc biệt."},
        // J425d: khung Cây Thông Ước Nguyện (tools/xmas/frame909.py, ảnh Gemini tree_frames.png). 909 = mốc cây 30 + BXH #2–3, 910 = mốc 60 + BXH #1.
        f909: {kind: "frame", id: 909, prefix: "lbf_dthong_", n: 12, dt: 0.1, alias: "item_909.png", hole: [106, 104], off: [-1.0, 3.0], k: 2.069, mini: "lbm_dthong_", sheet: "res/lb_reward/lb_fx_909.plist", name: "Khung Đèn Thông", fit: 211, tip: "Cây Thông Ước Nguyện: cây đạt cấp 30, hoặc top 2–3 BXH góp Nước."},
        f910: {kind: "frame", id: 910, prefix: "lbf_saouoc_", n: 10, dt: 0.11, alias: "item_910.png", hole: [127, 108], off: [0.0, -16.5], k: 2.134, mini: "lbm_saouoc_", sheet: "res/lb_reward/lb_fx_910.plist", name: "Khung Sao Ước Nguyện", fit: 226, tip: "Cây Thông Ước Nguyện: cây đạt cấp 60, hoặc top 1 BXH góp Nước."},
        // J462 Đấu Hạng (tools/ranked/frames_ranked.py)
        f911: {kind: "frame", id: 911, prefix: "lbf_rkleg_", n: 18, dt: 0.11, alias: "item_911.png", hole: [100, 98], off: [-1.0, -16.0], k: 2.363, mini: "lbm_rkleg_", sheet: "res/lb_reward/lb_fx_911.plist", name: "Khung Truyền Thuyết", fit: 227, tip: "Đấu Hạng: đạt bậc Truyền Thuyết trong mùa."},
        f912: {kind: "frame", id: 912, prefix: "lbf_rkkage_", n: 18, dt: 0.11, alias: "item_912.png", hole: [100, 98], off: [-0.5, -6.0], k: 2.217, mini: "lbm_rkkage_", sheet: "res/lb_reward/lb_fx_912.plist", name: "Khung Kage Đấu Hạng", fit: 213, tip: "Đấu Hạng: kết thúc mùa ở bậc Kage trở lên."},
        f913: {kind: "frame", id: 913, prefix: "lbf_rkone_", n: 18, dt: 0.125, alias: "item_913.png", hole: [104, 96], off: [-2.5, -6.5], k: 2.486, mini: "lbm_rkone_", sheet: "res/lb_reward/lb_fx_913.plist", name: "Khung Đệ Nhất Nhẫn Giả", fit: 234, tip: "Đấu Hạng: TOP 1 liên server cuối mùa."},
        f914: {kind: "frame", id: 914, prefix: "lbf_rkcup_", n: 18, dt: 0.125, alias: "item_914.png", hole: [104, 94], off: [0.5, -3.5], k: 2.431, mini: "lbm_rkcup_", sheet: "res/lb_reward/lb_fx_914.plist", name: "Khung Vô Địch Giải Tuần", fit: 224, tip: "Đấu Hạng: vô địch Giải Thứ 7."},
        // J488: khung lấy nguyên màu từ game tham khảo (tools/dynhead/frames_ref.py). 915–917 = quà VĨNH VIỄN top BXH tháng 12 (server lb_reward PROMO).
        f915: {kind: "frame", id: 915, prefix: "lbf_kimvuong_", n: 6, dt: 0.12, alias: "item_915.png", hole: [94, 93], off: [-1.0, -20.5], k: 2.424, mini: "lbm_kimvuong_", sheet: "res/lb_reward/lb_fx_915.plist", name: "Khung Kim Vương", fit: 221, tip: "BXH Nạp / Lực chiến tháng 12: hạng 1 mỗi tuần nhận VĨNH VIỄN."},
        f916: {kind: "frame", id: 916, prefix: "lbf_dongtuyet_", n: 32, dt: 0.12, alias: "item_916.png", hole: [93, 92], off: [-0.5, 6.5], k: 1.73, mini: "lbm_dongtuyet_", sheet: "res/lb_reward/lb_fx_916.plist", name: "Khung Đông Tuyết", fit: 156, tip: "BXH Nạp / Lực chiến tháng 12: hạng 4–10 mỗi tuần nhận VĨNH VIỄN."},
        f917: {kind: "frame", id: 917, prefix: "lbf_vankhoi_", n: 11, dt: 0.125, alias: "item_917.png", hole: [92, 91], off: [22.5, 2.5], k: 2.062, mini: "lbm_vankhoi_", sheet: "res/lb_reward/lb_fx_917.plist", name: "Khung Vân Khói", fit: 184, tip: "BXH Nạp / Lực chiến tháng 12: hạng 2–3 mỗi tuần nhận VĨNH VIỄN."},
        f918: {kind: "frame", id: 918, prefix: "lbf_bido_", n: 10, dt: 0.125, alias: "item_918.png", hole: [108, 100], off: [-17.5, 11.0], k: 1.856, mini: "lbm_bido_", sheet: "res/lb_reward/lb_fx_918.plist", name: "Khung Bí Đỏ", fit: 182, tip: "Khung sự kiện."},
        h9001: {kind: "head", id: 9001, prefix: "lba_naruto_", n: 12, dt: 0.1, alias: "head_9001.jpg", name: "Avatar Naruto", board: "Lực chiến", what: "avatar"},
        // J285: avatar động TOP 1 BXH Nạp (server lb_owned.heads khi lbReward.nap).
        h9004: {kind: "head", id: 9004, prefix: "lba_kurama_", n: 9, dt: 0.14, alias: "head_9004.jpg", name: "Avatar Naruto Cửu Vĩ", board: "Nạp", what: "avatar"},
        h9003: {kind: "head", id: 9003, prefix: "lba_itachi_", n: 6, seq: [0, 1, 2, 3, 4, 5, 4, 3, 2, 1], dt: 0.12, alias: "head_9003.jpg", name: "Avatar Itachi", board: "Lực chiến", what: "avatar"},
        h9002: {kind: "head", id: 9002, prefix: "lba_sasuke_", n: 12, dt: 0.1, alias: "head_9002.jpg", name: "Avatar Sasuke", board: "Lực chiến", what: "avatar"},
        // J399: đầu NINJA động (theo bản tham khảo 1.0.3.78 "Animated Frame"; ảnh tools/dynhead/build.py -> res/lb_reward/lb_heroes).
        // hero:true = alias ĐÈ đúng khung tĩnh head_<id>.jpg của hero_head.plist (nạp trước, không bao giờ gỡ) ⇒ MỌI chỗ vẽ
        // "#head_<id>.jpg" (danh sách ninja, đội hình, BXH, ô quà…) tự chạy; không lửa nền, không vào danh sách Đổi avatar.
        h10020: {kind: "head", hero: true, id: 10020, prefix: "lbh_10020_", n: 15, dt: 1 / 12, alias: "head_10020.jpg", name: "Naruto"},
        h10030: {kind: "head", hero: true, id: 10030, prefix: "lbh_10030_", n: 17, dt: 1 / 12, alias: "head_10030.jpg", name: "Sasuke"}
    },
    // T203 — trần số sprite động chạy CÙNG LÚC. Trước là 6, quá thấp: ô BXH/chat/thông tin người chơi
    // (mỗi ô một khung) + khung của màn trước còn sống ⇒ 6 slot kín trước khi tới ô cần xem, khung ĐỨNG YÊN.
    // Ảnh khung nằm chung MỘT texture (lb_frames.png) nên thêm sprite gần như không tốn gì; 40 đủ cho cả màn.
    MAX: 40,
    STATIC_K: 1.8,       // T216 — ô khung tĩnh thường = 180/100 × cạnh avatar (item_8xx.png 180x180, head_*.jpg 100x100)
    TAG: 18505,
    GLOW_TAG: 18506,
    _active: [],
    _pending: [],        // sprite đã tag nhưng chưa có slot (chờ slot trống rồi chạy, KHÔNG đứng yên vĩnh viễn)
    _tagged: [],         // J208 — MỌI sprite đã tag (bộ quét toàn cục đọc danh sách này, không cần onEnter)
    _errs: [],           // J208 — 3 lỗi đầu (chuỗi ≤120 ký tự) gửi kèm chẩn đoán
    _diagAt: 0,          // J208 — lần gửi ClientDiag gần nhất (giới hạn 1 lần/30 s)
    _scanned: false,     // J208 — đã đăng ký bộ quét scheduler chưa
    _hooked: false,

    byAlias: function (name) { var k; for (k in LbReward.CFG) if (LbReward.CFG[k].alias === name && LbReward.CFG[k].ready) return LbReward.CFG[k]; return null; },
    _cfgOf: function (kind, id) { return LbReward.CFG[(kind === "frame" ? "f" : "h") + id] || null; },

    // Tạo (một lần) alias + dãy khung hoạt hình; false nếu bảng ảnh chưa có (bản cũ/chưa nạp) ⇒ chỗ gọi dùng ảnh mặc định.
    ensure: function (kind, id) {
        var c = LbReward._cfgOf(kind, id);
        if (!c) return false;
        if (c.ready) return true;
        var cache = cc.spriteFrameCache, frames = [], i;
        if (c.sheet && !cache.getSpriteFrame(c.prefix + "00.png")) LbReward._loadSheet(c);   // J399: sheet riêng nạp lười
        for (i = 0; i < c.n; i++) {
            var name = c.n === 1 ? c.prefix + ".png" : c.prefix + (i < 10 ? "0" : "") + i + ".png";
            var f = cache.getSpriteFrame(name);
            if (!f) return false;
            f._lbAnim = true;
            frames.push(f);
        }
        if (c.seq) { var q = [], j; for (j = 0; j < c.seq.length; j++) q.push(frames[c.seq[j]]); var seqFrames = q; }
        var f0 = frames[0];
        var alias = new cc.SpriteFrame(f0.getTexture(), f0.getRect());
        alias._lbCfg = c;
        cache.addSpriteFrame(alias, c.alias);
        c.anim = c.n > 1 ? new cc.Animation(c.seq ? seqFrames : frames, c.dt) : null;
        if (c.anim && cc.sys.isNative && c.anim.retain) c.anim.retain();   // JSB: autorelease ⇒ phải giữ, dùng lại ở khung hình sau (T207)
        if (c.mini) {                                   // T187: bản MINI (chỉ dải viền sát lỗ) cho ô nhỏ — thiếu ảnh ⇒ dùng khung đầy đủ
            var mf = [], mi;
            for (mi = 0; mi < c.n; mi++) {
                var m = cache.getSpriteFrame(c.mini + (mi < 10 ? "0" : "") + mi + ".png");
                if (!m) { mf = null; break; }
                m._lbAnim = true; mf.push(m);
            }
            if (mf) {
                var mq = mf;
                if (c.seq) { mq = []; for (var mj = 0; mj < c.seq.length; mj++) mq.push(mf[c.seq[mj]]); }
                c.miniFirst = mf[0]; c.miniAnim = new cc.Animation(mq, c.dt);
                if (cc.sys.isNative && c.miniAnim.retain) c.miniAnim.retain();   // T207 như trên
            }
        }
        c.ready = true;
        if (!LbReward._hooked) LbReward._hook();
        return true;
    },

    // J399: nạp plist khung riêng khi cần. Native: đọc đồng bộ nếu tệp có (gói nóng cũ thiếu ⇒ bỏ qua, ensure trả false).
    // Web: chỉ addSpriteFrames khi cc.loader đã có sẵn (LogoScene nạp nền); chưa có ⇒ lần sau.
    _loadSheet: function (c) {
        try {
            var png = c.sheet.replace(/\.plist$/, ".png");
            if (cc.sys.isNative) { if (!(jsb.fileUtils.isFileExist(c.sheet) && jsb.fileUtils.isFileExist(png))) return; }
            else if (!cc.loader.getRes(c.sheet)) return;
            cc.spriteFrameCache.addSpriteFrames(c.sheet);
        } catch (e) { LbReward._err(e); }
    },
    sheets: function () { var out = [], k; for (k in LbReward.CFG) if (LbReward.CFG[k].sheet) out.push(LbReward.CFG[k].sheet, LbReward.CFG[k].sheet.replace(/\.plist$/, ".png")); return out; },

    _hook: function () {
        LbReward._hooked = true;
        var orig = cc.Sprite.prototype.setSpriteFrame;
        cc.Sprite.prototype.setSpriteFrame = function (f) {
            orig.apply(this, arguments);
            if (typeof f === "string") f = cc.spriteFrameCache.getSpriteFrame(f);
            if (f && f._lbCfg) { if (this._lbMini) { this._lbMini = false; LbReward._halt(this); this._lbCfg = null; } LbReward._tag(this, f._lbCfg); }
            else if (this._lbCfg && !(f && f._lbAnim)) LbReward._untag(this);
        };
        // T189 — JSB (iPhone/Android): new cc.Sprite("#name") / initWithSpriteFrame* / cc.Sprite.create* đi thẳng C++, KHÔNG qua
        // setSpriteFrame JS ⇒ không gắn cfg ⇒ đứng im (đã tái hiện trên Waydroid). Bọc thêm các cửa tạo, nhận theo TÊN alias.
        var by = LbReward._byAlias = {}, k;
        for (k in LbReward.CFG) by[LbReward.CFG[k].alias] = LbReward.CFG[k];
        var P = cc.Sprite.prototype, names = ["_ctor", "ctor", "initWithSpriteFrameName", "initWithSpriteFrame", "init"], i;
        var wrapI = function (key) {
            var o = P[key];
            if (typeof o !== "function") return;
            P[key] = function (a) { var r = o.apply(this, arguments); if (a !== undefined && a !== null && typeof a !== "number") LbReward._auto(this, a); return r; };
        };
        for (i = 0; i < names.length; i++) wrapI(names[i]);
        var cn = ["create", "createWithSpriteFrameName", "createWithSpriteFrame"];
        var wrapC = function (key) {
            var o = cc.Sprite[key];
            if (typeof o !== "function") return;
            cc.Sprite[key] = function (a) { var r = o.apply(this, arguments); if (r && a !== undefined && a !== null) LbReward._auto(r, a); return r; };
        };
        for (i = 0; i < cn.length; i++) wrapC(cn[i]);
        LbReward._sched();
    },

    // J208 — đăng ký MỘT bộ quét toàn cục (gọi 1 lần trong _hook). Chữ ký html5 3.12
    // (frameworks/cocos2d-html5/cocos2d/core/CCScheduler.js:549) = schedule(callback, target, interval, repeat, delay, paused),
    // trùng chữ ký JSB. Nếu JSB đòi target là cc.Ref thật ⇒ dùng một cc.Node ẩn (retain) làm target, callback là update của nó.
    _sched: function () {
        if (LbReward._scanned) return;
        var s = null;
        try { s = cc.director && cc.director.getScheduler && cc.director.getScheduler(); } catch (e) { s = null; }
        if (!s || typeof s.schedule !== "function") return;
        var rep = typeof cc.REPEAT_FOREVER === "number" ? cc.REPEAT_FOREVER : -1;
        try {
            s.schedule(LbReward._scan, LbReward, 0.25, rep, 0, false);
            LbReward._scanned = true;
            return;
        } catch (e) { LbReward._err(e); }
        try {                                            // JSB: target phải là object native còn sống
            var n = new cc.Node();
            n.update = function () { LbReward._scan(); };
            if (cc.sys && cc.sys.isNative && n.retain) n.retain();
            LbReward._node = n;
            s.schedule(n.update, n, 0.25, rep, 0, false);
            LbReward._scanned = true;
        } catch (e2) { LbReward._err(e2); }
    },

    // J208 — ghi 3 lỗi đầu (mỗi lỗi ≤120 ký tự) để gửi kèm chẩn đoán từ máy thật.
    _err: function (e) {
        var m = "" + ((e && (e.message || e.msg)) || e || "?");
        if (m.length > 120) m = m.slice(0, 120);
        if (!LbReward._errT) LbReward._errT = {};
        if (LbReward._errT[m]) return;
        LbReward._errT[m] = 1;
        if (LbReward._errs.length < 3) LbReward._errs.push(m);
    },

    // Wrapper native còn sống? (web/không có isObjectValid ⇒ luôn coi là sống, chỉ dựa try/catch)
    _valid: function (sp) {
        if (!sp) return false;
        if (cc.sys && cc.sys.isNative && cc.sys.isObjectValid) {
            try { return !!cc.sys.isObjectValid(sp); } catch (e) { return false; }
        }
        return true;
    },
    // Sống VÀ đang chạy trên cây scene. Sprite đã bị C++ giải phóng ⇒ false, không ném.
    _alive: function (sp) {
        if (!sp) return false;
        if (!LbReward._valid(sp)) return false;
        try { return !!(sp.isRunning && sp.isRunning()); } catch (e) { LbReward._err(e); return false; }
    },

    // J442 — RÒ BỘ NHỚ WEB: _valid() trên web luôn true ⇒ sprite khung của màn đã rời KHÔNG BAO GIỜ ra khỏi _tagged
    // (prod pid 21 "tagged":678) và qua _parent giữ cả MainScene cũ + toàn bộ UI/model của nó: đo slot +1,7 MB heap
    // mỗi lần đánh xong về làng, 6/6 MainScene không được thu hồi ⇒ 75 phút heap 570–680 MB ⇒ đen màn/sập tab 29/11.
    // Sprite KHÔNG chạy, gốc là một scene không còn trong director (đang chạy/sắp chạy/chồng) ⇒ cũ; gốc không phải scene
    // (đã tách khỏi cây) quá 60 s ⇒ cũ. Native giữ nguyên đường isObjectValid.
    _stale: function (sp) {
        if (cc.sys && cc.sys.isNative) return false;
        var r = sp, d = 0, D = cc.director, now = Date.now();
        while (r._parent && d < 300) { r = r._parent; d++; }
        if (r instanceof cc.Scene) {
            if (r === D._runningScene || r === D._nextScene) return false;
            if (D._scenesStack && D._scenesStack.indexOf(r) >= 0) return false;
            return true;
        }
        if (!sp._lbOffAt) { sp._lbOffAt = now; return false; }
        return now - sp._lbOffAt > 60000;
    },
    // Gỡ khỏi mọi danh sách toàn cục nhưng GIỮ _lbCfg: nếu sprite được gắn lại lên màn, hook onEnter tự đưa vào lại.
    _park: function (sp) {
        var cfg = sp._lbCfg;
        LbReward._halt(sp);
        LbReward._drop(sp);
        sp._lbCfg = cfg;
        sp._lbStale = true;
        sp._lbOffAt = 0;
    },
    // J208 — bỏ sprite khỏi MỌI danh sách mà KHÔNG gọi method native (wrapper có thể đã chết).
    _drop: function (sp) {
        var L = [LbReward._tagged, LbReward._active, LbReward._pending], i, j;
        for (i = 0; i < L.length; i++) {
            for (j = L[i].length - 1; j >= 0; j--) if (L[i][j] === sp) L[i].splice(j, 1);
        }
        sp._lbRun = false;
        sp._lbCfg = null;
        sp._lbGlow = null;
    },

    // J208 — bộ quét 0,25 s: đường CHÍNH để bắt đầu/dừng khung động (không phụ thuộc onEnter/onExit của JSB).
    // Lỗi của một sprite không được chặn cả vòng.
    _scan: function () {
        var t = LbReward._tagged, i, sp, run;
        if (!t.length) return;
        // J402: mỗi lệnh gọi xuống native ~30–40 µs (Waydroid), điện thoại chậm hơn nhiều ⇒ bớt lệnh thừa mỗi nhịp 0.25 s:
        // isObjectValid chỉ 1 lần (trước gọi 2 lần qua _alive), _runAct (kiểm action/lửa nền còn chạy) mỗi 4 nhịp = 1 s.
        var full = ((LbReward._tick = (LbReward._tick || 0) + 1) & 3) === 0;
        for (i = t.length - 1; i >= 0; i--) {
            sp = t[i];
            try {
                if (!LbReward._valid(sp)) { LbReward._drop(sp); continue; }
                if (!sp._lbCfg) { t.splice(i, 1); continue; }
                if (sp._lbVeil && Date.now() - sp._lbVeil > 700) LbReward._unveil(sp);   // T304: không tìm được avatar để khớp ⇒ vẫn hiện
                try { run = !!(sp.isRunning && sp.isRunning()); } catch (eR) { LbReward._err(eR); run = false; }
                if (run) { sp._lbOffAt = 0; if (!sp._lbRun) LbReward._begin(sp); else if (full) LbReward._runAct(sp); if (sp._lbCfg.kind !== "head") LbReward._fit(sp); }   // T213: khớp lỗ↔avatar lại mỗi nhịp (cha đổi tỉ lệ/avatar tạo sau)
                else {
                    if (sp._lbRun) LbReward._halt(sp);
                    if (full && LbReward._stale(sp)) LbReward._park(sp);   // J442
                }
            } catch (e) { LbReward._err(e); LbReward._drop(sp); }
        }
        LbReward._diag();
    },

    // J208 — CHẨN ĐOÁN về server (đọc từ iPhone thật): ≤1 lần/30 s, chỉ khi CÓ khung động được tag. Lỗi gửi bị bỏ qua.
    _diag: function () {
        var t = LbReward._tagged.length;
        if (!t) return;
        var now = Date.now();
        if (LbReward._diagAt && now - LbReward._diagAt < 30000) return;
        LbReward._diagAt = now;
        var run = 0, i, sp;
        for (i = 0; i < LbReward._active.length; i++) {
            sp = LbReward._active[i];
            try { if (!LbReward._valid(sp) || !sp.getActionByTag || sp.getActionByTag(LbReward.TAG)) run++; } catch (e) { LbReward._err(e); }
        }
        LbReward._sendDiag({
            k: "lb",
            native: !!(cc.sys && cc.sys.isNative),
            tagged: t,
            active: LbReward._active.length,
            pending: LbReward._pending.length,
            running_frames: run,
            errs: LbReward._errs.slice(0, 3),
            ver: LbReward._ver()
        });
    },
    _sendDiag: function (p) {
        try {
            if (typeof Netty !== "undefined" && Netty && Netty.shared) Netty.shared().sendPackage("ClientDiag", p);
        } catch (e) { /* máy cũ/đang đăng nhập: bỏ qua, không ảnh hưởng game */ }
    },
    _ver: function () {
        try {
            var c = cc.game && cc.game.config;
            return (c && (c.version || c.ver)) || "";
        } catch (e) { return ""; }
    },

    // Nhận alias theo tên frame ("#head_9001.jpg" / "head_9001.jpg") hoặc đối tượng frame có _lbCfg ⇒ gắn cfg (không dựa thuộc tính JS native).
    _auto: function (sp, a) {
        var c = null;
        if (typeof a === "string") { if (a.charAt(0) === "#") a = a.substr(1); c = LbReward._byAlias[a]; }
        else if (a._lbCfg) c = a._lbCfg;
        if (c && c.ready && sp.isRunning) LbReward._tag(sp, c);
    },

    _tag: function (sp, c) {
        if (!LbReward._valid(sp)) return;
        var t = LbReward._tagged;
        if (sp._lbStale) { sp._lbStale = false; if (t.indexOf(sp) < 0) t.push(sp); }   // J442: sprite đã gỡ được tag lại
        if (sp._lbCfg === c) {                          // T203: đã tag nhưng bị hạ (hết slot) ⇒ thử chạy lại
            if (!sp._lbRun && LbReward._alive(sp)) LbReward._begin(sp);
            else if (sp._lbRun && LbReward._alive(sp)) LbReward._runAct(sp);   // J315
            return;
        }
        LbReward._halt(sp);
        sp._lbCfg = c;
        // T304: khung động tạo ra ở CỠ ẢNH GỐC (to), lần khớp lỗ↔avatar đầu tiên chạy sau 0,05–0,25 s ⇒ mỗi lần dòng BXH
        // dựng lại (cuộn) / mở bảng thông tin, khung hiện TO rồi co lại. Ẩn (opacity 0) tới lần khớp đầu, tối đa 0,7 s.
        if (c.kind !== "head" && c.hole && !sp._lbVeil) {
            try { sp._lbVeilOp = sp.getOpacity(); sp.setOpacity(0); sp._lbVeil = Date.now(); } catch (eV) { LbReward._err(eV); }
        }
        if (!sp._lbHooked) {
            sp._lbHooked = true;
            // Đường NHANH trên web (CCNode.js:1518 gọi child.onEnter). Trên JSB đường này có thể KHÔNG được gọi
            // ⇒ vẫn còn bộ quét _scan 0,25 s lo việc bắt đầu/dừng, nên không chặn gì nếu nó im.
            var oe = sp.onEnter, ox = sp.onExit;
            sp.onEnter = function () {
                try { if (oe) oe.call(this); } catch (e) { LbReward._err(e); }
                if (this._lbStale) { this._lbStale = false; if (this._lbCfg && LbReward._tagged.indexOf(this) < 0) LbReward._tagged.push(this); }   // J442
                if (!this._lbRun) LbReward._begin(this);
            };
            sp.onExit = function () {
                try { LbReward._halt(this); } catch (e) { LbReward._err(e); }
                try { if (ox) ox.call(this); } catch (e2) { LbReward._err(e2); }
            };
        }
        if (t.indexOf(sp) < 0) t.push(sp);              // J208: vào danh sách quét toàn cục (kể cả sprite CHƯA lên màn)
        if (LbReward._alive(sp)) LbReward._begin(sp);
    },
    _untag: function (sp) {
        LbReward._unveil(sp);   // T304: đổi sang khung thường khi còn đang ẩn ⇒ hiện lại
        sp._lbCfg = null;
        LbReward._halt(sp);
        var t = LbReward._tagged, i;
        for (i = t.length - 1; i >= 0; i--) if (t[i] === sp) t.splice(i, 1);
    },

    _begin: function (sp) {
        var c = sp._lbCfg;
        if (!c || sp._lbRun || !LbReward._valid(sp)) return;
        var a = LbReward._active, k;
        // T203 + J208: dọn slot của sprite đã chết; lỗi của sprite này không được chặn sprite khác.
        for (k = a.length - 1; k >= 0; k--) {
            try { if (!a[k]._lbRun || !LbReward._alive(a[k])) LbReward._halt(a[k]); } catch (e) { LbReward._err(e); }
        }
        if (c.kind !== "head") LbReward._fit(sp);   // T304: khớp NGAY khi lên màn (cha + avatar thường đã có), không chờ nhịp sau
        try { sp.scheduleOnce(function () { LbReward._fit(sp); }, 0.05); } catch (e2) { LbReward._err(e2); }
        sp._lbWantGlow = (a.length === 0 && c.kind === "head" && !c.hero);   // chỉ avatar có lớp lửa nền (vẽ trong _fit khi đã có vị trí)
        var w = LbReward._pending, j;
        for (j = w.length - 1; j >= 0; j--) if (w[j] === sp) w.splice(j, 1);
        if (a.length >= LbReward.MAX) { LbReward._wait(sp); return; }   // T203: hết trần ⇒ xếp hàng chờ slot, không nằm im
        sp._lbRun = true;
        a.push(sp);
        LbReward._runAct(sp);
    },

    // J315 — chạy (hoặc chạy LẠI) action hoạt hình của sprite; mỗi sprite một cc.animate riêng. Khung 902 là ảnh tĩnh: không có action.
    _runAct: function (sp) {
        var c = sp._lbCfg, g = sp._lbGlow;
        try {
            if (g && g._lbBase && LbReward._valid(g) && !g.getActionByTag(LbReward.GLOW_TAG)) LbReward._runGlow(g);
        } catch (e4) { LbReward._err(e4); }
        if (!c || !c.anim) return;
        try {
            if (sp.getActionByTag(LbReward.TAG)) return;
            var act = cc.repeatForever(cc.animate(sp._lbMini && c.miniAnim ? c.miniAnim : c.anim));
            act.setTag(LbReward.TAG);
            sp.runAction(act);
        } catch (e3) { LbReward._err(e3); }
    },

    // T187 — một chỗ căn chuẩn cho MỌI nơi vẽ avatar/khung động.
    // Avatar động: ảnh 100x100 = đúng cỡ avatar tĩnh (head_*.jpg) ⇒ mọi nơi (caller scale theo avatar tĩnh) tự khớp.
    // Khung động: ảnh đầy đủ có LỖ ≥ avatar 100 (cfg.hole). Nơi KHÔNG đủ chỗ (tràn màn / tràn dòng cha) ⇒ đổi sang
    // bản MINI (dải viền sát lỗ, lỗ đúng 100x100, viền 5 px) — vẫn ôm vừa avatar, không lộ góc, không tràn.
    // Dòng cha = tổ tiên dạng dòng (rộng ≥ 2.5 lần cao, cao ≤ 300). Cờ _lbFull (SelectFrameView) bỏ qua kiểm dòng.
    // Hộp world CỦA RIÊNG sprite (getBoundingBoxToWorld của cocos tính cả con ⇒ lớp lửa làm phồng).
    _box: function (sp) { return cc.rectApplyAffineTransform(cc.rect(0, 0, sp.width, sp.height), sp.getNodeToWorldTransform()); },
    _rowOf: function (sp) {
        var n = sp.parent, full = !!sp._lbFull, sb = LbReward._box(sp), cx = sb.x + sb.width / 2, cy = sb.y + sb.height / 2;
        while (n) {
            if (n._lbFull) full = true;
            var cs = n.getContentSize ? n.getContentSize() : null;
            if (cs && cs.height > 0 && cs.height <= 300 && cs.width >= 2.5 * cs.height && !(n instanceof cc.MenuItem)) {
                var nb = LbReward._box(n);   // chỉ tính là dòng cha khi tâm sprite nằm trong dòng
                if (cx >= nb.x && cx <= nb.x + nb.width && cy >= nb.y && cy <= nb.y + nb.height) return full ? null : n;
            }
            n = n.parent;
        }
        return null;
    },
    _inRect: function (box, r, tol) {
        return box.x >= r.x - tol && box.y >= r.y - tol && box.x + box.width <= r.x + r.width + tol && box.y + box.height <= r.y + r.height + tol;
    },
    // true nếu hộp world `box` nằm trong màn + dòng cha của sp
    _fits: function (sp, box) {
        var W = cc.winSize.width, H = cc.winSize.height;
        if (!LbReward._inRect(box, cc.rect(0, 0, W, H), 1)) return false;
        var row = LbReward._rowOf(sp);
        return !row || LbReward._inRect(box, LbReward._box(row), 1);
    },
    // T215 — luật khung động = khung thường: AVATAR GIỮ CỠ (không bao giờ co/phóng/dịch), KHUNG scale cho LỖ = avatar × 1.03
    // (lỗ đo theo cạnh NHỎ của lỗ ⇒ avatar không bị viền đè) và được tràn ô/dòng. Chỉ khi khung chạm mép MÀN: dịch KHUNG
    // (mỗi trục ≤ 12% chiều cao khung). _unshrink trả scale/vị trí/z của khung (avatar chưa hề bị đổi).
    _unshrink: function (sp) {
        var r = sp._lbSaved, g = sp._lbGroup;
        sp._lbShrunk = false; sp._lbSaved = null; sp._lbAvFit = false; sp._lbAv = null;
        if (g && g._lbGSaved) { try { g.x = g._lbGSaved.x; g.y = g._lbGSaved.y; } catch (e0) { LbReward._err(e0); } g._lbGSaved = null; g._lbGDelta = null; }
        sp._lbGroup = null;
        if (!r) return;
        try { sp.setScale(r.s); sp.x = r.x; sp.y = r.y; if (r.z !== undefined) sp.setLocalZOrder(r.z); } catch (e) { LbReward._err(e); }
    },
    // Nhân scale của n với f rồi dịch lại để TÂM của n (toạ độ world) giữ nguyên (wx,wy).
    _scaleKeep: function (n, f, wx, wy) {
        var par = n.parent, b, nx, ny, p0, p1;
        if (par) p0 = par.convertToNodeSpace(cc.p(wx, wy));
        n.setScale(n.getScale() * f);
        if (!par) return;
        b = LbReward._box(n); nx = b.x + b.width / 2; ny = b.y + b.height / 2;
        p1 = par.convertToNodeSpace(cc.p(nx, ny));
        n.x += p0.x - p1.x; n.y += p0.y - p1.y;
    },
    // Tâm LỖ khung (world): tâm hộp + lệch của lỗ trong ảnh (c.off, y hướng lên) × tỉ lệ hiển thị.
    _holeCenter: function (sp, c, b) {
        var k = b.width / sp.width, o = c.off || [0, 0];
        return cc.p(b.x + b.width / 2 + o[0] * k, b.y + b.height / 2 + o[1] * k);
    },
    // Avatar của khung: node anh em (kể cả anh em của nút cha: HUD/chat khung nằm trong MenuItem/Button) là Sprite/ImageView,
    // đang hiện, nhỏ hơn khung, tâm gần tâm LỖ nhất (dung sai 40% cỡ avatar). Không đánh dấu avatar ⇒ khung thường + khung "chọn" dùng chung.
    _findAv: function (sp, c) {
        var b0 = LbReward._box(sp), hc = LbReward._holeCenter(sp, c, b0), kids = sp.parent && sp.parent.getChildren ? sp.parent.getChildren().slice() : [], q, o, ob, d, best = null, bd = 1e9;
        var anc = sp.parent, hop = 0;
        while (anc && hop < 3 && (anc instanceof cc.MenuItem || anc instanceof ccui.Widget || anc instanceof cc.Menu) && anc.parent) {
            anc = anc.parent; hop++;
            if (anc.getChildren) { var ac = anc.getChildren(), ai; for (ai = 0; ai < ac.length; ai++) if (kids.indexOf(ac[ai]) < 0) kids.push(ac[ai]); }
        }
        for (q = 0; q < kids.length; q++) {
            o = kids[q];
            if (o === sp || !o.visible || (o._lbCfg && o._lbCfg.kind !== "head") || !(o instanceof cc.Sprite || o instanceof ccui.ImageView) || !o.width) continue;
            ob = LbReward._box(o);
            if (ob.width < 20 || ob.width >= b0.width || ob.height >= b0.height) continue;
            d = Math.sqrt(Math.pow(ob.x + ob.width / 2 - hc.x, 2) + Math.pow(ob.y + ob.height / 2 - hc.y, 2));
            if (d <= 0.4 * Math.max(ob.width, ob.height) && d < bd) { bd = d; best = o; }
        }
        return best;
    },
    _moveWorld: function (n, dx, dy) {   // dịch n theo toạ độ màn (world), không đụng cỡ
        var par = n.parent, b = LbReward._box(n), cx = b.x + b.width / 2, cy = b.y + b.height / 2, p0, p1;
        if (!par) return;
        p0 = par.convertToNodeSpace(cc.p(cx, cy)); p1 = par.convertToNodeSpace(cc.p(cx + dx, cy + dy));
        n.x += p1.x - p0.x; n.y += p1.y - p0.y;
    },
    _unveil: function (sp) {
        if (!sp || !sp._lbVeil) return;
        sp._lbVeil = 0;
        if (sp._lbHidden) return;   // T305: ảnh của nút bị NumUnit.initButtonUI cố ý ẩn (khung động vẽ bằng sprite con) ⇒ giữ ẩn
        try { sp.setOpacity(sp._lbVeilOp === undefined ? 255 : sp._lbVeilOp); } catch (e) { LbReward._err(e); }
    },
    _fit: function (sp) {
        try {
            var c = sp._lbCfg;
            if (!c || !LbReward._alive(sp)) return;
            if (c.kind === "head") { if (sp._lbWantGlow && !sp._lbGlow) LbReward._glow(sp); return; }
            for (var pn = sp; pn; pn = pn.parent) if (pn._lbFull) { LbReward._unveil(sp); return; }   // T189: ô Đổi khung/xem khung luôn là bản ĐẦY ĐỦ
            if (!c.hole) { LbReward._unveil(sp); return; }
            var W = cc.winSize.width, H = cc.winSize.height, av = sp._lbAv, ab, hb, hc, tgt, now, b2, dx = 0, dy = 0, lim;
            if (av && !(LbReward._alive(av) && av.parent)) av = null;
            if (!av) { if (sp._lbAvFit) LbReward._unshrink(sp); av = LbReward._findAv(sp, c); }
            if (!av) return;   // chưa có avatar (tạo sau): thử lại ở nhịp quét sau
            if (!sp._lbAvFit) {
                sp._lbAvFit = true; sp._lbShrunk = true; sp._lbAv = av;
                sp._lbSaved = {s: sp.getScale(), x: sp.x, y: sp.y, z: sp.getLocalZOrder()};
            }
            ab = LbReward._box(av); hb = LbReward._box(sp);
            // (1) KHUNG ĐỘNG CHIẾM ĐÚNG Ô KHUNG TĨNH: khung thường là ảnh 180x180 scale cùng avatar 100x100 ⇒ ô = 1.8 × cạnh avatar,
            //     tâm ô = tâm avatar. Fit ảnh khung (contain, giữ tỉ lệ) vào ô; sai số > 1.5% mới scale lại.
            tgt = (c.k || LbReward.STATIC_K) * Math.max(ab.width, ab.height);   // J399: c.k riêng (khung cánh rộng)
            now = Math.max(hb.width, hb.height);
            var fk = tgt / (Math.max(sp.width, sp.height) * (hb.width / sp.width));
            if (now > 0 && Math.abs(fk - 1) > 0.015) LbReward._scaleKeep(sp, fk, hb.x + hb.width / 2, hb.y + hb.height / 2);
            // (2) tâm LỖ khung trùng tâm avatar (khung 902 có lỗ lệch tâm ảnh)
            hb = LbReward._box(sp); hc = LbReward._holeCenter(sp, c, hb);
            dx = ab.x + ab.width / 2 - hc.x; dy = ab.y + ab.height / 2 - hc.y;
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) LbReward._moveWorld(sp, dx, dy);
            // (4) khung vẽ TRÊN avatar khi cùng cha (không đè lên z đã có nếu đã cao hơn)
            if (av.parent === sp.parent && av.getLocalZOrder() >= sp.getLocalZOrder()) sp.setLocalZOrder(av.getLocalZOrder() + 1);
            LbReward._unveil(sp);   // T304: đã đúng cỡ ⇒ hiện
        } catch (e) { LbReward._unveil(sp); if (!LbReward._fitErr) { LbReward._fitErr = true; cc.log("[LbReward] _fit lỗi: " + e); } }
    },

    // Lớp lửa (nền) quanh avatar động: chỉ khi vòng lửa nằm trọn trong màn + dòng cha (không tràn ra ngoài).
    _glow: function (sp) {
        var w = Math.max(sp.width, sp.height);
        if (w < 80) return;
        var wb = LbReward._box(sp), k = wb.width / sp.width, d = w * 1.12 * k * 1.07;   // 1.07 = đỉnh nhịp phóng
        if (!LbReward._fits(sp, cc.rect(wb.x + wb.width / 2 - d / 2, wb.y + wb.height / 2 - d / 2, d, d))) return;
        var g = cc.Sprite.create("res/lb_reward/lb_glow.png");
        if (!g) return;
        g.setPosition(sp.width / 2, sp.height / 2);
        var base = w * 1.12 / 256;
        g.setScale(base);
        g.setBlendFunc(cc.SRC_ALPHA, cc.ONE);
        g.setOpacity(150);
        g._lbBase = base;
        LbReward._runGlow(g);
        sp.addChild(g, -1);
        sp._lbGlow = g;
    },
    // J315 — nhịp sáng của lớp lửa (tách ra để chạy lại khi action bị dừng ngoài ý muốn)
    _runGlow: function (g) {
        var base = g._lbBase, t = 0.7;
        var act = cc.repeatForever(cc.sequence(
            cc.spawn(cc.fadeTo(t, 255), cc.scaleTo(t, base * 1.07)),
            cc.spawn(cc.fadeTo(t, 110), cc.scaleTo(t, base * 0.95))));
        act.setTag(LbReward.GLOW_TAG);
        g.runAction(act);
    },

    // T203 — xếp hàng chờ slot (chỉ những sprite còn sống mới được xét lại, tránh giữ node đã chết)
    _wait: function (sp) {
        if (!LbReward._valid(sp)) return;
        var w = LbReward._pending, i;
        for (i = w.length - 1; i >= 0; i--) {
            try { if (w[i] !== sp && (!w[i]._lbCfg || !LbReward._alive(w[i]))) w.splice(i, 1); } catch (e) { LbReward._err(e); }
        }
        for (i = 0; i < w.length; i++) if (w[i] === sp) return;
        w.push(sp);
    },

    _halt: function (sp) {
        if (!sp) return;
        if (sp._lbShrunk || sp._lbSaved) LbReward._unshrink(sp);
        if (sp._lbRun) {
            sp._lbRun = false;
            try { if (LbReward._valid(sp)) sp.stopActionByTag(LbReward.TAG); } catch (e) { LbReward._err(e); }
            var i = LbReward._active.indexOf(sp);
            if (i >= 0) LbReward._active.splice(i, 1);
        }
        if (sp._lbGlow) {
            if (LbReward._valid(sp._lbGlow)) {
                try { sp._lbGlow.stopAllActions(); sp._lbGlow.removeFromParent(true); } catch (e2) { LbReward._err(e2); }
            }
            sp._lbGlow = null;
        }
        // T203: vừa trống slot ⇒ cho sprite đang chờ (ô vừa hiện ra) chạy
        if (LbReward._draining) return;
        LbReward._draining = true;
        try {
            var w = LbReward._pending;
            for (var j = 0; j < w.length; j++) {
                var p = w[j];
                if (p === sp || !p._lbCfg || p._lbRun || !LbReward._alive(p)) continue;
                LbReward._begin(p);
                break;
            }
        } catch (e3) { LbReward._err(e3); }
        LbReward._draining = false;
    },

    // ---- trạng thái sở hữu (server gửi attr.lb_owned = {frames:[], heads:[]}, attr.lb_cycle = số ngày/chu kỳ)
    // J399: bật đầu ninja động (gọi sau khi nạp lb_heroes.plist ở LogoScene). Thiếu ảnh (gói cũ) ⇒ ensure false, giữ ảnh tĩnh.
    ensureHeroes: function () {
        for (var k in LbReward.CFG) if (LbReward.CFG[k].hero) { try { LbReward.ensure("head", LbReward.CFG[k].id); } catch (e) { LbReward._err(e); } }
    },

    owns: function (kind, id) {
        var o = (typeof gamePlayer !== "undefined" && gamePlayer.lb_owned) || null;
        var arr = o ? (kind === "frame" ? o.frames : o.heads) : null;
        return !!arr && arr.indexOf(id) >= 0;
    },
    list: function (kind) {
        var out = [], key;
        var keys = [];
        for (key in LbReward.CFG) keys.push(key);
        keys.sort(function (a, b) { return LbReward.CFG[a].id - LbReward.CFG[b].id; });
        for (var ki = 0; ki < keys.length; ki++) {
            var c = LbReward.CFG[keys[ki]];
            if (c.kind === kind && !c.hero && LbReward.ensure(kind, c.id)) out.push({id: c.id, icon_id: c.id, name: c.name, owned: LbReward.owns(kind, c.id)});
        }
        return out;
    },
    // Chữ toast khi bấm mục đang khoá — chu kỳ lấy từ server (tunable lb_reward.cycle), không viết cứng.
    tip: function (kind, id) {
        var c = LbReward._cfgOf(kind, id);
        if (!c) return "";
        // J283: khung mở bằng MỐC NẠP (vĩnh viễn) — chữ riêng, không dùng câu "giữ tới lần chốt sau" của quà BXH.
        if (c.tip) return c.tip;
        return RuleText.fmt("Top 1 BXH " + c.board + " ở mỗi lần chốt {lb_cycle_text}\ngiữ " + c.what + " này tới lần chốt sau.");
    }
};

var newbieGuideStep = 0;
var bGesture = false;

var Player = cc.Class.extend({
    id: 0,  //
    user_id: 0,  // 用户ID,对应user表的id字段
    user_name: "",  // 用户名,对应user表的name字段
    platform: "",  // 平台
    create_time: 0,  // 角色生成时间
    last_signin_time: 0,  // 最后登录时间
    last_signin_ip: "",  // 最后登录ip

    team_name: "",  // 小队名字
    team_lv: 1,     // 小队等级
    team_exp: 0,    // 小队当前经验
    vip_lv: 0,      // vip等级
    vip_exp: 0,     // vip经验
    icon:0,         // 头像icon_id
    stone:0,        // 钻石
    gold:0,         // 金币
    sp:0,           // 体力
    arena_point:0,  // 竞技场点数 (忍者硬币)
    group_point:0,  // 工会点数 (忍之卷轴)
    cs_group_point:0,  // 跨服工会点数
    ninja_point:0,  // 忍者争霸战点数
    dark_arena_point:0,     // 影之竞技场点数
    cs_dark_arena_point:0,     // 跨服影之竞技场点数

    skillPoint:0,           // 当前可用技能点数
    card_time:0,            // 月卡剩余时间
    is_card_forever:0,      // 终身月卡
    card_gold_time:0,       // 黄金月卡到期时间
    card_platina_time:0,    // 白金月卡到期时间
    card_week_time:0,    // 白金周卡到期时间
    best_rank:0,            // 竞技场历史最高排名
    start_time:0,           // 开服时间

    had_recharge_gift:0,    // 已领过首充礼包
    had_vip5_gift:0,        // 已领过vip5礼包
    had_vip9_gift:0,        // 已领过vip9礼包
    had_vip11_gift:0,       // 已领过vip11礼包
    had_vip13_gift:0,       // 已领过vip13礼包

    getHeros:[],    // 已获得英雄列表
    unGetHeros:[],  // 未获得英雄列表
    equips:[],      //装备列表
    items:[],       //物品列表
    bu_getHeros : [],   // 已获得争霸英雄列表（当前血和能）
    getHires:[],    // 佣兵列表
    bu_getHires : [],   // 争霸佣兵列表（记录当前血和能）
    bu_getWarHeros : [],    // 已获得部落站英雄列表（当前血和能）
    bu_getWarHires : [],    // 部落站英雄列表（当前血和能）
    bu_getTowerHeros : [],  // 已获得失落之塔英雄列表（当前血和能）
    tactics:null,  //秘籍列表 + 宝石列表
    gems: null, // 宝石列表

    _last_lv:0,         // 升级前的等级
    _last_sp:0,         // 升级前的sp
    isFighting:false,   // 正在战斗中
    pendingLevelUp:null, // lên cấp trong trận: chờ về làng mới hiện popup (#108)
    lvCanOpen: true,    // 等级礼包 可打开状态

    fiveStartCacheData:null,

    ctor:function(){

        this.onReset();
        // Register cosmetic frames before Item packets or bag previews use their sprite names.
        for(var frame=801;frame<=811;frame++)this.getFrame(frame*100000+10020);


        // 更新角色信息
        EventDispatcher.shared().addListener(SVRCMD.PlayerAttr, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updatePlayer(data.data);

            // Ảnh chụp ĐẦU TIÊN sau khi đăng nhập (chưa có mốc cũ) không phải "lên cấp": trước đây
            // team_lv 18 > _last_lv 0 nên client dựng popup lên cấp với last_lv = 0, mà
            // `Config.level[0].init_sp` không có -> ném lỗi trong listener PlayerAttr (toast "Có lỗi khi
            // hiển thị dữ liệu", popup lên cấp KHÔNG hiện, và _last_lv không được cập nhật nên lỗi
            // lặp lại ở mọi gói sau đó).
            if(!this._last_lv) {
                this._last_lv = this.team_lv;
                this._last_sp = this.sp;
                return;
            }

            // 是否升级
            if(this.team_lv > this._last_lv) {
                // 战斗结算时，延迟显示
                // #126: điều kiện là "ĐANG Ở CẢNH TRẬN", không chỉ cờ `isFighting` (cờ đó chỉ được bật
                // trong `communicateToSvr` của PvE, trận Đấu trường không bật) — popup lên cấp hiện đè
                // lên panel tạm dừng, nuốt luôn cú bấm "Thoát chiến đấu" nên người chơi phải bấm 2 lần.
                if(this.isFighting || this.inFightScene()) {
                    // KHÔNG hẹn giờ bằng `juggler`: FightScene.onExit gọi `juggler.purge()` nên mọi
                    // delayed call bị xoá khi về làng ⇒ không bao giờ có popup lên cấp (#108). Ghi lại
                    // rồi MainScene dựng xong sẽ hiện (showPendingLevelUp).
                    this.pendingLevelUp = { lv: this._last_lv, sp: this._last_sp };
                } else {
                    var lvUp = new TeamLevelUpView(this._last_lv, this._last_sp);
                    cc.director.getRunningScene().addChild(lvUp, 50);
                    // 进入引导提示
                    this.toGuide();
                }

                // 更新主场景图标文字颜色
                EventDispatcher.shared().dispatchEvent(EventConst.updateTeamLevel, []);

                if (Cache.isUseSdk) {
                    // sdk发送升级信息
                    SdkManager.instance().sendLevelUpInfo();
                }
            }

            this._last_sp = this.sp;
            this._last_lv = this.team_lv;
        }, this);

        // 更新道具信息
        EventDispatcher.shared().addListener(SVRCMD.Item, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updateItem(data.data.item);
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkNinja);
        }, this);

        // 更新装备信息
        EventDispatcher.shared().addListener(SVRCMD.Equip, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updateEquip(data.data.equip);
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkNinja);
        }, this);

        // 更新秘籍信息
        EventDispatcher.shared().addListener(SVRCMD.Secret, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updateTactics(data.data.secret);
            Player.redMarkNinjaSoon();
        }, this);

        // 删除秘籍信息
        EventDispatcher.shared().addListener(SVRCMD.DeleteSecret, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updateTactics(data.data.secret, true);
            Player.redMarkNinjaSoon();   // J417: ghép 283 bí kíp = 283 gói ⇒ quét chấm đỏ MỘT lần
        }, this);

        // 更新忍者道具信息
        EventDispatcher.shared().addListener(SVRCMD.NinjaTool, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updateNinjaTool(data.data.ninja_tool);
            EventDispatcher.shared().dispatchEvent(EventConst.updateNinjaTool);
            this.updatePlayerHeroTactics()
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkNinja);
        }, this);

        // 更新Hero
        EventDispatcher.shared().addListener(SVRCMD.Hero, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var isMyHero = false;
            // 已有
            for(var i in this.getHeros) {
                if(data.data["hero"].hero_id == this.getHeros[i].id) {
                    // Chữ ký 6 ô cuộn trước/sau update: chỉ dựng lại hiệu ứng khi ô thực sự đổi
                    var oldTools = this.getHeros[i].getNinjaTool(), oldSig = "", newSig = "", t;
                    for (t = 1; t <= 6; t++) oldSig += (oldTools[t] ? oldTools[t].id : 0) + ",";
                    this.getHeros[i].update(data.data["hero"]);
                    var newTools = this.getHeros[i].getNinjaTool();
                    for (t = 1; t <= 6; t++) newSig += (newTools[t] ? newTools[t].id : 0) + ",";
                    if (oldSig !== newSig) this.updatePlayerHeroTactics();
                    isMyHero = true;
                    if(data.data.hero.status >= 0)
                        this.getHeros[i].idle = data.data.hero.status;
                    break ;
                }
            }
            // 新英雄
            if(!isMyHero) {
                for(var i in this.unGetHeros) {
                    if(data.data["hero"].hero_id == this.unGetHeros[i].id) {
                        this.unGetHeros.splice(i, 1);

                        var hero = new Hero(Config.hero[data.data["hero"].hero_id]);
                        hero.initUpdate(data.data.hero);
                        hero.status = Hero.HERO_HAD;
                        this.getHeros.push(hero);
                        EventDispatcher.shared().dispatchEvent(EventConst.redMarkHonor);
                        break ;
                    }
                }
            }
            // 英雄按品质排列
            this.getHeros.sort(function(a, b){
                if(a.quality.quality < b.quality.quality)
                    return 1;
                else
                    return -1;
            });
        }, this);


        //五星评价监听
        EventDispatcher.shared().addListener(SVRCMD.FiveStar,function(cmd,data){
            this.fiveStartCacheData = data;
        },this);
    },

    // Đang chạy trong CẢNH TRẬN (FightScene/ReplayScene) — popup lên cấp không được dựng ở đây: nó phủ
    // lên panel tạm dừng và nuốt cú bấm "Thoát chiến đấu" (trận Đấu trường không bật `isFighting`, nên
    // trước đây popup hiện ngay giữa trận — #126). Chờ về làng như #108 (MainScene.showPendingLevelUp).
    inFightScene : function() {
        var scene = cc.director.getRunningScene();
        if(!scene)
            return false;
        if(typeof FightScene !== "undefined" && scene instanceof FightScene)
            return true;
        if(typeof ReplayScene !== "undefined" && scene instanceof ReplayScene)
            return true;
        return false;
    },

    // Hiện popup lên cấp đội đã bị hoãn trong trận (xem PlayerAttr ở trên). Gọi từ MainScene.onEnter
    // sau khi làng đã dựng xong: trận đổi scene nên popup chỉ có thể hiện ở đây (#108).
    showPendingLevelUp : function() {
        if(!this.pendingLevelUp)
            return;
        var p = this.pendingLevelUp;
        this.pendingLevelUp = null;
        var scene = cc.director.getRunningScene();
        if(!scene)
            return;
        var lvUp = new TeamLevelUpView(p.lv, p.sp);
        scene.addChild(lvUp, 50);
        // 进入引导提示
        this.toGuide();
    },

    toGuide : function() {
        if(this._last_lv < ConfigGlobalVar.DIFF_2_OPEN_LV && this.team_lv >= ConfigGlobalVar.DIFF_2_OPEN_LV)
            gameGuide.onGuideToElite();
//        if(this._last_lv < ConfigGlobalVar.ARENA_OPEN_LV && this.team_lv >= ConfigGlobalVar.ARENA_OPEN_LV)
//            gameGuide.onGuideToPk();
        if(this._last_lv < ConfigGlobalVar.DIFF_3_OPEN_LV && this.team_lv >= ConfigGlobalVar.DIFF_3_OPEN_LV)
            gameGuide.onGuideToHero();
        if(this._last_lv < ConfigGlobalVar.SHOULIE_OPEN_LV && this.team_lv >= ConfigGlobalVar.SHOULIE_OPEN_LV)
            gameGuide.onGuideToForest();
        if(this._last_lv < ConfigGlobalVar.FRIEND_OPEN_LV && this.team_lv >= ConfigGlobalVar.FRIEND_OPEN_LV)
            gameGuide.onGuideToFriendship();
//        if(this._last_lv < ConfigGlobalVar.BEAST_OPEN_LV && this.team_lv >= ConfigGlobalVar.BEAST_OPEN_LV)
//            gameGuide.onGuideToMonster();
        if(this._last_lv < ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV && this.team_lv >= ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV)
            gameGuide.onGuideToTrials();
        if(this._last_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV && this.team_lv >= ConfigGlobalVar.NINJA_FIGHT_OPEN_LV)
            gameGuide.onGuideToNinjaFight();
    },

    onReset:function() {
        this.items = [];
        bGesture = false;
        this.equips = [];
        this.getHeros = [];
        this.getHires = [];
        this.tactics = [];
        this.gems = [];
        newbieGuideStep = 0;
        this.unGetHeros = [];
        this.lvCanOpen = true;
        this.ninjaTools = [];
        gameGuide.reset();
    },

    init_bu_getHeros : function () {
        for(var i in this.getHeros)
        {
            var bu = new BattleUnit(this.getHeros[i], this.getHeros[i].maxhp, 0);
            this.bu_getHeros.push(bu);
            this.bu_getWarHeros.push(bu);
            this.bu_getTowerHeros.push(bu);
        }
    },

    init_bu_getHires : function() {
        for(var i in gamePlayer.getHires)
        {
            var bu = new BattleUnit(gamePlayer.getHires[i], gamePlayer.getHires[i].maxhp, 0);
            this.bu_getHires.push(bu);
            this.bu_getWarHires.push(bu);
        }
    },

    // 便利佣兵列表
    init_getHires : function(groupHires) {
        gamePlayer.getHires = [];
        for(var i = 0; i < groupHires.length; i++)
        {
            var obj;
            try { obj = JSON.parse(groupHires[i].hero); } catch (err) { continue; }
            if(!obj) continue;
            // Legacy payloads may carry the owner only on the enclosing hire row.
            obj.player_id = Number(groupHires[i].player_id || obj.player_id);
            obj.hero_id = Number(groupHires[i].hero_id || obj.hero_id);
            if(!isFinite(obj.player_id) || obj.player_id <= 0 || obj.player_id % 1 !== 0
                || !isFinite(obj.hero_id) || obj.hero_id <= 0 || obj.hero_id >= Hero.Hire_ID_BASE || obj.hero_id % 1 !== 0) continue;
            var heroData = Hero.createMercenaryHero(obj);
            if(!heroData) continue;
            gamePlayer.getHires.push(heroData);
        }
    },

    rander:function(data){
        if(data["player"]){
            this.id = data["player"].id?data["player"].id:0;
            this.user_id = data["player"].user_id?data["player"].user_id:0;
            this.user_name = data["player"].user_name?data["player"].user_name:"";
            this.platform = data["player"].platform?data["player"].platform:"";
            this.create_time = data["player"].create_time?data["player"].create_time:0;
            this.last_signin_time = data["player"].last_signin_time?data["player"].last_signin_time:0;
            this.last_signin_ip = data["player"].last_signin_ip?data["player"].last_signin_ip:0;
        }

        if(data["player_attr"]){
            this.had_recharge_gift = Number(data.player_attr.had_recharge_gift) || 0;
            this.card_time = Number(data.player_attr.card_time) || 0;
            this.is_card_forever = Number(data.player_attr.is_card_forever) || 0;
            this.team_name = data["player_attr"].team_name?data["player_attr"].team_name:"";
            this.team_lv = data["player_attr"].team_lv?data["player_attr"].team_lv:0;
            this.team_exp = data["player_attr"].team_exp?data["player_attr"].team_exp:0;
            this.vip_lv = data["player_attr"].vip_lv?data["player_attr"].vip_lv:0;
            this.vip_exp = data["player_attr"].vip_exp?data["player_attr"].vip_exp:0;
            this.gold = data["player_attr"].gold?data["player_attr"].gold:0;
            this.stone = data["player_attr"].stone?data["player_attr"].stone:0;
            this.sp = data["player_attr"].sp?data["player_attr"].sp:0;
            this.arena_point = data["player_attr"].arena_point?data["player_attr"].arena_point:0;
            this.group_point = data["player_attr"].group_point?data["player_attr"].group_point:0;
            this.cs_group_point = data["player_attr"].cs_group_point?data["player_attr"].cs_group_point:0;
            
            this.ninja_point = data["player_attr"].ninja_point?data["player_attr"].ninja_point:0;
            this.dark_arena_point = data["player_attr"].dark_arena_point?data["player_attr"].dark_arena_point:0;
            this.cs_dark_arena_point = data["player_attr"].cs_dark_arena_point?data["player_attr"].cs_dark_arena_point:0;
            this.icon = data["player_attr"].icon?data["player_attr"].icon:10010;
            if(this.icon <= 0)
                this.icon = 10010;
        }

        this._last_sp = this.sp;
        this._last_lv = this.team_lv;
    },

    // 更新英雄排列顺序（先品质后等级）
    updateHerosSort :function () {
        this.getHeros.sort(function(a, b){
            if(a.quality.quality < b.quality.quality)
                return 1;
            else if(a.quality.quality > b.quality.quality)
                return -1;
            else {
                if(a.level < b.level)
                    return 1;
                else
                    return -1;
            }
        });
    },

    // 更新争霸英雄列表（当前血和能）
    updateBattleUnitHeros : function () {
        for(var i in this.bu_getHeros) {
            if (gameHegemony.hero_data[this.bu_getHeros[i].id]) {
                var chp = gameHegemony.hero_data[this.bu_getHeros[i].id].hp;
                if(isNaN(chp)){
                    chp = zip_inflate(chp);
                }
                this.bu_getHeros[i].setHp(chp);
                this.bu_getHeros[i].setPower(gameHegemony.hero_data[this.bu_getHeros[i].id].power);
            }
        }
    },

    // 更新争霸所用佣兵（当前血和能）
    updateBattleUnitHire : function() {
        for(var i in this.bu_getHires) {
            if(gameHegemony.hero_data[this.bu_getHires[i].id]) {
                var chp = gameHegemony.hero_data[this.bu_getHires[i].id].hp;
                if(isNaN(chp)) {
                    chp = zip_inflate(chp);
                }
                this.bu_getHires[i].setHp(chp);
                this.bu_getHires[i].setPower(gameHegemony.hero_data[this.bu_getHires[i].id].power);
            }
        }
    },

    // 更新部落站英雄列表（当前血和能）
    updateBuWarHeros : function() {
        for(var i in this.bu_getWarHeros) {
            if (gameHegemony.war_hero_data[this.bu_getWarHeros[i].id]) {
                var chp = gameHegemony.war_hero_data[this.bu_getWarHeros[i].id].hp;
                if(isNaN(chp)){
                    chp = zip_inflate(chp);
                }
                this.bu_getWarHeros[i].setHp(chp);
                this.bu_getWarHeros[i].setPower(gameHegemony.war_hero_data[this.bu_getWarHeros[i].id].power);
            }
        }
    },

    // 更新部落站佣兵列表（当前血和能）
    updateBuWarHires : function() {
        for(var i in this.bu_getWarHires) {
            if(gameHegemony.war_hero_data[this.bu_getWarHires[i].id]) {
                var chp = gameHegemony.war_hero_data[this.bu_getWarHires[i].id].hp;
                if(isNaN(chp)) {
                    chp = zip_inflate(chp);
                }
                this.bu_getWarHires[i].setHp(chp);
                this.bu_getWarHires[i].setPower(gameHegemony.war_hero_data[this.bu_getWarHires[i].id].power);
            }
        }
    },

    // 更新失落之塔英雄列表（当前血和能）
    updateBuTowerHeros : function () {
        for(var i in this.bu_getTowerHeros) {
            if(gameHegemony.tower_hero_data[this.bu_getTowerHeros[i].id]) {
                var chp = gameHegemony.tower_hero_data[this.bu_getTowerHeros[i].id].hp;
                if(isNaN(chp)) {
                    chp = zip_inflate(chp);
                }
                this.bu_getTowerHeros[i].setHp(chp);
                this.bu_getTowerHeros[i].setPower(gameHegemony.tower_hero_data[this.bu_getTowerHeros[i].id].power);
            }
        }
    },

    // 更新信息
    updatePlayer:function(data) {
        for(var name in data) {
            this[name] = data[name];
        }
    },

    // 等级配置 (thể lực tối đa / exp cần): cấp có thể chưa có (mốc cũ = 0, hoặc gói tới trước khi có
    // team_lv) nên luôn trả về một bảng có `init_sp`, tránh `Config.level[x].init_sp` ném lỗi.
    levelCfg:function(lv) {
        return (Config.level && Config.level[lv === undefined ? this.team_lv : lv]) || { level: 0, upg_exp: 0, init_sp: 0 };
    },


    // 查找物品数量  return 数量
    findItemNum:function(id) {
        for(var i in this.items) {
            if(this.items[i].id == id)
                return this.items[i].amount;
        }
        return 0;
    },

    // 查找物品
    findItem:function(id) {
        for(var i in Config.item) {
            if(Config.item[i].id == id)
                return Config.item[i];
        }
        return null;
    },

    // 查找装备数量  return 数量
    findEquipNum:function(id) {
        for(var i in this.equips) {
            if(this.equips[i].id == id)
                return this.equips[i].amount;
        }
        return 0;
    },

    // 查找装备
    findEquip:function(id) {
        for(var i in this.equips) {
            if(this.equips[i].id == id)
                return this.equips[i];
        }
        return null;
    },

    // 查找魂魄数量  return 数量
    findSoulNum:function(hero_id) {
        var soul = 0;
        for(var i in this.items) {
            if(this.items[i].type == ITEMTYPE_SOUL && this.items[i].config.merge_id == hero_id) {
                soul = this.items[i].amount;
            }
        }

        return soul ;
    },

    // 查找魂魄ID
    findSoulID:function(hero_id) {
        var id = 0;
        for(var i in Config.item) {
            if(Config.item[i].item_type == ITEMTYPE_SOUL && Config.item[i].merge_id == hero_id) {
                id = Config.item[i].id;
            }
        }

        return id ;
    },

    // 查找魂魄
    findSoul:function(hero_id) {
        for(var i in Config.item) {
            if(Config.item[i].item_type == ITEMTYPE_SOUL && Config.item[i].merge_id == hero_id) {
                return Config.item[i];
            }
        }

        return null ;
    },

    // 查看装备碎片是否足够合成  return bool
    findForgeResult:function(equip) {
        if(equip.config.forge_id == 0)
            return false;

        var forge = Config.item[equip.config.forge_id];
        var num = gamePlayer.findItemNum(forge.id);
        return num >= equip.config.forge_amount;
    },

    /**
     * 根据ID获取英雄Hero(含加密信息)
     * @param id
     */
    findHeroById: function (id) {
        for(var i in this.getHeros){
            if(this.getHeros[i].config.id == id){
                return this.getHeros[i];
            }
        }
    },

    // 更新装备
    updateEquip:function(data) {
        for(var i in this.equips) {
            if(this.equips[i].id == data.equip_id) {
                this.equips[i].amount = data.amount;
                if(data.amount <= 0)
                    this.equips.splice(i, 1);
                return ;
            }
        }
        // J77: amount <= 0 mà túi CHƯA có món này là push XOÁ, không tạo dòng mới số lượng 0.
        if(!Config.equip[data.equip_id] || data.amount <= 0) {return}
        var equip = new Equip(Config.equip[data.equip_id]);
        equip.bag_type = ITEMTYPE_EQUIP;
        equip.amount = data.amount;
        this.equips.push(equip);
    },

    // 更新物品
    updateItem:function(data) {
        for(var i in this.items) {
            if(this.items[i].id == data.item_id) {
                this.items[i].amount = data.amount;
                if(data.amount <= 0)
                    this.items.splice(i, 1);
                return ;
            }
        }
        // J77: amount <= 0 mà túi CHƯA có món này là push XOÁ, không tạo dòng mới số lượng 0
        // (dòng 0 ấy hiện ở shop "Bán Da Thú ngay?" với 5 món số lượng 0, đổi được 0).
        if(!Config.item[data.item_id] || data.amount <= 0) {return}
        var item = new Item(Config.item[data.item_id]);
        item.bag_type = item.config.item_type;
        item.amount = data.amount;
        this.items.push(item);
    },

    // 更新忍者道具
    updateNinjaTool:function(data) {
        var found = false;
        // Duyệt ngược theo chỉ số số: xoá tool hết số lượng (và bản trùng id) an toàn.
        for(var i = this.ninjaTools.length - 1; i >= 0; i--) {
            if(this.ninjaTools[i].id == data.ninja_tool_id) {
                if(data.amount <= 0 || found) {
                    this.ninjaTools.splice(i, 1);
                } else {
                    this.ninjaTools[i].amount = data.amount;
                }
                found = true;
            }
        }
        if(found) return;
        if(!Config.ninja_tool[data.ninja_tool_id] || data.amount <= 0) {return}
        var ninjaTool = new NinjaTool(Config.ninja_tool[data.ninja_tool_id]);
        ninjaTool.amount = data.amount;
        this.ninjaTools.push(ninjaTool);
    },

    // 获取忍者道具
    getNinjiaTools : function(){
        return this.ninjaTools;
    },

    // T56: bảng tra id -> Tactic, tự dựng lại khi lệch độ dài với this.tactics (mọi chỗ ghi this.tactics đều an toàn)
    _tacticMap: function () {
        var list = this.tactics;
        if (!this._tacticById || this._tacticByIdSrc !== list || this._tacticByIdLen !== list.length) {
            var m = {};
            for (var i = 0; i < list.length; i++) m[String(list[i].id)] = list[i];
            this._tacticById = m;
            this._tacticByIdSrc = list;
            this._tacticByIdLen = list.length;
        }
        return this._tacticById;
    },

    // 更新秘籍 (không gọi updatePlayerHeroTactics khi noRefresh)
    _upsertTactic: function (data, isDelete) {
        var m = this._tacticMap(), list = this.tactics;
        var key = String(isDelete ? data : data.id);
        var t = m[key];
        if (t) {
            if (isDelete) {
                for (var i = 0; i < list.length; i++) {
                    if (list[i] === t) { list.splice(i, 1); break; }
                }
                delete m[key];
                this._tacticByIdLen = list.length;
                return;
            }
            t.updatePro(data);
            return;
        }
        if (isDelete) return;
        t = new Tactic(data);
        list.push(t);
        m[key] = t;
        this._tacticByIdLen = list.length;
    },

    updateTactics: function (data, isDelete) {
        this._upsertTactic(data, isDelete);
        this.updatePlayerHeroTactics();
    },

    // T56: nạp cả danh sách GetSecrets một lượt. Giữ ngữ nghĩa cũ = cập nhật/thêm từng bản (không xoá bản có sẵn
    // mà list không có, vì reply có thể không phải danh sách đầy đủ), nhưng chỉ tính lại kỹ năng ninja MỘT lần.
    setAllTactics: function (list) {
        for (var i in list) this._upsertTactic(list[i], false);
        this.updatePlayerHeroTactics();
    },

    /**
     * 更新已获取英雄身上秘籍技能
     */
    updatePlayerHeroTactics: function () {
        // T56: một vòng gom theo heroId (giữ thứ tự mảng gốc, cùng điều kiện như Tactic.getTacticsByHeroId/getGemsByHeroId)
        var groups = {}, list = this.tactics;
        for (var k = 0; k < list.length; k++) {
            var t = list[k];
            if (t.equipData == null) continue;
            var type = t.equipData.type;
            var isT = (type == Tactic.tacticType), isG = (type == Tactic.gemType);
            if (!isT && !isG) continue;
            var key = String(t.heroId);
            var g = groups[key] || (groups[key] = {tactics: [], gems: []});
            (isT ? g.tactics : g.gems).push(t);
        }
        for (var i = 0; i < this.getHeros.length; i++) {
            var hero = this.getHeros[i];
            var gg = groups[String(hero.config.id)];
            hero._tacticSkills = [];
            if (gg) {
                // J170: thiếu `Config.skill[...]` (máy chưa cập nhật nóng) ⇒ BỎ QUA, không đẩy `cfg` undefined.
                for (var j = 0; j < gg.tactics.length; j++) {
                    var tcfg = Config.skill[gg.tactics[j].equipData.skill];
                    if (tcfg) hero._tacticSkills.push({cfg: tcfg, level: gg.tactics[j].level});
                }
                for (var j2 = 0; j2 < gg.gems.length; j2++) {
                    var gcfg = Config.skill[gg.gems[j2].equipData.skill];
                    if (gcfg) hero._tacticSkills.push({cfg: gcfg, level: gg.gems[j2].level});
                }
            }
            hero.updateNinjaToolTactics();
        }
    },

    // 更新尾兽
    updateTails:function(data) {
        for(var i in data) {
            for(var j in this.getHeros) {
                var beast = data[i];
                if(beast.hero_id == this.getHeros[j].id) {
                    if(!this.getHeros[j].beasts[beast["beast_id"]]) {
                        this.getHeros[j].beasts[beast["beast_id"]] = new Tails(Config.beast[beast["beast_id"]][beast["lv"]]);
                    } else {
                        this.getHeros[j].beasts[beast["beast_id"]].config = Config.beast[beast["beast_id"]][beast["lv"]];
                        this.getHeros[j].beasts[beast["beast_id"]].level = beast["lv"];
                    }
                    this.getHeros[j].beasts[beast["beast_id"]].exp = beast["exp"];
                    break ;
                }
            }
        }
    },

    // 获取头像ID
    getIcon: function(id, noSymbol) {
        if(!id)
            id = this.icon;
        var hid = Math.round(id % 100000);
        if((hid===9001||hid===9002||hid===9003||hid===9004)&&!LbReward.ensure("head",hid)) hid = 10020;   // T185/J285: avatar động; thiếu ảnh ⇒ avatar mặc định
        var icon = "head_" + hid + ".jpg";
        if(!noSymbol)
            icon = "#" + icon;

        return icon;
    },

    // 获取头像框ID
    getFrame: function (id, noSymbol) {
        if(!id)
            id = this.icon;
        var frameId=Math.floor(id/100000);
        if(LbReward._cfgOf("frame",frameId)){ if(!LbReward.ensure("frame",frameId)) frameId=0; }   // T185/J283: khung động (LbReward.CFG, thêm khung mới = 1 dòng CFG); bảng ảnh chưa có ⇒ khung mặc định
        if(frameId>=801&&frameId<=811){
            var name='item_'+frameId+'.png';
            if(!cc.spriteFrameCache.getSpriteFrame(name))cc.spriteFrameCache.addSpriteFrame(new cc.SpriteFrame('res/avatar_frames/'+frameId+'.png',cc.rect(0,0,180,180)),name);
        }
        var frame = "item_" + frameId + ".png";
        if(!noSymbol)
            frame = "#" + frame;

        return frame;
    },

    // 按类型获取玩家钱的数量
    getPrice:function(type) {
        if(type == ShopPriceType.PRICE_GOLD)
            return this.gold;
        else if(type == ShopPriceType.PRICE_STONE)
            return this.stone;
        else if(type == ShopPriceType.PRICE_PK)
            return this.arena_point;
        else if(type == ShopPriceType.PRICE_WAR)
            return this.ninja_point;
        else if(type == ShopPriceType.PRICE_UNION)
            return this.group_point;
        else if(type == ShopPriceType.PRICE_SHADOW)
            return this.dark_arena_point;
        else if(type == ShopPriceType.PRICE_CS_SHADOW)
            return this.cs_dark_arena_point;
        else if(type == ShopPriceType.PRICE_CS_UNION)
            return this.cs_group_point;
        else {
            cc.log("价钱类型错误");
            return this.stone;
        }
    }
});

Player.create = function() {
    var player = new Player();
    return player;
};

// J417: gộp nhiều lần báo chấm đỏ ninja liền nhau (chuỗi push Secret/DeleteSecret) thành một lần ở lượt kế tiếp.
Player.redMarkNinjaSoon = function() {
    if (typeof setTimeout !== "function") { EventDispatcher.shared().dispatchEvent(EventConst.redMarkNinja); return; }
    if (Player._redMarkQueued) return;
    Player._redMarkQueued = true;
    setTimeout(function() {
        Player._redMarkQueued = false;
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkNinja);
    }, 0);
};
var gamePlayer = Player.create();
