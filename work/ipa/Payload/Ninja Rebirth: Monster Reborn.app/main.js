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
                    self.label.scheduleOnce(next, 0);
                });
            } catch (error) { self.fail(file, error); }
        }
        next();
    }
};


var gateip = "180.93.102.45:8080";
var Cache = Cache || {};
Cache.authServerPort = "";
Cache.defaultHotfix = "http://180.93.102.45:8080/";
Cache.configUrl = "http://180.93.102.45:8080/static/clientConfigData.json";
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
        var searchPaths = ["res_vn/", "res_common/"];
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
                    Cache.defaultHotfix = "http://180.93.102.45:8080/"
                    Cache.configUrl = Cache.defaultHotfix +"static/clientConfigData.json";
                    gateip = "180.93.102.45:8080";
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
        gateip = "180.93.102.45:8080";

        cc.loader.loadTxt("res/resourceH5.json", function(err, txt) {
            resource_language = JSON.parse(txt);
            starInitScene()
        })
    }
};
cc.game.run();
