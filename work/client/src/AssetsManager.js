/**
 * Created with WebStorm.
 * User: A2XM
 * Date: 14-8-20
 * Time: 上午9:33
 */

// T14 (J49): CẬP NHẬT NÓNG. Version có hai loại, so sánh theo từng phần số (thiếu phần = 0):
//   • version GÓI  = version app, pack.sh đặt mọi *project.manifest trong gói = version app ("1.0.5");
//   • version hotfix do work/tools/hotfix/make.js sinh = "<version app>.<n>" ("1.0.5.3").
// Hotfix chỉ dùng cho ĐÚNG bản app đã đóng gói (3 phần đầu bằng nhau) — app cũ vẫn chạy code của gói.
var HotfixVersion = {
    parts: function(v) {
        var out = [], raw = String(v == null ? "" : v).split(".");
        for (var i = 0; i < raw.length; i++) {
            var n = parseInt(raw[i], 10);
            out.push(isNaN(n) ? 0 : n);
        }
        return out;
    },
    compare: function(a, b) {
        var pa = HotfixVersion.parts(a), pb = HotfixVersion.parts(b);
        var n = Math.max(pa.length, pb.length);
        for (var i = 0; i < n; i++) {
            var x = pa[i] || 0, y = pb[i] || 0;
            if (x !== y) return x > y ? 1 : -1;
        }
        return 0;
    },
    appPart: function(v) { return HotfixVersion.parts(v).slice(0, 3).join("."); }
};

// Câu báo bằng tiếng Việt: LANSTR của bản phát hành là tiếng Anh/Trung và không có câu cho mọi lỗi
// cập nhật. Không bao giờ để người chơi thấy màn hình đứng hoặc app tự thoát.
var HOTFIX_TEXT = {
    checking: "Đang kiểm tra bản cập nhật…",
    downloading: "Đang tải bản cập nhật",
    failed: "Không cập nhật được. Vào game bằng bản hiện có.",
    fetching: "Không kết nối được máy chủ cập nhật. Vào game bằng bản hiện có.",
    corrupted: "Bản cập nhật tải về bị lỗi. Vào game bằng bản hiện có.",
    retry: "Tải bản cập nhật lỗi, thử lại lần ",
    updated: "Đã tải xong bản cập nhật, đang vào game…",
    outdated: "Bản cập nhật cần bản game mới hơn. Vào game bằng bản hiện có.",
    bootFailed: "Không nạp được game. Hãy đóng rồi mở lại ứng dụng."
};

// Thư mục writable luôn có "/" ở cuối (iOS/Android trả về có sẵn; giữ hàm này để không ghép sai).
function hotfixWritableRoot() {
    try {
        var w = jsb.fileUtils.getWritablePath();
        if (!w) return "";
        return w.charAt(w.length - 1) === "/" ? w : w + "/";
    } catch (e) { return ""; }
}

var AssetsManagerLoaderScene = cc.Sprite.extend({
    _am: null,
    _progress: null,
    _percent: 0,
    _percentByFile: 0,
    __failCount: null,
    _progressBar: null,
    _failedPanel: null,
    _hasCheckUpdated: null,
    _entered: false,
    _gotEvent: false,
    _localManifestPath: null,

    ctor: function() {
        this._super();
        this.__failCount = 0;
        this._hasCheckUpdated = false;

        this._progress = NumUnit.initLabel(cc.winSize.width / 2, 165, this, 24, HOTFIX_TEXT.checking, cc.color.BLACK);
        var progressBarBg = NumUnit.initImage(this._progress.x, this._progress.y - 50, "#progress_bar_bg.png", this);
        this._progressBar = new cc.ProgressTimer(cc.Sprite.create("#progress_bar.png"));
        this._progressBar.setType(cc.ProgressTimer.TYPE_BAR);
        this._progressBar.midPoint = cc.p(0, 0.5);
        this._progressBar.barChangeRate = cc.p(1, 0);
        this._progressBar.x = progressBarBg.x;
        this._progressBar.y = progressBarBg.y;
        this.addChild(this._progressBar);
    },

    onEnter: function() {
        this._super();
        // Bản web không có jsb: vào game luôn, không kiểm tra cập nhật.
        if (cc.sys.isNative && typeof jsb !== "undefined" && jsb.AssetsManager) {
            languageWritablePath = hotfixWritableRoot() + "res_" + languagePack + "/";
            this.createNewAssetsManager();
            return;
        }
        this.loadGame();
    },

    /**
     * 创建新的assetsManager
     */
    createNewAssetsManager: function() {
        var that = this;
        try {
            var storagePath = hotfixWritableRoot() + "res_" + languagePack + "/";
            cc.log("============= storagePath == " + storagePath);
            languageWritablePath = storagePath;
            var path = this.createHotFile();
            cc.log("local manifest path:" + path);
            // Không có manifest của gói / manifest hỏng ⇒ không có gì để so sánh: vào game bằng code trong gói.
            if (!path) { this.loadGame(); return; }
            this._localManifestPath = path;
            this._am = new jsb.AssetsManager(path, storagePath);
            this._am.retain();
            var localManifest = this._am.getLocalManifest();
            if (!localManifest || !localManifest.isLoaded()) {
                cc.log("Local manifest không đọc được — bỏ kiểm tra cập nhật.");
                this.forgetWritableManifest();
                this.loadGame();
                return;
            }
            var listener = new jsb.EventListenerAssetsManager(this._am, function(event) {
                that.onAssetsEvent(event);
            });
            cc.eventManager.addListener(listener, this);
            this.startWatchdog();
            this._am.checkUpdate();
        } catch (e) {
            cc.log("Không chuẩn bị được cập nhật nóng: " + e);
            this.updateFailed();
        }
    },

    // Một event của AssetsManager: MỌI đường lỗi đều đưa người chơi vào game bằng code đang có.
    onAssetsEvent: function(event) {
        this._gotEvent = true;
        switch (event.getEventCode())
        {
            case jsb.EventAssetsManager.ERROR_NO_LOCAL_MANIFEST:
                cc.log("Local manifest hỏng — lần mở sau sẽ dùng manifest của gói.");
                this.forgetWritableManifest();
                this.updateFailed();
                break;
            case jsb.EventAssetsManager.UPDATE_PROGRESSION:
                this._percent = event.getPercent();
                this._progress.string = HOTFIX_TEXT.downloading + " " + Math.floor(this._percent) + "%";
                cc.log(Math.floor(this._percent) + "%");
                break;
            case jsb.EventAssetsManager.ERROR_DOWNLOAD_MANIFEST:
            case jsb.EventAssetsManager.ERROR_PARSE_MANIFEST:
                cc.log("Không tải/đọc được manifest cập nhật: " + event.getMessage());
                this.updateFailed(HOTFIX_TEXT.fetching);
                break;
            case jsb.EventAssetsManager.ALREADY_UP_TO_DATE:
                var version = this._am.getLocalManifest().getVersion();
                this.unschedule(this.updateProgress);
                this._progressBar.percentage = 100;
                cc.log(" Đã là bản mới nhất.【" + version + "】");
                this.loadGame();
                break;
            case jsb.EventAssetsManager.UPDATE_FINISHED:
                this.unschedule(this.updateProgress);
                this._progressBar.percentage = 100;
                this._progress.setString(HOTFIX_TEXT.updated);
                cc.log("Update finished.");
                var self = this;
                this.scheduleOnce(function() { self.reloadJsEnterGame(); }, 0.5);
                break;
            case jsb.EventAssetsManager.UPDATE_FAILED:
                cc.log("Update failed. " + event.getMessage());
                this.__failCount++;
                if (this.__failCount < 5)
                {
                    this.unschedule(this.updateProgress);
                    this._progress.setString(HOTFIX_TEXT.retry + this.__failCount + "…");
                    var that = this;
                    this.scheduleOnce(function() {
                        that.schedule(that.updateProgress);
                        that._am.downloadFailedAssets();
                    }, 2);
                }
                else
                {
                    cc.log("Tải lỗi quá số lần cho phép — vào game bằng bản hiện có.");
                    this.__failCount = 0;
                    this.unschedule(this.updateProgress);
                    this.updateFailed();
                }
                break;
            case jsb.EventAssetsManager.ERROR_UPDATING:
                cc.log("Tải tệp " + event.getAssetId() + " thất bại (curl " + event.getCURLECode() + ")");
                this._progress.string = HOTFIX_TEXT.failed + " (errorcode:" + event.getCURLECode() + ")";
                break;
            case jsb.EventAssetsManager.ERROR_DECOMPRESS:
                cc.log(event.getMessage());
                this.updateFailed(HOTFIX_TEXT.corrupted);
                break;
            case jsb.EventAssetsManager.NEW_VERSION_FOUND:
                if (!this._hasCheckUpdated)
                {
                    this._hasCheckUpdated = true;
                    this.checkNet();
                }
                break;
            default:
                break;
        }
    },

    // Lưới an toàn: không nhận được event nào (mất mạng ngay từ đầu, máy chủ treo) thì vẫn phải vào game.
    startWatchdog: function() {
        var that = this;
        this.scheduleOnce(function() {
            if (that._entered || that._gotEvent) return;
            cc.log("Không nhận được phản hồi từ máy chủ cập nhật — vào game bằng bản hiện có.");
            that.updateFailed(HOTFIX_TEXT.fetching);
        }, 12);
    },

    forgetWritableManifest: function() {
        try {
            if (this._localManifestPath && jsb.fileUtils.removeFile) jsb.fileUtils.removeFile(this._localManifestPath);
        } catch (e) { cc.log("Không xoá được manifest cũ: " + e); }
    },

    // Cache trong writable hỏng hoặc CŨ HƠN gói vừa cài: xoá để code của gói không bị code cũ đè.
    resetWritableCache: function(writablePath) {
        try {
            if (jsb.fileUtils.removeDirectory) jsb.fileUtils.removeDirectory(writablePath);
        } catch (e) { cc.log("Không xoá được cache hotfix cũ: " + e); }
        try { jsb.fileUtils.createDirectory(writablePath); } catch (e) { cc.log("Không tạo được thư mục cache: " + e); }
    },

    createHotFile: function() {
        var writablePath = hotfixWritableRoot() + "res_" + languagePack + "/";
        var fileName = languagePack + "_project.manifest";
        var fullPath = writablePath + fileName;
        var urlRoot = Cache.defaultHotfix + "static/hotfix/" + languagePack + "/";

        var manifest = jsb.fileUtils.getStringFromFile("res/project.manifest");
        if (!manifest) {
            cc.log("Gói không có res/project.manifest — bỏ qua cập nhật nóng.");
            return null;
        }
        var manifestData;
        try { manifestData = JSON.parse(manifest); } catch (e) {
            cc.log("Manifest trong gói hỏng: " + e);
            return null;
        }
        // Thiếu version/assets (manifest đời cũ) thì AssetsManager không so sánh được.
        if (!manifestData || typeof manifestData.version !== "string" || !manifestData.assets) {
            cc.log("Manifest trong gói thiếu version/assets — bỏ qua cập nhật nóng.");
            return null;
        }
        cc.log("热更本地文件已加载完毕：" + manifestData.version);

        var local = null;
        if (jsb.fileUtils.isFileExist(fullPath)) {
            try { local = JSON.parse(jsb.fileUtils.getStringFromFile(fullPath)); } catch (e) { local = null; }
        }
        if (local && typeof local.version === "string") {
            var cmp = HotfixVersion.compare(local.version, manifestData.version);
            if (cmp > 0) {
                // Code trong writable MỚI HƠN gói: gói cũ không được đè code mới hơn (app chưa được cài đè).
                cc.log("Giữ bản cập nhật trong máy " + local.version + " (mới hơn gói " + manifestData.version + ").");
                return this.writeHotFile(local, fullPath, urlRoot);
            }
            if (cmp === 0) {
                cc.log("Cache trong máy cùng version gói (" + local.version + ") — dùng cache.");
                return this.writeHotFile(local, fullPath, urlRoot);
            }
            // Gói vừa được cài đè, cache trong writable CŨ HƠN: bỏ hẳn cache cũ.
            cc.log("Gói " + manifestData.version + " mới hơn cache " + local.version + " — xoá cache cũ.");
            this.resetWritableCache(writablePath);
        } else if (jsb.fileUtils.isFileExist(fullPath)) {
            cc.log("Manifest trong writable hỏng — tạo lại từ gói.");
            this.resetWritableCache(writablePath);
        }
        return this.writeHotFile(manifestData, fullPath, urlRoot);
    },

    writeHotFile: function(manifestData, fullPath, urlRoot) {
        manifestData.packageUrl = urlRoot;
        manifestData.remoteManifestUrl = urlRoot + "project.manifest";
        manifestData.remoteVersionUrl = urlRoot + "version.manifest";
        try {
            jsb.fileUtils.createDirectory(fullPath.replace(/[^/]+$/, ""));
            jsb.fileUtils.writeStringToFile(JSON.stringify(manifestData), fullPath);
            cc.log("==> Create path:" + fullPath);
        } catch (e) {
            cc.log("Không ghi được manifest cập nhật: " + e);
            return null;
        }
        return fullPath;
    },

    /**
     * 更新失败: KHÔNG thoát app, KHÔNG treo — báo tiếng Việt rồi vào game bằng code đang có.
     */
    updateFailed: function(errorMsg) {
        if (this._entered) return;
        var text = (typeof errorMsg === "string" && errorMsg) ? errorMsg : HOTFIX_TEXT.failed;
        cc.log("Hotfix: " + text);
        try { if (this._progress) this._progress.setString(text); } catch (e) { /* đã bị gỡ */ }
        if (this._failedPanel) return;
        this._failedPanel = true;
        var that = this;
        this.scheduleOnce(function() { that.loadGame(); }, 1);
    },

    /**
     * 重新加载js文件登录游戏
     */
    reloadJsEnterGame: function() {
        if (this._entered) return;
        this._entered = true;
        Loading.add();
        try { SdkManager.instance().logout(); } catch (e) { cc.log("logout: " + e); }
        try {
            cc.game.restart();
        } catch (e) {
            cc.log("Không restart được, nạp lại code ngay: " + e);
            this._entered = false;
            this.loadGame();
        }
    },

    /**
     * 清理加载过的js
     */
    cleanCachedScript: function() {
        cc.log("清理加载的js文件!");
        try {
            if (!cc.sys.cleanScript) return;
            var cleans = ["src/Files.js"].concat(jsFiles);
            for (var i in cleans)
            {
                cc.sys.cleanScript(cleans[i]);
            }
            cc.sys.garbageCollect();
        } catch (e) { cc.log("cleanScript: " + e); }
    },

    /**
     * 进入游戏: code hiện có (trong gói hoặc bản cập nhật đã tải xong).
     */
    loadGame: function() {
        if (this._entered) return;
        this._entered = true;
        cc.log("进入游戏！");
        this.cleanCachedScript();
        var that = this;
        cc.loader.loadJs(["src/Files.js"], function(err) {
            if (err) { that.bootFailed(err); return; }
            cc.loader.loadJs(jsFiles, function(err2) {
                if (err2) { that.bootFailed(err2); return; }
                Loading.remove();
                try { Game.start(); } catch (e) { that.bootFailed(e); }
            });
        });
    },

    // Không nạp được cả code có sẵn: báo rõ, không im lặng.
    bootFailed: function(err) {
        cc.log("Không nạp được code game: " + err);
        try {
            if (NumUnit.prompts) NumUnit.prompts(HOTFIX_TEXT.bootFailed);
        } catch (e) { /* không có UI */ }
    },

    updateProgress: function(dt) {
        this._progressBar.percentage = this._percent;
        this._progress.string = HOTFIX_TEXT.downloading + " " + Math.floor(this._percent) + "%";
    },

    onExit: function() {
        cc.log("AssetsManager::onExit");
        cc.eventManager.removeListeners(this);
        //        this._am.release();
        this._super();
    },

    /**
     * 检查wifi状态
     */
    checkNet: function() {
        var self = this;
        var remoteVersion = "", localVersion = "";
        try {
            remoteVersion = self._am.getRemoteManifest().getVersion() || "";
            localVersion = self._am.getLocalManifest().getVersion() || "";
        } catch (e) { cc.log("Không đọc được version: " + e); }
        // App CŨ vẫn chạy: bản cập nhật của app khác không được cài lên bản này (3 phần đầu phải bằng nhau).
        if (remoteVersion && localVersion &&
            HotfixVersion.compare(HotfixVersion.appPart(remoteVersion), HotfixVersion.appPart(localVersion)) !== 0) {
            cc.log("Bản cập nhật " + remoteVersion + " không dành cho app " + localVersion + " — bỏ qua.");
            this.updateFailed(HOTFIX_TEXT.outdated);
            return;
        }
        // Máy đang có bản KHÔNG CŨ HƠN server (vd vừa cài đè gói cũ): không để bản cũ đè code mới hơn.
        if (remoteVersion && localVersion && HotfixVersion.compare(remoteVersion, localVersion) <= 0) {
            cc.log("Bản trong máy " + localVersion + " không cũ hơn server " + remoteVersion + " — không cập nhật.");
            this.loadGame();
            return;
        }
        self._progress.string = cc.formatStr(HOTFIX_TEXT.downloading + " — bản %s", remoteVersion);
        var onUpdate = function() {
            cc.log("正在执行更新...");
            self.schedule(self.updateProgress);
            self._am.update();
        };
        if (!this.inWifi())
        {
            NumUnit.confirm(LANSTR.using3G || "Bạn đang dùng 3G", onUpdate, true, function() { self.loadGame(); });
        } else
        {
            this.scheduleOnce(onUpdate, 0.5);
        }
    },

    // Không xác định được wifi thì coi như có (không chặn người chơi bằng hộp thoại).
    inWifi: function() {
        try {
            if (cc.sys.isNative && cc.sys.os == cc.sys.OS_ANDROID)
            {
                return (jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "IsWifiConnected", "()I") > 0);
            }
            if (cc.sys.isNative && cc.sys.os == cc.sys.OS_IOS)
            {
                return (jsb.reflection.callStaticMethod("RootViewController", "isInWifi") == 1);
            }
        } catch (e) {
            cc.log("Không kiểm được wifi: " + e);
        }
        return true;
    }
});
