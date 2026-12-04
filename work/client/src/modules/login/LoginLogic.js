/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-15
 * Time: 下午4:17
 */

var isInGuildMode = false;

var LoginLogic = {
    timer: null,
    _reconnecting: false,
    enableSendPackage: false,
    isAutoReconnecting: false,
    _httpRequest: null,

    // 断线重连
    reLogin: function() {
        if (Game._kickedOut || this._reconnecting || this.isAutoReconnecting) return;
        Game.cancelResumeProbe();
        Netty.shared().disconnect();
        cc.log("手动断线重连开始！");
        Loading.add();
        this._reconnecting = true;

        var self = this;
        var attempt = this._manualAttempt = (this._manualAttempt || 0) + 1;
        var onHttpErrCB = function() {
            if (self._reconnecting && self._manualAttempt === attempt) self.timeOutHandler();
        };
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
        EventDispatcher.shared().addListener(SVRCMD.Connected, function() {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
            Netty.shared().sendPackage(SVRCMD.Login, [Cache.accountInfo.userId, Cache.accountInfo.sessionKey, Cache.currentPlayerId]);
        }, this);

        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
        EventDispatcher.shared().addListener(SVRCMD.Login, function(cmd, pkg) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
            var errorcode = pkgReader.getPkgError(pkg);
            if (errorcode)
            {
                onHttpErrCB();
                return;
            }

            //已重新连接完毕,发送缓存包
            //            while(Netty.shared()._cacheData.length>0){
            //                Netty.shared().sendPackage(Netty.shared()._cacheData[0].cmd,Netty.shared()._cacheData[0].params);
            //                Netty.shared()._cacheData.splice(0,1);
            //            }

            this._reconnecting = false;
            cc.director.getScheduler().unscheduleCallbackForTarget(self, self.timeOutHandler);
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
            Game.startHeartBeat();
            if (Game.connectCallBack)
            {
                Game.connectCallBack();
                Game.connectCallBack = null;
            }
            Loading.remove();
            cc.log("手动断线重连成功！");
        }, this);

        if (this._httpRequest)
        {
            this._httpRequest.abort();
            this._httpRequest = null;
        }

        if (Cache.isUseSdk)
        {
            this._httpRequest = SdkManager.instance().reconnectSdk(onHttpErrCB);
        } else
        {
            this._httpRequest = Netty.shared().sendHttpRequest(LoginLogic.SIGNIN, onHttpErrCB, function(result) {
                if (!self._reconnecting || self._manualAttempt !== attempt) return;
                if (!result || result["err_code"])
                {
                    onHttpErrCB();
                    return;
                }
                Cache.accountInfo.userId = result[0];
                Cache.accountInfo.sessionKey = result[1];
                Netty.shared().reconnectToServer();
            }, Cache.accountInfo.account, Cache.accountInfo.password);
        }

        //一定时间没连上再重连
        cc.director.getScheduler().unscheduleCallbackForTarget(self, self.timeOutHandler);
        cc.director.getScheduler().scheduleCallbackForTarget(self, self.timeOutHandler, 0, 0, 5);
    },

    /**
     * 超时重连
     */
    timeOutHandler: function() {
        if (!this._reconnecting) return;
        this._reconnecting = false;
        var request = this._httpRequest;
        this._httpRequest = null;
        if (request) request.abort();
        Netty.shared().disconnect();
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
        cc.director.getScheduler().unscheduleCallbackForTarget(this, this.timeOutHandler);
        Loading.remove();
        Game.onPopReconnectPanel();
    },
    /**
     * 重连取消
     */
    reconnectCancel: function() {
        if (this._httpRequest)
        {
            this._httpRequest.abort();
            this._httpRequest = null;
        }
        this._reconnecting = false;
        this.enableSendPackage = false;
        cc.director.getScheduler().unscheduleCallbackForTarget(this, this.timeOutHandler);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
    },

    // 登录
    getSignin: function() {
        Loading.add();
        Netty.shared().sendHttpRequest(LoginLogic.SIGNIN, null, function(result) {
            Loading.remove();
            if (result["err_code"])
            {
                NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                return;
            }
            Cache.accountInfo.userId = result[0];
            Cache.accountInfo.sessionKey = result[1];
            if (Cache.currentSdkName == "ufo_ios" || Cache.currentSdkName == "ufo")
            {
                cc.sys.localStorage.setItem("loginType", 2);
            }

            var serverListScene = new ServerListScene();
            cc.director.runScene(serverListScene);
        }, Cache.accountInfo.account, Cache.accountInfo.password);
    },

    // 注册
    getSignup: function() {
        Loading.add();
        Netty.shared().sendHttpRequest(LoginLogic.SIGNUP, null, function(result) {
            Loading.remove();
            if (result["err_code"])
            {
                NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                return;
            }

            Cache.accountInfo.userId = result[0];
            Cache.accountInfo.sessionKey = result[1];

            var serverListScene = new ServerListScene();
            cc.director.runScene(serverListScene);
        }, Cache.accountInfo.account, Cache.accountInfo.password, gameFrom);
    },

    // 连接服务器，进入游戏
    getLogin: function(severInfo) {
        Game._kickedOut = false;   // J471: người chơi tự vào server ⇒ cho tự kết nối lại như thường
        Loading.add();
        Netty.shared().connectToServer(severInfo);

        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
        EventDispatcher.shared().addListener(SVRCMD.Connected, function(cmd) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Connected);
            LoginLogic.serverResponse();
        }, this);

        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
        EventDispatcher.shared().addListener(SVRCMD.Login, function(cmd, pkg) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
            //收到的消息是需要创建角色
            var errorcode = pkgReader.getPkgError(pkg);
            if (errorcode)
            {
                Loading.remove();
                Netty.shared().disconnect();
                return;
            }
            //合服后是否有多个角色（弹出角色选择界面）
            if (pkg.data && pkg.data.roles)
            {
                Loading.remove();
                var layer = new ChoosePlayerView();
                layer.setData(pkg.data.roles);
                var scene = cc.director.getRunningScene();
                scene.addChild(layer, 6);
                return;
            }

            gameGuide.getGuideStep(function(step) {
                GameGuideStep = (step !== undefined && step !== null) ? step : 12;
                if (step == 0)
                {
                    Loading.remove();
                    Loading.loadRes(res_newChapter, function() {
                        isInGuildMode = true;
                        cc.director.runScene(new NewChapter());

                        if (Cache.isUseSdk)
                        {
                            SdkManager.instance().sendCreatRole();
                        }
                    }, null, false, 2);
                } else
                {
                    // go MainScene
                    LoginLogic.initPlayerStart();
                }
            });

        }, this);
    },

    // 成功连接服务器后
    serverResponse: function() {
        if (!Netty.shared().isConnected())
        {
            return;
        }
        //如果正在重新连接则不响应
        if (this._reconnecting)
        {
            return;
        }

        Netty.shared().sendPackage(SVRCMD.Login, [Cache.accountInfo.userId, Cache.accountInfo.sessionKey, 0]);
    }
};

// 初始化人物信息 并开始游戏
LoginLogic.initPlayerStart = function() {

    // 地图关卡排序
    var onSortMapChapters = function(arr) {
        arr.sort(function(obj1, obj2) {
            if (obj1.chapter_id < obj2.chapter_id)
                return -1;
            else
                return 1;
        });
    };

    // 玩家信息
    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerInfo);
    EventDispatcher.shared().addListener(SVRCMD.PlayerInfo, function(cmd, data) {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerInfo);
        var errorcode = pkgReader.getPkgError(data);
        if (errorcode)
        {
            Loading.remove();
            return;
        }
        // 初始化角色信息
        gamePlayer.rander(data.data);
        Cache.currentPlayerId = gamePlayer.id;
        Netty.shared().sendPackage(SVRCMD.BagInfo, []);
    }, this);

    // 监听背包信息
    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BagInfo);
    EventDispatcher.shared().addListener(SVRCMD.BagInfo, function(cmd, data) {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BagInfo);
        var errorcode = pkgReader.getPkgError(data);
        if (errorcode)
        {
            Loading.remove();
            return;
        }
        gamePlayer.onReset();

        for (var id in data.data.items)
        {
            gamePlayer.updateItem(data.data.items[id]);
        }

        for (var id in data.data.equip)
        {
            gamePlayer.updateEquip(data.data.equip[id]);
        }

        for (var id in data.data.ninja_tools)
        {
            gamePlayer.updateNinjaTool(data.data.ninja_tools[id]);
        }

        Netty.shared().sendPackage(SVRCMD.GetSecrets, []);
    }, this);

    // 获取秘籍信息
    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetSecrets);
    EventDispatcher.shared().addListener(SVRCMD.GetSecrets, function(cmd, data) {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetSecrets);
        var errorcode = pkgReader.getPkgError(data);
        if (errorcode)
        {
            Loading.remove();
            return;
        }
        gamePlayer.setAllTactics(data.data.secrets);
        Netty.shared().sendPackage(SVRCMD.ChapterInfo, []);
    }, this);

    // 获取地图关卡信息
    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChapterInfo);
    EventDispatcher.shared().addListener(SVRCMD.ChapterInfo, function(cmd, data) {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChapterInfo);
        var errorcode = pkgReader.getPkgError(data);
        if (errorcode)
        {
            Loading.remove();
            return;
        }
        gameMap.onReset();

        if (data.data.chapters.hasOwnProperty("1"))
        {
            if (data.data.chapters["1"][0].chapter_id)
            {
                for (var i in data.data.chapters["1"])
                {
                    if (data.data.chapters["1"][i].chapter_id != 50001)
                        gameMap.mapCommonArr.push(data.data.chapters["1"][i]);
                }
                onSortMapChapters(gameMap.mapCommonArr);
            }
        }
        if (data.data.chapters.hasOwnProperty("2"))
        {
            if (data.data.chapters["2"])
            {
                for (var i in data.data.chapters["2"])
                {
                    gameMap.mapEliteArr.push(data.data.chapters["2"][i]);
                }
                onSortMapChapters(gameMap.mapEliteArr);
            }
        }
        if (data.data.chapters.hasOwnProperty("3"))
        {
            if (data.data.chapters["3"])
            {
                for (var i in data.data.chapters["3"])
                {
                    gameMap.mapHellArr.push(data.data.chapters["3"][i]);
                }
                onSortMapChapters(gameMap.mapHellArr);
            }
        }

        if (data.data.chapters.hasOwnProperty("16"))
        {
            if (data.data.chapters["16"])
            {
                for (var i in data.data.chapters["16"])
                {
                    gameMap.mapFrightArr.push(data.data.chapters["16"][i]);
                }
                onSortMapChapters(gameMap.mapFrightArr);
            }
        }
        if (data.data.chapters.hasOwnProperty("4"))
        {
            if (data.data.chapters["4"])
            {
                for (var i in data.data.chapters["4"])
                {
                    var chapterData = data.data.chapters["4"][i];
                    gameMap.mapSpecial[chapterData.chapter_id] = chapterData;
                }
            }
        }
        if (data.data.chapters.hasOwnProperty("5"))
        {
            if (data.data.chapters["5"])
            {
                for (var i in data.data.chapters["5"])
                {
                    var chapterData = data.data.chapters["5"][i];
                    gameMap.mapSpecial[chapterData.chapter_id] = chapterData;
                }
            }
        }
        if (data.data.chapters.hasOwnProperty("8"))
        {
            if (data.data.chapters["8"])
            {
                for (var i in data.data.chapters["8"])
                {
                    var chapterData = data.data.chapters["8"][i];
                    gameMap.mapSpecial[chapterData.chapter_id] = chapterData;
                }
            }
        }

        gameMap.rander();
        Netty.shared().sendPackage(SVRCMD.GetHeros, []);
    }, this);

    // 监听英雄列表信息（已得、未得）
    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetHeros);
    EventDispatcher.shared().addListener(SVRCMD.GetHeros, function(cmd, data) {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetHeros);
        var errorcode = pkgReader.getPkgError(data);
        if (errorcode)
        {
            Loading.remove();
            return;
        }

        // 已得hero
        // J425: MỘT ninja lỗi (máy thiếu config ninja mới / gói nóng trên máy hỏng) KHÔNG được chặn cả lượt
        // đăng nhập (28/11 apk01test iOS kẹt "Có lỗi khi hiển thị dữ liệu" sau GetHeros, phải gỡ app).
        // Bỏ qua ninja đó, ghi lại để gửi chẩn đoán + kích hoạt tự chữa gói nóng (LoginHeal).
        var badHeros = [], badHerosErr = null;
        for (var id in data.data.heros)
        {
            try {
                if (!Config.hero[id]) { badHeros.push(id + ":nocfg"); continue; }
                var hero = new Hero(Config.hero[id]);
                hero.has_awake = data.data.heros[id].has_awake;
                hero.initUpdate(data.data.heros[id]);
                hero.status = Hero.HERO_HAD;
                hero.idle = data.data.heros[id].status;
                gamePlayer.getHeros.push(hero);
            } catch (eh) {
                if (!badHerosErr) badHerosErr = eh;
                badHeros.push(id + ":" + String((eh && eh.message) || eh).slice(0, 60));
            }
        }
        if (badHeros.length && typeof LoginHeal !== "undefined") LoginHeal.fail("GetHeros-skip " + badHeros.slice(0, 6).join(","), false, badHerosErr);
        // J427: phần còn lại (ninja chưa có + sắp xếp) cũng không được chặn đăng nhập — lỗi thì ghi + vẫn đi tiếp.
        try {
        // 未得hero
        for (var id in Config.hero)
        {
            var isget = false;
            for (var i in gamePlayer.getHeros)
            {
                if (id == gamePlayer.getHeros[i].id)
                {
                    isget = true;
                    break;
                }
            }
            if (isget || Config.hero[id].sum_soul <= 0)
                continue;
            var hero = new Hero(Config.hero[id]);
            gamePlayer.unGetHeros.push(hero);
        }

        // 英雄按先品质、后等级、最后id排列
        gamePlayer.getHeros.sort(function(a, b) {
            if (a.quality.quality < b.quality.quality)
                return 1;
            else if (a.quality.quality > b.quality.quality)
                return -1;
            else
            {
                if (a.level < b.level)
                    return 1;
                else if (a.level > b.level)
                    return -1;
                else
                {
                    if (a.config.id < b.config.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });
        } catch (eu) { if (typeof LoginHeal !== "undefined") LoginHeal.fail("GetHeros-rest " + ((eu && eu.message) || eu), false, eu); }

        try { gamePlayer.updatePlayerHeroTactics(); } catch (et) { if (typeof LoginHeal !== "undefined") LoginHeal.fail("GetHeros-tactics " + ((et && et.message) || et), false, et); } //初始化英雄秘籍技能
        try { gamePlayer.init_bu_getHeros(); } catch (eb) { if (typeof LoginHeal !== "undefined") LoginHeal.fail("GetHeros-bu " + ((eb && eb.message) || eb), false, eb); }

        Netty.shared().sendPackage(SVRCMD.BeastInfo, []);
    }, this);

    // 获取尾兽数据
    EventDispatcher.shared().addListener(SVRCMD.BeastInfo, function(cmd, data) {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BeastInfo);
        Loading.remove();
        var errorcode = pkgReader.getPkgError(data);
        if (errorcode)
        {
            return;
        }

        var beasts = data.data["Beasts"];
        for (var id in beasts)
        {
            for (var hero_id in gamePlayer.getHeros)
            {
                var hero = gamePlayer.getHeros[hero_id];
                if (hero.id == id)
                {
                    hero.beasts = [];
                    for (var i in beasts[id])
                    {
                        hero.beasts[beasts[id][i]["beast_id"]] = new Tails(Config.beast[beasts[id][i]["beast_id"]][beasts[id][i]["lv"]]);
                        hero.beasts[beasts[id][i]["beast_id"]].exp = beasts[id][i]["exp"];
                    }
                    break;
                }
            }
        }

        // 是否第一次引导释放大招
        gameGuide.getGuideResult("releaseSkill", function(value) {
            bGuideReleaseSkill = value;
            Loading.remove();

            // 进入主场景
            Loading.loadRes(res_main, function() {
                cc.director.runScene(new MainScene());

                gameArmy.rander();
                //gameGuide.rander();
            }, null, false, 2);
        });
    }, this);

    //请求角色消息
    Netty.shared().sendPackage(SVRCMD.PlayerInfo, []);
    Netty.shared().sendPackage(SVRCMD.Time, []);
};

LoginLogic.SIGNIN = "signin";   // 登陆
LoginLogic.SIGNUP = "signup";   // 注册
LoginLogic.GET_SERVET_LIST = "get_server_list";     // 服务器列表
LoginLogic.GET_NOTIFICATIONS = "get_notifications"; // 系统公告
LoginLogic.CHANGE_PASSWORD = "change_password";     // 修改密码
LoginLogic.CHANGE_USERNAME = "change_username";     // 修改账号及密码
LoginLogic.CHECKGUESTUSER = "check_guest_user";     // 游客登录
LoginLogic.BIND_TO_FB = "bind_to_fb";     //绑定FB
LoginLogic.GET_CHARGE_URL = "get_charge_url";       // 获取充值 url
