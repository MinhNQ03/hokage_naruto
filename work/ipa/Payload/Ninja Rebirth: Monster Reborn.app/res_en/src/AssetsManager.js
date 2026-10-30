/**
 * Created with WebStorm.
 * User: A2XM
 * Date: 14-8-20
 * Time: 上午9:33
 */

var AssetsManagerLoaderScene = cc.Sprite.extend({
    _am: null,
    _progress: null,
    _percent: 0,
    _percentByFile: 0,
    __failCount: null,
    _progressBar: null,
    _failedPanel: null,
    _hasCheckUpdated: null,

    ctor: function() {
        this._super();
        this.__failCount = 0;
        this._hasCheckUpdated = false;

        this._progress = NumUnit.initLabel(cc.winSize.width / 2, 165, this, 24, LANSTR.checkversion, cc.color.BLACK);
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
        // This APK uses its bundled scripts and matching server configuration.
        if (cc.sys.isNative) languageWritablePath = jsb.fileUtils.getWritablePath() + "res_" + languagePack + "/";
        this.loadGame();
    },

    /**
     * 创建新的assetsManager
     */
    createNewAssetsManager: function() {
        // android: /data/data/packageName/files/
        var storagePath = null;
        storagePath = (jsb.fileUtils ? jsb.fileUtils.getWritablePath() : "./");

        storagePath = storagePath + "res_" + languagePack + "/"

        cc.log("============= storagePath == " + storagePath)

        languageWritablePath = storagePath

        var path = this.createHotFile()
        cc.log("local manifest path:" + path)
        this._am = new jsb.AssetsManager(path, storagePath);

        this._am.retain();

        if (!this._am.getLocalManifest().isLoaded())
        {
            cc.log("Fail to update assets, step skipped.");
            this.loadGame();
            return;
        }

        var that = this;
        var listener = new jsb.EventListenerAssetsManager(this._am, function(event) {
            switch (event.getEventCode())
            {
                case jsb.EventAssetsManager.ERROR_NO_LOCAL_MANIFEST:
                    cc.log("No local manifest file found, skip assets update.");
                    that._progress.string = LANSTR.versionDownloadFailed;
                    var errorcode = event.getCURLECode();
                    that.scheduleOnce(function() {
                        that.updateFailed(errorcode);
                    }, 0.5);
                    break;
                case jsb.EventAssetsManager.UPDATE_PROGRESSION:
                    that._percent = event.getPercent();
                    //                        that._percentByFile = event.getPercentByFile();
                    cc.log(Math.floor(that._percent) + "%");
                    break;
                case jsb.EventAssetsManager.ERROR_DOWNLOAD_MANIFEST:
                case jsb.EventAssetsManager.ERROR_PARSE_MANIFEST:
                    cc.log("Fail to download manifest file, update skipped.");
                    var errorcode = event.getCURLECode();
                    that._progress.setString(LANSTR.versionDownloadFailed);
                    that.scheduleOnce(function() {
                        that.updateFailed(errorcode);
                    }, 0.5);
                    //                    that.scheduleOnce(that.loadGame,.5);
                    break;
                case jsb.EventAssetsManager.ALREADY_UP_TO_DATE:
                    var version = that._am.getLocalManifest().getVersion();
                    that.unschedule(that.updateProgress);
                    that._progressBar.percentage = 100;
                    that._progress.setString(LANSTR.lastversion);
                    cc.log(" Already Lastest version.【" + version + "】");
                    that.scheduleOnce(that.loadGame, .5);
                    break;
                case jsb.EventAssetsManager.UPDATE_FINISHED:
                    that.unschedule(that.updateProgress);
                    that._progress.setString(LANSTR.versionupdated);
                    that._progressBar.percentage = 100;
                    cc.log("Update finished.");
                    that.scheduleOnce(that.reloadJsEnterGame, .5);
                    break;
                case jsb.EventAssetsManager.UPDATE_FAILED:
                    cc.log("Update failed. " + event.getMessage());

                    that.__failCount++;
                    if (that.__failCount < 5)
                    {
                        that.unschedule(that.updateProgress);
                        that._progress.setString(cc.formatStr(LANSTR.downloadFailedRetry, that.__failCount));
                        that.scheduleOnce(function() {
                            this.schedule(this.updateProgress);
                            this._am.downloadFailedAssets();
                        }, 2);
                    }
                    else
                    {
                        cc.log("Reach maximum fail count, exit update process");
                        that.__failCount = 0;
                        that.unschedule(that.updateProgress);
                        that.updateFailed();
                        return;
                    }
                    break;
                case jsb.EventAssetsManager.ERROR_UPDATING:
                    cc.log("下载文件" + event.getAssetId() + "失败！");
                    var errorCode = event.getCURLECode();
                    that._progress.string = LANSTR.downloadFileFailed + "(errorcode:" + errorCode + ")";
                    break;
                case jsb.EventAssetsManager.ERROR_DECOMPRESS:
                    cc.log(event.getMessage());
                    var errorcode = event.getCURLECode();
                    that.scheduleOnce(function() {
                        that.updateFailed(errorcode);
                    }, 0.5);
                    break;
                case jsb.EventAssetsManager.NEW_VERSION_FOUND:
                    if (!that._hasCheckUpdated)
                    {
                        that.checkNet();
                        that._hasCheckUpdated = true;
                    }
                    break;
                default:
                    break;
            }
        });

        cc.eventManager.addListener(listener, this);
    },

    createHotFile: function() {
        var writablePath = jsb.fileUtils.getWritablePath();
        writablePath += "res_" + languagePack + "/"
        var fileName = languagePack + "_project.manifest";
        var fullPath = writablePath + fileName;
        var urlRoot = Cache.defaultHotfix + "static/hotfix/" + languagePack + "/"

        var manifest = jsb.fileUtils.getStringFromFile("res/project.manifest");
        var manifestData = JSON.parse(manifest)
        cc.log("热更本地文件已加载完毕：" + manifestData.version);

        if (!jsb.fileUtils.isFileExist(fullPath))
        {
            // 文件不存在
            manifestData.packageUrl = urlRoot;
            manifestData.remoteManifestUrl = urlRoot + "project.manifest";
            manifestData.remoteVersionUrl = urlRoot + "version.manifest";
            jsb.fileUtils.createDirectory(writablePath);
            jsb.fileUtils.writeStringToFile(JSON.stringify(manifestData), fullPath);
            cc.log("==> Create path:" + fullPath)
        }

        return fullPath;
    },

    /**
     * 更新失败
     */
    updateFailed: function(errorMsg) {
        if (this._failedPanel) return;
        this._failedPanel = NumUnit.confirm(errorMsg ? LANSTR.hotUpdateFailed + "(errorcode:" + errorMsg + ")" : LANSTR.hotUpdateFailed, function() {
            cc.director.end();
        }, false);
    },

    /**
     * 重新加载js文件登录游戏
     */
    reloadJsEnterGame: function() {
        Loading.add();

        SdkManager.instance().logout()
        cc.game.restart()
    },

    /**
     * 清理加载过的js
     */
    cleanCachedScript: function() {
        cc.log("清理加载的js文件!");
        var cleans = ["src/Files.js"].concat(jsFiles);
        for (var i in cleans)
        {
            cc.sys.cleanScript(cleans[i]);
        }
        cc.sys.garbageCollect();
    },

    /**
     * 进入游戏
     */
    loadGame: function() {
        cc.log("进入游戏！");
        this.cleanCachedScript();
        cc.loader.loadJs(["src/Files.js"], function(err) {
            cc.loader.loadJs(jsFiles, function(err) {
                Loading.remove();
                Game.start();
            });
        });
    },

    updateProgress: function(dt) {
        this._progressBar.percentage = this._percent;
        this._progress.string = LANSTR.updatedownloading + Math.floor(this._percent) + "%";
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
        var remoteVersion = self._am.getRemoteManifest().getVersion();
        self._progress.string = cc.formatStr(LANSTR.getNewRemoteVersion, remoteVersion);
        var onUpdate = function() {
            cc.log("正在执行更新...");
            self.schedule(self.updateProgress);
            self._am.update();
        };
        if (!this.inWifi())
        {
            NumUnit.confirm(LANSTR.using3G + LANSTR.continuedownload, onUpdate, true, function() {
                cc.director.end();
            });
        } else
        {
            this.scheduleOnce(onUpdate, 2);
        }
    },

    inWifi: function() {

        var rtn = false;
        if (cc.sys.isNative && cc.sys.os == cc.sys.OS_ANDROID)
        {
            rtn = (jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "IsWifiConnected", "()I") > 0);
        }

        if (cc.sys.isNative && cc.sys.os == cc.sys.OS_IOS)
        {
            var ret = jsb.reflection.callStaticMethod("RootViewController", "isInWifi");
            rtn = (ret == 1);
        }

        cc.sys.dump();
        return rtn;
    }
});
