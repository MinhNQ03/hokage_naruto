/**
 * Created with JetBrains WebStorm.
 * User: A2xm
 * Date: 14-5-13
 * Time: 下午1:48
 */

var Game = Game || {};

Game.isReady = false;
Game.lastHeartBeat = 0;
Game.connectCallBack = null;    // 断线前要发给服务器的消息

Game.start = function() {
    var startGame = function() {
        Game.name = LANSTR.qcqlr;
        cc.log("============== [" + Game.name + "] Game is starting... ============");

        //初始化缓存
        Cache.init();
        Game.initLanguageGlobel()

        WINSIZE = cc.director.getWinSize();
        BATTLE_POSITION = cc.p(-(REC_BATTLE_VIEW.width - WINSIZE.width) / 2, 250);

        Game.isReady = true;

        if (!Cache.configData && cc.sys.isNative)
        {
            if (cc.sys.isNative) {
                Cache.defaultHotfix = "http://127.0.0.1:8899/";
                Cache.configUrl = Cache.defaultHotfix + "static/clientConfigData.json";
                gateip = "127.0.0.1:8899";
            }

            Game.initConfigData(function() {
                if (!Game.initPackageName())
                {
                    NumUnit.prompts(LANSTR.Netty_fail + "(error_code:10000)");
                    return
                }

                Game.gameStart();
            });
        } else
        {
            Game.gameStart();
        }

        cc.log("============== Game is started in [" + Cache.getServerTime() + "] ============");
    }

    var curLanguage = languagePack || "en"
    var languagePath = "res/language/" + curLanguage + ".json";
    cc.log("languagePath: " + languagePath)
    // J393c: gói ngôn ngữ vn gọi password là "mật mã" (9 chuỗi Sửa/nhập mật khẩu) ⇒ đổi thành "mật khẩu".
    // Gói ngôn ngữ mã hoá không đi qua cập nhật nóng được nên vá lúc nạp.
    var fixLan = function(t) {
        for (var k in t) if (typeof t[k] === "string" && t[k].indexOf("ật mã") >= 0)
            t[k] = t[k].replace(/mật mã/g, "mật khẩu").replace(/Mật mã/g, "Mật khẩu");
        // J429b (28/11): vn.json có 6 chuỗi RỖNG (en/zh có) ⇒ nút "Xem" ở Tiệm Boruto/Tiệm Đá hiện trống. Gói ngôn
        // ngữ không đi qua cập nhật nóng ⇒ điền ở đây (chỉ khi rỗng/thiếu, không đè bản dịch có sẵn).
        var VN_FILL = { ShopStone_look: "Xem", ShopStone_lvspecial: "Đặc quyền VIP", ShopStone_all: "Toàn bộ đặc quyền ",
            MapMainLayer_ji: "Lv.", SignInReward_reward: "Phần thưởng: ", PromptPopup_sunday: "Ngày" };
        if (t && (t.language === undefined || /vn|vi/i.test(String(t.language)) || t.ShopNinja_update24 === "Cập nhật hàng ngày lúc 24:00"))
            for (var fk in VN_FILL) if (!t[fk]) t[fk] = VN_FILL[fk];
        return t;
    };
    cc.loader.loadJson(languagePath, function(err, txt) {
        if (err == null && txt)
        {
            LANSTR = fixLan(txt);
            if (typeof RuleText !== "undefined") RuleText.install(); // T181: chữ luật tự khớp server
            startGame()
            cc.log("语言包已加载完毕：" + LANSTR.language);
        } else {
            cc.log("Failed loading language " + languagePath + ", falling back to en.json");
            cc.loader.loadJson("res/language/en.json", function(fbErr, fbTxt) {
                if (fbErr == null && fbTxt) {
                    LANSTR = fixLan(fbTxt);
                    if (typeof RuleText !== "undefined") RuleText.install();
                }
                startGame();
            });
        }
    })
};

// 初值语言的全局变量
Game.initLanguageGlobel = function() {
    Tails.TAILS_NUM = ["", LANSTR.num_01, LANSTR.num_02, LANSTR.num_03, LANSTR.num_04, LANSTR.num_05, LANSTR.num_06, LANSTR.num_07, LANSTR.num_08, LANSTR.num_09];
}

/**
 * 获取包名版本信息
 * @returns {string}
 */
Game.getPackageVersion = function() {
    var bVersion = "";
    if (cc.sys.os == cc.sys.OS_ANDROID)
    {
        bVersion = jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "getAppVersion", "()Ljava/lang/String;");
    } else if (cc.sys.os == cc.sys.OS_IOS)
    {
        bVersion = jsb.reflection.callStaticMethod("RootViewController", "bundleVersion");
    }

    if (!bVersion)
    {
        bVersion = "version error";
    }

    var manifest = jsb.fileUtils.getStringFromFile(languageWritablePath + "project.manifest");
    var jsVersion = null
    try
    {
        jsVersion = JSON.parse(manifest);
    } catch (e)
    {
        // 默认为当前版本号
        jsVersion = {
            version: bVersion + ".e"
        }
    }

    return LANSTR.version + ":" + bVersion + "-" + jsVersion.version + "(" + Cache.packageName + ")";
};

// 获取原始包版本号
Game.getOrgVersion = function() {
    var bVersion = null
    if (cc.sys.os == cc.sys.OS_ANDROID)
    {
        bVersion = jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "getAppVersion", "()Ljava/lang/String;");
    }

    return bVersion || "1.0.0.0"
}

/**
 * 初始化包名信息
 */
Game.initPackageName = function() {
    if (cc.sys.isNative)
    {
        //获取包名信息
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            Cache.packageName = jsb.reflection.callStaticMethod("org/cocos2dx/lib/Cocos2dxHelper", "getCocos2dxPackageName", "()Ljava/lang/String;");
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            Cache.packageName = jsb.reflection.callStaticMethod("RootViewController", "bundleName");
            cc.log("bundleName = " + jsb.reflection.callStaticMethod("RootViewController", "bundleName"))
            cc.log("bundleVersion = " + jsb.reflection.callStaticMethod("RootViewController", "bundleVersion"))
            cc.log("getCurLanguageCode = " + jsb.reflection.callStaticMethod("RootViewController", "getCurLanguageCode"))
            cc.log("getCountry = " + jsb.reflection.callStaticMethod("RootViewController", "getCountry"))
        }

        cc.log("1. -------------------------")

        if (!Cache.packageName)
        {
            Cache.packageName = "packageName error";
        }

        cc.log("Cache.packageName = " + Cache.packageName)
        cc.log("2. -------------------------")
        if (Cache.configData && Cache.configData.package_sdk) {
            Cache.packageNameMap = Cache.configData.package_sdk;
        }
        if (!Cache.packageNameMap) {
            Cache.packageNameMap = { "default": "ufo" };
        }
        Cache.currentSdkName = Cache.packageNameMap[Cache.packageName] || Cache.packageNameMap["default"] || "ufo";
        return true;
    }

    return true;
};

/**
 * 初始化远程配置表
 */
Game.initConfigData = function(onComplete, onErrCallBack) {
    var fallbackConfig = {
        "language_list": ["en", "vn"],
        "package_sdk": {
            "Hokage Naruto": "ufo",
            "Shinobi Saga": "ufo",
            "ShinobiSaga": "ufo",
            "com.shinobisaga.game": "ufo",
            "nr.ios.en.ninja": "ufo",
            "Ninja Rebirth: Monster Reborn": "ufo",
            "com.fpx.ninja.gp": "ufo",
            "com.fpx.ninja.pv": "ufo",
            "com.fpx.ninja.en": "ufo",
            "com.fpx.ninja.vn": "ufo",
            "com.funpax.ninjarebirth": "ufo",
            "com.funpax.ninja.id": "ufo",
            "cn.changit.qcqlr.funfun2": "ufo",
            "com.manliu.ninjarebirth": "ufo",
            "com.ninja.rebirth": "ufo",
            "packageName error": "ufo",
            "default": "ufo"
        },
        "show_all_server": {},
        "version": "1.0.0.11"
    };
    if (!Cache.configData) {
        Cache.configData = fallbackConfig;
    }
    var hasHandled = false;
    var finish = function(success) {
        if (hasHandled) return;
        hasHandled = true;
        Loading.remove();
        if (onComplete != null) {
            onComplete();
        }
    };

    var timer = setTimeout(function() {
        cc.log("Game.initConfigData timed out after 3s, proceeding with fallback config");
        finish(false);
    }, 3000);

    try {
        var xhr = cc.loader.getXMLHttpRequest();
        var url = Cache.configUrl;
        cc.log("start request " + url + " cache.configData.");

        xhr.open("GET", url);
        xhr.onreadystatechange = function() {
            if (xhr.readyState == 4) {
                clearTimeout(timer);
                if (xhr.status == 200) {
                    try {
                        var parsed = JSON.parse(xhr.responseText);
                        if (parsed && typeof parsed === "object") {
                            Cache.configData = parsed;
                        }
                    } catch (e) {
                        cc.log("Failed to parse configData JSON: " + e);
                    }
                }
                finish(true);
            }
        };

        xhr.onerror = function(err) {
            cc.log("initConfigData onerror====");
            clearTimeout(timer);
            finish(false);
        };

        xhr.ontimeout = function() {
            cc.log("initConfigData ontimeout====");
            clearTimeout(timer);
            finish(false);
        };

        xhr.timeout = 3000;
        xhr.send();
    } catch (e) {
        cc.log("Game.initConfigData error sending request: " + e);
        clearTimeout(timer);
        finish(false);
    }
};

Game.isExitPanelExisted = false;
/**
 * 增加回退键退出游戏面板
 */
Game.addAndroidExitPanel = function(node) {
    if (cc.sys.isNative && cc.sys.os == cc.sys.OS_ANDROID)
    {
        var listener = cc.EventListener.create({
            event: cc.EventListener.KEYBOARD,
            onKeyPressed: function(keycode, event) {
            },//无效 jsb未实现
            onKeyReleased: function(keycode, event) {
                cc.log("released" + keycode + ";key code:" + keycode.toString());
                if (keycode == cc.KEY.escape)
                {//back button 8
                    if (!SdkManager.instance().showSdkExit())
                    {
                        if (Game.isExitPanelExisted) return;
                        NumUnit.confirm(LANSTR.exitgame, function() {
                            cc.director.end();
                        }, true, function() {
                            Game.isExitPanelExisted = false;
                        });
                        Game.isExitPanelExisted = true;
                    }
                }
            }
        });
        cc.eventManager.addListener(listener, node);
    }
};

Game.gameStart = function() {
    cc.log("正在推送场景");
    //游戏入口
    Loading.loadRes(res_logo, function() {
        //读取基础配置表
        Config.onLoadConfigCallBack = function() {
            cc.director.runScene(new LogoScene());
        };
        cc.director.getRunningScene().scheduleOnce(function() {
            Config.init();
        }, .1);
    }, 0, true, 1);
};

// J367: [WEB] Nhịp nền — tab trình duyệt bị ẩn thì requestAnimationFrame dừng hẳn (trận AFK đứng, heartbeat chết).
// Dùng Web Worker (Blob) làm đồng hồ: timer trong Worker không bị trình duyệt bóp như timer luồng chính.
// Mỗi nhịp, nếu tab đang ẩn thì tự chạy cc.director.mainLoop(); tab hiện thì không làm gì (chỉ rAF của engine chạy).
Game._bgWorker = null;
Game._bgTimer = 0;
Game._bgActive = false;
Game._bgErrLogged = false;
// J456: [WEB] canh rAF — Linux (Wayland/X) thu nhỏ cửa sổ, đổi workspace, cửa sổ bị che: rAF ngừng mà
// document.hidden vẫn false ⇒ không có sự kiện hide ⇒ trước đây trận/heartbeat đứng, WebMem báo "stall" rồi TẢI LẠI
// (30/11 pid 157/195 Linux chrome bị văng ra màn đăng nhập). Nay Worker canh luôn: tab hiện mà quá 400 ms không có
// khung mới ⇒ tự chạy mainLoop như tab ẩn; rAF chạy lại (số khung tăng ngoài nhịp của mình) ⇒ trả lại cho engine.
Game._bgWatch = false;
Game._bgFr = -1;
Game._bgFrAt = 0;
Game._bgStalled = false;
Game._bgTick = function() {
    if (!document.hidden) {
        if (!Game._bgWatch) return; // J367: tab hiện ⇒ rAF của engine lo, tránh chạy đôi vòng lặp
        var fr = cc.director.getTotalFrames(), now = Date.now();
        if (fr !== Game._bgFr || !Game._bgFrAt) { Game._bgFr = fr; Game._bgFrAt = now; Game._bgStalled = false; return; }
        if (now - Game._bgFrAt < 400) return;
        if (!Game._bgStalled) {
            Game._bgStalled = true;
            try { cc.director.setNextDeltaTimeZero(true); } catch (e0) {}
            try {
                if (!Game._rafStopAt || now - Game._rafStopAt > 600000) {
                    Game._rafStopAt = now;
                    if (typeof Netty !== "undefined" && Netty.shared().isConnected())
                        Netty.shared().sendPackage("ClientDiag", {k: "rafstop", ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType)});
                }
            } catch (e1) {}
        }
    } else if (!Game._bgActive) return;
    try {
        cc.director.mainLoop();
        if (cc.game) cc.game._loopErrStreak = 0;
        Game._bgFr = cc.director.getTotalFrames(); // J456: khung do mình chạy không tính là rAF sống lại
    } catch (e) {
        // J403: cùng đường phục hồi + báo lỗi với vòng rAF của engine
        if (cc.game && cc.game._recoverLoop) cc.game._recoverLoop(e);
        else if (!Game._bgErrLogged) {
            Game._bgErrLogged = true;
            cc.log("J367 bgTick lỗi: " + (e && e.stack || e));
        }
    }
};

// J403: [WEB] Lỗi JS trong vòng khung (update/vẽ) — engine đã bắt + hẹn khung sau (CCBoot.js _recoverLoop).
// Ở đây: gửi stack lên server (ClientDiag k:"ferr", 1 lần/30 s/lỗi) để đọc trên VPS; lỗi kéo dài liên tục
// (màn kẹt hỏng) thì tự tải lại trang như người chơi bấm F5 — chỉ 1 lần/2 phút để không lặp vô tận.
Game.LOOP_RELOAD_STREAK = 180;     // ~3 s ở 60 fps
Game._ferrAt = {};
Game.onLoopError = function(e, streak) {
    var st = String((e && (e.stack || e.message)) || e).split("\n");
    if (streak === 1) cc.log("[J403] lỗi vòng khung: " + st.slice(0, 4).join(" | "));
    try {
        var key = st[0].slice(0, 80), now = Date.now();
        if (now - (Game._ferrAt[key] || 0) > 30000 && typeof Netty !== "undefined" && Netty && Netty.shared) {
            Game._ferrAt[key] = now;
            var scene = cc.director.getRunningScene();
            Netty.shared().sendPackage("ClientDiag", {k: "ferr", errs: st.slice(0, 3), streak: streak,
                scene: (scene && scene.__className) || "", ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType)});
        }
    } catch (e1) {}
    if (streak !== Game.LOOP_RELOAD_STREAK) return;
    try {
        var ss = window.sessionStorage, last = +(ss && ss.getItem("j403_reload") || 0);
        if (Date.now() - last < 120000) return;  // vừa tự tải lại mà vẫn hỏng ⇒ thôi, tránh vòng lặp
        if (ss) ss.setItem("j403_reload", String(Date.now()));
        if (ss) ss.setItem("j456_resume", String(Date.now()));   // J456: tải lại xong tự đăng nhập + vào lại server cũ
    } catch (e2) {}
    try { NumUnit.prompts("Có lỗi hiển thị, đang tải lại trò chơi..."); } catch (e3) {}
    setTimeout(function() { window.location.reload(); }, 1500);   // chờ ClientDiag kịp gửi
};
if (!cc.sys.isNative && cc.game) cc.game.onLoopError = Game.onLoopError;

// J424b: [NATIVE+WEB] HỘP ĐEN HIỆU NĂNG — người chơi báo "lag/giật/đơ" ở nhiều chỗ (đổi hero, cướp cứ điểm,
// ghép) mà không có số liệu máy thật. Đo khoảng cách khung bằng Date.now() (không cần performance, chạy cả JSB).
// Khi có chuỗi khung giật, gửi ClientDiag {k:"slow", scene, cmd (thao tác gần nhất), n, worst, ms, native, ver}
// — server [diag] ghi log, đọc trên VPS. Cực nhẹ (1 Date.now + vài so sánh/khung), tiết lưu 1 lần/30 s, không
// bao giờ ném lỗi ⇒ không ảnh hưởng game. Đọc log: grep '"k":"slow"'.
Game.perf = {
    last: 0, winStart: 0, sentAt: 0, slowN: 0, slowMs: 0, worst: 0,
    lastCmd: "", lastCmdAt: 0, wrapped: 0,
    SLOW: 80,        // ms — khung > 80 ms coi là giật (bình thường ~16 ms @60fps)
    REPORT_N: 3,     // >= 3 khung giật trong cửa sổ WIN ⇒ đáng báo
    WIN: 2000,       // ms cửa sổ gộp
    PAUSE: 1500,     // J451: khung > 1,5 s = app nền/khoá máy ⇒ không tính vào giật/FPS (đếm riêng "st")
    FPS_EVERY: 180000,   // J451: 3 phút gửi 1 bản FPS theo màn (server giới hạn 20/giờ/loại)
    winF: 0, winMs: 0, winSlow: 0, acc: {}, accN: 0, fpsAt: 0, stalls: 0, _where: "",
    _protos: null,
    // J451: JSB không có __className (mọi màn đều "Scene") ⇒ dựng 1 lần bảng prototype → tên biến toàn cục
    // của mọi lớp con cc.Node (MainScene, FightScene, BagView...), tra ngược theo chuỗi prototype.
    _scan: function() {
        var P = Game.perf, out = [];
        P._protos = out;
        try {
            var G = (typeof window !== "undefined" && window) || (function() { return this; })();
            var keys = Object.getOwnPropertyNames(G), NP = cc.Node.prototype;
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (!/^[A-Z]\w{2,}$/.test(k)) continue;
                try {
                    var v = G[k];
                    if (typeof v === "function" && v.prototype && v.prototype !== NP && v.prototype instanceof cc.Node) out.push([v.prototype, k]);
                } catch (e) {}
            }
        } catch (e) {}
    },
    nameOf: function(node) {
        try {
            if (node.__pn !== undefined) return node.__pn;
            var P = Game.perf, L = P._protos || (P._scan(), P._protos), NP = cc.Node.prototype, nm = "";
            for (var p = Object.getPrototypeOf(node), d = 0; p && p !== NP && d < 8 && !nm; p = Object.getPrototypeOf(p), d++)
                for (var i = 0; i < L.length; i++) if (L[i][0] === p) { nm = L[i][1]; break; }
            try { node.__pn = nm; } catch (e) {}
            return nm;
        } catch (e) { return ""; }
    },
    // Tên màn = Scene + tối đa 3 lớp có tên đang hiện (con/cháu của scene, z cao trước) — popup trên cùng hiện ra ở đây.
    where: function() {
        try {
            var P = Game.perf, sc = cc.director.getRunningScene();
            if (!sc) return "";
            var found = [], lv1 = sc.getChildren() || [];
            for (var i = 0; i < lv1.length; i++) {
                var c = lv1[i];
                if (!c || !c.isVisible()) continue;
                var z = c.getLocalZOrder(), nm = P.nameOf(c);
                if (nm) found.push([z * 10000, nm]);
                var lv2 = c.getChildren() || [];
                for (var j = 0; j < lv2.length; j++) {
                    var g = lv2[j];
                    if (!g || !g.isVisible()) continue;
                    var n2 = P.nameOf(g);
                    if (n2) found.push([z * 10000 + g.getLocalZOrder(), n2]);
                }
            }
            found.sort(function(a, b) { return b[0] - a[0]; });
            var parts = [], seen = {};
            for (var k = 0; k < found.length && parts.length < 3; k++) if (!seen[found[k][1]]) { seen[found[k][1]] = 1; parts.push(found[k][1]); }
            return ((P.nameOf(sc) || "Scene") + (parts.length ? ">" + parts.join(",") : "")).slice(0, 100);
        } catch (e) { return ""; }
    },
    _wrap: function() {
        var P = Game.perf;
        try {
            var n = (typeof Netty !== "undefined" && Netty && Netty.shared) ? Netty.shared() : null;
            if (!n || !n.sendPackage) return;            // Netty chưa sẵn ⇒ thử lại khung sau
            P.wrapped = 1;
            var raw = n.sendPackage;
            n.sendPackage = function(name) {
                try { if (name && name !== "ClientDiag") { P.lastCmd = String(name).slice(0, 32); P.lastCmdAt = Date.now(); } } catch (e) {}
                return raw.apply(this, arguments);
            };
        } catch (e) { P.wrapped = 1; }                   // lỗi ⇒ thôi, không thử lại vô tận
    },
    tick: function() {
        var P = Game.perf, now = Date.now();
        if (!P.wrapped) P._wrap();
        if (!P.last) { P.last = now; P.winStart = now; P.fpsAt = now; return; }
        var d = now - P.last; P.last = now;
        if (d > P.PAUSE) {                               // nền/khoá máy: bỏ cả cửa sổ đang dở
            P.stalls++; P.slowN = 0; P.slowMs = 0; P.worst = 0; P.winF = 0; P.winMs = 0; P.winSlow = 0; P.winStart = now;
            return;
        }
        P.winF++; P.winMs += d;
        if (d > P.SLOW) { P.slowN++; P.slowMs += d; P.winSlow++; if (d > P.worst) P.worst = d; }
        if (now - P.winStart >= P.WIN) {
            var w = P._where = P.where();
            var a = P.acc[w];
            if (!a) { if (P.accN >= 40) w = "other"; a = P.acc[w] || (P.acc[w] = { f: 0, ms: 0, sl: 0 }); P.accN++; }
            a.f += P.winF; a.ms += P.winMs; a.sl += P.winSlow;
            if (P.slowN >= P.REPORT_N && now - P.sentAt > 30000) { P.sentAt = now; P._send(); }
            P.slowN = 0; P.slowMs = 0; P.worst = 0; P.winF = 0; P.winMs = 0; P.winSlow = 0; P.winStart = now;
            if (now - P.fpsAt >= P.FPS_EVERY) { P.fpsAt = now; P._sendFps(); }
        }
    },
    _ver: function() {
        var v = (cc.sys && cc.sys.os) + " " + ((cc.game && cc.game.config && cc.game.config.version) || (cc.sys && cc.sys.browserType));
        try { var hf = EventDispatcher.hfVersion && EventDispatcher.hfVersion(); if (hf) v += " hf" + hf; } catch (e) {}
        return v;
    },
    _send: function() {
        try {
            if (typeof Netty === "undefined" || !Netty || !Netty.shared) return;
            var P = Game.perf;
            Netty.shared().sendPackage("ClientDiag", {
                k: "slow",
                scene: P._where || P.where(),
                cmd: P.lastCmd, cmdAgo: Date.now() - (P.lastCmdAt || Date.now()),
                n: P.slowN, worst: P.worst | 0, ms: P.slowMs | 0,
                native: cc.sys.isNative ? 1 : 0,
                ver: P._ver()
            });
        } catch (e) {}
    },
    // J451: FPS trung bình theo màn trong 3 phút qua — 6 màn tốn thời gian nhất. fps<40 kéo dài = chậm đều
    // (đầu đo "slow" không bắt được vì không có khung nào > 80 ms).
    _sendFps: function() {
        try {
            var P = Game.perf, rows = [], tot = 0;
            for (var k in P.acc) { var a = P.acc[k]; tot += a.ms; rows.push({ w: k, fps: Math.round(a.f * 10000 / Math.max(1, a.ms)) / 10, s: Math.round(a.ms / 1000), sl: a.sl }); }
            P.acc = {}; P.accN = 0;
            var st = P.stalls; P.stalls = 0;
            if (tot < 20000 || typeof Netty === "undefined" || !Netty || !Netty.shared) return;
            rows.sort(function(x, y) { return y.s - x.s; });
            var pk = { k: "fps", rows: rows.slice(0, 6), st: st, native: cc.sys.isNative ? 1 : 0, ver: P._ver() };
            try { var L = DragonBonesNode._lowMem; if (L && L.n) pk.lm = { n: L.n, one: L.one | 0, ms: L.ms | 0, max: L.max | 0 }; } catch (e) {}   // J424 tổng chi phí 4444
            Netty.shared().sendPackage("ClientDiag", pk);
        } catch (e) {}
    },
    start: function() {
        try {
            if (Game.perf._on) return; Game.perf._on = 1;
            cc.director.getScheduler().schedule(Game.perf.tick, Game.perf, 0, cc.REPEAT_FOREVER, 0, false);
        } catch (e) { try { cc.log("J424b perf start lỗi: " + e); } catch (e1) {} }
    }
};
try { Game.perf.start(); } catch (e) {}

Game.bgTickStart = function() {
    if (cc.sys.isNative) return; // J367: chỉ web
    if (Game._bgActive) return;
    Game._bgActive = true;
    try { cc.director.setNextDeltaTimeZero(true); } catch (e0) {} // J367: nhịp nền đầu tiên không nhảy dt
    Game._bgEnsure();
};
// J456: bật canh rAF (gọi khi vào game, web) — Worker dùng chung với nhịp nền J367.
Game.bgWatchStart = function() {
    if (cc.sys.isNative || Game._bgWatch) return;
    Game._bgWatch = true;
    Game._bgEnsure();
};
Game._bgEnsure = function() {
    if (!Game._bgWorker && !Game._bgTimer) {
        try {
            var blob = new Blob(["var t=setInterval(function(){postMessage(0)},50);onmessage=function(e){if(e.data==='stop'){clearInterval(t);}};"], {type: "application/javascript"});
            var url = (window.URL || window.webkitURL).createObjectURL(blob);
            Game._bgWorker = new Worker(url);
            Game._bgWorker.onmessage = Game._bgTick;
            Game._bgWorker.onerror = function() {
                // J367: Worker lỗi (CSP...) ⇒ lùi về setInterval luồng chính
                try { Game._bgWorker.terminate(); } catch (e1) {}
                Game._bgWorker = null;
                if ((Game._bgActive || Game._bgWatch) && !Game._bgTimer) Game._bgTimer = window.setInterval(Game._bgTick, 50);
            };
        } catch (e2) {
            Game._bgWorker = null;
            Game._bgTimer = window.setInterval(Game._bgTick, 50);
        }
    }
};
Game.bgTickStop = function() {
    if (cc.sys.isNative) return;
    Game._bgActive = false; // J367: callback tự no-op; worker giữ lại để dùng lại lần sau
};

Game.heartbeat = function() {
    if (Cache.getServerTime() - Game.lastHeartBeat > 10000 && Netty.shared().isConnected())
    {
        Netty.shared().sendPackage(SVRCMD.Time, []);
    }

    // J456: [WEB] client tự đứng (rAF ngừng / máy ngủ) ⇒ không có nhịp nào gửi Time ⇒ mốc cũ ⇒ trước đây tự cắt
    // socket còn sống. Lần gọi trước cách >20 s (bình thường 3 s) ⇒ do mình đứng, không phải mạng: làm mới mốc, hỏi lại.
    var hbNow = Date.now(), hbGap = hbNow - (Game._hbCallAt || hbNow);
    Game._hbCallAt = hbNow;
    if (!cc.sys.isNative && hbGap > 20000 && Netty.shared().isConnected())
    {
        Game.lastHeartBeat = Cache.getServerTime();
        Netty.shared().sendPackage(SVRCMD.Time, []);
        return;
    }
    if (Cache.getServerTime() - Game.lastHeartBeat > 120000 && Netty.shared().isConnected())
    {
        Netty.shared().disconnect();
        Game.stopHeartBeat();
        if (Loading.bg)
        { //todo
            Game.onPopReconnectPanel();
        }
    }
};

/**
 * 单次自动重连
 * @param connectSucceedCallBack
 */
Game.autoReconnect = function(connectSucceedCallBack) {
    // J471: đã bị đá vì đăng nhập máy khác ⇒ KHÔNG tự vào lại (heartbeat/OnlineTick/resume từng tự signin+Login
    // ngầm ở màn đăng nhập ⇒ đá ngược máy kia). Chỉ người chơi bấm vào server (LoginLogic.getLogin) mới gỡ cờ.
    if (Game._kickedOut) return;
    if (LoginLogic.isAutoReconnecting || LoginLogic._reconnecting) return;
    Game.cancelResumeProbe();
    Game.stopHeartBeat();
    LoginLogic.isAutoReconnecting = true;
    var attempt = Game._reconnectAttempt = (Game._reconnectAttempt || 0) + 1;
    Game.connectCallBack = connectSucceedCallBack;
    Netty.shared().disconnect();
    var active = function() { return LoginLogic.isAutoReconnecting && Game._reconnectAttempt === attempt; };
    var fail = function() { if (active()) Game.autoReconnectTimeOut(); };
    EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Connected);
    EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Login);
    EventDispatcher.shared().addListener(SVRCMD.Connected, function() {
        if (!active()) return;
        EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Connected);
        Netty.shared().sendPackage(SVRCMD.Login, [Cache.accountInfo.userId, Cache.accountInfo.sessionKey, Cache.currentPlayerId]);
    }, Game);
    EventDispatcher.shared().addListener(SVRCMD.Login, function(cmd, pkg) {
        if (!active()) return;
        if (pkgReader.getPkgError(pkg)) { fail(); return; }
        EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Login);
        EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Connected);
        cc.director.getScheduler().unscheduleCallbackForTarget(Game, Game.autoReconnectTimeOut);
        LoginLogic.isAutoReconnecting = false;
        Game.autoHttpRequest = null;
        var callback = Game.connectCallBack;
        Game.connectCallBack = null;
        Game.startHeartBeat();
        Loading.remove();
        if (typeof callback === "function") callback();
    }, Game);
    cc.director.getScheduler().unscheduleCallbackForTarget(Game, Game.autoReconnectTimeOut);
    cc.director.getScheduler().scheduleCallbackForTarget(Game, Game.autoReconnectTimeOut, 0, 0, 8);
    if (Game.autoHttpRequest) { Game.autoHttpRequest.abort(); Game.autoHttpRequest = null; }
    if (Cache.isUseSdk) {
        Game.autoHttpRequest = SdkManager.instance().reconnectSdk(fail);
    } else {
        Game.autoHttpRequest = Netty.shared().sendHttpRequest(LoginLogic.SIGNIN, fail, function(result) {
            if (!active()) return;
            if (!result || result.err_code || !result[0] || !result[1]) { fail(); return; }
            Cache.accountInfo.userId = result[0];
            Cache.accountInfo.sessionKey = result[1];
            Netty.shared().reconnectToServer();
        }, Cache.accountInfo.account, Cache.accountInfo.password);
    }
};
//自动重连使用的http
Game.autoHttpRequest = null;
/**
 * 单次自动重连超时
 */
Game.autoReconnectTimeOut = function() {
    if (!LoginLogic.isAutoReconnecting) return;
    LoginLogic.isAutoReconnecting = false;
    Game._reconnectAttempt = (Game._reconnectAttempt || 0) + 1;
    var request = Game.autoHttpRequest;
    Game.autoHttpRequest = null;
    if (request) request.abort();
    Netty.shared().disconnect();
    EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Login);
    EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Connected);
    cc.director.getScheduler().unscheduleCallbackForTarget(Game, Game.autoReconnectTimeOut);
    Game.connectCallBack = null;
    Loading.remove();
    Game.onPopReconnectPanel();
};
Game.kickOut = function() {
    EventDispatcher.shared().addListener("Kickout", function(cmd, result) {
        var errorcode = pkgReader.getPkgError(result);
        if (errorcode)
        {
            return;
        }
        Game._kickedOut = true;
        Game.stopHeartBeat();
        Game.cancelResumeProbe();
        Netty.shared().disconnect();
        LoginLogic.reconnectCancel();
        NumUnit.confirm(LANSTR.errordoublelogin, function() {
            Loading.remove();
            gamePlayer.onReset();
            gameMap.onReset();
            Game.stopHeartBeat();
            Cache.needSDKLogin = true;
            Loading.loadRes(res_logo, function() {
                cc.director.runScene(new LogoScene());
            });
        }, false);
    }, gamePlayer);
};


Game.disconnectAlert = function() {
    NumUnit.confirm(LANSTR.erroroutline, function() {
        Loading.remove();
        gamePlayer.onReset();
        gameMap.onReset();
        LoginLogic.reconnectCancel();
        Game.stopHeartBeat();
        Loading.loadRes(res_landing, function() {
            cc.director.runScene(new ServerListScene());
        });
    }, false);
};

Game.startHeartBeat = function() {
    cc.log("正在启动游戏心跳");
    Netty.shared().sendPackage(SVRCMD.Time, []);
    Game.lastHeartBeat = Cache.getServerTime();
    Game._hbCallAt = 0;
    cc.director.getScheduler().scheduleCallbackForTarget(Game, Game.heartbeat, 3);
    try { Game.bgWatchStart(); } catch (e) {} // J456: web — canh rAF đứng khi tab vẫn hiện
};

Game.stopHeartBeat = function() {
    cc.log("正在停止游戏心跳");
    cc.director.getScheduler().unscheduleCallbackForTarget(Game, Game.heartbeat);
};

Game.netError = function() {
    if (cc.director.getRunningScene()._layer && cc.director.getRunningScene()._layer._nameTxt)
    {
        cc.director.getRunningScene()._layer._nameTxt.setVisible(false);
    }
    if (cc.director.getRunningScene()._layer && cc.director.getRunningScene()._layer._numberTxt)
    {
        cc.director.getRunningScene()._layer._numberTxt.setVisible(false);
    }

    Netty.shared().disconnect();
    LoginLogic.reconnectCancel();
    NumUnit.confirm(LANSTR.errorinternet, function() {
        Loading.remove();
        gamePlayer.onReset();
        gameMap.onReset();
        Game.stopHeartBeat();
        Cache.needSDKLogin = true;
        Loading.loadRes(res_logo, function() {
            cc.director.runScene(new LogoScene());
        });
    }, false);
};

Game.reconnectPanel = null;

Game.onPopReconnectPanel = function() {
    Loading.remove();
    if (Game.reconnectPanel)
    {
        Game.reconnectPanel.removeFromParent();
    }
    Game.reconnectPanel = null;
    Game.reconnectPanel = NumUnit.confirm(LANSTR.errorinternetandline, function() {
        LoginLogic.reLogin();
        Game.reconnectPanel = null;
    }, false, null, { normal: UiRes.button_middle_up, selected: UiRes.button_middle_down, label: LANSTR.btnretry });
};

Game.logined = false;

// 重启APP
Game.restartApplication = function() {
    cc.log("restartApplication.")
    if (cc.sys.isNative)
    {
        if (cc.sys.os == cc.sys.OS_ANDROID)
        {
            jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "restartApplication", "()V");
        } else if (cc.sys.os == cc.sys.OS_IOS)
        {
            // 提示重启，按确认后关闭应用
            SdkManager.instance().logout()
            cc.game.restart()
        }
    }
};

// A socket may remain OPEN after the OS suspends the app: verify it with a reply.
Game.cancelResumeProbe = function() {
    EventDispatcher.shared().removeListenerByDelgate(Game, SVRCMD.Time);
    cc.director.getScheduler().unscheduleCallbackForTarget(Game, Game.resumeProbeTimeout);
};
Game.resumeProbeTimeout = function() {
    Game.cancelResumeProbe();
    if (LoginLogic._reconnecting || LoginLogic.isAutoReconnecting) return;
    Game.autoReconnect(function() { Loading.remove(); });
};
Game.resumeConnection = function() {
    if (!Cache.currentPlayerId || !Cache.accountInfo || !Netty.shared()._svr) return;
    if (LoginLogic._reconnecting || LoginLogic.isAutoReconnecting) return;
    Game.cancelResumeProbe();
    if (!Netty.shared().isConnected() || !LoginLogic.enableSendPackage) {
        Game.autoReconnect(function() { Loading.remove(); });
        return;
    }
    EventDispatcher.shared().addListener(SVRCMD.Time, function() {
        Game.cancelResumeProbe();
        Game.lastHeartBeat = Cache.getServerTime();
        Loading.remove();
    }, Game);
    cc.director.getScheduler().scheduleCallbackForTarget(Game, Game.resumeProbeTimeout, 0, 0, 5);
    Netty.shared().sendPackage(SVRCMD.Time, []);
};