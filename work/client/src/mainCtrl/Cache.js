/**
 * Created with JetBrains WebStorm.
 * User: A2xm
 * Date: 14-5-13
 * Time: 下午1:48
 */

Cache.isInited = false;
var _svrtimedelayToLocal = 0;

Cache.NATIVA_CLALL_CLASS = "org/cocos2dx/javascript/AppActivity"

/**
 * 服务器时区差值
 */
Cache.timezoneOffset = null;

Cache.authServerPort = "";

//竞技场背景
Cache.pkBg = "res/background/bg_1001.jpg";
//矿场背景
Cache.mineBg = "res/background/bg_1001.jpg";
//公会战背景
Cache.unionWarBg = "res/background/bg_1001.jpg";
//新手关背景
Cache.guideChapterBg = "res/background/bg_1002.jpg";
//跨服boss背景
Cache.crossBossBg = "res/background/bg_1032.jpg";

//跨服工会背景
Cache.crossWarBg = "res/background/bg_1033.jpg";

//sdk渠道号
Cache.channel_id = null;

/**
 * 账号信息
 * @type {{}}
 */
Cache.accountInfo = {
    account: "",
    password: "",
    userId: 0,
    sessionKey: ""
};

/**
 * 远程配置表数据
 * @type {null}
 */
Cache.configData = {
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

/**
 * 当前角色playerId
 * @type {null}
 */
Cache.currentPlayerId = 0;

/**
 * 包名与sdk标识名对应表
 */
Cache.packageNameMap = Cache.configData.package_sdk;

// 默认热更地址
Cache.defaultHotfix = "http://127.0.0.1:8899/";

//配置数据访问url
Cache.configUrl = Cache.defaultHotfix +"static/clientConfigData.json";

/**
 * 是否使用第三方sdk
 * @type {boolean}
 */
Cache.isUseSdk = false;

/**
 * 当前渠道名
 * @type {null}
 */
Cache.currentSdkName = null;

/**
 * app包名
 * @type {null}
 */
Cache.packageName = null;

/**
 * sdk二次验证所需要信息
 * @type {null}
 */
Cache.sdkInfo = null;

/**
 * anysdk验证信息
 * @type {null}
 */
Cache.sdk_userId = null;
Cache.sdk_channelId = null;

/**
 * 玩家信息
 * @type {null}
 */
Cache.player = null;



/**
 * 服务器列表
 * @type {Array}
 */
Cache.servers = [];


/**
 * 默认服务器
 * @type {null}
 */
Cache.selectedServer = null;


/**
 * 设置Sessionkey
 * @param key
 */
Cache.setSessionKey = function(key) {
    Cache.accountInfo.sessionKey = key;
};


/**
 * 获取SessionKey
 * @returns {string}
 */
Cache.getSessionKey = function() {
    return Cache.accountInfo.sessionKey;
};



/**
 * 初始化缓存
 */
Cache.init = function() {
    //初始化缓存
    if (Cache.isInited) return;

    cc.log("正在初始化缓存");

    Cache.initLanguageTweak();
    //初始化服务器时间（先设置为本地时间）
    var localTime = new Date().getTime();
    Cache.setServerTime({ time: localTime / 1000 });

    // TODO 初始化缓存内容
    Cache.player = gamePlayer;

    Cache.isInited = true;
};

Cache.fontSizeRatio = 1; //字体大小缩放比例
Cache.maxUnionNameLength = 8; //最大公会命名长度
Cache.maxPlayerNameLength = 6; //最大玩家命名长度
Cache.languageConfig = null;

/**
 * 初始化多语言配置
 */
Cache.initLanguageTweak = function() {
    switch (LANSTR.language)
    {
        case "zh":
            font.font_name = "res/font/CustomFont.ttf";
            Cache.languageConfig = zh_config;
            Cache.fontSizeRatio = 1;
            Cache.maxUnionNameLength = 8;
            Cache.maxPlayerNameLength = 6;
            break;
        case "tw":
            font.font_name = "res/font/CustomFont.ttf";
            Cache.languageConfig = tw_config;
            Cache.fontSizeRatio = 1;
            Cache.maxUnionNameLength = 8;
            Cache.maxPlayerNameLength = 6;
            break;
        case "vn":
            font.font_name = "Arial";
            Cache.languageConfig = vn_config;
            Cache.fontSizeRatio = 0.75;
            Cache.maxUnionNameLength = 15;
            Cache.maxPlayerNameLength = 15;
            break;
        case "th":
            font.font_name = "Arial";
            Cache.languageConfig = th_config;
            Cache.fontSizeRatio = 0.75;
            Cache.maxUnionNameLength = 15;
            Cache.maxPlayerNameLength = 15;
            break;
        case "en":
        case "in":
            font.font_name = "Arial";
            Cache.languageConfig = en_config;
            Cache.fontSizeRatio = 0.75;
            Cache.maxUnionNameLength = 15;
            Cache.maxPlayerNameLength = 15;
            break;
        default:
            font.font_name = "res/font/CustomFont.ttf";
            Cache.languageConfig = zh_config;
            Cache.fontSizeRatio = 1;
            Cache.maxUnionNameLength = 8;
            Cache.maxPlayerNameLength = 6;
    }
};

/**
 * 根据时区获取服务器时间
 */
Cache.getServerTimeByZone = function() {
    return Cache.getServerTime() + Cache.timezoneOffset * 1000 + new Date().getTimezoneOffset() * 60000;
}

/**
 * 获取服务器时间
 */
Cache.getServerTime = function() {
    var localtime = new Date().getTime();
    return localtime + _svrtimedelayToLocal;
};

/**
 * 同步服务器时间
 * @param svrnow 服务器当前时间（毫秒）
 */
Cache.setServerTime = function(data) {
    var serverTime = data.time * 1000;
    //如果没有下发默区认时区差为东8区时差(28800)
    Cache.timezoneOffset = data.offset ? data.offset : 28800;
    //如果战斗正在进行，则暂不同步时间（同步会导致毫秒级差距打乱战斗心跳）
    if (Cache.battlemng && Cache.battlemng.isBattleInRunning)
    {
        return;
    }
    var localtime = new Date().getTime();
    _svrtimedelayToLocal = serverTime - localtime;
};


Cache.clear = function() {
    //清除缓存
    cc.log("缓存已经清除");
};


/**
 * 战斗系统
 * @type {null}
 */
Cache.battlemng = null;



/**
 * 战斗结果
 */
Cache.FAIl = 0;
Cache.WIN_STAR = 1;
Cache.WIN_WORD = 2;

// 版本的字体大小
Cache.VERSION_FONT_SIZE = 15

