/**
 * Created with WebStorm.
 * User: A2XM
 * Date: 14-10-16
 * Time: 下午3:40
 */
var InitLayer = cc.Layer.extend({

    onEnter: function() {
        this._super();
        cc.log("==========正在初始化游戏================");

        WINSIZE = cc.director.getWinSize();

        if (cc.sys.isNative)
        {
            var labelPrototype = cc.Label.prototype;
            cc.defineGetterSetter(labelPrototype, "string", labelPrototype.getString, labelPrototype.setString);
        }

        cc.spriteFrameCache.addSpriteFrames(res.Ui_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Landing_plist);

        this.initLuagueText()
        this.init_bg();

        if (!cc.sys.isNative)
        {
            // 非原生 apk 直接进入游戏
            this.initGame();
        } else
        {
            // 客户端配置: trên iOS/Android luôn tiến vào initGame kể cả mạng lỗi
            Game.initConfigData(this.initGame.bind(this), this.initGame.bind(this));
        }
    },

    // Khởi tạo các chuỗi trước khi tải gói ngôn ngữ
    initLuagueText : function()
    {
        LANSTR.Confirm_sure = "Xác nhận";
        LANSTR.Confirm_cancel = "Hủy";
        LANSTR.using3G = "Bạn đang dùng mạng dữ liệu di động";
        LANSTR.continuedownload = "Tiếp tục cập nhật?";
    },

    initConfigDataErr : function()
    {
        cc.log("=======initConfigDataErr======")
        this.initGame();
    },

    init_bg: function() {
        var bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, "#landing_bg.jpg", this);
        var scale = 1;
        if (WINSIZE.height > bg.height)
        {
            scale = WINSIZE.height / bg.height;
            bg.scale = scale;
        }

        if (WINSIZE.width > bg.width)
        {
            scale = WINSIZE.width / bg.width;
            bg.scale *= scale;
        }
    },

    initLuague: function() {
        // 手动设置优先搜索路径到热更新文件路径
        if (cc.sys.isNative)
        {
            var list = (Cache.configData && Cache.configData.language_list) ? Cache.configData.language_list : ["en", "vn"];
            var curLanguage = cc.sys.localStorage.getItem("cur_curLanguage") || "vn";
            // Keep the preference outside SDK/localStorage initialization and hotfix paths.
            var preferencePath = jsb.fileUtils.getWritablePath() + "client-language.txt";
            if (jsb.fileUtils.isFileExist(preferencePath)) {
                var savedLanguage = jsb.fileUtils.getStringFromFile(preferencePath).replace(/^\s+|\s+$/g, "");
                if (savedLanguage === "en" || savedLanguage === "vn") curLanguage = savedLanguage;
            }
            if (curLanguage !== "en" && curLanguage !== "vn") curLanguage = "vn";
            cc.sys.localStorage.setItem("cur_curLanguage", curLanguage);

            if (curLanguage == "")
            {
                curLanguage = SdkManager.instance().getCurLanguage();
                curLanguage = this.isHaveValue(list, curLanguage) ? curLanguage : "vn";
                cc.sys.localStorage.setItem("cur_curLanguage", curLanguage);
            }

            var searchPaths = jsb.fileUtils.getSearchPaths();
            var writable = jsb.fileUtils.getWritablePath();
            // T14 (J49): bản cập nhật nóng nằm trong writable/hf_<lang>/ nên thư mục này phải được tìm
            // TRƯỚC code trong gói. T14 (J52): main.js đã quyết định có nạp writable hay không (gói mới
            // hơn cache / cài dở / safe mode ⇒ chạy code gói) — ở đây phải theo ĐÚNG quyết định đó.
            // J55: KHÔNG dùng writable/res_<lang>/ — JS nhúng trong libcocos2djs.so (Android) xoá res_en/
            // res_vn/ res_common/ mỗi lần mở app. Bộ cập nhật không ghi writable/res_common/ nên bỏ luôn.
            var writableRoot = writable ? (writable.charAt(writable.length - 1) === "/" ? writable : writable + "/") : "";
            var hotfixSkip = !!(typeof window !== "undefined" && window.hotfixBoot && window.hotfixBoot.skipWritable);
            var newPaths = [];
            if (!hotfixSkip) {
                newPaths.push(writableRoot + "hf_" + curLanguage + "/");
            }
            newPaths.push("res_" + curLanguage + "/", "res_common/");
            for (var p = 0; p < searchPaths.length; p++) {
                if (searchPaths[p].indexOf(writable) !== 0 && newPaths.indexOf(searchPaths[p]) < 0) {
                    newPaths.push(searchPaths[p]);
                }
            }
            if (newPaths.indexOf("") < 0) newPaths.push("");
            jsb.fileUtils.setSearchPaths(newPaths);
            jsb.fileUtils.purgeCachedEntries();
            cc.log("====initLuague===当前语言：" + curLanguage + " searchPaths: " + JSON.stringify(newPaths)
                + (hotfixSkip ? " (bỏ writable: " + ((window.hotfixBoot && window.hotfixBoot.reason) || "") + ")" : ""));
            languagePack = curLanguage;
        }
    },

    isHaveValue: function(list, value) {
        var isHave = false
        for (var i = 0; i < list.length; i++)
        {
            if (list[i] == value)
            {
                isHave = true
                break
            }
        }

        return isHave
    },
    /*
     * 初始化游戏
     */
    initGame: function() {
        this.initLuague()
        Game.initPackageName();

        // 游戏后台挂起
        cc.eventManager.addCustomListener(cc.game.EVENT_HIDE, function() {
            Game.cancelResumeProbe();
            if (!cc.sys.isNative) {
                // J367: web — không tạm dừng trận, chạy nhịp nền bằng Worker để AFK/heartbeat không đứng
                Game.bgTickStart();
                return;
            }
            EventDispatcher.shared().dispatchEvent("_game_event_hide_");
        });

        // 游戏继续
        cc.eventManager.addCustomListener(cc.game.EVENT_SHOW, function() {
            if (!cc.sys.isNative) {
                // J367: web — dừng nhịp nền; làm mới mốc heartbeat để heartbeat cũ không cắt socket còn sống
                Game.bgTickStop();
                Game.lastHeartBeat = Cache.getServerTime();
                Game.resumeConnection();
                return;
            }
            EventDispatcher.shared().dispatchEvent("_game_event_show_");
            Game.resumeConnection();
        });

        // J367: web — trang mở sẵn trong tab nền thì bật nhịp nền ngay
        if (!cc.sys.isNative && document.hidden) {
            Game.bgTickStart();
        }

        if (SdkManager.instance().isNeedLogo())
        {
            // 需要 Logo
            var logo = SdkManager.instance().customSdkLogo();
            if (logo)
            {
                this.addChild(logo);
            }

            this.scheduleOnce(function() {
                if (logo)
                {
                    logo.removeFromParent();
                }

                this.enterGame();
            }, 3);
        } else
        {
            this.enterGame();
        }
    },

    // 进入游戏
    enterGame: function() {
        Cache.isUseSdk = false;
        Cache.currentSdkName = null;

        var scene = new AssetsManagerLoaderScene();
        this.addChild(scene);
        this.addVersionInfo();
    },

    /**
     * 添加版本信息
     */
    addVersionInfo: function() {
        if (cc.sys.isNative)
        {
            var appInfo = Game.getPackageVersion();
            NumUnit.initLabel(10, WINSIZE.height - 10, this, Cache.VERSION_FONT_SIZE, appInfo, null, null, 0, 0, 0, 1);
        }
    }
});

var InitScene = cc.Scene.extend({
    layer: null,
    onEnter: function() {
        this._super();
        var layer = new InitLayer();
        this.layer = layer;
        this.addChild(layer);
    },

    onExit: function() {
        cc.loader.release(res.Ui_png);
        cc.loader.release(res.Ui_plist);
        cc.loader.release(res.Landing_png);
        cc.loader.release(res.Landing_plist);
        cc.spriteFrameCache.removeSpriteFramesFromFile(res.Ui_plist);
        cc.spriteFrameCache.removeSpriteFramesFromFile(res.Landing_plist);
        cc.textureCache.removeTextureForKey(res.Ui_png);
        cc.textureCache.removeTextureForKey(res.Landing_png);
        this._super();
    }
});


Cache.sdkInitSuccess = function() {
    "use strict";
    Loading.remove();
    var curScene = cc.director.getRunningScene();
    var scene = new AssetsManagerLoaderScene();
    curScene.layer.addChild(scene);
    curScene.layer.addVersionInfo();
};

