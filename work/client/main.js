// ES5 only: runs before application scripts on the original iOS JS engine.
var iosBoot = {
    label: null,
    failed: false,
    show: function(message) {
        cc.log("[iOS boot] " + message);
        if (!this.label) {
            var scene = new cc.Scene();
            this.label = new cc.LabelTTF("", "Arial", 22);
            this.label.setPosition(cc.winSize.width / 2, cc.winSize.height / 2);
            this.label.setDimensions(cc.size(cc.winSize.width - 60, 240));
            scene.addChild(this.label);
            cc.director.runScene(scene);
        }
        this.label.setString(message);
    },
    fail: function(stage, error) {
        this.failed = true;
        this.show("Khong the khoi dong game\n" + stage + "\n" + String(error));
    },
    load: function(files, done) {
        var self = this;
        var index = 0;
        function next() {
            if (self.failed) return;
            if (index === files.length) {
                try { done(); } catch (error) { self.fail("Khoi tao man hinh", error); }
                return;
            }
            var file = files[index++];
            self.show("Dang nap game " + index + "/" + files.length + "\n" + file);
            try {
                cc.loader.loadJs([file], function(error) {
                    if (error) { self.fail(file, error); return; }
                    // Yield a frame so the progress/error scene can render.
                    setTimeout(next, 0);
                });
            } catch (error) { self.fail(file, error); }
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
    if (bl < 1.5)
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
