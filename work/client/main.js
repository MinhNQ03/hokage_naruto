// ES5 only: runs before application scripts on the original iOS JS engine.
// J145: nạp theo lô 50 file mỗi lần cc.loader.loadJs (giữ đúng thứ tự jsFiles của Files.js),
// chỉ nhường một khung hình giữa các lô; màn chờ = nền màn đăng nhập có sẵn + thanh tiến trình.
var iosBoot = {
    BATCH: 50,          // số file mỗi lô; thứ tự trong mảng vẫn là thứ tự nạp
    label: null,
    barFill: null,
    barWidth: 0,
    barHeight: 14,
    scene: null,
    bgSprite: null,
    failed: false,
    started: 0,
    lastMs: 0,

    _build: function() {
        if (this.scene) return;
        var w = cc.winSize.width, h = cc.winSize.height;
        var scene = new cc.Scene();

        // Nền tối dự phòng (ảnh nền đăng nhập nạp sau, phủ lên trên).
        var base = cc.LayerColor.create(cc.color(12, 18, 30, 255));
        base.setContentSize(cc.size(w, h));
        scene.addChild(base, -2);

        var barW = Math.min(w * 0.62, 560), barH = this.barHeight;
        var barX = w / 2 - barW / 2, barY = 115 - barH / 2;   // cùng chỗ thanh tải của game (AssetsManager.js:792, y=115)
        this.barWidth = barW;

        var frame = cc.LayerColor.create(cc.color(255, 240, 205, 90));
        frame.setContentSize(cc.size(barW + 4, barH + 4));
        frame.setPosition(barX - 2, barY - 2);
        scene.addChild(frame, 1);
        this.barFrame = frame;

        var track = cc.LayerColor.create(cc.color(0, 0, 0, 170));
        track.setContentSize(cc.size(barW, barH));
        track.setPosition(barX, barY);
        scene.addChild(track, 2);
        this.barTrack = track;

        this.barFill = cc.LayerColor.create(cc.color(40, 150, 235, 255));
        this.barFill.setContentSize(cc.size(1, barH));
        this.barFill.setPosition(barX, barY);
        scene.addChild(this.barFill, 3);

        var label = new cc.LabelTTF("Đang tải…", "Arial", 26);
        label.setDimensions(cc.size(w - 60, 220));
        label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        label.setFontFillColor(cc.color(255, 240, 205));
        try { label.enableStroke(cc.color(20, 10, 0), 3); } catch (e) { cc.log("[iOS boot] stroke: " + e); }
        label.setPosition(w / 2, 165);
        scene.addChild(label, 4);
        this.label = label;

        this.scene = scene;
        cc.director.runScene(scene);
        this.startBg();
    },

    // Nền màn đăng nhập: atlas có sẵn trong gói (res_vn/res/landing.png, frame landing_bg.jpg).
    startBg: function() {
        try { cc.spriteFrameCache.addSpriteFrames("res/landing.plist"); } catch (error) {
            cc.log("[iOS boot] khong nap duoc atlas nen: " + error);
        }
        this.tryBg();
    },

    tryBg: function() {
        if (this.bgSprite || !this.scene) return;
        if (this._bgTries === undefined) this._bgTries = 0;
        var frame = null;
        try { frame = cc.spriteFrameCache.getSpriteFrame("landing_bg.jpg"); } catch (error) { frame = null; }
        if (!frame) { this._bgTries++; return; }
        try {
            var sprite = cc.Sprite.create(frame);
            var size = sprite.getContentSize();
            var w = cc.winSize.width, h = cc.winSize.height;
            sprite.setScale(Math.max(w / size.width, h / size.height));
            sprite.setPosition(w / 2, h / 2);
            this.scene.addChild(sprite, -1);
            this.bgSprite = sprite;
            cc.log("[iOS boot] nen man dang nhap: landing_bg.jpg");
            this.useGameBar();
        } catch (error) { cc.log("[iOS boot] loi ve nen: " + error); }
    },

    // Thanh tải ĐÚNG của game (cùng ảnh + chỗ với màn cập nhật AssetsManager.js:792-798): frame có sẵn trong landing.plist.
    useGameBar: function() {
        if (this.timer || this.failed) return;
        try {
            var bgF = cc.spriteFrameCache.getSpriteFrame("progress_bar_bg.png");
            var fgF = cc.spriteFrameCache.getSpriteFrame("progress_bar.png");
            if (!bgF || !fgF) return;
            var w = cc.winSize.width;
            var bg = cc.Sprite.create(bgF);
            bg.setPosition(w / 2, 115);
            this.scene.addChild(bg, 5);
            var timer = new cc.ProgressTimer(cc.Sprite.create(fgF));
            timer.setType(cc.ProgressTimer.TYPE_BAR);
            timer.midPoint = cc.p(0, 0.5);
            timer.barChangeRate = cc.p(1, 0);
            timer.setPosition(w / 2, 115);
            timer.percentage = this.percent || 0;
            this.scene.addChild(timer, 6);
            this.timer = timer;
            if (this.barFrame) this.barFrame.setVisible(false);
            if (this.barTrack) this.barTrack.setVisible(false);
            if (this.barFill) this.barFill.setVisible(false);
            if (this.label) {
                try { this.label.disableStroke(); } catch (e) { /* bản engine cũ */ }
                this.label.setFontFillColor(cc.color(0, 0, 0));
            }
        } catch (error) { cc.log("[iOS boot] thanh tai game: " + error); }
    },

    show: function(message) {
        cc.log("[iOS boot] " + message);
        this._build();
        if (this.label) this.label.setString(message);
    },

    progress: function(loaded, total) {
        this._build();
        this.tryBg();
        var percent = total > 0 ? Math.min(100, Math.round(loaded * 100 / total)) : 100;
        this.percent = percent;
        if (this.label) this.label.setString("Đang tải… " + percent + "%");
        if (this.timer) { try { this.timer.percentage = percent; } catch (e) { /* bỏ qua */ } }
        if (this.barFill) this.barFill.setContentSize(cc.size(Math.max(1, this.barWidth * percent / 100), this.barHeight));
    },

    fail: function(stage, error) {
        this.failed = true;
        this._build();
        if (this.barFill) this.barFill.setVisible(false);
        if (this.timer) this.timer.setVisible(false);
        var message = "Không thể khởi động game\n" + stage + "\n" + String(error);
        cc.log("[iOS boot] FAIL " + message);
        if (this.label) {
            this.label.setString(message);
            this.label.setFontFillColor(cc.color(255, 120, 110));
        }
    },

    load: function(files, done) {
        var self = this;
        var total = files.length;
        var batchSize = this.BATCH || 50;
        var index = 0;
        this.started = Date.now();
        this.progress(0, total);
        function next() {
            if (self.failed) return;
            if (index >= total) {
                self.progress(total, total);
                self.lastMs = Date.now() - self.started;
                cc.log("[iOS boot] nap " + total + " file trong " + self.lastMs + "ms");
                try { done(); } catch (error) { self.fail("Khởi tạo màn hình", error); }
                return;
            }
            var part = files.slice(index, index + batchSize);
            index += part.length;
            try {
                cc.loader.loadJs(part, function(error) {
                    if (error) { self.fail(part.slice(0, 3).join(", ") + (part.length > 3 ? " …" : ""), error); return; }
                    self.progress(index, total);
                    // Nhường một khung hình giữa các lô để vẽ tiến trình (không phải mỗi file như trước).
                    if (self.label && self.label.scheduleOnce) self.label.scheduleOnce(next, 0);
                    else next();
                });
            } catch (error) { self.fail(part.slice(0, 3).join(", "), error); }
        }
        next();
    }
};






var gateip = "127.0.0.1:8899";
var Cache = Cache || {};
Cache.authServerPort = "";
Cache.defaultHotfix = "http://127.0.0.1:8899/";
Cache.configUrl = "http://127.0.0.1:8899/static/clientConfigData.json";
// var gateip = "0.0.0.0:58889"
var gameFrom = "千骥";
var languagePack = "vn";
var h5_language = languagePack
var languageWritablePath = ""
var MUL_LANGUAGE = true // 多语言
var NEED_RESTART = false // 是否需要重启

var LANSTR = {};
var Cache = Cache || {};
var resource_language = []

var WINSIZE = null;

var starInitScene = function() {
    LANSTR.checkversion = "Checking version…"
    LANSTR.Loading_txt = "Loading"
    LANSTR.version = "Version Info"
    LANSTR.hotUpdateFailed = "Failed to update. Please check your connection and try again"
    LANSTR.updatedownloading = "Updating…"
    LANSTR.getNewRemoteVersion = "Detected the new version:%s, preparing to download"
    LANSTR.using3G = "You are using 3G network"
    LANSTR.continuedownload = "Continue to update?"
    LANSTR.Netty_fail = "The request to the Web server has failed!!"

    if (cc.sys.isNative)
    {
        // 搜索路径为：
        // 优先搜索 res_xxx 目录
        // 后续搜索 res_common 目录
        // 最后搜索 包体文件
        var writable = jsb.fileUtils.getWritablePath();
        var previousPaths = jsb.fileUtils.getSearchPaths();
        // T14 (J49): bản cập nhật nóng (AssetsManager ghi vào writable/hf_<lang>/) phải được tìm TRƯỚC
        // code trong gói; thư mục chưa có thì engine tự bỏ qua. J55: không dùng writable/res_vn/ vì JS
        // nhúng trong libcocos2djs.so xoá res_en/ res_vn/ res_common/ mỗi lần mở app.
        var writableRoot = writable ? (writable.charAt(writable.length - 1) === "/" ? writable : writable + "/") : "";
        var searchPaths = [writableRoot + "hf_vn/", "res_vn/", "res_common/"];
        for (var p = 0; p < previousPaths.length; p++) {
            if (previousPaths[p].indexOf(writable) !== 0 && searchPaths.indexOf(previousPaths[p]) < 0) searchPaths.push(previousPaths[p]);
        }
        if (searchPaths.indexOf("") < 0) searchPaths.push("");
        cc.sys.localStorage.setItem("cur_curLanguage", "vn");
        jsb.fileUtils.setSearchPaths(searchPaths);
        jsb.fileUtils.purgeCachedEntries();
    }

    iosBoot.load(["src/Files.js", "src/InitScene.js", "src/utils/Loading.js"], function() {
        iosBoot.load(jsFiles, function() {

            if (cc.sys.os == cc.sys.OS_ANDROID) {
                var packageName = jsb.reflection.callStaticMethod("org/cocos2dx/lib/Cocos2dxHelper", "getCocos2dxPackageName", "()Ljava/lang/String;");
                if (packageName == "com.huoying.test") {
                    Cache.defaultHotfix = "http://127.0.0.1:8899/"
                    Cache.configUrl = Cache.defaultHotfix +"static/clientConfigData.json";
                    gateip = "127.0.0.1:8899";
                    cc.log("===== 设置测试url =" + Cache.configUrl)
                }
            }

            "use strict";
            var scene = new InitScene();
            cc.director.runScene(scene);
        });
    });
}

cc.game.onStart = function() {
    // Engine 3.12 names this ignoreAnchorPointForPosition(); some game screens (RAID BOSS) call the setter form.
    if (!cc.Node.prototype.setIgnoreAnchorPointForPosition) {
        cc.Node.prototype.setIgnoreAnchorPointForPosition = function(v) { this.ignoreAnchorPointForPosition(v); };
    }
    // Canvas mode has no GL shaders, so 'gray_shader' (used for locked stages, disabled skills, etc.)
    // does nothing on web. Fall back to a gray tint, restored when a normal program is set again.
    if (cc.shaderCache && !cc.shaderCache.__grayFallback) {
        cc.shaderCache.__grayFallback = true;
        var GRAY_MARK = { __gray: true };
        var baseGetProgram = cc.shaderCache.getProgram;
        cc.shaderCache.getProgram = function(key) {
            var p = baseGetProgram.apply(this, arguments);
            return (!p && key === 'gray_shader') ? GRAY_MARK : p;
        };
        var baseSetShader = cc.Node.prototype.setShaderProgram;
        cc.Node.prototype.setShaderProgram = function(program) {
            if (program && program.__gray) {
                if (!this.__grayed) { this.__grayed = true; this.__colorBeforeGray = this.getColor(); }
                this.setColor(cc.color(110, 110, 110));
                return;
            }
            if (this.__grayed) { this.__grayed = false; this.setColor(this.__colorBeforeGray || cc.color.WHITE); }
            if (baseSetShader) return baseSetShader.apply(this, arguments);
        };
    }
    // On web, an EditBox is a DOM <input>; when its parent panel is hidden the engine stops visiting it,
    // so the input (and its placeholder) stays on screen over other panels. Sync DOM visibility with the
    // full node chain instead.
    if (cc.EditBox && !cc.EditBox.__domSync) {
        cc.EditBox.__domSync = true;
        var editBoxes = [];
        var baseCtor = cc.EditBox.prototype.ctor;
        cc.EditBox.prototype.ctor = function() {
            baseCtor.apply(this, arguments);
            editBoxes.push(this);
        };
        setInterval(function() {
            for (var i = editBoxes.length - 1; i >= 0; i--) {
                var box = editBoxes[i];
                var dom = box._domInputSprite && box._domInputSprite.dom;
                if (!dom) continue;
                var shown = box.isRunning();
                for (var n = box; shown && n; n = n.getParent()) {
                    if (!n.isVisible()) shown = false;
                }
                dom.style.display = shown ? "" : "none";
                if (!box.isRunning() && !box.getParent()) editBoxes.splice(i, 1);
            }
        }, 100);
    }
// Headless/no-WebGL guard: the gray-shader GLProgram is cosmetic; never let it abort a scene's onEnter.
    if (cc.GLProgram && cc.GLProgram.prototype.initWithVertexShaderByteArray) {
        var _origInitShader = cc.GLProgram.prototype.initWithVertexShaderByteArray;
        cc.GLProgram.prototype.initWithVertexShaderByteArray = function () {
            try { return _origInitShader.apply(this, arguments); } catch (e) { cc.log("GLProgram skipped: " + e); return false; }
        };
    }

    cc.log("当前平台：" + (cc.sys.isNative ? ("手机(" + cc.sys.os + ")" + (cc.sys.os == cc.sys.OS_ANDROID ? "安卓" : "苹果")) : "浏览器"));

    var ws = { w: 1136, h: 640 };

    cc.log("当前屏幕设置为：宽:" + ws.w + " 高：" + ws.h);
    cc.log("当前语言：" + cc.sys.language);

    var sys = cc.sys;
    if (!sys.isNative && document.getElementById("cocosLoading")) //If referenced loading.js, please remove it
        document.body.removeChild(document.getElementById("cocosLoading"));

    // Pass true to enable retina display, on Android disabled by default to improve performance
    cc.view.enableRetina(sys.os === sys.OS_IOS ? true : false);

    // Adjust viewport meta
    var vws = cc.director.getVisibleSize();
    var bl = vws.width / vws.height;
    cc.view.adjustViewPort(true);
    if (!sys.isNative)
    {
        // Web: mọi màn dựng theo WINSIZE lấy MỘT lần lúc vào game. FIXED_HEIGHT + resizeWithBrowserSize
        // làm winSize đổi theo mỗi lần cửa sổ đổi cỡ (maximize/zoom/F11/xoay) ⇒ hở đen hoặc mất nửa phải
        // (Windows: mở game rồi cửa sổ phóng to). Chốt khung thiết kế theo tỉ lệ lúc vào (960..1386 × 640,
        // dải tỉ lệ đã chạy trên điện thoại) + SHOW_ALL ⇒ đổi cỡ sau đó chỉ co giãn nguyên khung, có viền.
        // J378: điện thoại mở trang lúc cầm DỌC ⇒ tỉ lệ < 1.5 ⇒ khung 960 ⇒ xoay ngang bị nhỏ + viền to (iOS/Android).
        // Khung luôn tính theo chiều NGANG; máy dọc thì phủ lời nhắc xoay ngang (setOrientation của engine xoay
        // canvas 90° nhưng lệch/cắt hình khi dùng SHOW_ALL — đã thử, không dùng).
        if (sys.isMobile) {
            var rotTip = document.createElement("div");
            rotTip.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:rgba(0,0,0,.88);color:#fff;" +
                "display:none;align-items:center;justify-content:center;text-align:center;font:600 20px/1.5 sans-serif;padding:24px";
            rotTip.innerHTML = "<div><div style='font-size:48px'>&#x21BB;</div>Xoay ngang điện thoại để chơi<br><span style='font-size:14px;opacity:.7'>Hãy tắt khoá xoay màn hình nếu đang bật</span></div>";
            document.body.appendChild(rotTip);
            var syncRotTip = function() { rotTip.style.display = window.innerHeight > window.innerWidth ? "flex" : "none"; };
            syncRotTip();
            window.addEventListener("resize", syncRotTip);
            window.addEventListener("orientationchange", function() { setTimeout(syncRotTip, 300); });
        }
        var webDesignW = function() {
            var aw = window.innerWidth || 0, ah = window.innerHeight || 0;
            if (sys.isMobile && ah > aw) { var t = aw; aw = ah; ah = t; }
            var r = (aw > 0 && ah > 0) ? aw / ah : 1136 / 640;
            return { w: Math.round(640 * Math.max(1.5, Math.min(r, 1386 / 640))), r: r };
        };
        var d0 = webDesignW();
        ws = { w: d0.w, h: 640 };
        cc.log("web: khung thiết kế " + ws.w + "x" + ws.h + " SHOW_ALL (tỉ lệ cửa sổ " + d0.r.toFixed(3) + ")");
        cc.view.setDesignResolutionSize(ws.w, ws.h, cc.ResolutionPolicy.SHOW_ALL);
        // Chưa đăng nhập mà tỉ lệ đổi > 6% (xoay máy, thanh Safari, phóng to cửa sổ) ⇒ tải lại để dựng khung đúng
        // màn hình (đang ở màn đăng nhập, không mất gì). Đã vào game thì giữ SHOW_ALL (co giãn, có viền).
        // Chặn lặp: tối đa 2 lần / 30 s.
        var relayoutTimer = null;
        window.addEventListener("resize", function() {
            clearTimeout(relayoutTimer);
            relayoutTimer = setTimeout(function() {
                if (typeof Cache !== "undefined" && Cache.currentPlayerId) return;
                if (document.fullscreenElement || document.webkitFullscreenElement) return;
                var d = webDesignW();
                if (Math.abs(d.w - ws.w) / ws.w <= 0.06) return;
                var now = Date.now(), log = [];
                try { log = JSON.parse(sessionStorage.getItem("ninja_relayout") || "[]").filter(function(t) { return now - t < 30000; }); } catch (e) { log = []; }
                if (log.length >= 2) return;
                log.push(now);
                try { sessionStorage.setItem("ninja_relayout", JSON.stringify(log)); } catch (e) { return; }
                location.reload();
            }, 600);
        });
    }
    else if (bl < 1.5)
    {
        cc.log("当前屏幕宽高比:" + bl + " 模式：SHOW_ALL");
        ws = { w: 960, h: 640 };
        cc.view.setDesignResolutionSize(ws.w, ws.h, cc.ResolutionPolicy.SHOW_ALL);
    } else
    {
        cc.view.setDesignResolutionSize(ws.w, ws.h, cc.ResolutionPolicy.FIXED_HEIGHT);
    }
    cc.view.resizeWithBrowserSize(true);

    if (cc.sys.isNative)
    {
        // if (cc.sys.os == cc.sys.OS_IOS)
        // {
        //     var writablePath = (jsb.fileUtils ? jsb.fileUtils.getWritablePath() : "./");
        //     var versionCode = jsb.reflection.callStaticMethod("RootViewController", "bundleVersion")
        //     if (!jsb.fileUtils.isDirectoryExist(writablePath + "obbfinish_" + versionCode))
        //     {
        //         cc.log("-------------- 解压资源 --------------")
        //         jsb.fileUtils.removeDirectory(writablePath);
        //         var zipFileName = jsb.reflection.callStaticMethod("RootViewController", "getZipFileName") + ".obb";
        //         var zipFullPath = jsb.fileUtils.fullPathForFilename(zipFileName)
        //         cc.log("zipFileName = " + zipFileName);
        //         cc.log("zipFullPath = " + zipFullPath);
        //         cc.log("decompressZip = " + writablePath);
        //         jsb.fileUtils.decompressZip(zipFullPath, writablePath);

        //         jsb.fileUtils.createDirectory(writablePath + "obbfinish_" + versionCode)
        //     } else
        //     {
        //         cc.log("-------------- 资源已解压，跳过 --------------")
        //     }
        // }

        starInitScene()
    } else
    {
        gateip = "127.0.0.1:8899";

        cc.loader.loadTxt("res/resourceH5.json", function(err, txt) {
            resource_language = JSON.parse(txt);
            starInitScene()
        })
    }
};
cc.game.run();
