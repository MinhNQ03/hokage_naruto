// J405: [WEB] Quản lý bộ nhớ bản web — một chỗ. Engine cocos2d-html5 GIỮ MÃI mọi tài nguyên đã nạp:
//  • ảnh model nhân vật (DragonBonesNode.texGC — dọn LRU, xem DragonBonesNode.js);
//  • âm thanh hiệu ứng: mỗi mp3 giải nén thành PCM float32 (~350 KB/giây âm thanh stereo) nằm trong cc.loader.cache
//    + cc.audioEngine._audioPool ⇒ chơi lâu nhiều trận (mỗi trận vài chục tiếng skill/chết mới) ⇒ tăng không ngừng.
// 24/11 người chơi web bị "Aw, Snap! Out of Memory" sau ~18 phút. WebMem: dọn âm thanh LRU, van khẩn cấp khi heap JS
// gần trần, và gửi bảng bộ nhớ lên server mỗi 10 phút (ClientDiag k:"mem") để đọc trên VPS thay vì đoán.
// Native (JSB) không đụng.
var WebMem = {
    FX_BUDGET: 48 * 1024 * 1024,     // byte PCM hiệu ứng được giữ
    FX_KEEP_MS: 60000,
    REPORT_MS: 600000,
    _fxUse: {},
    fxReleased: 0,
    _started: false,
    _lastReport: 0,

    start: function () {
        if (this._started || cc.sys.isNative) return;
        this._started = true;
        var self = this;
        setInterval(function () { try { self.tick(); } catch (e) { cc.log("WebMem: " + e); } }, 30000);
        setInterval(function () { try { self.guard(); } catch (e) { /* lưới an toàn không được làm hỏng game */ } }, this.GUARD_MS);
        this.ctxWatch();
        this.bbStart();
    },
    // J442: LƯỚI AN TOÀN ĐEN MÀN (web). 29/11 pid 21 đen màn 14:32–14:48 mà khung vẫn chạy (diag slow/mem vẫn gửi),
    // không ferr: ảnh giải nén ~1,1 GB + heap ~570 MB ⇒ Chrome không vẽ/giải mã nổi ảnh, canvas trống. Không phụ thuộc
    // nguyên nhân cụ thể nữa — đo TRIỆU CHỨNG rồi tự chữa:
    //  • canvas trống: mỗi 5 s lấy 9 điểm giữa màn; game luôn vẽ nền kín (alpha 255) ⇒ cả 9 điểm alpha 0 = không vẽ được gì.
    //    3 lần liền (15 s) ⇒ ClientDiag k:"black" + dọn ảnh/âm thanh mạnh; 6 lần (30 s) ⇒ tự tải lại trang.
    //  • khung đứng khi tab đang hiện (rAF chết không ném lỗi) 20 s ⇒ k:"stall" + tải lại.
    //  • áp lực bộ nhớ heap+ảnh > MEM_SOFT ⇒ dọn mạnh; vẫn > MEM_HARD khi đang ở làng (không trong trận) ⇒ k:"mpress" + tải lại.
    //  • canvas contextlost/contextrestored ⇒ k:"ctx" để thấy trên VPS.
    // Tải lại dùng chung chốt j403_reload (tối đa 1 lần / 2 phút) ⇒ không lặp vô hạn. Đọc: grep '"k":"(black|stall|mpress|ctx)"'.
    GUARD_MS: 5000,
    BLACK_DIAG: 3, BLACK_RELOAD: 6,
    STALL_MS: 20000,
    MEM_SOFT: 1100, MEM_HARD: 1500,   // MB heap JS + ảnh giải nén (prod: đen/sập ở 1380–1560, khoẻ ≤ 900)
    _blackN: 0, _lastFr: -1, _frAt: 0, _memAt: 0, _reloading: false,
    blankCanvas: function () {
        var cv = cc._canvas;
        if (!cv || !cv.width || !cv.height) return false;
        var ctx = cv.getContext("2d");
        if (!ctx || !ctx.getImageData) return false;
        var w = cv.width, h = cv.height, xs = [0.3, 0.5, 0.7], i, j;
        for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) {
            if (ctx.getImageData(Math.floor(w * xs[i]), Math.floor(h * xs[j]), 1, 1).data[3] !== 0) return false;
        }
        return true;
    },
    memMB: function () {
        var m = typeof performance !== "undefined" && performance.memory, tex = 0, T = cc.textureCache && cc.textureCache._textures, k;
        for (k in T) { if (T.hasOwnProperty(k) && T[k] && T[k].getPixelsWide) tex += T[k].getPixelsWide() * T[k].getPixelsHigh() * 4; }
        return { heap: m ? Math.round(m.usedJSHeapSize / 1048576) : 0, tex: Math.round(tex / 1048576) };
    },
    // J456: force = bỏ mốc "vừa dùng 90 s" của texGC (chỉ khi KHÔNG trong trận). 30/11 pid 157/38/178 bị đá về màn đăng nhập
    // ngay sau trận: ảnh model của trận vừa xong còn <90 s nên collect(0) không bỏ được gì ⇒ tot 1500–1700 ⇒ tải lại.
    hardCollect: function (force) {
        try { this.collectFx(0); } catch (e) { /* */ }
        try { if (typeof DragonBonesNode !== "undefined" && DragonBonesNode.texGC) DragonBonesNode.texGC.collect(0, !!force); } catch (e2) { /* */ }
    },
    diag: function (k, extra) {
        try {
            if (typeof Netty === "undefined" || !Netty.shared().isConnected()) return;
            var o = { k: k, mm: this.memMB(), ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType) };
            var sc = cc.director.getRunningScene(); o.sc = (sc && sc.__className) || "";
            for (var x in extra) o[x] = extra[x];
            Netty.shared().sendPackage("ClientDiag", o);
        } catch (e) { /* */ }
    },
    safeReload: function (why) {
        if (this._reloading) return false;
        try {
            var ss = window.sessionStorage, last = +(ss && ss.getItem("j403_reload") || 0);
            if (Date.now() - last < 120000) return false;   // vừa tải lại mà vẫn hỏng ⇒ thôi, tránh vòng lặp
            if (ss) ss.setItem("j403_reload", String(Date.now()));
            if (ss) ss.setItem("j456_resume", String(Date.now()));   // J456: tải lại xong tự đăng nhập + vào lại server cũ
        } catch (e) { /* */ }
        this._reloading = true;
        try { NumUnit.prompts("Đang làm mới trò chơi để giải phóng bộ nhớ..."); } catch (e2) { /* */ }
        setTimeout(function () { window.location.reload(); }, 1500);   // chờ ClientDiag kịp gửi
        return true;
    },
    inVillage: function () {
        var s = cc.director.getRunningScene();
        return !!(s && typeof MainScene !== "undefined" && s instanceof MainScene);
    },
    guard: function () {
        if (cc.sys.isNative || typeof document === "undefined" || document.visibilityState !== "visible") { this._blackN = 0; this._frAt = 0; return; }
        var now = Date.now();
        // khung đứng
        var fr = cc.director.getTotalFrames();
        if (fr !== this._lastFr || !this._frAt) { this._lastFr = fr; this._frAt = now; this._stallN = 0; }
        else if (now - this._frAt > this.STALL_MS) {
            // J456: JS còn chạy (guard đang chạy được) mà số khung đứng ⇒ thử cứu vòng lặp; chỉ tải lại khi đứng liên tục
            // ≥ 3 lần (≥ 60 s) dù đã cứu. Ticker canh rAF (Game.bgWatchStart) đã lo rAF ngừng khi tab vẫn hiện.
            this._stallN = (this._stallN || 0) + 1;
            this.diag("stall", { fr: fr, n: this._stallN, paused: !!(cc.game && cc.game._paused) });
            try { if (cc.game && cc.game._paused) cc.game.resume(); } catch (e0) { /* */ }
            try { if (typeof Game !== "undefined" && Game.bgWatchStart) Game.bgWatchStart(); } catch (e1) { /* */ }
            this._frAt = now;
            if (this._stallN >= 3) this.safeReload("stall");
            return;
        }
        // J456: engine vừa gỡ save/clip rò ở đầu khung (RendererCanvas.clear) ⇒ báo để đo trên prod (1 lần / 5 phút)
        if ((cc._ctxLeak || 0) > (this._ctxLeakSent || 0) && now - (this._ctxLeakAt || 0) > 300000) {
            this.diag("ctxleak", { n: cc._ctxLeak, last: cc._ctxLeakLast });
            this._ctxLeakSent = cc._ctxLeak; this._ctxLeakAt = now;
        }
        // canvas trống
        var blank = false;
        try { blank = this.blankCanvas(); } catch (e) { blank = false; }   // canvas bị taint ⇒ bỏ qua
        if (blank) {
            this._blackN++;
            if (this._blackN === this.BLACK_DIAG) { this.diag("black", { n: this._blackN }); this.hardCollect(); }
            if (this._blackN >= this.BLACK_RELOAD) { this.diag("black", { n: this._blackN, reload: 1 }); this.safeReload("black"); }
        } else this._blackN = 0;
        // áp lực bộ nhớ (30 s/lần)
        if (now - this._memAt >= 30000) {
            this._memAt = now;
            var mm = this.memMB(), tot = mm.heap + mm.tex;
            if (tot > this.MEM_SOFT) {
                var vil = this.inVillage(), before = tot;
                this.hardCollect(vil);
                mm = this.memMB(); tot = mm.heap + mm.tex;
                // J456: phải quá ngưỡng 2 lần liên tiếp (≥30 s, sau khi đã dọn ép) mới tải lại — không đá vì đỉnh tạm sau trận.
                if (tot > this.MEM_HARD && vil) {
                    this._memHi = (this._memHi || 0) + 1;
                    this.diag("mpress", { tot: tot, pre: before, n: this._memHi });
                    if (this._memHi >= 2) this.safeReload("mem");
                } else this._memHi = 0;
            } else this._memHi = 0;
        }
    },
    ctxWatch: function () {
        var cv = cc._canvas, self = this;
        if (!cv || !cv.addEventListener) return;
        cv.addEventListener("contextlost", function () { self.diag("ctx", { ev: "lost" }); });
        cv.addEventListener("contextrestored", function () { self.diag("ctx", { ev: "restored" }); });
    },
    // J417: HỘP ĐEN web. 25/11 pid 21 (Brave) trắng màn sau khi ghép 283 bí kíp mà server không nhận được lerr/ferr nào:
    // tab sập (Out of Memory) hoặc luồng chính treo thì không còn JS để báo. Mỗi 2 s ghi một dòng vào localStorage
    // (lệnh nhận/gửi cuối, heap, ảnh, scene, số khung); thoát bình thường (F5/đóng tab) ⇒ ghi end. Lần tải sau mà dòng
    // cũ KHÔNG có end ⇒ lần trước chết bất thường ⇒ gửi ClientDiag k:"bb" kèm dòng đó (đọc: grep '"k":"bb"').
    BB_KEY: "ninja_bb",
    _bbPrev: null,
    bbStart: function () {
        if (this._bbOn || cc.sys.isNative || typeof localStorage === "undefined") return;
        this._bbOn = true;
        var self = this;
        try {
            var prev = JSON.parse(localStorage.getItem(this.BB_KEY) || "null");
            if (prev && !prev.end) { prev.gap = Math.round((Date.now() - prev.t) / 1000); this._bbPrev = prev; }
        } catch (e) { /* */ }
        this.bbBeat();
        setInterval(function () { try { self.bbBeat(); } catch (e) { /* */ } }, 2000);
        var bye = function () { try { var b = JSON.parse(localStorage.getItem(self.BB_KEY) || "{}"); b.end = 1; localStorage.setItem(self.BB_KEY, JSON.stringify(b)); } catch (e) { /* */ } };
        window.addEventListener("pagehide", bye);
        window.addEventListener("beforeunload", bye);
    },
    bbBeat: function () {
        var m = typeof performance !== "undefined" && performance.memory, n = Netty && Netty.shared ? Netty.shared() : null;
        var scene = cc.director.getRunningScene(), tex = 0, T = cc.textureCache && cc.textureCache._textures, k;
        for (k in T) { if (T.hasOwnProperty(k) && T[k] && T[k].getPixelsWide) tex += T[k].getPixelsWide() * T[k].getPixelsHigh() * 4; }
        var b = { t: Date.now(), pid: (typeof Cache !== "undefined" && Cache.currentPlayerId) || 0,
            up: Math.round((Date.now() - (WebMem._t0 || Date.now())) / 1000), fr: cc.director.getTotalFrames(),
            heap: m ? Math.round(m.usedJSHeapSize / 1048576) : 0, tex: Math.round(tex / 1048576),
            scene: (scene && scene.__className) || "", rx: (n && n._lastRecv) || "", tx: (n && n._lastSent) || "",
            vis: document.visibilityState === "visible" ? 1 : 0 };
        localStorage.setItem(this.BB_KEY, JSON.stringify(b));
        if (this._bbPrev && n && n.isConnected() && b.pid) {
            var prev = this._bbPrev; this._bbPrev = null;
            Netty.shared().sendPackage("ClientDiag", { k: "bb", prev: prev, ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType) });
        }
    },
    // gọi từ SoundManager.playEffect
    touchFx: function (path) {
        if (cc.sys.isNative || !path) return;
        this._fxUse[path] = Date.now();
        this.start();
    },
    fxBytes: function (path) {
        var a = cc.loader.cache[path], el = a && a._element, b = el && el.buffer;
        return b && b.length ? b.length * (b.numberOfChannels || 1) * 4 : 0;
    },
    fxPlaying: function (path) {
        var pool = cc.audioEngine && cc.audioEngine._audioPool && cc.audioEngine._audioPool[path];
        if (!pool) return false;
        for (var i = 0; i < pool.length; i++) { try { if (pool[i].getPlaying()) return true; } catch (e) { return true; } }
        return false;
    },
    collectFx: function (budget) {
        if (cc.sys.isNative) return 0;
        budget = budget === undefined ? this.FX_BUDGET : budget;
        var now = Date.now(), list = [], total = 0, p;
        for (p in this._fxUse) {
            if (!this._fxUse.hasOwnProperty(p)) continue;
            if (!cc.loader.cache[p]) { delete this._fxUse[p]; continue; }
            var b = this.fxBytes(p);
            total += b;
            list.push({ p: p, t: this._fxUse[p], b: b });
        }
        if (total <= budget) return 0;
        list.sort(function (a, b) { return a.t - b.t; });
        var n = 0;
        for (var i = 0; i < list.length && total > budget; i++) {
            var it = list[i];
            if (now - it.t < this.FX_KEEP_MS || this.fxPlaying(it.p)) continue;
            try { cc.audioEngine.unloadEffect(it.p); } catch (e) { cc.loader.release(it.p); }
            delete this._fxUse[it.p];
            total -= it.b; n++;
        }
        this.fxReleased += n;
        return n;
    },
    // Heap JS gần trần (chỉ Chrome/Brave/Edge có performance.memory) ⇒ dọn mạnh: nửa ngân sách.
    heapTight: function () {
        var m = typeof performance !== "undefined" && performance.memory;
        return !!(m && m.jsHeapSizeLimit && m.usedJSHeapSize > m.jsHeapSizeLimit * 0.7);
    },
    tick: function () {
        var tight = this.heapTight();
        this.collectFx(tight ? this.FX_BUDGET / 2 : undefined);
        if (tight && typeof DragonBonesNode !== "undefined" && DragonBonesNode.texGC) DragonBonesNode.texGC.collect(DragonBonesNode.texGC.BUDGET / 2);
        var now = Date.now();
        if (now - this._lastReport >= this.REPORT_MS) { this._lastReport = now; this.send(tight); }
    },
    // Bảng bộ nhớ (MB): ảnh theo nhóm thư mục, âm thanh, heap JS, số node, số lần dọn.
    report: function () {
        var MB = 1048576, r = { tex: {}, texN: 0, fx: 0, fxN: 0, heap: 0, heapLim: 0, nodes: 0, texGcN: 0, fxGcN: this.fxReleased, up: 0 };
        var T = cc.textureCache && cc.textureCache._textures, k;
        for (k in T) {
            if (!T.hasOwnProperty(k) || !T[k]) continue;
            var t = T[k], w = t.getPixelsWide ? t.getPixelsWide() : 0, h = t.getPixelsHigh ? t.getPixelsHigh() : 0;
            var g = /^res\/character\/texture_effect/.test(k) ? "eff" : /^res\/character\//.test(k) ? "char" : /^res_vn\//.test(k) ? "ui" : /^res\/([^\/]+)\//.test(k) ? RegExp.$1 : "other";
            r.tex[g] = (r.tex[g] || 0) + w * h * 4 / MB;
            r.texN++;
        }
        for (k in r.tex) r.tex[k] = Math.round(r.tex[k]);
        for (k in cc.loader.cache) { if (cc.loader.cache.hasOwnProperty(k) && /\.(mp3|ogg|wav|m4a)$/.test(k)) { r.fx += this.fxBytes(k); r.fxN++; } }
        r.fx = Math.round(r.fx / MB);
        var m = typeof performance !== "undefined" && performance.memory;
        if (m) { r.heap = Math.round(m.usedJSHeapSize / MB); r.heapLim = Math.round(m.jsHeapSizeLimit / MB); }
        var cnt = 0, walk = function (n) { cnt++; var ch = n._children; if (ch) for (var i = 0; i < ch.length; i++) walk(ch[i]); };
        try { if (cc.director._runningScene) walk(cc.director._runningScene); } catch (e) { /* */ }
        r.nodes = cnt;
        try { r.texGcN = DragonBonesNode.texGC.released; } catch (e2) { /* */ }
        try { r.glRel = cc._j457Released || 0; r.glStale = cc._j457Stale || 0; } catch (e3) { /* J457: xoá GPU / lô bỏ vì texture chết */ }
        r.up = Math.round((Date.now() - (WebMem._t0 || Date.now())) / 60000);
        return r;
    },
    send: function (tight) {
        try {
            if (typeof Netty === "undefined" || !Netty.shared().isConnected()) return;
            var r = this.report();
            Netty.shared().sendPackage("ClientDiag", { k: "mem", tight: tight ? 1 : 0, m: r,
                ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType) });
        } catch (e) { /* chẩn đoán không được làm hỏng game */ }
    }
};
WebMem._t0 = Date.now();
