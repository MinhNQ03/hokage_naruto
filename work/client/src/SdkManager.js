/**
 * Created by YanNX on 2014/10/21.
 */

var _sdkInstance = null;

var SdkManager = cc.Class.extend({

    quitWinOpened: false,
    cfmWin: null,
    logoutcall: false,
    userinfoSended: false,
    lastrequest: 0,

    /**
     * 自定义logo
     * @returns {null}
     */
    customSdkLogo: function() {
        return nil;
    },

    destroySdk: function() {
    },

    exitGame: function() {
        cc.director.end();
    },

    //获取 SDK 需要的信息
    getExtraCommonData: function() {
        var info = {
            serverId: Cache.selectedServer.serverId.toString() || "1",
            serverName: Cache.selectedServer.serverName.toString() || "nil",
            roleID: gamePlayer.user_id.toString() || "nil",
            roleName: gamePlayer.team_name.toString() || "Đội vô danh",
            roleLevel: gamePlayer.team_lv.toString() || "9999",
            moneyNum: gamePlayer.stone.toString() || "0",
            roleCreateTime: gamePlayer.create_time.toString(),
            roleLevelUpTime: parseInt(Cache.getServerTime() / 1000).toString(),
            vip: gamePlayer.vip_lv.toString() || "0",
        };

        return info;
    },

    /**
     * 是否需要logo
     * @returns {boolean}
     */
    isNeedLogo: function() {
        return false;
    },

    /**
     * 是否需要切换账号按钮
     * @returns {boolean}
     */
    isNeedLogoutBtn: function() {
        return false;
    },

    /**
     * 初始化sdk
     */
    initSdk: function() {
        cc.log("SdkManager.initSdk skipped (Clean Mode)");
        if (Cache.sdkInitSuccess) Cache.sdkInitSuccess();
    },

    initSdkFailure: function() {
    },

    /**
     * sdk登录接口
     */
    loginSdk: function() {
        cc.log("SdkManager.loginSdk skipped (Clean Mode)");
    },

    /**
     * 登录成功
     */
    loginSdkSuccess: function() {
        Loading.add();
        if (!Cache.currentSdkName)
        {
            cc.log("未标识渠道名！");
            return;
        }

        Cache.sdk_userId = arguments[1];
        Cache.sdk_sessionId = arguments[2];
        Netty.shared().sendHttpRequest(SVRCMD.Check_user, null, function(result) {
            Loading.remove();
            if (!result)
            {
                return;
            }

            if (result["err_code"])
            {
                NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                return;
            }

            Cache.accountInfo.userId = result[0];
            Cache.accountInfo.sessionKey = result[1];

            var serverList = new ServerListScene();
            cc.director.runScene(serverList);
        }, Cache.currentSdkName, Cache.sdk_userId, Cache.sdk_sessionId);
    },

    /**
     * 登录失败
     */
    loginSdkFailure: function() {
        NumUnit.prompts("Đăng nhập thất bại.")
    },

    paySuccess: function() {
    },
    payFailure: function() {
    },
    pay_cancel: function() {
    },

    /**
     * sdk支付接口
     * @param orderId
     * @param goodsInfo
     */
    startPay: function(orderId, goodsInfo) {
        var extraData = this.getExtraCommonData();
        extraData.productId = orderId.toString();
        extraData.goodId = "com.ninja.rebirth." + goodsInfo.id.toString()
        extraData.productName = goodsInfo.name;
        extraData.productDesc = goodsInfo.name;
        extraData.price = goodsInfo.price / 100;
        extraData.buyNum = 1;
        extraData.coinNum = gamePlayer.stone;
        extraData.extension = orderId.toString();

        var str = JSON.stringify(extraData);
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "startPay", "(Ljava/lang/String;)V", str);
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            // ios 调用 h5 支付方式
            Loading.add();
            Netty.shared().sendHttpRequest(LoginLogic.GET_CHARGE_URL, null, function(result) {
                Loading.remove();
                if (result.status)
                {
                    Netty.shared().openWebView("http://" + result.data.payUrl, orderId.toString());
                    cc.log("payUrl:" + result.data.payUrl)
                } else
                {
                    NumUnit.prompts(LANSTR.Netty_fail);
                }
            }, extraData.productId, extraData.extension, extraData.goodId, extraData.productName,
                extraData.productName, extraData.roleLevel, extraData.roleName, extraData.serverName,
                Cache.sdk_userId)
        }
    },

    /**
     * 通过新手关
     */
    newChapterSuccess: function() {
    },

    logout: function() {
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "SDKlogout", "()V");
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            jsb.reflection.callStaticMethod("SDKTool", "SDKlogout");
        }
    },

    logoutSuccess: function() {
        this.logoutcall = true;
        Loading.remove();
        gamePlayer.onReset();
        gameMap.onReset();
        LoginLogic.reconnectCancel();
        Game.stopHeartBeat();
        Netty.shared().disconnect();

        ActivityDataManager.instance().onReset();
        cc.director.runScene(new LogoScene());
    },

    /**
     * 断线重连
     */
    reconnectSdk: function(errorCallBack) {
        var httpRequest = null;
        httpRequest = Netty.shared().sendHttpRequest(SVRCMD.Check_user, errorCallBack, function(result) {
            Loading.remove();
            if (!result)
            {
                errorCallBack();
                return;
            }
            if (result["err_code"])
            {
                NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                errorCallBack();
                return;
            }
            //重连socket
            Netty.shared().reconnectToServer();
            Cache.accountInfo.userId = result[0];
            Cache.accountInfo.sessionKey = result[1];
        }, Cache.currentSdkName, Cache.sdk_userId, Cache.sdk_sessionId);

        return httpRequest;
    },

    /**
     * 创建角色接口 当创建新角色时调用 在进入游戏接口之后调用
     */
    sendCreatRole: function() {
        var roleInfo = this.getExtraCommonData();
        var roleInfoStr = JSON.stringify(roleInfo);
        cc.log("sendCreatRole===>>", roleInfoStr);
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "createRole", "(Ljava/lang/String;)V", roleInfoStr);
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            jsb.reflection.callStaticMethod("SDKTool", "createRole:", roleInfoStr);
        }
    },

    /**
     * 发送升级信息
     */
    sendLevelUpInfo: function() {
        var roleInfo = this.getExtraCommonData();
        var roleInfoStr = JSON.stringify(roleInfo);
        cc.log("sendLevelUpInfo===>>", roleInfoStr);
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "sendLevelUpInfo", "(Ljava/lang/String;)V", roleInfoStr);
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            jsb.reflection.callStaticMethod("SDKTool", "sendLevelUpInfo:", roleInfoStr);
        }
    },

    /**
     * 修改名字
     */
    sendNameModefied: function() {
    },

    showFloatBox: function() {
    },

    /**
     * 显示sdk退出游戏
     */
    showSdkExit: function() {
        if (Game.isExitPanelExisted) return false;

        NumUnit.confirm(LANSTR.exitgame, function() {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "SdkExit", "()V");
        }, true, function() {
            Game.isExitPanelExisted = false;
        });

        Game.isExitPanelExisted = true;
        return true;
    },

    /**
     * 切换账号
     */
    switchAccount: function() {
        this.logoutSuccess();
        tshi.loginSdkSuccess(arguments[1], arguments[2]);
    },

    //进入游戏的时候
    sendGameRole: function() {
        if (this.userinfoSended) return;
        var roleInfo = this.getExtraCommonData();
        var roleInfoStr = JSON.stringify(roleInfo);
        cc.log("sendGameRole===>>", roleInfoStr);
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "sendGameRole", "(Ljava/lang/String;)V", roleInfoStr);
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            jsb.reflection.callStaticMethod("SDKTool", "sendGameRole:", roleInfoStr);
        }
        this.userinfoSended = true;
    },

    // 切换用户中心
    enterSDKPlatfrom: function() {
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "callUserCenter", "()V");
        } else
        {
            jsb.reflection.callStaticMethod("SDKTool", "callUserCenter");
        }
    },

    // 获取当前语言
    getCurLanguage: function() {
        var code = "en"
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            code = jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "getCurLanguageCode", "()Ljava/lang/String;");

            if (code == "zh" && this.getCountry() == "TW")
            {
                code = "tw"
            }
            else if (code == "vi")
            {
                code = "vn"
            }
        } else
        {
            code = jsb.reflection.callStaticMethod("RootViewController", "getCurLanguageCode");
            if (code.indexOf("zh-Hans") != -1)
            {
                // 简体
                code = "zh"
            } else if (code.indexOf("zh-Hant") != -1)
            {
                // 繁体
                code = "tw"
            } else if (code.indexOf("vi") != -1)
            {
                // 越南
                code = "vn"
            } else if (code.indexOf("th") != -1)
            {
                // 泰国
                code = "th"
            }
        }

        return code
    },

    // 获取当前国家
    getCountry: function() {
        var country = "en"
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            country = jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "getCountry", "()Ljava/lang/String;");
        } else
        {
            country = jsb.reflection.callStaticMethod("RootViewController", "getCountry");
        }

        return country
    },

    addListeners: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().addListener("init_sdk_failure", this.initSdkFailure, this);

        EventDispatcher.shared().addListener("login_success", this.loginSdkSuccess, this);
        EventDispatcher.shared().addListener("login_failure", this.loginSdkFailure, this);

        EventDispatcher.shared().addListener("pay_success", this.paySuccess, this);
        EventDispatcher.shared().addListener("pay_failure", this.payFailure, this);
        EventDispatcher.shared().addListener("pay_cancel", this.pay_cancel, this)

        EventDispatcher.shared().addListener("logout_success", this.logoutSuccess, this);
        EventDispatcher.shared().addListener("switch_account", this.switchAccount, this);

        EventDispatcher.shared().addListener("exit_game", this.exitGame, this);
        EventDispatcher.shared().addListener("memory_warning", this.memoryWarning, this);
    },

    removeUnusedListers: function() {
        EventDispatcher.shared().removeListenerByDelgate(this, "init_sdk_success");
        EventDispatcher.shared().removeListenerByDelgate(this, "init_sdk_failure");
    },

    memoryWarning: function() {
        cc.log("接收到内存警告！");
    },

    purgeMemory: function() {
    },
});

SdkManager.instance = function() {
    if (!_sdkInstance)
    {
        _sdkInstance = new SdkManager();
    }
    return _sdkInstance;
};
