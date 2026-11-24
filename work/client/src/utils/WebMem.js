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
