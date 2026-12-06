/**
 * Created by Administrator on 2014/5/14.
 */

var tagMain = {
    PLAYER_ICON: 8,
    LANTERN_FLOOR: 9,
    NINJA_MAIN_LAYER: 10,
    BAG_MAIN_LAYER: 11,
    PET_MAIN_LAYER: 12,
    HONOR_MAIN_LAYER: 13,
    MISSION_MAIN_LAYER: 13,
    MAP_MAIN_LAYER: 14,
    DROP_MENU: 15,
    ABOARD_LAYER: 20
};

// Huy hiệu khoá "LV<n>" của một toà nhà trong làng: mép phải huy hiệu chạm mép trái khung tên, để tên
// toà nhà dài (tiếng Việt) không bị huy hiệu đè lên mà huy hiệu vẫn dính với biển (T3q9 #13/#20/#50).
function initNameLock(nameFloor, yy) {
    var lock = NumUnit.initImage(0, yy, resPlist.lock, nameFloor);
    lock.x = -lock.width / 2;
    return lock;
}

// Cấu hình cấp đội hiện tại. `gamePlayer.team_lv` có thể chưa có (gói PlayerAttr tới trước khi có
// team_lv) nên phải có giá trị dự phòng: trước đây `Config.level[undefined].init_sp` ném lỗi, làm cả
// listener PlayerAttr bị bỏ -> HUD (thể lực/cấp) đứng im + toast "Có lỗi khi hiển thị dữ liệu".
function teamLevelCfg() {
    return gamePlayer.levelCfg();
}

var MAINSCENE = {
    currentViewStatus: null,   // 当前打开的界面

    FIGHT_AREA_VIEW: 0,        // 战斗 pve
    TRAIN_VIEW: 1,             // 狩猎森林
    TRIALS_VIEW: 2,            // 忍者试炼
    WORLD_VIEW: 3,             // 忍者争霸
    ARENA_LIMITED_VIEW: 23,    // independent return route after Limited replay
    RANKED_VIEW: 24,           // J462: về làng sau trận Đấu Hạng ⇒ mở lại màn Đấu Hạng
    PK_VIEW: 4,                // 竞技场 pk
    NINJA_VIEW: 5,             // 伙伴界面
    TAILS_VIEW: 6,             // 尾兽
    FRIEND_VIEW: 7,            // 友情
    MINERAL_VIEW: 8,           // 忍者据点
    WAR_VIEW: 9,               // 公会战界面
    TREASURE_VIEW: 10,           // 秘宝商店
    GODSHOP_VIEW: 11,            // 六道商人
    UINION_VIEW: 12,             // 公会界面
    MISSION_VIEW: 13,            // 忍者任务
    BEAST_VIEW: 14,              // 尾兽讨伐
    SHADOW_VIEW: 15,             // 影之竞技场
    SCHOOL_VIEW: 16,             // 忍者学院
    LOSTTOWER_VIEW: 17,          // 失落之塔
    BOREN_VIEW: 18,               // 博人商店
    CROSS_SHADOW: 19,            // 跨服影子竞技场
    NOENDTOWER_VIEW: 20,         // 无尽之塔
    NOENDTOWER_EX: 21,         // 无尽之塔扩展
    CROSS_WAR_VIEW: 22         // 跨服工会
};

var MainSceneLayer = cc.Layer.extend({

    drop_menu: null,
    _scene_sky: null,    // 天空图

    mark_sign_in: null,  // 签到红点标记
    mark_box: null,      // 宝箱红点标记
    mark_mail: null,     // 邮箱红点标记
    mark_chat: null,     // 聊天红点标记
    mark_active: null,   // 活动红点标记

    txt_lv: null,        // 玩家等级
    txt_vip: null,       // 玩家vip等级
    txt_vip_floor: null, // 玩家vip等级底
    txt_name: null,      // 玩家昵称
    txt_gold: null,      // 金币数
    txt_sp: null,        // 体力数
    txt_stone: null,     // 钻石数
    txt_sp_time: null,   // 体力回复时间
    txt_time_all: null,  // 体力回复全部时间
    txt_time_now: null,  // 当前时间
    txt_sp_buy_times: null,// 购买体力次数文本
    txt_sp_max: null,    // 体力已满
    txt_sp_gap: null,    // 恢复时间间隔
    spBg: null,          // sp恢复背景
    spBgNode: null,      // sp隐身背景
    _sp_floor: null,     // 上排sp背景
    _sp_waiting: null,   // sp等待更新中
    _sp_buy_times: 0,    // 购买体力次数

    main_area: null,     // 主线任务
    forest_area: null,   // 狩猎森林
    tower_area: null,    // 忍者试炼
    war_area: null,      // 忍界争霸
    mail_area: null,     // 信箱
    shop_area: null,     // 忍者商店
    pk_area: null,       // 竞技场 PK
    shadow_pk_area: null,  // 影之竞技场
    box_area: null,      // 秘宝
    shop_liudao: null, // 六道
    mineral: null,     // 忍者据点
    losttower: null,   // 失落之塔
    monster_area: null,  // 尾兽
    union_area: null,    // 公会
    school_area: null,   // 忍者学院
    shop_bo: null,       // 博人商店

    bo_name: null,
    mail_name: null,
    main_name: null,
    box_name: null,
    shop_name: null,
    pk_name: null,
    shadow_pk_name: null,
    trials_name: null,
    forest_name: null,
    beast_name: null,
    war_name: null,
    monster_name: null,
    myster_name: null,
    liudao_name: null,
    union_name: null,
    mineral_name: null,
    losttower_name: null,
    mission_name: null,
    school_name: null,

    // 锁 图片
    forest_lock: null,
    beast_lock: null,
    trials_lock: null,
    mineral_lock: null,
    war_lock: null,
    pk_lock: null,
    shadow_lock: null,
    union_lock: null,
    liudao_lock: null,
    myster_lock: null,
    monster_lock: null,
    mission_lock: null,
    school_lock: null,
    losttower_lock: null,
    bo_lock: null,

    TYPE_NONE: 0,
    TYPE_NINJA: 1,
    TYPE_BAG: 2,
    TYPE_PET: 3,
    TYPE_HONOR: 4,
    TYPE_MISSION: 5,

    popupTag: 250,       // 主弹窗 tag
    tag_select: 0,
    spTime: 0,         // rpc上一次sp时间

    _lantern_mask: null, // 跑马灯的遮罩
    _lantern_floor: null,// 跑马灯的底
    _lanterns: null,     // 所有跑马灯内容
    _lanternSys: null,   // 系统跑马灯内容
    _isLanterning: false,// 跑马灯正在播放

    speed_village: 1.0,  // 背景移动速度
    speed_mountain: 0.5,
    //speed_hill:0.3,
    speed_sea: 0.3,
    speed_sky: 0.1,
    speed_top: 1.0,

    chatView: null,
    btn_chat: null,
    menu_chat: null,
    isOpenChat: false,
    _old_gold: 0,            // 上次金币数
    _old_stone: 0,           // 上次钻石数

    scrollView: null,
    posNow: null,          // 当前点击坐标
    isMoving: false,       // scrollview 在移动
    onArea: 0,             // 当前选中的建筑
    _player_icon: 0,       // 当前人物头像id
    _effect_recharge: null,  // 充值特效
    _effect_activity: null,  // 充值特效
    btn_gift: null,          // 首充礼包
    btn_lvup: null,          // 升级礼包
    _lvReward: null,        // 升级礼包 当前数据
    _canGet: false,         // 升级礼包 可领取
    _gots: null,
    menu_main: null,
    isOpenQuit: false,   //是否打开回退界面
    layer_top: null,

    scene_land_1: null,
    scene_land_2: null,

    ctor: function() {
        this._super();
        Loading.addPlist(res_main);
        ActivityDataManager.instance().getActiveData()
    },

    onEnter: function() {
        this._super();
        this.initBg();
        this.initPlayer();
        this.initMenu();
        this.initView();
        this.initSp();
        this.initLantern();
        this.schedule(this.update);

        Game.startHeartBeat();
        Game.kickOut();

        var _this = this;

        // 告知服务器 退出战斗
        gameGuide.setGuideResult("enterFight", 0);

        // 监听队伍升级
        this.teamLevelUpdateFrame();
        EventDispatcher.shared().addListener(EventConst.updateTeamLevel, this.teamLevelUpdateFrame, this);

        // Lên cấp trong trận: popup bị hoãn tới khi về làng (FightScene.onExit purge() juggler — #108).
        gamePlayer.showPendingLevelUp();

        // 监听跳过新手引导（跳过后scrollView状态）
        EventDispatcher.shared().addListener(EventConst.skipGuide, function() {
            if (GameGuideStep == 1 || GameGuideStep == 2 || GameGuideStep == 4 || GameGuideStep == 5)
                _this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            else
                _this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        }, this);


        // 新手引导
        if (GameGuideStep == 1 || GameGuideStep == 2 || GameGuideStep == 4 || GameGuideStep == 5)
        {
            if (GameGuideStep == 1)
            {
                gameGuide.onGuide(GameGuideStep, this.box_area);
            } else if (GameGuideStep == 2)
            {
                gameGuide.onGuide(GameGuideStep, this.box_area);
            } else if (GameGuideStep == 4)
            {
                gameGuide.onGuide(GameGuideStep, this.main_area);
            } else if (GameGuideStep == 5)
            {
                gameGuide.onGuide(GameGuideStep, this.main_area);
            }
            this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        }
        else if (GameGuideStep == 6)
        {// && (Cache.currentSdkName == "yijie" || Cache.currentSdkName == "biantai" || Cache.currentSdkName == "luandou" || Cache.currentSdkName == "luandou02" || Cache.currentSdkName == "luandouios" || Cache.currentSdkName == "luandouiosn")) {
            gameGuide.onGuide(GameGuideStep, null);
            this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        }
        else if (GameGuideStep == 7 || GameGuideStep == 9 || GameGuideStep == 11)
        {
            gameGuide.onGuide(GameGuideStep, this.menu_main);
            this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        }
        else
        {
            this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        }


        EventDispatcher.shared().addListener(EventConst.guide, function(cmd, data) {
            gameGuide.onGuideCallHero(0, _this.menu_main);
        }, Delgate.delgate_MainScene);

        EventDispatcher.shared().addListener(EventConst.biantaiGuide, function(cmd, data) {
            GameGuideStep = 7;
            gameGuide.onGuide(GameGuideStep, _this.menu_main);
            _this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        }, Delgate.delgate_MainScene);

        //充值成功返回
        EventDispatcher.shared().addListener(SVRCMD.RechargeSuccess, function(cmd, result) {
            var errorcode = pkgReader.getPkgError(result);
            if (errorcode)
            {
                return;
            }
            NumUnit.prompts(LANSTR.rechargesucc);
            EventDispatcher.shared().dispatchEvent(EventConst.rechargeSuccessUpdate);
        }, this);

        Game.addAndroidExitPanel(this); //增加回退键监听

        //五星奖励监听
        if (gamePlayer.fiveStartCacheData != null)
        {
            var errorcode = pkgReader.getPkgError(gamePlayer.fiveStartCacheData);
            if (errorcode)
            {
                return;
            }

            var layer = new ExchangeRewardView(gamePlayer.fiveStartCacheData.data.items, LANSTR.MainScene_fivestar);
            this.addChild(layer, tagMain.ABOARD_LAYER);

            gamePlayer.fiveStartCacheData = null;
        } else
        {
            // 五星奖励监听
            EventDispatcher.shared().addListener(SVRCMD.FiveStar, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.FiveStar);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                var layer = new ExchangeRewardView(data.data.items, LANSTR.MainScene_fivestar);
                this.addChild(layer, tagMain.ABOARD_LAYER);
            }, this);
        }


        //显示悬浮窗口
        if (cc.sys.isNative && Cache.isUseSdk)
        {
            SdkManager.instance().showFloatBox();
            SdkManager.instance().sendGameRole();
        }

        this.scene_land_1.texture.setAliasTexParameters();
        this.scene_land_2.texture.setAliasTexParameters();
    },

    teamLevelUpdateFrame: function() {
        // 更新主场景图标名颜色和图标
        if (gamePlayer.team_lv >= ConfigGlobalVar.ARENA_OPEN_LV && this.pk_name)
        {
            this.pk_name.setColor(cc.color.YELLOW);
            if (this.pk_lock)
                this.pk_lock.setVisible(false);
        }

        // if(gamePlayer.team_lv >= ConfigGlobalVar.SCHOOL_OPEN_LV && this.school_name) {
        //    this.school_name.setColor(cc.color.YELLOW);
        //    if(this.school_lock)
        //        this.school_lock.setVisible(false);
        // }

        // if(gamePlayer.team_lv >= ConfigGlobalVar.DARK_ARENA_OPEN_LV && this.shadow_pk_name) {
        //    this.shadow_pk_name.setColor(cc.color.YELLOW);
        //    if(this.shadow_lock)
        //        this.shadow_lock.setVisible(false);
        // }

        if (gamePlayer.team_lv >= ConfigGlobalVar.SHOULIE_OPEN_LV && this.forest_name)
        {
            this.forest_name.setColor(cc.color.YELLOW);
            if (this.forest_lock)
                this.forest_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.BEAST_FIGHT_OPEN_LV && this.beast_name)
        {
            this.beast_name.setColor(cc.color.YELLOW);
            if (this.beast_lock)
                this.beast_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.BEAST_OPEN_LV && this.monster_name)
        {
            this.monster_name.setColor(cc.color.YELLOW);
            if (this.monster_lock)
                this.monster_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV && this.trials_name)
        {
            this.trials_name.setColor(cc.color.YELLOW);
            if (this.trials_lock)
                this.trials_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.NINJA_FIGHT_OPEN_LV && this.war_name)
        {
            this.war_name.setColor(cc.color.YELLOW);
            if (this.war_lock)
                this.war_lock.setVisible(false);
        }

        // if(gamePlayer.team_lv >= ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV && this.myster_name) {
        //    this.myster_name.setColor(cc.color.YELLOW);
        //    if(this.myster_lock)
        //        this.myster_lock.setVisible(false);
        // }

        if (gamePlayer.team_lv >= ConfigGlobalVar.TASK_OPEN_LV && this.mission_name)
        {
            this.mission_name.setColor(cc.color.YELLOW);
            if (this.mission_lock)
                this.mission_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV && this.liudao_name)
        {
            this.liudao_name.setColor(cc.color.YELLOW);
            if (this.liudao_lock)
                this.liudao_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.GROUP_OPEN_LV && this.union_name)
        {
            this.union_name.setColor(cc.color.YELLOW);
            if (this.union_lock)
                this.union_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.TREASURE_OPEN_LV && this.mineral_name)
        {
            this.mineral_name.setColor(cc.color.YELLOW);
            if (this.mineral_lock)
                this.mineral_lock.setVisible(false);
        }

        if (gamePlayer.team_lv >= ConfigGlobalVar.TOWER_OPEN_LV && this.losttower_name)
        {
            this.losttower_name.setColor(cc.color.YELLOW);
            if (this.losttower_lock)
                this.losttower_lock.setVisible(false);
        }

        // if(gamePlayer.team_lv >= 60 && this.bo_name) {
        //    this.bo_name.setColor(cc.color.YELLOW);
        //    if(this.bo_lock)
        //        this.bo_lock.setVisible(false);
        // }
    },

    update: function(dt) {
        juggler.update(dt);
        departJuggler.update(dt);
        this.updateZhuanPanPos()
    },

    // 四层移动背景
    initBg: function() {

        var layer_sky = cc.Layer.create();
        this.addChild(layer_sky, 0);

        //        var layer_hill = cc.Layer.create();
        //        this.addChild(layer_hill, 1);

        var layer_sea = cc.Layer.create();
        this.addChild(layer_sea, 1);

        var layer_top = this.layer_top = cc.Layer.create();
        this.addChild(layer_top, 4);

        var scene_land = cc.Node.create();
        // var aa = cc.textureCache.getTextureForKey("mainbg_land_1.png");
        this.scene_land_1 = NumUnit.initImage(0, 0, resPlist.mainbg_land_1, scene_land, 0, 0, 0);
        this.scene_land_2 = NumUnit.initImage(this.scene_land_1.width - 2, 0, resPlist.mainbg_land_2, scene_land, 0, 0, 0);
        var villageOffX = (WINSIZE.width - this.scene_land_1.width - this.scene_land_2.width + 2) / 2;


        var scene_sky = this._scene_sky = NumUnit.initImage(WINSIZE.width / 2 - villageOffX * this.speed_sky, WINSIZE.height, resPlist.scene_sky, layer_sky, 0, 0.5, 1);
        //var scene_hill = NumUnit.initImage(WINSIZE.width / 2 - villageOffX * this.speed_hill, 450, resPlist.scene_hill, layer_hill, 0, 0.5, 0);
        var scene_sea = this._scene_sea = NumUnit.initImage(WINSIZE.width / 2 - villageOffX * this.speed_sea, 120, resPlist.scene_mountain, layer_sea, 0, 0.5, 0);

        //        this.addCloud(layer_sea, 100, 1);
        //        this.addCloud(layer_sea, 1000, 2);

        //        var grass_up1 = NumUnit.initImage(0 - villageOffX * this.speed_top, 0, resPlist.mainbg_grass_1, layer_top, 0, 0.5, 0);
        //        var grass_up2 = NumUnit.initImage(1500- villageOffX * this.speed_top, 0, resPlist.mainbg_grass_2, layer_top, 0, 0.5, 0);

        //        var cloud_up = NumUnit.initImage(900 - villageOffX * this.speed_top, WINSIZE.height, resPlist.cloud_up, layer_top, 0, 0.5, 1);
        //        var cloud_up1 = NumUnit.initImage(-600- villageOffX * this.speed_top, WINSIZE.height, resPlist.cloud_up, layer_top, 0, 0.5, 1);
        //        var cloud_up2 = NumUnit.initImage(100- villageOffX * this.speed_top, WINSIZE.height, resPlist.cloud_up, layer_top, 0, 0.5, 1);
        //        var cloud_up3 = NumUnit.initImage(1800 - villageOffX * this.speed_top, WINSIZE.height, resPlist.cloud_up, layer_top, 0, 0.5, 1);
        //        var cloud_down = NumUnit.initImage(900 - villageOffX * this.speed_top, 0, resPlist.cloud_down, layer_top, 0, 0.5, 0);
        //        var cloud_down1 = NumUnit.initImage(-600 - villageOffX * this.speed_top, 0, resPlist.cloud_down, layer_top, 0, 0.5, 0);
        //        var cloud_down2 = NumUnit.initImage(100- villageOffX * this.speed_top, 0, resPlist.cloud_down, layer_top, 0, 0.5, 0);
        //        var cloud_down3 = NumUnit.initImage(1800 - villageOffX * this.speed_top, 0, resPlist.cloud_down, layer_top, 0, 0.5, 0);

        // 坐标调整
        layer_sky.x = villageOffX * this.speed_sky;
        //layer_hill.x = villageOffX * this.speed_hill;
        layer_sea.x = villageOffX * this.speed_sea;
        layer_top.x = villageOffX * this.speed_top;

        var _this = this;

        this.scrollView = ccui.ScrollView.create();
        this.scrollView.addNode(scene_land, 3);

        this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(WINSIZE.width, WINSIZE.height));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scene_land_1.width + this.scene_land_2.width - 2, WINSIZE.height));
        // 设置惯性运动
        //        this.scrollView.setInertiaScrollEnabled(true);
        // 设置回弹效果
        //        this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 3);

        this.scrollView.getInnerContainer().setPosition(villageOffX, 0);

        this.scrollView.addEventListener(function(targe, event) {
            var point = targe.getInnerContainer().getPosition();

            //layer_hill.x = point.x * _this.speed_hill;
            layer_sky.x = point.x * _this.speed_sky;
            layer_top.x = point.x * _this.speed_top;
            layer_sea.x = point.x * _this.speed_sea;
        });

        // 最前的草
        var grass_up1 = NumUnit.initImage(200, 0, resPlist.mainbg_grass_1, this.scrollView, 6, 0, 0);
        var grass_up2 = NumUnit.initImage(1200, 0, resPlist.mainbg_grass_2, this.scrollView, 6, 0, 0);
        this._grass_up1 = grass_up1; this._grass_up2 = grass_up2;   // J399: SeasonFx đổi bản phủ băng

        // 博人商店
        this.shop_bo = NumUnit.initImage(scene_sea.width / 2 - 30, 260, resPlist.mainbg_boren, scene_sea);
        var bo_name_floor = NumUnit.initImage(this.shop_bo.x, this.shop_bo.y - this.shop_bo.height / 2 - 25, resPlist.mainbg_panel, scene_sea, 1);
        this.bo_name = NumUnit.initLabel(bo_name_floor.width / 2, bo_name_floor.height / 2, bo_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.borenshop);
        if (gamePlayer.team_lv < 90)
        {
            this.bo_lock = initNameLock(bo_name_floor, bo_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.bo_lock, 16, "LV" + 90);
        }

        this.cross_shadow_area = NumUnit.onEffectforever(scene_sea, scene_sea.width / 2 + 190, 340, "skeleton_mainscene_cs_shadow", "texture_mainscene_cs_shadow", "mainscene_cs_shadow", 1);
        this.cross_shadow_area.scale = 0.8
        var cs_name_floor = NumUnit.initImage(this.cross_shadow_area.x, this.cross_shadow_area.y - this.cross_shadow_area.height / 2 - 60, resPlist.mainbg_panel, scene_sea, 1);
        var cs_name = NumUnit.initLabel(cs_name_floor.width / 2, cs_name_floor.height / 2, cs_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.cs_shadow);

        if (gamePlayer.team_lv < ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV)
        {
            this.cs_shadow_lock = initNameLock(cs_name_floor, cs_name_floor.height / 2 + 5);
            NumUnit.initLabelBlack(27, 22, this.cs_shadow_lock, 16, "LV" + ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV);
        }



        // 信箱
        this.mail_area = this.initArea(1100, 150, resPlist.mainbg_mail, this.goEmail, this.scrollView);
        var mail_name_floor = NumUnit.initImage(this.mail_area.x, this.mail_area.y - this.mail_area.height / 2 + 10, resPlist.mainbg_panel, this.scrollView, 5);
        this.mail_name = NumUnit.initLabel(mail_name_floor.width / 2, mail_name_floor.height / 2, mail_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menumailbox, cc.color.YELLOW);

        // 忍者商店
        //this.shop_area = this.initArea(1510, 230, resPlist.mainbg_shop, this.goShopNinja, this.scrollView);
        //var shop_name_floor = NumUnit.initImage(this.shop_area.x, this.shop_area.y - this.shop_area.height/2 + 25, resPlist.mainbg_panel, this.scrollView, 5);
        //this.shop_name = NumUnit.initLabel(shop_name_floor.width/2, shop_name_floor.height/2, shop_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menuninjashop, cc.color.YELLOW);

        // 忍者学院
        this.school_area = this.initArea(1510, 250, resPlist.mainbg_school, this.goSchool, this.scrollView);
        var school_name_floor = NumUnit.initImage(this.school_area.x, this.school_area.y - this.school_area.height / 2 + 25, resPlist.mainbg_panel, this.scrollView, 5);
        this.school_name = NumUnit.initLabel(school_name_floor.width / 2, school_name_floor.height / 2, school_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menushool);
        if (gamePlayer.team_lv < ConfigGlobalVar.SCHOOL_OPEN_LV)
        {
            this.school_lock = initNameLock(school_name_floor, school_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.school_lock, 16, "LV" + ConfigGlobalVar.SCHOOL_OPEN_LV);
        }

        // 竞技场 PK
        //this.pk_area = this.initArea(1700, 420, resPlist.mainbg_fight, this.goPkArea, this.scrollView);
        this.pk_area = NumUnit.initImage(1700, 420, resPlist.mainbg_fight, this.scrollView, 4);
        var pk_name_floor = NumUnit.initImage(this.pk_area.x, this.pk_area.y - this.pk_area.height / 2 + 10, resPlist.mainbg_panel, this.scrollView, 5);
        this.pk_name = NumUnit.initLabel(pk_name_floor.width / 2, pk_name_floor.height / 2, pk_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menuarena);
        if (gamePlayer.team_lv < ConfigGlobalVar.ARENA_OPEN_LV)
        {
            this.pk_lock = initNameLock(pk_name_floor, pk_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.pk_lock, 16, "LV" + ConfigGlobalVar.ARENA_OPEN_LV);
        }

        // 影之竞技场
        this.shadow_pk_area = this.initArea(2130, 160, resPlist.mainbg_shadow, this.goShadowPkArea, this.scrollView);
        var shadow_name_floor = NumUnit.initImage(this.shadow_pk_area.x, this.shadow_pk_area.y - this.shadow_pk_area.height / 2 + 10, resPlist.mainbg_panel, this.scrollView, 5);
        this.shadow_pk_name = NumUnit.initLabel(shadow_name_floor.width / 2, shadow_name_floor.height / 2, shadow_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menushadowpk);
        if (gamePlayer.team_lv < ConfigGlobalVar.DARK_ARENA_OPEN_LV)
        {
            this.shadow_lock = initNameLock(shadow_name_floor, shadow_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.shadow_lock, 16, "LV" + ConfigGlobalVar.DARK_ARENA_OPEN_LV);
        }


        // 神秘商人
        //var shop_myster = this.initArea(2150, 150, resPlist.mainbg_shenmi, this.goMystery, this.scrollView);
        //var myster_name_floor = NumUnit.initImage(shop_myster.x, shop_myster.y - shop_myster.height/2, resPlist.mainbg_panel, this.scrollView, 5);
        //this.myster_name = NumUnit.initLabel(myster_name_floor.width/2, myster_name_floor.height/2, myster_name_floor, 24, LANSTR.menusecritshop);
        //if(gamePlayer.team_lv < ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV) {
        //    this.myster_lock = NumUnit.initImage(-10, myster_name_floor.height/2, resPlist.lock, myster_name_floor);
        //    NumUnit.initLabelBlack(27, 22, this.myster_lock, 16, "LV" + ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV);
        //}

        // 忍者任务
        var mission = this.mission_area = this.initArea(1930, 350, resPlist.mainbg_mission, this.goMission, this.scrollView);
        mission.setScale(0.9);
        var mission_name_floor = NumUnit.initImage(mission.x, mission.y - mission.height / 2, resPlist.mainbg_panel, this.scrollView, 5);
        this.mission_name = NumUnit.initLabel(mission_name_floor.width / 2, mission_name_floor.height / 2, mission_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.mission);
        if (gamePlayer.team_lv < ConfigGlobalVar.TASK_OPEN_LV)
        {
            this.mission_lock = initNameLock(mission_name_floor, mission_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.mission_lock, 16, "LV" + ConfigGlobalVar.TASK_OPEN_LV);
        }

        // 秘宝
        this.box_area = NumUnit.onEffectforever(this.scrollView, 1300, 160, "skeleton_mainscene_treasure", "texture_mainscene_treasure", "mainscene_treasure", 4);
        var box_name_floor = NumUnit.initImage(this.box_area.x, this.box_area.y - 80, resPlist.mainbg_panel, this.scrollView, 5);
        this.box_name = NumUnit.initLabel(box_name_floor.width / 2, box_name_floor.height / 2, box_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menubookshop, cc.color.YELLOW);

        // 六道商人
        this.shop_liudao = NumUnit.onEffectforever(this.scrollView, 2120, 380, "skeleton_mainscene_god", "texture_mainscene_god", "mainscene_god", 4);
        var liudao_name_floor = NumUnit.initImage(this.shop_liudao.x, this.shop_liudao.y - 110, resPlist.mainbg_panel, this.scrollView, 5);
        this.liudao_name = NumUnit.initLabel(liudao_name_floor.width / 2, liudao_name_floor.height / 2, liudao_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menusixshop);
        if (gamePlayer.team_lv < ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV)
        {
            this.liudao_lock = initNameLock(liudao_name_floor, liudao_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.liudao_lock, 16, "LV" + ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV);
        }

        // 忍者据点
        this.mineral = NumUnit.onEffectforever(this.scrollView, 630, 180, "skeleton_mainscene_mine", "texture_mainscene_mine", "mainscene_mine", 4);
        var mineral_name_floor = NumUnit.initImage(this.mineral.x, this.mineral.y - 75, resPlist.mainbg_panel, this.scrollView, 5);
        this.mineral_name = NumUnit.initLabel(mineral_name_floor.width / 2, mineral_name_floor.height / 2, mineral_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.ninjafield);
        if (gamePlayer.team_lv < ConfigGlobalVar.TREASURE_OPEN_LV)
        {
            this.mineral_lock = initNameLock(mineral_name_floor, mineral_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.mineral_lock, 16, "LV" + ConfigGlobalVar.TREASURE_OPEN_LV);
        }

        // 失落之塔
        this.losttower = NumUnit.onEffectforever(this.scrollView, 150, 200, "skeleton_mainscene_losttower", "texture_mainscene_losttower", "mainscene_losttower", 4);
        var losttower_name_floor = NumUnit.initImage(this.losttower.x, this.losttower.y - 120, resPlist.mainbg_panel, this.scrollView, 5);
        this.losttower_name = NumUnit.initLabel(losttower_name_floor.width / 2, losttower_name_floor.height / 2, losttower_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.MainScene_losttower_txt);
        if (gamePlayer.team_lv < ConfigGlobalVar.TOWER_OPEN_LV)
        {
            this.losttower_lock = initNameLock(losttower_name_floor, losttower_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.losttower_lock, 16, "LV" + ConfigGlobalVar.TOWER_OPEN_LV);
        }

        // 公会
        this.union_area = NumUnit.onEffectforever(this.scrollView, 1780, 180, "skeleton_mainscene_union", "texture_mainscene_union", "mainscene_union", 4);
        var union_name_floor = NumUnit.initImage(this.union_area.x - 10, this.union_area.y - 100, resPlist.mainbg_panel, this.scrollView, 5);
        this.union_name = NumUnit.initLabel(union_name_floor.width / 2, union_name_floor.height / 2, union_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menuguild);
        if (gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV)
        {
            this.union_lock = initNameLock(union_name_floor, union_name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.union_lock, 16, "LV" + ConfigGlobalVar.GROUP_OPEN_LV);
        }

        // 主线任务
        this.main_area = NumUnit.onEffectforever(this.scrollView, 900, 210, "skeleton_mainscene_main", "texture_mainscene_main", "mainscene_main", 4);
        var main_name_floor = NumUnit.initImage(this.main_area.x, this.main_area.y - 90, resPlist.mainbg_panel, this.scrollView, 5);
        this.main_name = NumUnit.initLabel(main_name_floor.width / 2, main_name_floor.height / 2, main_name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menuquest, cc.color.YELLOW);

        // 忍者试炼
        this.tower_area = NumUnit.onEffectforever(this.scrollView, 480, 410, "skeleton_mainscene_tower", "texture_mainscene_tower", "mainscene_tower", 4);
        var name_floor2 = NumUnit.initImage(this.tower_area.x, this.tower_area.y - 100, resPlist.mainbg_panel, this.scrollView, 5);
        this.trials_name = NumUnit.initLabel(name_floor2.width / 2, name_floor2.height / 2, name_floor2, Cache.languageConfig.MainScene_plagueSize, LANSTR.menupractis);
        if (gamePlayer.team_lv < ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV)
        {
            this.trials_lock = initNameLock(name_floor2, name_floor2.height / 2);
            NumUnit.initLabelBlack(27, 22, this.trials_lock, 16, "LV" + ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV);
        }

        // 狩猎森林
        this.forest_area = NumUnit.onEffectforever(this.scrollView, 400, 180, "skeleton_mainscene_tree", "texture_mainscene_tree", "mainscene_tree", 4);
        var name_floor = NumUnit.initImage(this.forest_area.x, this.forest_area.y - 90, resPlist.mainbg_panel, this.scrollView, 5);
        this.forest_name = NumUnit.initLabel(name_floor.width / 2, name_floor.height / 2, name_floor, Cache.languageConfig.MainScene_plagueSize, LANSTR.menuwoods);
        if (gamePlayer.team_lv < ConfigGlobalVar.SHOULIE_OPEN_LV)
        {
            this.forest_lock = initNameLock(name_floor, name_floor.height / 2);
            NumUnit.initLabelBlack(27, 22, this.forest_lock, 16, "LV" + ConfigGlobalVar.SHOULIE_OPEN_LV);
        }

        // 尾兽讨伐
        this.beast_area = NumUnit.onEffectforever(this.scrollView, 230, 370, "skeleton_tails_9", "texture_tails_9", "effect_tails_9", 4);
        this.beast_area.setScale(0.4);
        var name_floor3 = NumUnit.initImage(this.beast_area.x, this.beast_area.y - 20, resPlist.mainbg_panel, this.scrollView, 5);
        this.beast_name = NumUnit.initLabel(name_floor3.width / 2, name_floor3.height / 2, name_floor3, Cache.languageConfig.MainScene_plagueSize, LANSTR.menubeast);
        if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_FIGHT_OPEN_LV)
        {
            this.beast_lock = initNameLock(name_floor3, name_floor3.height / 2);
            NumUnit.initLabelBlack(27, 22, this.beast_lock, 16, "LV" + ConfigGlobalVar.BEAST_FIGHT_OPEN_LV);
        }

        // 忍界争霸
        this.war_area = NumUnit.onEffectforever(this.scrollView, 700, 460, "skeleton_mainscene_door", "texture_mainscene_door", "mainscene_door", 4);
        var name_floor1 = NumUnit.initImage(this.war_area.x, this.war_area.y - 60, resPlist.mainbg_panel, this.scrollView, 5);
        this.war_name = NumUnit.initLabel(name_floor1.width / 2, name_floor1.height / 2, name_floor1, Cache.languageConfig.MainScene_plagueSize, LANSTR.menucrusade);
        if (gamePlayer.team_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV)
        {
            this.war_lock = initNameLock(name_floor1, name_floor1.height / 2);
            NumUnit.initLabelBlack(27, 22, this.war_lock, 16, "LV" + ConfigGlobalVar.NINJA_FIGHT_OPEN_LV);
        }

        // 尾兽
        var tail_area = NumUnit.onEffectforever(this.scrollView, 2350, 340, "skeleton_mainscene_tails", "texture_mainscene_tails", "mainscene_tails", 4);
        var tail_name = NumUnit.initImage(tail_area.x, tail_area.y - 100, resPlist.mainbg_panel, this.scrollView, 5);
        this.monster_name = NumUnit.initLabel(tail_name.width / 2, tail_name.height / 2, tail_name, Cache.languageConfig.MainScene_plagueSize, LANSTR.menufox);
        if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_OPEN_LV)
        {
            this.monster_lock = initNameLock(tail_name, tail_name.height / 2);
            NumUnit.initLabelBlack(27, 22, this.monster_lock, 16, "LV" + ConfigGlobalVar.BEAST_OPEN_LV);
        }

        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan: function(touch, event) {
                _this.isMoving = false;
                var target = event.getCurrentTarget();

                var locationInNode = _this.posNow = target.convertToNodeSpace(touch.getLocation());
                var point = cc.p(locationInNode.x + layer_top.x * (1 - 1 / _this.speed_top), locationInNode.y); // layer_top.x 是负值 (当前坐标－两者距离差＝另一个的坐标) ??
                // 当前坐标 - 两layer距离差 + 目标layer 初始x (初始x: 目标中间时的x - 移动到最左端的距离)
                var point2 = cc.p(locationInNode.x + (layer_top.x - layer_sea.x) + (scene_sea.width / 2 - WINSIZE.width / 2 + villageOffX * _this.speed_sea), locationInNode.y);
                var rect_main = cc.rect(_this.main_area.x - 100, _this.main_area.y - 80, 200, 160);         // 主线任务
                var rect_tower = cc.rect(_this.tower_area.x - 60, _this.tower_area.y - 80, 120, 160);       // 忍者试炼
                var rect_tree = cc.rect(_this.forest_area.x - 80, _this.forest_area.y - 80, 160, 160);      // 狩猎森林
                var rect_door = cc.rect(_this.war_area.x - 60, _this.war_area.y - 60, 120, 120);            // 忍界争霸
                var rect_mine = cc.rect(_this.mineral.x - 80, _this.mineral.y - 70, 160, 140);              // 忍者据点
                var rect_treasure = cc.rect(_this.box_area.x - 70, _this.box_area.y - 70, 140, 140);        // 秘宝商店
                var rect_liudao = cc.rect(_this.shop_liudao.x - 60, _this.shop_liudao.y - 70, 120, 140);    // 六道商人
                var rect_union = cc.rect(_this.union_area.x - 100, _this.union_area.y - 80, 200, 160);      // 公会
                //var point2 = cc.p(locationInNode.x + layer_top.x * (1 - _this.speed_sea/_this.speed_top), locationInNode.y-200);
                var rect_tails = cc.rect(tail_area.x - 80, tail_area.y - 90, 160, 180);                     // 尾兽
                var rect_beast = cc.rect(_this.beast_area.x - 70, _this.beast_area.y, 140, 140);        // 尾兽讨伐
                var rect_losttower = cc.rect(_this.losttower.x - 90, _this.losttower.y - 130, 180, 220);     // 失落之塔
                var rect_pk_area = cc.rect(_this.pk_area.x - 130, _this.pk_area.y - 80, 260, 160);           // 竞技场
                var rect_boren = cc.rect(_this.shop_bo.x - 30, scene_sea.y + _this.shop_bo.y - 40, 60, 80);  // 博人商店
                var rect_cross_shadow = cc.rect(_this.cross_shadow_area.x - 50, scene_sea.y + _this.cross_shadow_area.y - 50, 100, 100);  // 跨服影子竞技场


                if (cc.rectContainsPoint(rect_main, point))
                {
                    _this.onArea = MAINSCENE.FIGHT_AREA_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_tower, point))
                {
                    _this.onArea = MAINSCENE.TRIALS_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_tree, point))
                {
                    _this.onArea = MAINSCENE.TRAIN_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_door, point))
                {
                    _this.onArea = MAINSCENE.WORLD_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_tails, point))
                {
                    _this.onArea = MAINSCENE.TAILS_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_mine, point))
                {
                    _this.onArea = MAINSCENE.MINERAL_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_treasure, point))
                {
                    _this.onArea = MAINSCENE.TREASURE_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_liudao, point))
                {
                    _this.onArea = MAINSCENE.GODSHOP_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_union, point))
                {
                    _this.onArea = MAINSCENE.UINION_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_beast, point))
                {
                    _this.onArea = MAINSCENE.BEAST_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_losttower, point))
                {
                    _this.onArea = MAINSCENE.LOSTTOWER_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_pk_area, point))
                {
                    _this.onArea = MAINSCENE.PK_VIEW;
                    return true;
                } else if (cc.rectContainsPoint(rect_boren, point2))
                {
                    _this.onArea = MAINSCENE.BOREN_VIEW;
                    return true;
                }
                else if (cc.rectContainsPoint(rect_cross_shadow, point2))
                {
                    _this.onArea = MAINSCENE.CROSS_SHADOW;
                    return true;
                }


                _this.onArea = 0;
                return false;
            },
            onTouchMoved: function(touch, event) {
                var target = event.getCurrentTarget();
                var location = target.convertToNodeSpace(touch.getLocation());
                if (Math.abs(location.x - _this.posNow.x) > 10)
                {
                    _this.isMoving = true;
                }
            },
            onTouchEnded: function(touch, event) {
                if (_this.isMoving)
                    return;
                if (_this.onArea == MAINSCENE.FIGHT_AREA_VIEW)           // 主线任务
                    _this.goFightArea();
                else if (_this.onArea == MAINSCENE.TRIALS_VIEW)          // 忍者试炼
                    _this.goTrials();
                else if (_this.onArea == MAINSCENE.TRAIN_VIEW)           // 狩猎森林
                    _this.goTrain();
                else if (_this.onArea == MAINSCENE.WORLD_VIEW)           // 忍界争霸
                    _this.goWorld();
                else if (_this.onArea == MAINSCENE.TAILS_VIEW)           // 尾兽
                    _this.goMonster();
                else if (_this.onArea == MAINSCENE.FRIEND_VIEW)          // 友情
                    _this.clickFriendship();
                else if (_this.onArea == MAINSCENE.TREASURE_VIEW)        // 秘宝商店
                    _this.goTreasureBox();
                else if (_this.onArea == MAINSCENE.MINERAL_VIEW)         // 忍者据点
                    _this.goMineral();
                else if (_this.onArea == MAINSCENE.GODSHOP_VIEW)         // 六道商人
                    _this.goLiudao();
                else if (_this.onArea == MAINSCENE.UINION_VIEW)          // 公会
                    _this.goUnion();
                else if (_this.onArea == MAINSCENE.BEAST_VIEW)           // 尾兽讨伐
                    _this.goBeast();
                else if (_this.onArea == MAINSCENE.LOSTTOWER_VIEW)       // 失落之塔
                    _this.goLostTower();
                else if (_this.onArea == MAINSCENE.PK_VIEW)              // 竞技场
                    _this.goPkArea();
                else if (_this.onArea == MAINSCENE.BOREN_VIEW)           // 博人商店
                    _this.goBoRen();
                else if (_this.onArea == MAINSCENE.CROSS_SHADOW)           // 跨服影子竞技
                    _this.goCossShadow();

            }
        });

        cc.eventManager.addListener(onTouch, layer_top);

        this.mark_box = NumUnit.initImage(box_name_floor.width - 5, box_name_floor.height - 5, UiRes.icon_red, box_name_floor);
        this.mark_box.setVisible(false);
        EventDispatcher.shared().addListener(EventConst.redMarkBox, function(cmd, data) {
            _this.mark_box.setVisible(data);
        }, Delgate.delgate_MainScene);

        this.mark_mail = NumUnit.initImage(mail_name_floor.width - 5, mail_name_floor.height - 5, UiRes.icon_red, mail_name_floor);
        this.mark_mail.setVisible(false);
    },

    // 创建 建筑
    initArea: function(xx, yy, texture, callback, targe) {
        var area = NumUnit.initButtonUI(texture, texture, callback, this);
        area.setPosition(xx, yy);
        targe.addChild(area, 4);

        return area;
    },

    // 加云
    addCloud: function(parent, xx, num) {
        var cloud = cc.Sprite.create("#scene_cloud_0" + num + ".png");
        cloud.x = xx + Math.random() * 400;
        cloud.y = 300 + Math.random() * 300;
        parent.addChild(cloud, 1);

        var s = 1750;   // 地图长度
        var p = 6;      // 速度
        var moveto = cc.MoveTo.create((s + 350 - cloud.x) / p, cc.p(s + 350, cloud.y));
        var callfun = cc.CallFunc.create(function() {
            cloud.removeFromParent();
            this.addCloud(parent, -350, num);
        }, this);

        cloud.runAction(cc.Sequence.create(moveto, callfun));
    },

    // 右上角按钮
    initMenu: function() {
        var menu_main_close = new cc.MenuItemImage(resPlist.button_menu_close, resPlist.button_menu_close);
        var menu_main_open = new cc.MenuItemImage(resPlist.button_menu_open, resPlist.button_menu_open);

        // 主按钮
        this.menu_main = cc.MenuItemToggle.create(menu_main_close, menu_main_open);
        this.menu_main.setPosition(WINSIZE.width - this.menu_main.width / 2, WINSIZE.height - 35);

        // 次按钮
        var menu_ninja = new cc.MenuItemImage(resPlist.icon_ninja, resPlist.icon_ninja, this.clickNinja, this);
        var menu_bag = new cc.MenuItemImage(resPlist.icon_bag, resPlist.icon_bag, this.clickBag, this);
        var menu_pet = new cc.MenuItemImage(resPlist.icon_pet, resPlist.icon_pet, this.clickFriendship, this);
        var menu_honor = new cc.MenuItemImage(resPlist.icon_honor, resPlist.icon_honor, this.clickHonor, this);
        var menu_mission = new cc.MenuItemImage(resPlist.icon_mission, resPlist.icon_mission, this.clickMission, this);

        this.drop_menu = new DropMenu(this.menu_main, menu_ninja, menu_bag, menu_pet, menu_honor, menu_mission);
        this.addChild(this.drop_menu, tagMain.DROP_MENU);
    },

    // 玩家信息 (上面一排)
    initPlayer: function() {
        var _this = this;

        var ww = WINSIZE.width - 175 - 140; // 减去左右两边
        var gold_floor = new cc.MenuItemImage(resPlist.up_frame, resPlist.up_frame, this.buyGold, this);
        gold_floor.setPosition(175 + ww / 2, WINSIZE.height - 35);

        var stone_floor = new cc.MenuItemImage(resPlist.up_frame, resPlist.up_frame, this.buyStone, this);
        stone_floor.setPosition(175 + ww / 6 * 5, gold_floor.y);

        var sp_floor = this._sp_floor = NumUnit.initImage(175 + ww / 6, gold_floor.y, resPlist.up_frame, this, tagMain.DROP_MENU);

        var icon_gold = NumUnit.initImage(25, gold_floor.height / 2, UiRes.icon_gold, gold_floor);
        var icon_sp = NumUnit.initImage(25, sp_floor.height / 2, UiRes.icon_food, sp_floor);
        var icon_stone = NumUnit.initImage(25, stone_floor.height / 2, UiRes.icon_money, stone_floor);
        icon_gold.scale = icon_sp.scale = icon_stone.scale = 0.8;

        var btn_gold = new cc.MenuItemImage(resPlist.icon_add, resPlist.icon_add, this.buyGold, this);
        btn_gold.setPosition(gold_floor.x + gold_floor.width / 2 - 25, gold_floor.y);

        var btn_sp = new cc.MenuItemImage(resPlist.icon_add, resPlist.icon_add, this.buySp, this);
        btn_sp.setPosition(sp_floor.x + sp_floor.width / 2 - 25, sp_floor.y);

        var btn_stone = new cc.MenuItemImage(resPlist.icon_add, resPlist.icon_add, this.buyStone, this);
        btn_stone.setPosition(stone_floor.x + stone_floor.width / 2 - 25, stone_floor.y);

        var menu_top = cc.Menu.create(gold_floor, stone_floor, btn_gold, btn_sp, btn_stone);
        menu_top.setPosition(0, 0);
        this.addChild(menu_top, tagMain.DROP_MENU + 1);

        this._old_gold = gamePlayer.gold;
        this._old_stone = gamePlayer.stone;
        this.txt_gold = NumUnit.initLabelBMF(gold_floor.width / 2, gold_floor.height / 2, gold_floor, 32, NumUnit.formatNum(gamePlayer.gold), font.font_white_fnt);
        this.txt_stone = NumUnit.initLabelBMF(stone_floor.width / 2, stone_floor.height / 2, stone_floor, 32, NumUnit.formatNum(gamePlayer.stone), font.font_white_fnt);
        this.txt_sp = [];
        this.txt_sp[0] = NumUnit.initLabelBMF(sp_floor.width / 2, sp_floor.height / 2, sp_floor, 32, gamePlayer.sp, font.font_white_fnt, 1, 0.5);
        this.txt_sp[1] = NumUnit.initLabelBMF(sp_floor.width / 2, sp_floor.height / 2, sp_floor, 32, "/" + teamLevelCfg().init_sp, font.font_white_fnt, 0, 0.5);
        if (gamePlayer.sp > teamLevelCfg().init_sp)
        {
            this.txt_sp[0].color = gameColor.sky;
        }

        // SP显示
        this.spBg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height - 80, 330, 180, this, 4, tagMain.DROP_MENU, 0.5, 1);
        this.spBg.visible = false;
        this.spBgNode = cc.Node.create();
        this.spBgNode.anchorX = 0.5;
        this.spBgNode.anchorY = 1.0;
        this.spBgNode.setContentSize(330, 180);
        this.spBgNode.setPosition(this.spBg.x, this.spBg.y);
        this.addChild(this.spBgNode, tagMain.DROP_MENU + 1);
        this.spBgNode.visible = false;

        this.txt_time_now = NumUnit.initLabel(20, 150, this.spBgNode, Cache.languageConfig.MainScene_spSize, LANSTR.timenow + "00:00:00", null, null, 0, 0, 0);
        this.txt_sp_buy_times = NumUnit.initLabel(20, 120, this.spBgNode, Cache.languageConfig.MainScene_spSize, LANSTR.spbuytimes + this._sp_buy_times + "/" + (gamePlayer.vip_lv + 1), null, null, 0, 0, 0);
        this.txt_sp_max = NumUnit.initLabel(20, 90, this.spBgNode, Cache.languageConfig.MainScene_spSize, LANSTR.spismax, null, null, 0, 0, 0);
        this.txt_sp_time = NumUnit.initLabel(20, 90, this.spBgNode, Cache.languageConfig.MainScene_spSize, LANSTR.sptime + "00:00:00", null, null, 0, 0, 0);
        this.txt_time_all = NumUnit.initLabel(20, 60, this.spBgNode, Cache.languageConfig.MainScene_spSize, LANSTR.sptimeall + "00:00:00", null, null, 0, 0, 0);
        this.txt_sp_gap = NumUnit.initLabel(20, 30, this.spBgNode, Cache.languageConfig.MainScene_spSize, LANSTR.spgap, null, null, 0, 0, 0);
        this.txt_sp_time.visible = false;
        this.txt_time_all.visible = false;
        this.txt_sp_gap.visible = false;

        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function(touch, event) {
                var target = event.getCurrentTarget();

                var location = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(0, 0, 160, 50);
                if (cc.rectContainsPoint(rect, location))
                {
                    _this.spBg.visible = true;
                    _this.spBgNode.visible = true;
                    return true;
                }
                return false;
            },
            onTouchEnded: function(touch, event) {
                _this.spBg.visible = false;
                _this.spBgNode.visible = false;
            }
        });
        cc.eventManager.addListener(onTouch, this._sp_floor);



        // 玩家头像
        this._player_icon = gamePlayer.icon;
        var icon = gamePlayer.getIcon();
        var frame = gamePlayer.getFrame();
        var img_player = NumUnit.initImage(55, WINSIZE.height - 60, icon, this, tagMain.PLAYER_ICON - 1);
        img_player.scale = 0.8;
        var icon_team = new cc.MenuItemImage(frame, frame, this.showPlayer, this);
        icon_team.setPosition(img_player.x, img_player.y);
        icon_team.scale = 0.8;
        
        var vipImage = gamePlayer.vip_lv > 15 ? resPlist.head_vip2 : resPlist.head_vip;
        var vipLv = gamePlayer.vip_lv > 15 ? gamePlayer.vip_lv - 15 : gamePlayer.vip_lv;
        var vip_floor = this.txt_vip_floor = NumUnit.initImage(img_player.x + 45, img_player.y + 45, resPlist.head_vip_floor, this, tagMain.LANTERN_FLOOR, 0, 1);
        var vip_text = NumUnit.initImage(vip_floor.width / 2, vip_floor.height / 2+1, vipImage, vip_floor);
        this.txt_vip = NumUnit.initLabel(58, vip_floor.height / 2, vip_floor, 20, vipLv);
        if (gamePlayer.vip_lv <= 0)
            this.txt_vip_floor.visible = false;
        var lv_floor = NumUnit.initImage(img_player.x + 45, img_player.y - 27, UiRes.team_level, this, tagMain.LANTERN_FLOOR);
        this.txt_lv = NumUnit.initLabel(lv_floor.width / 2, lv_floor.height / 2, lv_floor, 20, gamePlayer.team_lv);
        // J462: bảng tên cùng lớp VIP/cấp (LANTERN_FLOOR, trên menu khung z PLAYER_ICON) — khung động to (907/910/911–914, k≈2.4)
        // phủ xuống dưới avatar từng CHE TÊN; nay tên luôn nổi trên khung, khung vẫn đủ cỡ phía sau.
        // J488 (người dùng 06/12): hạ tên 14px để không che phần đáy khung động to (915 "TOP SERVER").
        var name_floor = NumUnit.initImage(img_player.x, img_player.y - 74, UiRes.team_name_frame, this, tagMain.LANTERN_FLOOR);
        this.txt_name = NumUnit.initLabel(name_floor.width / 2, name_floor.height / 2, name_floor, 20, gamePlayer.team_name);
        if (gamePlayer.team_name == null || gamePlayer.team_name == "")
        {
            this.txt_name.setString(LANSTR.nonameteam);
        }

        EventDispatcher.shared().addListener(EventConst.updatePlayTeamName, function(cmd, data) {
            _this.txt_name.setString(gamePlayer.team_name);
            if (gamePlayer.team_name == null || gamePlayer.team_name == "")
            {
                _this.txt_name.setString(LANSTR.nonameteam);
            }
        }, Delgate.delgate_MainScene);

        // 充值
        var btn_shop = new cc.MenuItemImage(resPlist.icon_pay, resPlist.icon_pay, this.buyStone, this);
        btn_shop.setPosition(230, WINSIZE.height - 115);
        btn_shop.setScale(0.8);

        // 充值特效
        this._effect_recharge = NumUnit.onEffectforever(this, btn_shop.x, btn_shop.y, "skeleton_main_recharge", "texture_main_recharge", "effect_main_recharge");
        this._effect_recharge.setLocalZOrder(tagMain.PLAYER_ICON - 1);
        this._effect_recharge.setScale(0.8);

        // 签到
        var btn_sign_in = new cc.MenuItemImage(resPlist.icon_sign_in, resPlist.icon_sign_in, this.goSignIn, this);
        btn_sign_in.setPosition(btn_shop.x + 105, btn_shop.y);
        btn_sign_in.setScale(0.8);

        // 活动
        var btn_active = new cc.MenuItemImage(resPlist.icon_activity, resPlist.icon_activity, this.goActivity, this);
        btn_active.setPosition(btn_sign_in.x + 105, btn_sign_in.y);
        btn_active.setScale(0.8);
        this.updateActivityGet();

        // 活动特效
        this._effect_activity = NumUnit.onEffectforever(this, btn_active.x, btn_active.y, "skeleton_main_recharge", "texture_main_recharge", "effect_main_recharge");
        this._effect_activity.setLocalZOrder(tagMain.PLAYER_ICON - 1);
        this._effect_activity.setScale(0.8);

        // 首充礼包
        this.btn_gift = new cc.MenuItemImage(resPlist.icon_libao, resPlist.icon_libao, this.goGift, this);
        this.btn_gift.setPosition(btn_active.x + 105, btn_active.y);
        this.btn_gift.setScale(0.8);
        this.btn_gift.setVisible(false);

        // 升级礼包
        this.btn_lvup = new cc.MenuItemImage(resPlist.icon_lvup, resPlist.icon_lvup, this.goLvUp, this);
        this.btn_lvup.setPosition(this.btn_gift.x + 105, this.btn_gift.y + 1);
        this.btn_lvup.setScale(0.8);
        this.btn_lvup.visible = false;

        var menu_player = cc.Menu.create(icon_team, btn_shop, btn_sign_in, btn_active, this.btn_gift, this.btn_lvup);
        menu_player.setPosition(0, 0);
        this.addChild(menu_player, tagMain.PLAYER_ICON);
        // J154: giữ tham chiếu các icon màn chính để cấu hình giao diện (lệnh `UiConfig`) ẩn/hiện và xếp
        // lại sát nhau — xem UiConfigView ở cuối file.
        this._uiBar = {recharge: btn_shop, sign: btn_sign_in, activity: btn_active,
            first_recharge: this.btn_gift, lvup: this.btn_lvup};

        // 活动红点
        this.mark_active = NumUnit.initImage(btn_active.x + btn_active.width / 2 - 15, btn_active.y + btn_active.height / 2 - 15, UiRes.icon_red, this, tagMain.PLAYER_ICON);
        this.mark_active.setVisible(false);
        EventDispatcher.shared().addListener(EventConst.redMarkActivity, function() {
            _this.updateActivityGet();
        }, Delgate.delgate_MainScene);

        // 聊天
        this.btn_chat = new cc.MenuItemImage(ChatRes.chat_up, ChatRes.chat_down, this.openChatView, this);
        this.btn_chat.setPosition(this.btn_chat.width / 2, WINSIZE.height / 2);
        this.menu_chat = cc.Menu.create(this.btn_chat);
        this.menu_chat.setPosition(0, 0);
        this.addChild(this.menu_chat, tagMain.LANTERN_FLOOR);

        this.mark_chat = NumUnit.initImage(this.btn_chat.width - 15, this.btn_chat.height - 15, UiRes.icon_red, null);
        this.btn_chat.addChild(this.mark_chat, 3);
        // J434b: còn tin Liên SV chưa xem (cờ trong RAM) ⇒ về làng vẫn chấm đỏ, không gửi lệnh nào.
        this.mark_chat.setVisible(!!MainSceneLayer.lsvUnread);

        EventDispatcher.shared().addListener(EventConst.GotReachargeGift, function() {
            _this.btn_gift.visible = false;
            if (gamePlayer.had_recharge_gift == 0)
            {
                _this.btn_gift.visible = true;
            } else if (gamePlayer.had_vip5_gift == 0)
            {
                _this.btn_gift.setNormalImage(cc.Sprite.create(resPlist.icon_libao_v5));
                _this.btn_gift.setSelectedImage(cc.Sprite.create(resPlist.icon_libao_v5));
            } else if (gamePlayer.had_vip9_gift == 0)
            {
                _this.btn_gift.setNormalImage(cc.Sprite.create(resPlist.icon_libao_v9));
                _this.btn_gift.setSelectedImage(cc.Sprite.create(resPlist.icon_libao_v9));
            } else if (gamePlayer.had_vip11_gift == 0)
            {
                _this.btn_gift.setNormalImage(cc.Sprite.create(resPlist.icon_libao_v11));
                _this.btn_gift.setSelectedImage(cc.Sprite.create(resPlist.icon_libao_v11));
            } else if (gamePlayer.had_vip13_gift == 0)
            {
                _this.btn_gift.setNormalImage(cc.Sprite.create(resPlist.icon_libao_v13));
                _this.btn_gift.setSelectedImage(cc.Sprite.create(resPlist.icon_libao_v13));
            } else
            {
                _this.btn_gift.visible = false;
            }

            if (_this.btn_gift.isVisible())
            {
                if (_this.zhuangPanMenu) {
                    _this.zhuangPanMenu.setPosition(_this.btn_gift.x + 105, _this.btn_gift.y);
                }
            }
            else
            {
                if (_this.zhuangPanMenu) {
                    _this.zhuangPanMenu.setPosition(_this.btn_gift.x, _this.btn_gift.y);
                }
            }
        }, Delgate.delgate_MainScene);

        // 等级礼包更新
        EventDispatcher.shared().addListener(EventConst.TeamLvUp, function() {
            _this.updateLvReward();
        }, Delgate.delgate_MainScene);

        // 签到红点标记
        EventDispatcher.shared().addListener(SVRCMD.SignInInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_MainScene, SVRCMD.SignInInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var date = new Date(Cache.getServerTime());
            var hasDays = data.data["days"];

            var isSignIn = false;
            for (var i in hasDays)
            {
                if (hasDays[i].day == date.getDate())
                {
                    isSignIn = true;
                    break;
                }
            }

            if (!isSignIn)
            {
                _this.mark_sign_in = NumUnit.initImage(btn_sign_in.x + btn_sign_in.width / 2 - 15, btn_sign_in.y + btn_sign_in.height / 2 - 15, UiRes.icon_red, _this, tagMain.PLAYER_ICON);

                EventDispatcher.shared().addListener(SVRCMD.SignIn, function(cmd, data) {
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode)
                    {
                        return;
                    }

                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_MainScene, SVRCMD.SignIn);
                    _this.mark_sign_in.removeFromParent();
                    _this.mark_sign_in = null;
                }, Delgate.delgate_MainScene);
            }

            Netty.shared().sendPackage(SVRCMD.GetLvRewardInfo, []);
        }, Delgate.delgate_MainScene);

        // 获取等级礼包领取情况
        EventDispatcher.shared().addListener(SVRCMD.GetLvRewardInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetLvRewardInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            if (data.data)
                _this._gots = data.data;
            else
                _this._gots = [];
            _this.eventLvReward();

            Netty.shared().sendPackage(SVRCMD.MessageInfo, []);
        }, this);

        // 邮箱红点标记
        EventDispatcher.shared().addListener(SVRCMD.MessageInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            // 更新购买体力次数
            Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_1001"]);

            var messages = data.data["messages"];
            for (var id in messages)
            {
                var mail = new Mail(messages[id]);
                if (mail.has_read == Mail.READ_NONE)
                {
                    _this.mark_mail.setVisible(true);
                    //                    _this.mail_area.loadTextures("mainbg_mail_busy.png", "mainbg_mail_busy.png", "", ccui.Widget.PLIST_TEXTURE);
                    return;
                }
            }
            _this.mark_mail.setVisible(false);
            //            _this.mail_area.loadTextures("mainbg_mail.png", "mainbg_mail.png", "", ccui.Widget.PLIST_TEXTURE);
        }, Delgate.delgate_MainScene);

        // 聊天红点标记
        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            if (data.data && data.data.chat)
            {
                var chat = data.data.chat;
                if (chat.player_id != gamePlayer.id)
                {
                    if (chat.send_to == 0 || chat.send_to == -1 || chat.send_to == gamePlayer.id)
                    {
                        if (!_this.isOpenChat)
                        {
                            _this.mark_chat.setVisible(true);
                        }
                    }
                }
            }
        }, Delgate.delgate_MainScene);

        // J434: tin Liên SV mới (server đẩy `LsvChatNew` tới mọi server, đã lọc danh sách đen) ⇒ chấm đỏ
        // nút chat như tin Thế giới/Bang; nhớ cờ để mở khung chat thì tab Liên SV cũng có chấm đỏ.
        // Cờ "chưa xem" đặt ở listener TOÀN CỤC (không gỡ khi rời làng) ⇒ tin tới lúc đang đánh trận/ở màn khác
        // vẫn được nhớ; đăng ký lại mỗi lần vào làng (gỡ bản cũ trước ⇒ không nhân đôi).
        EventDispatcher.shared().removeListenerByDelgate("delgate_LsvUnread", "LsvChatNew");
        EventDispatcher.shared().addListener("LsvChatNew", function(cmd, data) {
            var chat = data && data.data && data.data.chat;
            if (!chat || chat.player_id == gamePlayer.id) return;
            if (!MainSceneLayer.lsvViewing) MainSceneLayer.lsvUnread = true;
        }, "delgate_LsvUnread");
        EventDispatcher.shared().addListener("LsvChatNew", function(cmd, data) {
            if (pkgReader.getPkgError(data)) return;
            var chat = data.data && data.data.chat;
            if (!chat || chat.player_id == gamePlayer.id) return;
            if (!_this.isOpenChat && _this.mark_chat) _this.mark_chat.setVisible(true);
        }, Delgate.delgate_MainScene);

        EventDispatcher.shared().addListener(EventConst.updatePrivateMark, function(cmd, data) {
            _this.mark_chat.setVisible(data[0]);
        }, Delgate.delgate_MainScene);

        // 初始请求是否有新私聊消息(有加红点)
        EventDispatcher.shared().addListener(SVRCMD.ChatMessage, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChatMessage);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var rawChats = (data.data && data.data.chats) ? data.data.chats : [];
            var unreadChats = [];
            for (var i = 0; i < rawChats.length; i++) {
                var c = rawChats[i];
                if (c && c.send_to == gamePlayer.id && c.player_id != gamePlayer.id) {
                    unreadChats.push(c);
                }
            }
            if (unreadChats.length > 0)
            {
                if (gameArmy.private_chat_create_time < unreadChats[0].create_time)
                    this.mark_chat.setVisible(true);
            }
        }, this);
        Netty.shared().sendPackage(SVRCMD.ChatMessage, [ChatConst.TYPE_PRIVATE]);

        // J434b: có tin Liên SV của người khác MỚI HƠN mốc đã xem (gameArmy.lsv_read_time) ⇒ chấm đỏ, kể cả tin gửi
        // lúc mình offline (như nhắn riêng). Chỉ hỏi MỘT LẦN mỗi lần đăng nhập (MainScene dựng lại mỗi lần về làng —
        // các lần sau đọc cờ RAM ở trên, không tốn lệnh); trong phiên, push LsvChatNew lo phần còn lại.
        if (MainSceneLayer._lsvCheckedFor !== gamePlayer.id) {
        MainSceneLayer._lsvCheckedFor = gamePlayer.id;
        EventDispatcher.shared().addListener("LsvChatHistory", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, "LsvChatHistory");
            if (pkgReader.getPkgError(data)) return;
            var rows = (data.data && data.data.chats) ? data.data.chats : [];
            var seen = Number(gameArmy.lsv_read_time) || 0;
            for (var i = 0; i < rows.length; i++) {
                var c = rows[i];
                if (c && c.player_id != gamePlayer.id && Number(c.create_time) > seen) {
                    if (!this.isOpenChat) {
                        MainSceneLayer.lsvUnread = true;
                        if (this.mark_chat) this.mark_chat.setVisible(true);
                    }
                    break;
                }
            }
        }, this);
        Netty.shared().sendPackage("LsvChatHistory", []);
        }

        // 更新购买体力次数
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            if (data.data.key != "PLAYER_GOODS2_COUNT_ID_1001") return;

            _this._sp_buy_times = data.data["value"];

        }, Delgate.delgate_MainScene);

        Netty.shared().sendPackage(SVRCMD.SignInInfo, []);


        // 侦听人物信息
        EventDispatcher.shared().addListener(SVRCMD.PlayerAttr, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            if (_this._old_gold != gamePlayer.gold)
            {
                _this.txt_gold.setString(NumUnit.formatNum(gamePlayer.gold));
                var scale1 = cc.ScaleTo.create(0.25, 1.4);
                var ease1 = cc.EaseOut.create(scale1, 2);
                var scale2 = cc.ScaleTo.create(0.2, 1);
                _this.txt_gold.runAction(cc.Sequence.create(ease1, scale2));
            }
            if (_this._old_stone != gamePlayer.stone)
            {
                _this.txt_stone.setString(NumUnit.formatNum(gamePlayer.stone));
                var scale3 = cc.ScaleTo.create(0.25, 1.4);
                var ease2 = cc.EaseOut.create(scale3, 2);
                var scale4 = cc.ScaleTo.create(0.2, 1);
                _this.txt_stone.runAction(cc.Sequence.create(ease2, scale4));
            }
            _this._old_gold = gamePlayer.gold;
            _this._old_stone = gamePlayer.stone;

            _this.txt_lv.setString(gamePlayer.team_lv);
            _this.txt_name.setString(gamePlayer.team_name);
            _this.txt_vip.setString(gamePlayer.vip_lv);
            if (gamePlayer.vip_lv > 0)
                _this.txt_vip_floor.visible = true;
            if (gamePlayer.team_name == null || gamePlayer.team_name == "")
            {
                _this.txt_name.setString(LANSTR.nonameteam);
            }
            _this.txt_sp[0].setString(gamePlayer.sp);
            _this.txt_sp[1].setString("/" + teamLevelCfg().init_sp);
            if (gamePlayer.sp > teamLevelCfg().init_sp)
            {
                _this.txt_sp[0].color = gameColor.sky;
            } else
            {
                _this.txt_sp[0].color = cc.color.WHITE;
            }

            // 判断显示更新计时
            if (gamePlayer.sp < teamLevelCfg().init_sp)
            {
                _this.spBg.height = 180;
                _this.txt_sp_max.visible = false;
                _this.txt_sp_time.visible = true;
                _this.txt_time_all.visible = true;
                _this.txt_sp_gap.visible = true;
                _this._sp_waiting = false;
            } else
            {
                _this.spBg.height = 130;
                _this.txt_sp_max.visible = true;
                _this.txt_sp_time.visible = false;
                _this.txt_time_all.visible = false;
                _this.txt_sp_gap.visible = false;
                _this._sp_waiting = true;
            }

            if (_this._player_icon == gamePlayer.icon)
                return;
            _this._player_icon = gamePlayer.icon;
            var icon = gamePlayer.getIcon(null, true);
            var frame = gamePlayer.getFrame();
            img_player.setSpriteFrame(icon);
            var f1 = new cc.Sprite(frame);
            var f2 = new cc.Sprite(frame);
            icon_team.setNormalImage(f1);
            icon_team.setSelectedImage(f2);
            icon_team.stopAllActions();
            icon_team.scale = 0.8;
            
        }, Delgate.delgate_MainScene);

        // sp时时更新（显示当前时间）
        this.schedule(this.timeSpRunning, 1.0);
        this.checkPlayerHead();
    },

    //没有的头像 换成鸣人
    checkPlayerHead: function()
    {
        var icon = Math.round(this._player_icon % 100000)
        // T303: avatar động quà BXH/tặng (9001+, LbReward.CFG) KHÔNG có trong ConfigData ⇒ bản gốc đổi về 10020 mỗi lần
        // dựng MainScene (đăng nhập, đánh xong về làng). Quyền dùng do server giữ (lb_reward.applyHold) ⇒ ở đây bỏ qua.
        if (typeof LbReward !== "undefined" && LbReward._cfgOf && LbReward._cfgOf("head", icon)) return;
        if(!Config.player_head[icon] )
        {
             Netty.shared().sendPackage(SVRCMD.ChangeIcon, [10020]);
             return
        }

         var headInfo = Config.player_head[icon];
         var isHave = false

        if(headInfo.type1 == 1) //英雄拥有
        {
            if(gamePlayer.findHeroById(headInfo.hero_id) != null)
            {
                isHave = true
            }
        }

        if(!isHave && headInfo.type2 == 1) // 觉醒英雄拥有
        {
            var hero = gamePlayer.findHeroById(headInfo.hero_id)
            if(hero != null && hero.quality.quality >= Hero.QUALITY_JUEXING)
            {
                isHave = true
            }
        }

        if(!isHave && headInfo.type3 == 1) // 道具条件
        {
            if(gamePlayer.findItemNum(headInfo.item_id) > 0)
            {
                isHave = true
            }
        }

        if(!isHave)
        {
            Netty.shared().sendPackage(SVRCMD.ChangeIcon, [10020]);
        }
    },


    // 当前打开的界面
    initView: function() {
        if (MAINSCENE.currentViewStatus == null)
        {
            return;
        }

        switch (MAINSCENE.currentViewStatus)
        {
            case MAINSCENE.FIGHT_AREA_VIEW:    // 主线任务
                this.goFightArea();
                break;
            case MAINSCENE.TRAIN_VIEW:         // 狩猎森林
                this.goTrain();
                break;
            case MAINSCENE.TRIALS_VIEW:        // 忍者试炼
                this.goTrials();
                break;
            case MAINSCENE.WORLD_VIEW:         // 忍者争霸
                this.goWorld();
                break;
            case MAINSCENE.ARENA_LIMITED_VIEW:
                this.addChild(new ArenaLimitedView(this), tagMain.NINJA_MAIN_LAYER, this.popupTag);
                break;
            case MAINSCENE.RANKED_VIEW:   // J462
                Ranked.resume(this);
                break;
            case MAINSCENE.PK_VIEW:            // 竞技场
                this.goPkArea();
                break;
            case MAINSCENE.NINJA_VIEW:         // 伙伴
                this.clickNinja();
                break;
            case MAINSCENE.FRIEND_VIEW:        // 友情
                //this.clickFriendship();
                this.goFightArea();
                break;
            case MAINSCENE.MINERAL_VIEW:       // 忍者据点
                this.goMineral();
                break;
            case MAINSCENE.UINION_VIEW:        // 公会
                this.goUnion();
                break;
            case MAINSCENE.CROSS_WAR_VIEW:        // 公会
            case MAINSCENE.WAR_VIEW:           // 公会战
                this.goUnion();
                break;
            case MAINSCENE.SHADOW_VIEW:        // 影之竞技场
                this.goShadowPkArea();
                break;
            case MAINSCENE.MISSION_VIEW:       // 忍者任务
                this.goMission();
                break;
            case MAINSCENE.BEAST_VIEW:         // 尾兽讨伐
                this.goBeast();
                break;
            case MAINSCENE.SCHOOL_VIEW:        // 忍者学院
                this.goSchool();
                break;
            case MAINSCENE.LOSTTOWER_VIEW:     // 失落之塔
                this.goCommonTower()
                break;
            case MAINSCENE.NOENDTOWER_VIEW:     // 无尽之塔
                this.goWujinTower();
                break;
            case MAINSCENE.NOENDTOWER_EX:     // 无尽之塔扩展
                this.goWujinTowerEX();
                break;

            case MAINSCENE.CROSS_SHADOW:     // 争霸赛
                this.goCossShadow();
                break;

            default:
                break;
        }
    },

    // sp计时判断
    initSp: function() {
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.SpInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            _this.spTime = data.data["spTime"] || 0;
            gamePlayer.sp = data.data["sp"] || gamePlayer.sp;

            // 判断显示更新计时
            if (gamePlayer.sp < teamLevelCfg().init_sp)
            {
                _this.spBg.height = 180;
                _this.txt_sp_max.visible = false;
                _this.txt_sp_time.visible = true;
                _this.txt_time_all.visible = true;
                _this.txt_sp_gap.visible = true;
                _this._sp_waiting = false;
            } else
            {
                _this.spBg.height = 130;
                _this.txt_sp_max.visible = true;
                _this.txt_sp_time.visible = false;
                _this.txt_time_all.visible = false;
                _this.txt_sp_gap.visible = false;
                _this._sp_waiting = true;
            }

            _this.txt_sp[0].setString(gamePlayer.sp);
            _this.txt_sp[1].setString("/" + teamLevelCfg().init_sp);
            if (gamePlayer.sp > teamLevelCfg().init_sp)
            {
                _this.txt_sp[0].color = gameColor.sky;
            } else
            {
                _this.txt_sp[0].color = cc.color.WHITE;
            }
        }, Delgate.delgate_MainScene);

        Netty.shared().sendPackage(SVRCMD.SpInfo, []);
    },

    // 每秒运行
    timeSpRunning: function() {
        if (!this._sp_waiting)
        {
            var allSecond = Math.round((Cache.getServerTime() - this.spTime * 1000) / 1000);
            var spTiming = allSecond % parseInt(ConfigGlobalVar.INTERVAL_SP);

            this.txt_sp_time.setString(LANSTR.sptime + NumUnit.getHourString(parseInt(ConfigGlobalVar.INTERVAL_SP) - spTiming));
            var sp_dif = teamLevelCfg().init_sp - gamePlayer.sp;
            this.txt_time_all.setString(LANSTR.sptimeall + NumUnit.getHourString(parseInt(ConfigGlobalVar.INTERVAL_SP) * sp_dif - spTiming));

            if (allSecond >= parseInt(ConfigGlobalVar.INTERVAL_SP))
            {
                this._sp_waiting = true;
                Netty.shared().sendPackage(SVRCMD.SpInfo, []);
            }
        }

        this.txt_time_now.setString(LANSTR.timenow + NumUnit.getHourAll(NumUnit.getServerTimeByZone()));
        this.txt_sp_buy_times.setString(LANSTR.spbuytimes + this._sp_buy_times + "/" + (gamePlayer.vip_lv + 1));
    },

    // 跑马灯初始
    initLantern: function() {
        this._lantern_floor = new cc.LayerColor(cc.color(255, 255, 255, 150), WINSIZE.width - 400, 40);
        this._lantern_floor.setPosition(200, 530);
        this._lantern_floor.visible = false;
        this.addChild(this._lantern_floor, tagMain.LANTERN_FLOOR);

        var mask = this._lantern_mask = cc.ClippingNode.create();
        mask.width = this._lantern_floor.width;
        mask.height = this._lantern_floor.height;

        var stencil = cc.DrawNode.create();
        var rectangle = [cc.p(0, 0), cc.p(mask.width, 0),
        cc.p(mask.width, mask.height),
        cc.p(0, mask.height)];

        stencil.drawPoly(rectangle, cc.color.WHITE, 1, cc.color.WHITE);
        mask.stencil = stencil;
        this._lantern_floor.addChild(mask);

        var _this = this;
        this._lanterns = [];
        this._lanternSys = [];
        this._isLanterning = false;

        //LANTERN.sysTimes = [];

        // 初始消息
        EventDispatcher.shared().addListener(SVRCMD.LanternInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var sysTimes = [];  // 在要求时间内显示的走马灯时间

            for (var j in this._lanternSys)
            {
                // Tag có thể không còn (thông báo GM đẩy bằng gói `Lantern` không tạo node, hoặc node
                // đã bị xoá): phải kiểm tra, trước đây `null.removeFromParent` ném lỗi làm cả listener
                // hỏng -> người chơi thấy toast "Có lỗi khi hiển thị dữ liệu" và thao tác vừa bấm bị bỏ.
                // J418: node trùng tag (LanternInfo + gói Lantern cùng id) ⇒ gỡ HẾT, sót 1 node là hẹn giờ mồ côi.
                var item;
                while ((item = this.getChildByTag(+j)))
                    item.removeFromParent(true);
                item = null;
            }
            this._lanternSys = [];

            var lanterns = data.data["lanterns"];
            var time_now = Cache.getServerTime();

            for (var i in lanterns)
            {
                var isHad = false;  // 之前是否已有此走马灯
                for (var id in LANTERN.sysTimes)
                {
                    if (lanterns[i].id == id)
                    {
                        isHad = true;
                        break;
                    }
                }

                if (time_now <= lanterns[i]["to"] * 1000)
                {        // 在结束时间之前
                    lanterns[i]["type"] = LANTERN.TYPE_SYSTEM;
                    this._lanternSys[lanterns[i].id] = lanterns[i];

                    if (time_now < lanterns[i]["from"] * 1000)
                    {   // 在开始时间之前
                        var node = cc.Node.create();
                        node.tag = lanterns[i].id;
                        node.scheduleOnce(function() {
                            if (!_this._lanternSys[this.tag]) { this.removeFromParent(true); return; }   // J418: thông báo đã bị gỡ
                            _this._lanterns.unshift(_this._lanternSys[this.tag]);
                            _this.onLantern();

                            // 等待走马灯开始后 正常计算间隔
                            this.schedule(function() {
                                if (!_this._lanternSys[this.tag]) { this.unscheduleAllCallbacks(); this.removeFromParent(true); return; }   // J418
                                if (Cache.getServerTime() > _this._lanternSys[this.tag]["to"] * 1000 || Cache.getServerTime() < _this._lanternSys[this.tag]["from"] * 1000)
                                    return;
                                _this._lanterns.unshift(_this._lanternSys[this.tag]);
                                _this.onLantern();
                            }, 60 * _this._lanternSys[this.tag]["interval"]);

                            LANTERN.sysTimes[this.tag] = Cache.getServerTime();   // 记录当前时间

                        }, lanterns[i]["from"] * 1000 - time_now);    // 等待走马灯开始
                        _this.addChild(node);

                    } else if (isHad)
                    {
                        var node = cc.Node.create();
                        node.tag = lanterns[i].id;

                        var time = Math.abs(Cache.getServerTime() - LANTERN.sysTimes[node.tag]) % (60 * lanterns[i]["interval"]);

                        node.scheduleOnce(function() {
                            if (!_this._lanternSys[this.tag]) { this.removeFromParent(true); return; }   // J418: thông báo đã bị gỡ
                            _this._lanterns.unshift(_this._lanternSys[this.tag]);
                            _this.onLantern();

                            // 等待走马灯开始后 正常计算间隔
                            this.schedule(function() {
                                if (!_this._lanternSys[this.tag]) { this.unscheduleAllCallbacks(); this.removeFromParent(true); return; }   // J418
                                if (Cache.getServerTime() > _this._lanternSys[this.tag]["to"] * 1000 || Cache.getServerTime() < _this._lanternSys[this.tag]["from"] * 1000)
                                    return;
                                _this._lanterns.unshift(_this._lanternSys[this.tag]);
                                _this.onLantern();
                            }, 60 * _this._lanternSys[this.tag]["interval"]);

                            LANTERN.sysTimes[this.tag] = Cache.getServerTime();   // 记录当前时间

                        }, time);       // 上次走马灯开始 继续时间
                        _this.addChild(node);
                        sysTimes[node.tag] = LANTERN.sysTimes[node.tag];

                    } else
                    {
                        this._lanterns.unshift(lanterns[i]);

                        var node = cc.Node.create();
                        node.tag = lanterns[i].id;
                        node.schedule(function() {
                            if (!_this._lanternSys[this.tag]) { this.unscheduleAllCallbacks(); this.removeFromParent(true); return; }   // J418
                                if (Cache.getServerTime() > _this._lanternSys[this.tag]["to"] * 1000 || Cache.getServerTime() < _this._lanternSys[this.tag]["from"] * 1000)
                                return;
                            _this._lanterns.unshift(_this._lanternSys[this.tag]);
                            _this.onLantern();
                        }, 60 * lanterns[i]["interval"]);
                        sysTimes[node.tag] = Cache.getServerTime();   // 记录当前时间

                        _this.addChild(node);
                    }
                }
            }

            LANTERN.sysTimes = [];
            LANTERN.sysTimes = sysTimes;
            this.onLantern();
        }, this);
        Netty.shared().sendPackage(SVRCMD.LanternInfo, []);

        // 时时动态
        EventDispatcher.shared().addListener(SVRCMD.Lantern, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var lantern = data.data["lantern"];
            // 系统消息，加入 this._lanternSys
            if (lantern["type"] == LANTERN.TYPE_SYSTEM)
            {
                // Khoá theo id (không phải push theo thứ tự): LanternInfo xoá node theo
                // getChildByTag(id) nên khoá mảng phải trùng tag của node.
                this._lanternSys[lantern.id] = lantern;

                var time_now = Cache.getServerTime();
                if (time_now <= lantern["to"] * 1000)
                {        // 在结束时间之前

                    if (time_now < lantern["from"] * 1000)
                    {   // 在开始时间之前
                        var node = cc.Node.create();
                        node.tag = lantern.id;
                        node.scheduleOnce(function() {
                            if (!_this._lanternSys[this.tag]) { this.removeFromParent(true); return; }   // J418: thông báo đã bị gỡ
                            _this._lanterns.unshift(_this._lanternSys[this.tag]);
                            _this.onLantern();

                            // 等待走马灯开始后 正常计算间隔
                            this.schedule(function() {
                                if (!_this._lanternSys[this.tag]) { this.unscheduleAllCallbacks(); this.removeFromParent(true); return; }   // J418
                                if (Cache.getServerTime() > _this._lanternSys[this.tag]["to"] * 1000 || Cache.getServerTime() < _this._lanternSys[this.tag]["from"] * 1000)
                                    return;
                                _this._lanterns.unshift(_this._lanternSys[this.tag]);
                                _this.onLantern();
                            }, 60 * _this._lanternSys[this.tag]["interval"]);

                            LANTERN.sysTimes[this.tag] = Cache.getServerTime();   // 记录当前时间

                        }, lantern["from"] * 1000 - time_now);
                        _this.addChild(node);
                    } else
                    {
                        this._lanterns.unshift(lantern);

                        var node = cc.Node.create();
                        node.tag = lantern.id;
                        node.schedule(function() {
                            if (!_this._lanternSys[this.tag]) { this.unscheduleAllCallbacks(); this.removeFromParent(true); return; }   // J418
                                if (Cache.getServerTime() > _this._lanternSys[this.tag]["to"] * 1000 || Cache.getServerTime() < _this._lanternSys[this.tag]["from"] * 1000)
                                return;
                            _this._lanterns.unshift(_this._lanternSys[this.tag]);
                            _this.onLantern();
                        }, 60 * lantern["interval"]);
                        LANTERN.sysTimes[node.tag] = Cache.getServerTime();   // 记录当前时间

                        _this.addChild(node);

                        _this.onLantern();
                    }
                }
            } else
            {
                // 大转盘 排除自己
                if (lantern.type != LANTERN.TYPE_TAKE_REWARD || lantern.params[2] != gamePlayer.id)
                {
                    this._lanterns.push(lantern);
                    this.onLantern();
                }
            }
        }, this);
    },

    // 跑马灯播放中
    onLantern: function() {
        while (this._lanterns.length > 0 && !this._lanterns[0]) this._lanterns.shift();   // J418: thông báo đã bị gỡ
        if (this._isLanterning || this._lanterns.length <= 0)
            return;

        var lantern = this._lanterns.shift();

        this._isLanterning = true;
        this._lantern_floor.visible = true;

        var node = cc.Node.create();
        var ww = 0;     // 总长度
        var fs = 26;    // 字体大小
        var speed = 100;// 速度

        var mask = this._lantern_mask;

        var txt_1 = null;
        var txt_2 = null;
        var txt_3 = null;
        var txt_4 = null;
        var txt_5 = null;
        var txt_6 = null;

        switch (lantern.type)
        {
            case LANTERN.TYPE_SYSTEM:
                var msgs = this.getSysMsg(lantern.msg);
                if (msgs.length > 0)
                {
                    var txts = [];
                    ww = WINSIZE.width - 400;
                    for (var i in msgs)
                    {
                        if (i == 0)
                        {
                            txts[i] = NumUnit.initLabel(0, 0, node, fs, msgs[i].text, msgs[i].color, null, 0, 0, 0);
                        } else
                        {
                            txts[i] = NumUnit.initLabel(txts[i - 1].x + txts[i - 1].getContentSize().width, 0, node, fs, msgs[i].text, msgs[i].color, null, 0, 0, 0);
                        }
                        ww += txts[i].getContentSize().width;
                    }
                } else
                {
                    txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.msg, cc.color.BLACK, null, 0, 0, 0);
                    ww = txt_1.getContentSize().width + WINSIZE.width - 400;
                }
                break;
            case LANTERN.TYPE_NINJA_FIGHT:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, LANSTR.congratulation, cc.color.BLACK, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, " " + LANSTR.overcrusade, cc.color.BLACK, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_BOX:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                var box_name = (Config.box[lantern.params[1]] && Config.box[lantern.params[1]].name) || ""
                var eqiup_name = (Config.equip[lantern.params[2]] || Config.equip[lantern.params[2]].name) || ""
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, cc.formatStr(LANSTR.buyboxgetequip, box_name), cc.color.YELLOW, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, eqiup_name, gameColor.purple, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_SHOP_ITEM:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, LANSTR.congratulation, cc.color.BLACK, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, " " + LANSTR.zai + lantern.params[1] + LANSTR.zhongbuy + " ", cc.color.BLACK, null, 0, 0, 0);
                txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, lantern.params[2], gameColor.purple, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + txt_4.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_BEAST:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, LANSTR.congratulation, cc.color.BLACK, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, " " + LANSTR.de + " ", cc.color.BLACK, null, 0, 0, 0);
                txt_4 = NumUnit.initLabel(txt_3.x + txt_2.getContentSize().width, 0, node, fs, lantern.params[1], gameColor.purple, null, 0, 0, 0);
                txt_5 = NumUnit.initLabel(txt_4.x + txt_4.getContentSize().width, 0, node, fs, " " + LANSTR.jihuo + " ", cc.color.BLACK, null, 0, 0, 0);
                txt_6 = NumUnit.initLabel(txt_5.x + txt_5.getContentSize().width, 0, node, fs, lantern.params[2], gameColor.purple, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + txt_4.getContentSize().width + txt_5.getContentSize().width + txt_6.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_ARENA_RANK:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, LANSTR.congratulation, cc.color.BLACK, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, " " + LANSTR.pkrankupto + " ", cc.color.BLACK, null, 0, 0, 0);
                txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, " " + LANSTR.di + lantern.params[1] + LANSTR.ming, gameColor.purple, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + txt_4.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_ARENA_LOST:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, " " + LANSTR.atpkpkyou, cc.color.BLACK, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_PLAYER_SAY:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, "[" + (lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0]) + "]", gameColor.say_blue, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, " " + LANSTR.sayall, gameColor.say_red, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, lantern.msg, gameColor.say_blue, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_BUY_HERO:
                var heroName = (Config.hero[lantern.params[1]] && Config.hero[lantern.params[1]].name) || ""
                txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.buyboxgethero, cc.color.BLACK, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, heroName, gameColor.purple, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_CALL_HERO:
                var heroName = (Config.hero[lantern.params[1]] && Config.hero[lantern.params[1]].name) || ""
                txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.getheroformine, cc.color.BLACK, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, heroName, gameColor.purple, null, 0, 0, 0);
                txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, LANSTR.iscongratulation, cc.color.BLACK, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + txt_4.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_ARENA_WIN:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.inpkalotof, cc.color.BLACK, null, 0, 0, 0);
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, lantern.params[1], gameColor.purple, null, 0, 0, 0);
                txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, LANSTR.winliantostop, cc.color.BLACK, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + txt_4.getContentSize().width + WINSIZE.width - 400;
                break;
            case LANTERN.TYPE_TAKE_REWARD:
                txt_1 = NumUnit.initLabel(0, 0, node, fs, lantern.params[0] == "" ? LANSTR.nonameteam : lantern.params[0], cc.color.YELLOW, null, 0, 0, 0);
                var str_reward = lantern.params[3] == LANTERN.REWARD_ZUAN ? LANSTR.intakereward : LANSTR.intaketree;
                txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, str_reward, cc.color.BLACK, null, 0, 0, 0);
                var str = this.getRewardIntro(lantern.params[1], lantern.params[4])
                txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, str, gameColor.purple, null, 0, 0, 0);
                ww = txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + WINSIZE.width - 400;
                break;
        }

        node.setPosition(mask.width, mask.height / 2);
        mask.addChild(node);

        var time = ww / speed;
        var move = cc.MoveBy.create(time, cc.p(-ww, 0));
        var callFun = cc.CallFunc.create(function() {
            node.removeFromParent();
            node = null;
            this._isLanterning = false;
            this._lantern_floor.visible = false;
            this.onLantern();
        }, this);
        node.runAction(cc.Sequence.create(move, callFun));
    },


    // Tên một dòng thưởng (số hiệu ActiveItem) — MỘT bảng tra ở Activity.getRewardName, dùng chung với
    // mọi màn danh sách thưởng (bug #125: mỗi màn tự tra một kiểu ⇒ ô thưởng in "undefined").
    getRewardIntro: function(itemId, item_type) {
        return Activity.getRewardName({ type: item_type || ActiveItem.TYPE_ITEM, item_id: itemId }, "active");
    },


    // 获取系统走马灯消息
    getSysMsg: function(str) {
        var msgs = [];

        if (!str || str.length <= 0)
            return msgs;

        var intros = str.split(";");

        for (var i in intros)
        {
            var intro = intros[i];
            var color = cc.color.BLACK;

            var isColor = false;
            if (intro.indexOf("<") == 0 && intro.lastIndexOf(">") == intro.length - 1)
            {
                var num = intro.slice(1, 3);
                isColor = true;
                switch (num)
                {
                    case "01":
                        color = cc.color.BLUE;
                        break;
                    case "02":
                        color = gameColor.purple2;
                        break;
                    case "03":
                        color = cc.color.RED;
                        break;
                    case "04":
                        color = gameColor.orange;
                        break;
                    default:
                        color = cc.color.BLACK;
                        isColor = false;
                        break;
                }
            }

            msgs[i] = {};
            if (isColor)
            {
                msgs[i].text = intro.slice(3, intro.length - 1);
            } else
            {
                msgs[i].text = intro;
            }
            msgs[i].color = color;
        }

        return msgs;
    },

    fightVideoEndView: function() {
        var layer = new PkVideoEndView();
        this.addChild(layer, 900);
    },

    // 聊天
    openChatView: function() {
        if (!this.isOpenChat)
        {
            var binUnion = false;
            EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    Loading.remove();
                    return;
                }

                if (data.data.playerGroup)
                {   // 判断是否在公会
                    binUnion = true;
                }
                Netty.shared().sendPackage(SVRCMD.BlackList, []);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);

            EventDispatcher.shared().addListener(SVRCMD.BlackList, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BlackList);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                this.btn_chat.setNormalImage(cc.Sprite.create(ChatRes.chat_back_up));
                this.btn_chat.setSelectedImage(cc.Sprite.create(ChatRes.chat_back_down));
                this.btn_chat.initWithCallback(null);   // 防止重复触发

                this.chatView = new ChatView(this, data.data.blacks, binUnion);
                this.chatView.setPosition(-this.chatView.width / 2 + 6, this.btn_chat.height / 2);
                this.btn_chat.addChild(this.chatView, 2);

                this.menu_chat.setLocalZOrder(tagMain.DROP_MENU + 1);

                var action1 = cc.MoveTo.create(0.3, cc.p(this.chatView.width + this.btn_chat.width / 2 - 6, this.btn_chat.y));
                var _this = this;
                if (_this.mark_chat) {
                    _this.mark_chat.setVisible(false);
                }
                this.btn_chat.runAction(cc.Sequence.create(action1, cc.CallFunc.create(function() {
                    _this.chatView.getChatViewData();
                }, this)));

                this.isOpenChat = true;
            }, this);
        }
        else
        {
            this.btn_chat.setNormalImage(cc.Sprite.create(ChatRes.chat_up));
            this.btn_chat.setSelectedImage(cc.Sprite.create(ChatRes.chat_down));

            var action2 = cc.MoveTo.create(0.3, cc.p(this.btn_chat.width / 2, this.btn_chat.y));
            var _this = this;
            this.btn_chat.runAction(cc.Sequence.create(action2, cc.CallFunc.create(function() {
                if (_this.chatView)
                {
                    _this.chatView.removeFromParent(true);
                    _this.chatView = null;
                }
                _this.menu_chat.setLocalZOrder(tagMain.PLAYER_ICON);
                _this.btn_chat.initWithCallback(_this.openChatView.bind(_this));
            }, this)));

            this.isOpenChat = false;
        }
    },

    // 红点标记 活动
    updateActivityGet: function() {

        var activitys = [];
        var activityShows = [];

        EventDispatcher.shared().addListener(SVRCMD.GetAllEvents, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllEvents);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var events = data.data["events"];
            for (var i in events)
            {
                if (events[i].length <= 0)
                    continue;

                var arr = [];
                for (var j in events[i])
                {
                    var act = new Activity(events[i][j]);
                    if (!arr[act.kind])
                    {
                        arr[act.kind] = [];
                    }
                    arr[act.kind].push(act);
                }
                for (var k in arr)
                {
                    activitys.push(arr[k]);
                }
            }

            EventDispatcher.shared().addListener(SVRCMD.GetAllEventsProcess, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllEventsProcess);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    Loading.remove();
                    return;
                }

                var list = data.data["process_list"];
                var process = {};
                for (var m = 0; m < list.length; m++)
                {
                    var event_id = list[m]["event_id"];
                    if (!process[event_id])
                        process[event_id] = [];
                    process[event_id].push(list[m]);
                }

                for (var i in activitys)
                {
                    var isNow = false;      // 当前活动
                    for (var j = 0; j < activitys[i].length; j++)
                    {
                        var id = activitys[i][j].id;
                        var pross = process[id];
                        if (!pross)
                            continue;

                        for (var k = 0; k < pross.length; k++)
                        {
                            if (pross[k]["player_id"] == gamePlayer.id)
                            {
                                activitys[i][j].has_received = pross[k]["has_received"];
                            }

                            if (activitys[i][j].is_global == 1)
                            {
                                if (pross[k].player_id == 0)
                                {
                                    activitys[i][j].process = pross[k]["process"];
                                }
                            } else
                            {
                                activitys[i][j].process = pross[k]["process"];
                            }
                        }

                        if (activitys[i][j].types == ActiveView.TYPE_ITEM_EXCHANGE)
                        {
                            if (activitys[i][j].process < activitys[i][j].exchange_times)
                            {
                                isNow = true;
                            }
                        } else if (activitys[i][j].has_received == 0)
                        {
                            isNow = true;
                        }

                        if (!isNow)
                            continue;
                        activityShows.push(activitys[i][j]);
                        break;
                    }
                    // 服务器未发
                    if (!isNow && activitys[i][0].process == 0)
                    {
                        activityShows.push(activitys[i][0]);
                    }
                }

                // 可领红点 判断
                for (var i in activityShows)
                {
                    if (activityShows[i].types == ActiveView.TYPE_ITEM_EXCHANGE)
                    {
                        if (gamePlayer.vip_lv >= activityShows[i].exchange_vip)
                        {
                            var cannot = false;
                            for (var k in activityShows[i].items_count)
                            {
                                var pro = Activity.getProcess(activityShows[i].items_count[k]);
                                if (!pro)
                                {
                                    cannot = true;
                                    break;
                                }
                            }
                            if (!cannot)
                            {
                                this.mark_active.visible = true;
                                return;
                            }
                        }
                    } else if (activityShows[i].types == ActiveView.TYPE_ZUAN_PAN)
                    {   // 转盘
                        this.mark_active.visible = true;
                        return;
                    } else
                    {
                        var arr = activityShows[i].conditions.split(",");
                        var condition = arr[0];
                        if (activityShows[i].process >= condition)
                        {
                            if (activityShows[i].types == ActiveView.TYPE_LOGIN_DAYS && gamePlayer.team_lv < arr[1])
                            {
                                continue;
                            } else if (activityShows[i].types == ActiveView.TYPE_VIP_REWARD && gamePlayer.vip_lv < arr[1])
                            {
                                continue;
                            }

                            this.mark_active.visible = true;
                            return;
                        }
                    }
                }
                this.mark_active.visible = false;
            }, this);

            Netty.shared().sendPackage(SVRCMD.GetAllEventsProcess, []);
        }, this);

        Netty.shared().sendPackage(SVRCMD.GetAllEvents, []);
    },

    // 签到
    goSignIn: function() {
        var signIn = new SignInView();
        this.addChild(signIn, tagMain.ABOARD_LAYER);
    },

    // 首充礼包
    goGift: function() {
        var gift = new GiftView();
        this.addChild(gift, tagMain.ABOARD_LAYER);
    },

    // 升级礼包数据刷新
    eventLvReward: function() {
        this.updateLvReward();

        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.GetLvRewardInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            if (data.data)
                _this._gots = data.data;
            else
                _this._gots = [];
            _this.updateLvReward();

        }, Delgate.delgate_MainScene);
    },

    // 更新等级奖励信息
    updateLvReward: function() {
        var len = Config.lvReward.length;
        this._lvReward = null;
        this._canGet = false;
        this.btn_lvup.visible = false;

        for (var i = 0; i < len; i++)
        {
            var config = this._lvReward = Config.lvReward[i];
            if (gamePlayer.team_lv < config.lv)
            {        // 当前等级 < 需求等级
                this.btn_lvup.visible = false;          //始终屏蔽等级礼包
                break;
            } else if (!this._gots[config.id])
            {         // 可以领取
                this._canGet = true;
                this.btn_lvup.visible = false;
                if (GameGuideStep > 11 || GameGuideStep == 10 || GameGuideStep == 8)
                    this.goLvUp();
                break;
            }
        }
    },

    // 升级礼包
    goLvUp: function() {
        if (!this._lvReward)
            return;
        if (!gamePlayer.lvCanOpen)
            return;

        gamePlayer.lvCanOpen = false;
        var gift = new LvGiftView(this._lvReward, this._canGet);
        this.addChild(gift, tagMain.ABOARD_LAYER);
    },

    // 活动
    goActivity: function() {
        var active = new ActiveView();
        this.addChild(active, tagMain.ABOARD_LAYER);
    },

    // 买金币
    buyGold: function() {
        if (this.isOpenChat)
        {
            this.openChatView();
        }
        var shop = new ShopGold();
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 买体力
    buySp: function() {
        if (this.isOpenChat)
        {
            this.openChatView();
        }
        var shop = new ShopSp();
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 买钻石
    buyStone: function() {
        if (this.isOpenChat)
        {
            this.openChatView();
        }
        var shop = new ShopStone();
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 商店
    goShopNinja: function() {
        var shop = new ShopNinja(ShopType.SHOP_NINJA, ConfigGoods2.ID_SHOP_NINJA);
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 忍者学院
    goSchool: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.SCHOOL_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.SCHOOL_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var school = new SchoolView();
        this.addChild(school, tagMain.ABOARD_LAYER);
    },

    // 秘宝
    goTreasureBox: function() {
        var shop = new TreasureBoxView(this.main_area);
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 主线任务
    goFightArea: function() {
        var layer = new MapMainLayer(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 竞技场
    goPkArea: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.ARENA_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.ARENA_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var layer = new ArenaModeView(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 影之竞技场
    goShadowPkArea: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.DARK_ARENA_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.DARK_ARENA_OPEN_LV + LANSTR.jiopen);
            return;
        }
        if (gamePlayer.getHeros.length < 15)
        {
            NumUnit.prompts(LANSTR.MainScene_ownbuzu15ming);
            return;
        }
        var layer = new ShadowView(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    goCossShadow: function()
    {
        // if (gamePlayer.team_lv < ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV)
        // {
        //     NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV + LANSTR.jiopen);
        //     return;
        // }
        // if (gamePlayer.getHeros.length < 15)
        // {
        //     NumUnit.prompts(LANSTR.MainScene_ownbuzu15ming);
        //     return;
        // }
        // var layer = new CrossShadowMainView(this);
        // this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
        var layer = new CrossBattleChoose(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 狩猎森林
    goTrain: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.SHOULIE_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.SHOULIE_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var layer = new TrainMainLayer(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 忍者试炼
    goTrials: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var layer = new TrialsMainLayer(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 尾兽讨伐
    goBeast: function() {
        cc.log("尾兽讨伐++++++++++++++++");
        if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_FIGHT_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.BEAST_FIGHT_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var layer = new BeastMain(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 信箱
    goEmail: function() {
        var layer = new MailView();
        this.addChild(layer, tagMain.ABOARD_LAYER);
    },

    // 尾兽
    goMonster: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.BEAST_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var layer = new TailsUpgrade();
        this.addChild(layer, tagMain.ABOARD_LAYER);
    },

    // 公会
    goUnion: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.GROUP_OPEN_LV + LANSTR.jiopen);
            return;
        }
        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var union = new UnionView(data.data);
            this.addChild(union, tagMain.ABOARD_LAYER);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);
    },

    // 神秘商人
    goMystery: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var shop = new ShopNinja(ShopType.SHOP_MYSTERY, ConfigGoods2.ID_SHOP_MYSTERY);
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 博人商店
    goBoRen: function() {
        if (gamePlayer.team_lv < 90)
        {
            NumUnit.prompts(LANSTR.teamlevelto + 90 + LANSTR.jiopen);
            return;
        }
        var shop = new ShopBoRen();
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 忍者任务
    goMission: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.TASK_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.TASK_OPEN_LV + LANSTR.jiopen);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.TaskInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.TaskInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var mission = new MissionView(data.data);
            this.addChild(mission, tagMain.ABOARD_LAYER);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.TaskInfo, []);
    },

    // 六道商人
    goLiudao: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var shop = new ShopNinja(ShopType.SHOP_NINJA, ConfigGoods2.ID_SHOP_NINJA);
        this.addChild(shop, tagMain.ABOARD_LAYER);
    },

    // 忍者据点
    goMineral: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.TREASURE_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.TREASURE_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
            return;
        }
        var layer = new MineralView();
        this.addChild(layer, tagMain.ABOARD_LAYER);
    },

    // 失落之塔
    goLostTower: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.TOWER_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.TOWER_OPEN_LV + LANSTR.jiopen);
            return;
        }

        var layer = new LostTowerChooseView(this);
        this.addChild(layer, tagMain.ABOARD_LAYER);
    },

    // 普通失落之塔
    goCommonTower : function()
    {
        var curLayerData = null;
        EventDispatcher.shared().addListener(SVRCMD.PlayerTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            curLayerData = data.data;
            if (data.data.tower.cur_layer > 1)
            {
                // 为了获取上一层宝箱是否开启过
                if (data.data.layer.has_pass == 1 && data.data.layer.layer == 35)
                    Netty.shared().sendPackage(SVRCMD.GetTowerLayer, [35]);
                else
                    Netty.shared().sendPackage(SVRCMD.GetTowerLayer, [(data.data.tower.cur_layer - 1)]);
            } else
            {
                Loading.remove();
                var layer = new LostTowerView(data.data, true, true, null);
                this.addChild(layer, tagMain.ABOARD_LAYER);
            }
        }, this);

        Loading.add(LANSTR.Loading_txt, 0.1);
        Netty.shared().sendPackage(SVRCMD.PlayerTowerInfo, []);

        EventDispatcher.shared().addListener(SVRCMD.GetTowerLayer, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetTowerLayer);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var isshow = false;  // 是否显示守关英雄
            var bopen = false;   // 是否已开启过宝箱
            if (data.data.layer.box_1_id == 0 || data.data.layer.box_2_id == 0
                || data.data.layer.box_3_id == 0 || data.data.layer.box_4_id == 0)
            {
                isshow = true;
                bopen = true;
            }

            if (curLayerData.layer.has_pass == 1)
            {
                isshow = false;
            }

            var layer = null;
            if (bopen)
            {
                layer = new LostTowerView(curLayerData, isshow, bopen, curLayerData.layer);
            } else
            {
                layer = new LostTowerView(curLayerData, isshow, bopen, data.data.layer);
            }
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this);
    },

    // 无尽
    goWujinTower : function()
    {
        var difficult = Chapter.DIFFICULT_NOENDTOWER_10;

        Loading.add(LANSTR.Loading_txt, 0.1);
        EventDispatcher.shared().removeListener(SVRCMD.NoEndTowerInfo)
        Netty.shared().sendPackage(SVRCMD.NoEndTowerInfo, [difficult]);

         EventDispatcher.shared().addListener(SVRCMD.NoEndTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var layer = new NOEndTowerView(data.data, difficult);
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this);

    },


    // 无尽扩展
    goWujinTowerEX : function()
    {
        var difficult = NOEndTowerView.SelectDiffcult;

        Loading.add(LANSTR.Loading_txt, 0.1);
        EventDispatcher.shared().removeListener(SVRCMD.NoEndTowerInfo)
        Netty.shared().sendPackage(SVRCMD.NoEndTowerInfo, [difficult]);

         EventDispatcher.shared().addListener(SVRCMD.NoEndTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var layer = new NOEndTowerView(data.data, difficult);
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this);
    },

    // 忍界争霸
    goWorld: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.NINJA_FIGHT_OPEN_LV + LANSTR.jiopen);
            return;
        }
        var layer = new ExpeditionMainLayer(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    // 玩家信息
    showPlayer: function() {
        cc.log("showPlayer");
        var aboardView = new AboardView(this);
        this.addChild(aboardView, tagMain.ABOARD_LAYER);
    },

    // 伙伴
    clickNinja: function() {
        cc.log("clickNinja");
        if (this.tag_select == this.TYPE_NINJA)
            return;

        this.tag_select = this.TYPE_NINJA;
        MainSceneLayer.openDropMenu = this.drop_menu.isOpen;
        this.selectAndRemove();
        var layer = new NinjaMainLayer(this);
        this.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
        this.drop_menu.closeMenu();
    },

    // 背包
    clickBag: function() {
        cc.log("clickBag");
        if (this.tag_select == this.TYPE_BAG)
            return;

        this.tag_select = this.TYPE_BAG;
        MainSceneLayer.openDropMenu = this.drop_menu.isOpen;
        this.selectAndRemove();
        var layer = new BagMainLayer();
        this.addChild(layer, tagMain.BAG_MAIN_LAYER, this.popupTag);
        this.drop_menu.closeMenu();
    },

    // 友情
    clickFriendship: function() {
        cc.log("friendship");
        if (this.tag_select == this.TYPE_PET)
            return;

        this.tag_select = this.TYPE_PET;
        MainSceneLayer.openDropMenu = this.drop_menu.isOpen;
        this.selectAndRemove();

        if (gamePlayer.team_lv < ConfigGlobalVar.FRIEND_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.FRIEND_OPEN_LV + LANSTR.jiopen);
            return;
        }

        var layer = new FriendshipView(this);
        this.addChild(layer, tagMain.ABOARD_LAYER, this.popupTag);
        this.drop_menu.closeMenu();
    },

    // 成就
    clickHonor: function() {
        cc.log("clickHonor");
        if (this.tag_select == this.TYPE_HONOR)
            return;

        this.tag_select = this.TYPE_HONOR;
        MainSceneLayer.openDropMenu = this.drop_menu.isOpen;
        this.selectAndRemove();
        var layer = new HonorMain();
        this.addChild(layer, tagMain.HONOR_MAIN_LAYER, this.popupTag);
        this.drop_menu.closeMenu();
    },

    // 活动
    clickMission: function() {
        cc.log("clickMission");
        if (this.tag_select == this.TYPE_MISSION || !this.drop_menu.isOpen)  // 防止收起菜单也能触发按钮
            return;

        this.tag_select = this.TYPE_MISSION;
        MainSceneLayer.openDropMenu = this.drop_menu.isOpen;
        this.selectAndRemove();
        var layer = new MissionMain();
        this.addChild(layer, tagMain.MISSION_MAIN_LAYER, this.popupTag);
        this.drop_menu.closeMenu();
    },

    // 选中当前按钮 并删除已存在的弹窗
    selectAndRemove: function() {
        this.drop_menu.selectMenu(this.tag_select);

        var popup = this.getChildByTag(this.popupTag);
        if (popup)
        {
            popup.removeFromParent();
            popup = null;
        }

        if (this.isOpenChat)
        {
            this.openChatView();
        }
    },

    // 弹窗全关时，选择为空
    selectNone: function() {
        this.tag_select = this.TYPE_NONE;
        this.drop_menu.selectMenu(this.tag_select);
    },


    updateZhuanPanPos: function() {
        // J469: hàng icon dựng MỘT lần ngay khi vào làng, không chờ dữ liệu vòng quay (có lúc > 10 s) và KHÔNG xoá dựng lại
        // (xoá cả hàng giữa update huỷ spine đang chạy ⇒ đứng hình). Dữ liệu về ⇒ chỉ thêm MEDAL/Facebook.
        if (!this.zhuangPanMenu)
        {
            var row = cc.Menu.create();
            this.addChild(row, tagMain.PLAYER_ICON);
            row.setPosition(this.btn_gift.x + (this.btn_gift.isVisible() ? 105 : 0), this.btn_gift.y);
            this.zhuangPanMenu = row;
        }

        if (this._isLoadZhuanPan || !ActivityDataManager.instance().isGetDataDone()) { return }

        var menu_player = this.zhuangPanMenu;
        // vòng quay hết hạn (goItemZhuan) ⇒ gỡ riêng nút cũ của đợt trước
        var olds = this._zhuanItems || [];
        for (var oi = 0; oi < olds.length; oi++) olds[oi].removeFromParent(false);
        var before = menu_player.getChildren().slice();
        // đứng ngay TRƯỚC Battle Pass như thứ tự cũ; UiConfigView.layoutEvents (cùng khung) xếp lại cách đều 105
        var bp = menu_player._battlePassBadge;
        var x = bp ? bp.getPositionX() - 0.9 : 0, step = bp ? 0.3 : 105;
        if (ActivityDataManager.instance().getItemZhuan() ||
            ActivityDataManager.instance().getStoneZhuan() ||
            ActivityDataManager.instance().getGoldZhuan())
        {
            var btn = new cc.MenuItemImage(resPlist.itemZhuan, resPlist.itemZhuan, this.goItemZhuan, this);
            btn._uiKey = "medal"; // J154: khoá 'medal' của cấu hình giao diện (UiConfigView cuối file)
            btn.setPosition(x, 0);
            menu_player.addChild(btn)
            x = x + step
            btn.setScale(0.9)

            // 特效
            var effect = NumUnit.onEffectforever(btn, btn.getContentSize().width / 2, btn.getContentSize().height / 2, "skeleton_main_recharge", "texture_main_recharge", "effect_main_recharge");
            effect.setScale(0.95);
        }

        var fbData = ActivityDataManager.instance().getFaceBookData()
        if(fbData && fbData.facebook_group_url && fbData.facebook_group_url != "")
        {
            var fb_group_btn = new cc.MenuItemImage(resPlist.fbGroup, resPlist.fbGroup, this.openFbGroup, this);
            fb_group_btn.setPosition(x, 0);
            menu_player.addChild(fb_group_btn)
            x = x + step
        }

        if(fbData && fbData.facebook_page_url && fbData.facebook_page_url != "")
        {
            var fb_page_btn = new cc.MenuItemImage(resPlist.fbPage, resPlist.fbPage, this.openFbPage, this);
            fb_page_btn.setPosition(x, 0);
            menu_player.addChild(fb_page_btn)
            x = x + step
        }

        this._zhuanItems = menu_player.getChildren().filter(function(n) { return before.indexOf(n) < 0; });
        this._isLoadZhuanPan = true
    },

    goItemZhuan: function() {
        var target = cc.director.getRunningScene();
        var lotteryData = ActivityDataManager.instance().getItemZhuan() || ActivityDataManager.instance().getGoldZhuan() || ActivityDataManager.instance().getStoneZhuan()

        if (null == lotteryData || Cache.getServerTime() > lotteryData.to_time * 1000)
        {
            ActivityDataManager.instance().setGoldZhuan(null)
            ActivityDataManager.instance().setStoneZhuan(null)
            ActivityDataManager.instance().setItemZhuan(null)
            this._isLoadZhuanPan = false
            NumUnit.prompts(LANSTR.error_42003);
            return
        }

        var layer = new LotteryView(lotteryData);
        target.addChild(layer);
    },

    openFbGroup: function()
    {
        var fbData = ActivityDataManager.instance().getFaceBookData()
        if(fbData && fbData.facebook_group_url && fbData.facebook_group_url != "")
        {
            Netty.shared().openWebView(fbData.facebook_group_url, "fb_group");
        }
    },

    openFbPage: function()
    {
        var fbData = ActivityDataManager.instance().getFaceBookData()
        if(fbData && fbData.facebook_page_url && fbData.facebook_page_url != "")
        {
            Netty.shared().openWebView(fbData.facebook_page_url, "fb_page");
        }
    },

    onExit: function() {
        juggler.purge();
        cc.eventManager.removeListener(this);
        if (this.layer_top)
            cc.eventManager.removeListener(this.layer_top);
        if (this._sp_floor)
            cc.eventManager.removeListener(this._sp_floor);
        cc.audioEngine.stopMusic(false);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_MainScene);
        EventDispatcher.shared().removeListenerByDelgate(this);
        Loading.removeRes(res_main);
        cc.eventManager.removeAllListeners();
        this._super();
    }
});

var MainScene = cc.Scene.extend({
    onEnter: function() {
        this._super();
        try { if (typeof LoginHeal !== "undefined") LoginHeal.ok(); } catch (eH) {}   // J425: vào làng = đăng nhập ổn
        if (cc.sys.isNative)
        {
            dgb.Cocos2dxFactory.destroyInstance();
        }
        SoundManager.playMusic(res.mainbgm);

        var layer = new MainSceneLayer();
        this.addChild(layer);
    },

    cleanup: function() {
        cc.eventManager.removeAllListeners();
        this._super();
    }
});

// 聊天窗口当前选中的页签
MainSceneLayer.chatSelectTable = 0;
MainSceneLayer.lsvUnread = false;   // J434: có tin Liên SV chưa xem (chấm đỏ nút chat + tab Liên SV)
MainSceneLayer.lsvViewing = false;  // J434b: tab Liên SV đang hiện (ChatLsvView) ⇒ tin mới không tính là chưa xem
MainSceneLayer._lsvCheckedFor = 0;  // J434b: nhân vật đã hỏi LsvChatHistory lúc đăng nhập

// 私聊对象名字
MainSceneLayer.chatPrivateName = "";
// 私聊对象id
MainSceneLayer.chatPrivateId = 0;

// 战斗回主界面 关界面不打开 右边菜单
MainSceneLayer.openDropMenu = true;

var LANTERN = {
    TYPE_SYSTEM: 1,      // 系统消息
    TYPE_NINJA_FIGHT: 2, // 忍者争霸战15关通关
    TYPE_BOX: 3,         // 宝箱开出好东西
    TYPE_SHOP_ITEM: 4,   // 商店买到好东西
    TYPE_BEAST: 5,       // xx伙伴激活xx尾 尾兽
    TYPE_ARENA_RANK: 6,  // 进入竞技场前n名
    TYPE_ARENA_LOST: 7,  // xx在竞技场打败你
    TYPE_PLAYER_SAY: 8,  // 玩家喊话
    TYPE_BUY_HERO: 9,    // 抽取到强力英雄
    TYPE_CALL_HERO: 10,  // 召唤到强力英雄
    TYPE_ARENA_WIN: 11,  // 竞技场连胜
    TYPE_TAKE_REWARD: 12// xx抽奖 抽到xx
};

LANTERN.REWARD_ZUAN = 1;    // 大转盘
LANTERN.REWARD_TREE = 2;    // 摇钱树

LANTERN.sysTimes = [];  // 系统走马灯间隔时间数据

/* DEV-only Battle Pass overlay, appended to MainScene.js by the experimental APK builder. */
var BattlePassDevView = BaseLayer.extend({
    ctor:function(){
        this._super();
        this._page=0;
        this._missionPage=0;
        this._tab='rewards';
        this._pending=false;
        this._data=null;
        this._message='Đang tải Battle Pass…';
        this._root=null;
        this.render();
        this.request('BattlePassInfo',[]);
    },
    request:function(cmd,args){
        if(this._pending)return;
        this._pending=true;
        var self=this;
        EventDispatcher.shared().removeListenerByDelgate(this,cmd);
        EventDispatcher.shared().addListener(cmd,function(command,pkg){
            EventDispatcher.shared().removeListenerByDelgate(self,cmd);
            self._pending=false;
            if(pkgReader.getPkgError(pkg)){
                self._message=(pkg.error && pkg.error.msg) || 'Không thực hiện được. Vui lòng thử lại sau.';
            }else{
                self._data=pkg.data;
                self._message='';
            }
            self.render();
        },this);
        Netty.shared().sendPackage(cmd,args);
        this.scheduleOnce(function(){
            if(self._pending){
                self._pending=false;
                self._message='Chờ phản hồi quá lâu. Bấm Làm mới để thử lại.';
                self.render();
            }
        },12);
    },
    rect:function(parent,x,y,w,h,color,border){
        var n=cc.DrawNode.create(),c=color||[30,10,9],radius=Math.min(8,h/2,w/2),points=[];
        for(var corner=0;corner<4;corner++){
            var cx=corner===0||corner===3?x+w-radius:x+radius;
            var cy=corner<2?y+h-radius:y+radius;
            for(var step=0;step<=6;step++){
                var angle=(corner*90+step*15)*Math.PI/180;
                points.push(cc.p(cx+radius*Math.cos(angle),cy+radius*Math.sin(angle)));
            }
        }
        var bc = border ? cc.color(215,165,70,220) : cc.color(0,0,0,0);
        n.drawPoly(points,cc.color(c[0],c[1],c[2],255),border?1.2:0,bc);
        parent.addChild(n);
        return n;
    },
    text:function(parent,text,x,y,size,color,align){
        var l=cc.LabelTTF.create(String(text),'Arial',size);
        l.setPosition(x,y);
        var c = color || [255,245,215];
        l.setColor(cc.color(c[0],c[1],c[2]));
        if(align==='left') l.setAnchorPoint(0,0.5);
        else if(align==='right') l.setAnchorPoint(1,0.5);
        else l.setAnchorPoint(0.5,0.5);
        if(l.enableStroke) l.enableStroke(cc.color(30,10,5), 2);
        parent.addChild(l);
        return l;
    },
    art:function(parent,file,x,y,w,h){
        var sprite=cc.Sprite.create('res/battlepass_dev/'+file);
        sprite.setPosition(x+w/2,y+h/2);
        // The texture may still be loading (size 0 would give an Infinity scale): fit once it is ready.
        var fit=function(){var size=sprite.getContentSize();if(size.width&&size.height)sprite.setScale(Math.min(w/size.width,h/size.height));};
        if(sprite.textureLoaded())fit();else{sprite.setScale(0);sprite.addEventListener('load',fit);}
        parent.addChild(sprite);
        return sprite;
    },
    purchase:function(kind){
        var d=this._data,e=d&&d.entitlements;
        if(kind==='premium'&&d&&d.premium){
            this._message='Bạn đã mở khóa cao cấp.';
            this.render();
            return;
        }
        if(kind==='premium'){
            this.request('BattlePassRedeem',['premium']);
            return;
        }
        if(e&&e.xp_uses<=0){
            this._message='Hết lượt +500 EXP hôm nay ('+(e.xp_daily||3)+'/'+(e.xp_daily||3)+'). Quay lại sau 05:00.';
            this.render();
            return;
        }
        var self=this;
        var popup=NumUnit.confirm('Tốn '+((e&&e.xp_cost)||300)+' Kim cương để nhận +500 EXP?\nCòn '+(e?e.xp_uses:0)+' lượt hôm nay.',function(){self.request('BattlePassRedeem',['xp']);},true);
        popup.setLocalZOrder(10000);
    },
    btn:function(parent,kind,label,x,y,w,h,fn,opts){
        opts=opts||{};
        var n=cc.Node.create();
        n.setPosition(x,y);
        parent.addChild(n);

        var up=UiRes.button_middle_up, down=UiRes.button_middle_down;
        if(kind==='close'){
            up=UiRes.button_close_up;
            down=UiRes.button_close_down;
        }else if(kind==='tab_active'){
            up=UiRes.button_middle_choose;
            down=UiRes.button_middle_choose;
        }else if(kind==='tab_inactive'){
            up=UiRes.button_middle_down;
            down=UiRes.button_middle_down;
        }else if(kind==='gold'){
            up=UiRes.button_middle_up;
            down=UiRes.button_middle_down;
        }else if(kind==='yellow'){
            up=UiRes.button_yellow_up;
            down=UiRes.button_yellow_down;
        }else if(kind==='blue'){
            up=UiRes.button_blue_up;
            down=UiRes.button_blue_down;
        }else if(kind==='arrow_left'){
            up=UiRes.button_arrow_left;
            down=UiRes.button_arrow_left;
        }else if(kind==='arrow_right'){
            up=UiRes.button_arrow_right;
            down=UiRes.button_arrow_right;
        }

        var item=new cc.MenuItemImage(up,down,function(){
            if(!this._pending && fn) fn.call(this);
        },this);
        var size=item.getContentSize();
        if(w&&h){
            item.setScaleX(w/size.width);
            item.setScaleY(h/size.height);
        }else if(w){
            item.setScale(w/size.width);
        }
        var menu=cc.Menu.create(item);
        menu.setPosition(0,0);
        n.addChild(menu);

        if(label){
            var fsize=opts.fontSize||(h&&h<34?12:15);
            var txt=cc.LabelTTF.create(label,'Arial',fsize);
            var tc=opts.color||[255,248,220];
            txt.setColor(cc.color(tc[0],tc[1],tc[2]));
            var sc=opts.stroke||[50,15,8];
            if(txt.enableStroke) txt.enableStroke(cc.color(sc[0],sc[1],sc[2]), opts.strokeWidth||2);
            n.addChild(txt,1);
        }
        return n;
    },
    button:function(parent,label,x,y,w,h,fn,gold){
        return this.btn(parent, gold?'gold':'blue', label, x, y, w, h, fn);
    },
    render:function(){
        if(this._root) this._root.removeFromParent();
        var root=cc.Node.create(),scale=Math.min(WINSIZE.width/1120,WINSIZE.height/628);
        root.setScale(scale);
        root.setPosition(Math.round((WINSIZE.width-1120*scale)/2),Math.round((WINSIZE.height-628*scale)/2));
        this.addChild(root);
        this._root=root;

        var gold=[255,215,90],white=[255,245,225],muted=[210,185,155],cyan=[140,225,245];
        var data=this._data,level=data?data.level:0,xp=data?data.xp:0,xpPerLevel=data?data.season.xpPerLevel:290;
        var days=data?Math.max(0,Math.ceil((data.season.end-data.now)/86400000)):30;

        // Background with pre-rendered lacquer panels
        this.art(root,'background.png',0,0,1120,628);

        // Header Title & Authentic Red Seal Close Button
        this.text(root,'HÀNH TRÌNH NHẪN GIẢ',560,598,22,gold);
        this.btn(root,'close',null,1084,594,44,44,function(){this.removeFromParent();});

        // Top Tabs: Active Tab with Silver Cloud Scroll Wings
        this.btn(root,this._tab==='rewards'?'tab_active':'tab_inactive','PHẦN THƯỞNG',455,568,155,50,function(){this._tab='rewards';this.render();},{fontSize:15,color:this._tab==='rewards'?[255,245,220]:[200,180,150],stroke:[50,15,8]});
        this.btn(root,this._tab==='missions'?'tab_active':'tab_inactive','NHIỆM VỤ NGÀY',645,568,155,50,function(){this._tab='missions';this.render();},{fontSize:15,color:this._tab==='missions'?[255,245,220]:[200,180,150],stroke:[50,15,8]});

        // ==========================================
        // LEFT CONTAINER: Premium Pass & Info (x=166)
        // ==========================================
        var lx = 166;
        this.text(root,'GÓI CAO CẤP',lx,525,16,gold);
        this.text(root,'Mở khóa toàn bộ 30 cấp quà!',lx,502,11,muted);

        // Season artwork: Will of Fire legacy, separate from the navigation badge.
        this.art(root,'season_fire_legacy.png',lx-75,368,150,115);

        // Season & Level Info
        this.text(root,'MÙA 01: DI SẢN HỎA CHÍ',lx,340,13,gold);
        this.text(root,'CÒN '+days+' NGÀY  ·  30 CẤP',lx,318,11,muted);
        this.text(root,'CẤP HIỆN TẠI: '+level,lx,292,16,white);

        // Small EXP bar in left box
        var expRatio = level>=30?1:(xp%xpPerLevel)/xpPerLevel;
        this.rect(root,lx-95,266,190,10,[20,8,8],false);
        this.rect(root,lx-95,266,190*expRatio,10,[245,185,50],false);
        this.text(root,level>=30?'CẤP TỐI ĐA':(xp%xpPerLevel)+' / '+xpPerLevel+' EXP',lx,250,11,muted);

        // Left Action Buttons: Authentic Cyan Chakra & Gold Bezel Buttons
        this.btn(root,'blue',data&&data.entitlements?'+500 EXP · '+((data.entitlements&&data.entitlements.xp_cost)||300)+' KC ('+data.entitlements.xp_uses+'/'+(data.entitlements.xp_daily||3)+')':'+500 EXP',lx,208,145,46,function(){this.purchase('xp');},{fontSize:(data&&data.entitlements?11:13),stroke:[10,45,80]});
        this.btn(root,'gold',data&&data.premium?'ĐÃ MỞ CAO CẤP':'Mở Gói Cao Cấp',lx,158,165,50,function(){this.purchase('premium');},{fontSize:15,stroke:[70,20,10]});
        this.text(root,(data&&data.premium)?'FULL CẤP 30: 8.700 EXP':'Cần Thẻ tháng vàng để mở Cao cấp',lx,124,10,muted);

        // ==========================================
        // RIGHT CONTAINER: Rewards Track or Missions
        // ==========================================
        if(data){
            if(this._tab==='rewards') this.renderRewards(root,data);
            else this.renderMissions(root,data);
        } else {
            this.text(root,'Đang tải Battle Pass…',690,340,18,muted);
        }
    },
    renderRewards:function(root,d){
        var gold=[255,215,90],muted=[210,185,155],cyan=[140,225,245];
        var level=d.level,xp=d.xp,xpPerLevel=d.season.xpPerLevel||290;

        // Top Progress Header (Clean breathing room under tabs)
        this.text(root,'TIẾN ĐỘ: CẤP '+level+' / 30',335,532,15,gold,'left');
        this.text(root,(level>=30?'8.700 / 8.700':(xp%xpPerLevel)+' / '+xpPerLevel)+' EXP',1065,532,13,cyan,'right');

        // Top Progress Bar
        var barRatio = level>=30?1:Math.min(1, level/30);
        this.rect(root,335,508,730,12,[22,8,8],false);
        this.rect(root,335,508,730*barRatio,12,[245,185,55],false);

        // Timeline dots and Tier numbers (5 tiers per page: 0..4)
        var start = this._page * 5;
        for(var i=0; i<5; i++){
            var tier = start + i + 1;
            var cx = 450 + i * 133;
            var reached = tier <= level;
            // Node dot
            this.rect(root, cx-5, 480, 10, 10, reached ? [245,185,50] : [70,70,75], false);
            // Label
            this.text(root, 'CẤP '+tier, cx, 464, 12, reached ? [255,225,100] : [180,160,140]);

            // Slot Cards: Free (Row 1, y=388) & Premium (Row 2, y=270)
            this.rewardSlot(root, d, tier, 'free', cx, 388);
            this.rewardSlot(root, d, tier, 'premium', cx, 270);
        }

        // Track Row Labels on left
        this.text(root,'MIỄN PHÍ',350,388,12,cyan);
        this.text(root,'CAO CẤP',350,270,12,gold);

        // Bottom Action Bar (y=86)
        this.text(root,'Làm nhiệm vụ ngày để nhận EXP Battle Pass!',335,86,12,muted,'left');

        // Pagination: Authentic Game Arrow Sprites
        this.btn(root,'arrow_left',null,695,86,36,30,function(){this._page=Math.max(0,this._page-1);this.render();});
        this.text(root,'Trang '+(this._page+1)+' / 6',750,86,13,gold);
        this.btn(root,'arrow_right',null,805,86,36,30,function(){this._page=Math.min(5,this._page+1);this.render();});

        // Refresh & Claim All: Authentic Blue and Gold Action Buttons
        this.btn(root,'blue','Làm mới',890,86,105,42,function(){this.request('BattlePassInfo',[]);},{fontSize:14,stroke:[10,45,80]});
        this.btn(root,'gold','Nhận tất cả',1015,86,135,46,function(){this.request('BattlePassClaim',[1,'all']);},{fontSize:15,stroke:[70,20,10]});

        if(this._pending || this._message){
            this.text(root,this._pending?'Đang xử lý…':this._message,690,120,12,cyan);
        }
    },
    rewardSlot:function(root,d,tier,track,cx,cy){
        var premium = track==='premium', reward = d.tiers[tier-1][track], claimed = false;
        for(var c=0; c<d.claims.length; c++){
            if(d.claims[c].tier===tier && d.claims[c].track===track) claimed=true;
        }
        var ready = tier<=d.level && (!premium||d.premium) && !claimed;

        // Slot Frame Sprite (122 x 110) centered at (cx, cy)
        var slotFile = claimed ? 'claimed.png' : (premium ? 'premium.png' : 'free.png');
        this.art(root, slotFile, cx - 61, cy - 55, 122, 110);

        // Item Icon (48 x 48) at (cx, cy + 18). Ảnh tra theo BẢNG SỐ HIỆU THƯỞNG (Activity.getItemIcon,
        // số hiệu ActiveItem như lúc trao quà), không tra Config.item[itemId]: dòng tiền tệ có item_id = 0.
        var iconFile = Activity.getItemIcon(reward, "active");
        if(iconFile){
            try {
                var icon = cc.Sprite.create(iconFile);
                icon.setPosition(cx, cy + 18);
                var size = icon.getContentSize();
                if(size.width && size.height) icon.setScale(Math.min(46/size.width, 46/size.height));
                root.addChild(icon);
            } catch(ignore){}
        }

        // Amount Label at bottom-right of icon
        if(reward.amount > 1){
            this.text(root, '×' + reward.amount, cx + 20, cy + 4, 11, [255,235,160]);
        }

        // Item Name at (cx, cy - 14) — tên tra từ ConfigData/LANSTR theo số hiệu thưởng, KHÔNG đọc
        // `reward.name` (server chỉ gửi type/item_id/amount ⇒ trước đây in "undefined" ở cả 10 ô).
        var name = this.text(root, Activity.getRewardName(reward, "active"), cx, cy - 14, 11, [255,245,225]);
        if(name.getContentSize().width > 105){
            name.setScale(105 / name.getContentSize().width);
        }

        // Action: Clean Golden Claim Button if ready; Sleek Status Badges if locked; No button if claimed
        if(claimed){
            // Already claimed: Handled by claimed.png seal stamp
        } else if(ready){
            this.btn(root, 'yellow', 'NHẬN', cx, cy - 36, 76, 28, function(){
                this.request('BattlePassClaim', [tier, track]);
            }, { fontSize: 13, stroke: [70, 20, 10], strokeWidth: 2 });
        } else if(premium && !d.premium){
            this.rect(root, cx - 36, cy - 45, 72, 18, [30, 10, 8], false);
            this.text(root, 'CHƯA MỞ', cx, cy - 36, 11, [240, 190, 80]);
        } else {
            this.rect(root, cx - 36, cy - 45, 72, 18, [20, 8, 8], false);
            this.text(root, 'CẤP ' + tier, cx, cy - 36, 11, [160, 210, 240]);
        }
    },
    renderMissions:function(root,d){
        // Title & Header info
        this.text(root,'DANH SÁCH NHIỆM VỤ NGÀY',335,535,15,[255,215,90],'left');
        this.text(root,'Tổng cộng: +580 EXP mỗi ngày',1065,535,13,[140,225,245],'right');

        // Scrollable Mission List (ccui.ScrollView)
        var scroll_W = 735, scroll_H = 415;
        var scroll = ccui.ScrollView.create();
        scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scroll.setTouchEnabled(true);
        scroll.setBounceEnabled(true);
        if(scroll.setClippingType && ccui.Layout && ccui.Layout.CLIPPING_SCISSOR){
            scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        }
        scroll.setSize(cc.size(scroll_W, scroll_H));
        scroll.setPosition(332, 110);
        root.addChild(scroll);

        var list = d.missions || [];
        var itemH = 58, itemGap = 8, itemStep = itemH + itemGap;
        var totalH = Math.max(scroll_H, list.length * itemStep + 6);
        scroll.setInnerContainerSize(cc.size(scroll_W, totalH));

        for(var i=0; i<list.length; i++){
            var m = list[i];
            var iy = totalH - (i + 1) * itemStep + 4;

            // Compact Mission Box
            var bgCol = m.completed ? [45, 20, 12] : [32, 12, 10];
            this.rect(scroll, 2, iy, scroll_W - 6, itemH, bgCol, true);

            // Mission Name & Description
            var nameCol = m.completed ? [255, 225, 100] : [255, 245, 225];
            this.text(scroll, m.name, 20, iy + 39, 15, nameCol, 'left');
            this.text(scroll, m.description, 20, iy + 18, 12, [200, 180, 155], 'left');

            // EXP Reward
            this.text(scroll, '+' + m.xp + ' EXP', 480, iy + 29, 14, [255, 215, 90]);

            // Progress (e.g. 2 / 3)
            var progCol = m.completed ? [140, 240, 160] : [140, 225, 245];
            this.text(scroll, m.progress + ' / ' + m.target, 575, iy + 29, 14, progCol);

            // Status Badge
            if(m.completed){
                this.rect(scroll, 638, iy + 14, 82, 30, [30, 80, 45], false);
                this.text(scroll, 'ĐÃ XONG', 679, iy + 29, 12, [180, 255, 200]);
            } else {
                this.rect(scroll, 638, iy + 14, 82, 30, [45, 25, 18], false);
                this.text(scroll, 'ĐANG LÀM', 679, iy + 29, 12, [225, 185, 140]);
            }
        }

        // Bottom Action Bar: Info + Refresh Button
        this.text(root,'Reset 05:00 hàng ngày (giờ VN)  ·  Cuộn để xem toàn bộ nhiệm vụ',335,86,12,[210,185,155],'left');
        this.btn(root,'blue','Làm mới',1010,86,115,42,function(){this.request('BattlePassInfo',[]);},{fontSize:14,stroke:[10,45,80]});
    },
    onExit:function(){
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

// J165: màn BXH đặt trong MainScene.js (không sửa Files.js — tệp khởi động)
/**
 * J165 — Màn "BẢNG XẾP HẠNG" (BXH) 2 tab: NẠP (tổng USD đã nạp) và LỰC CHIẾN (5 ninja mạnh nhất).
 *
 * Nguồn số + luật + vì sao phải đệm: work/server/leaderboard.js (đọc phần đầu file đó); lệnh server:
 * work/server/handlers/zzz_leaderboard.js `GetLeaderboard`. Client KHÔNG tính gì, chỉ hiển thị
 * {rows, me, explain} server trả về.
 *
 * Mở từ làng: icon BXH cạnh icon Battle Pass — work/client/src/MainScene.js hàm `installBadge`.
 * Khung/ nền/ huy hiệu: res/leaderboard/*.png (tự dựng bằng PIL từ ảnh có sẵn — xem chú thích trong
 * script dựng ảnh; nền lấy res/battlepass_dev/background.png, icon làng lấy bệ res/pvp.png "rank_floor").
 * Avatar người chơi lấy đúng nguồn màn đấu trường dùng:
 * work/client/src/modules/crossPK/CrossPkRankItemRender.js:37
 *   gamePlayer.getIcon(icon) / gamePlayer.getFrame(icon)  (Player.js:721-743).
 *
 * ES5, cocos2d-html5 3.12, chạy cả native (chỉ dùng cc.Sprite/LabelTTF/LabelBMFont/DrawNode/ScrollView).
 */
var LeaderboardView = BaseLayer.extend({

    ctor: function () {
        this._super();
        this._tab = "recharge";
        this._rows = null;
        this._me = null;
        this._explain = "";
        this._serverId = 0;
        this._pending = false;
        this._message = "";
        this._listener = null;
        this.listen();
        this.render();
        this.request(this._tab);
    },

    // ------------------------------------------------------------------ mạng
    listen: function () {
        var self = this;
        if (this._listener) return;
        // Tên lệnh là chuỗi gói tin server trả (Netty.js:262-268 dispatchEvent theo func_name).
        this._listener = function (cmd, pkg) { self.onReply(pkg); };
        EventDispatcher.shared().addListener("GetLeaderboard", this._listener, this);
        // J360: bảng quà hạng cho popup "Quà xếp hạng".
        EventDispatcher.shared().addListener("GetLbRewardTable", function (cmd, pkg) { self.onRewardReply(pkg); }, this);
    },

    unlisten: function () {
        if (!this._listener) return;
        EventDispatcher.shared().removeListenerByDelgate(this, "GetLeaderboard");
        EventDispatcher.shared().removeListenerByDelgate(this, "GetLbRewardTable");
        this._listener = null;
    },

    request: function (tab) {
        var self = this;
        this._pending = true;
        this._message = "";
        Netty.shared().sendPackage("GetLeaderboard", [tab]);
        // Không có phản hồi thì báo để người chơi bấm lại, không treo "Đang tải" mãi.
        this.scheduleOnce(function () {
            if (self._pending) {
                self._pending = false;
                self._message = "Chờ phản hồi quá lâu, bấm lại tab để thử lại.";
                self.render();
            }
        }, 12);
    },

    onReply: function (pkg) {
        var code = pkgReader.getPkgError(pkg);
        if (code) {
            this._pending = false;
            this._message = "Không tải được bảng xếp hạng.";
            this.render();
            return;
        }
        var d = (pkg && pkg.data) || {};
        this._pending = false;
        this._rows = d.rows || [];
        this._me = d.me || null;
        this._explain = d.explain || "";
        this._serverId = d.server_id || 0;
        this._message = "";
        this.render();
    },

    onClose: function () {
        this.unlisten();
        this.removeFromParent(true);
    },

    // ------------------------------------------------------------------ tiện ích vẽ
    // Khung ĐẶC vẽ bằng DrawNode: bỏ ảnh nền bán trong suốt nên làng không lộ phía sau.
    rect: function (x, y, w, h) {
        return [cc.p(x, y), cc.p(x + w, y), cc.p(x + w, y + h), cc.p(x, y + h)];
    },

    box: function (parent, x, y, w, h, fill) {
        if (!fill) return null;
        var n = cc.DrawNode.create();
        var c = cc.color(fill[0], fill[1], fill[2], fill.length > 3 ? fill[3] : 255);
        n.drawPoly(this.rect(x, y, w, h), c, 0, c);
        parent.addChild(n);
        return n;
    },

    stroke: function (parent, x, y, w, h, color, width) {
        var n = cc.DrawNode.create();
        var c = cc.color(color[0], color[1], color[2], color.length > 3 ? color[3] : 255);
        n.drawPoly(this.rect(x, y, w, h), null, width || 2, c);
        parent.addChild(n);
        return n;
    },

    // Ảnh UI cắt từ mock: luôn tạo sprite bằng cc.rect(0,0,w,h) ĐÚNG cỡ để không bị
    // scale vô cực khi ảnh chưa nạp xong (bẫy đã ghi ở đầu MainScene.js).
    sprite: function (parent, path, x, y, w, h) {
        var sp = cc.Sprite.create(path, cc.rect(0, 0, w, h));
        sp.setPosition(x, y);
        parent.addChild(sp);
        return sp;
    },

    // Vùng bắt chạm rỗng (chỉ contentSize) đặt đè lên ảnh — ảnh chỉ để nhìn.
    hit: function (parent, x, y, w, h, fn) {
        var self = this;
        var node = cc.Node.create();
        node.setPosition(x, y);
        parent.addChild(node);
        var hole = cc.Node.create();
        hole.setContentSize(cc.size(w, h));
        var menu = cc.Menu.create(new cc.MenuItemSprite(hole, null, function () { fn.call(self); }, self));
        menu.setPosition(0, 0);
        node.addChild(menu);
        return node;
    },

    // Font THƯỜNG của game (font.font_name — cùng font dòng "Chưa có ai…"), đủ dấu tiếng Việt.
    text: function (parent, str, x, y, size, color, align, strokeWidth) {
        var l = cc.LabelTTF.create(String(str), font.font_name, size);
        l.setPosition(x, y);
        var c = color || [255, 245, 215];
        l.setColor(cc.color(c[0], c[1], c[2]));
        l.enableStroke(cc.color(45, 18, 8), strokeWidth === undefined ? 1.6 : strokeWidth, false);
        if (align !== undefined) l.setHorizontalAlignment(align);
        parent.addChild(l);
        return l;
    },

    button: function (parent, kind, labelText, x, y, w, h, fn, opts) {
        opts = opts || {};
        var self = this;
        var up = UiRes.button_middle_up, down = UiRes.button_middle_down;
        if (kind === "close") { up = UiRes.button_close_up; down = UiRes.button_close_down; }
        else if (kind === "active") { up = UiRes.button_middle_choose; down = UiRes.button_middle_choose; }
        else if (kind === "inactive") { up = UiRes.button_middle_down; down = UiRes.button_middle_down; }
        else if (kind === "tab") { up = UiRes.button_middle_choose; down = UiRes.button_middle_choose; }
        var node = cc.Node.create();
        node.setPosition(x, y);
        parent.addChild(node);
        var item;
        if (opts.bg) {
            // Vùng bắt chạm RỖNG (chỉ có contentSize): ảnh nút của game (button_middle_choose) là
            // ảnh trang trí rộng hơn khung canh giữa nên lòi hai đầu cam ra ngoài tab, và còn phải
            // chờ ảnh nạp xong mới đúng cỡ. Tab tự vẽ nền nên không cần ảnh.
            var hit = cc.Node.create();
            hit.setContentSize(cc.size(w, h));
            item = new cc.MenuItemSprite(hit, null, function () { fn.call(self); }, self);
        } else {
            var normal = cc.Sprite.create(up), pressed = cc.Sprite.create(down);
            var fit = function (sp) {
                var sz = sp.getContentSize();
                if (sz.width && sz.height) sp.setScale(w / sz.width, h / sz.height);
                else { sp.setScale(0); sp.addEventListener("load", function () { fit(sp); }); }
            };
            fit(normal); fit(pressed); fit = null;
            item = new cc.MenuItemSprite(normal, pressed, function () { fn.call(self); }, self);
        }
        var menu = cc.Menu.create(item);
        menu.setPosition(0, 0);
        node.addChild(menu);
        if (opts.bg) {
            this.box(node, -w / 2, -h / 2, w, h, opts.bg);
            if (opts.border) this.stroke(node, -w / 2, -h / 2, w, h, opts.border, opts.borderWidth || 3);
        }
        if (labelText) {
            var l = cc.LabelTTF.create(String(labelText), font.font_name, opts.fontSize || 16);
            l.setPosition(0, 0);
            l.setColor(cc.color.apply(cc, opts.color || [255, 246, 220]));
            l.enableStroke(cc.color.apply(cc, opts.stroke || [50, 18, 8]), 2, false);
            node.addChild(l);
        }
        return node;
    },

    // T180: chữ dài tự thu ngang cho vừa ô (không tràn/đè mép).
    fitWidth: function (label, maxW) {
        var w = label.getContentSize().width;
        if (w > maxW) label.setScale(maxW / w);
        return label;
    },

    // Nạp: "$6,505.00" (usd trong sổ là số $ NGUYÊN); lực chiến: phân nghìn "721.522".
    fmt: function (tab, v) {
        var n = Math.floor(Number(v) || 0);
        if (tab === "power") return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        return "$" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + ".00";
    },

    // ------------------------------------------------------------------ màn hình
    // Bố cục lấy đúng theo mock (hệ thiết kế 1136x640, tỉ lệ 640/964 = 0.6639 so với mock).
    render: function () {
        if (this._root) { this._root.removeFromParent(); this._root = null; }
        if (this._shade) { this._shade.removeFromParent(); this._shade = null; }
        var win = cc.director.getWinSize();

        // Lớp phủ đen 70% toàn màn (vẽ DrawNode: phủ kín, không hở góc như ảnh nền) + một menu
        // trong suốt phủ toàn màn để nuốt chạm, không bấm xuyên xuống làng phía sau.
        var shade = cc.DrawNode.create();
        shade.drawPoly(this.rect(0, 0, win.width, win.height), cc.color(0, 0, 0, 178), 0,
            cc.color(0, 0, 0, 178));
        this.addChild(shade, 2);
        this._shade = shade;
        var blocker = cc.Sprite.create(UiRes.button_middle_down);
        blocker.setOpacity(0);
        var fitBlocker = function () {
            var bsz = blocker.getContentSize();
            if (bsz.width && bsz.height) blocker.setScale(win.width / bsz.width, win.height / bsz.height);
        };
        fitBlocker();
        if (!blocker.getContentSize().width) blocker.addEventListener("load", fitBlocker);
        var bmenu = cc.Menu.create(new cc.MenuItemSprite(blocker, blocker, function () {}, this));
        bmenu.setPosition(win.width / 2, win.height / 2);
        this.addChild(bmenu, 2);

        var root = cc.Node.create();
        root.setPosition(win.width / 2, win.height / 2);
        var s = Math.min(win.width / 1136, win.height / 640);
        root.setScale(s);
        this.addChild(root, 3);
        this._root = root;

        var self = this, res = "res/leaderboard/";
        var white = [255, 246, 228], muted = [214, 196, 172];

        // Khung bảng: vàng + hoa anh đào hai bên, cột khung trống bên phải, dải tiêu đề trên cùng.
        this.sprite(root, res + "panel.png", -95, -104.5, 893, 424);
        this.sprite(root, res + "frame_right.png", 384, -104.5, 66, 424);
        this.sprite(root, res + "title.png", -19, 238, 600, 200); // ảnh tiêu đề người dùng gửi (ref/title_lucdao.png) — Claude xem bằng ui_live 13/11
        this.sprite(root, res + "footer.png", -41, -287, 870, 49); // T165g: dải đáy rộng bằng khung

        // Hai tab (chữ in sẵn): tab đang chọn giữ nguyên màu, tab kia xám đi.
        // T180: tab cắt sát từ alpha mock_b (không còn nền tối/khe lủng); toạ độ = mock_b quy đổi (gx = -541.5 + 0.6639·mx).
        var tNap = this.sprite(root, res + "tab_nap.png", -239.4, 130.7, 368, 62);
        var tLc = this.sprite(root, res + "tab_lc.png", 198.9, 130.7, 379, 62);
        var gray = cc.color(120, 120, 120);
        if (this._tab !== "recharge") { tNap.setColor(gray); tNap.setOpacity(200); }
        if (this._tab !== "power") { tLc.setColor(gray); tLc.setOpacity(200); }
        this.hit(root, -239.4, 130.7, 368, 62, function () { self.switchTab("recharge"); });
        this.hit(root, 198.9, 130.7, 379, 62, function () { self.switchTab("power"); });

        // Danh sách cuộn: vùng trống của khung, 4 dòng một trang như mock.
        var listX = -474.6, listTop = 63.7, listW = 846, listH = 326.5; // T165g: dòng cắt đủ tới đuôi thanh (1319 px mock × 0.6639)
        if (this._pending) {
            this.text(root, "Đang tải bảng xếp hạng…", listX + listW / 2, listTop - listH / 2, 24, muted);
        } else if (!this._rows || !this._rows.length) {
            this.text(root, this._message || "Chưa có ai trong bảng xếp hạng.", listX + listW / 2,
                listTop - listH / 2, 24, muted);
        } else {
            this.renderRows(root, listX, listTop, listW, listH);
        }

        // Dải đáy: server · cách tính · thứ hạng của bạn.
        var mine = this._me
            ? "Bạn: #" + this._me.rank + " | " + this.fmt(this._tab, this._me.value)
            : "Bạn chưa có thứ hạng";
        var line = "SV" + (this._serverId || 1) + "   " + (this._explain || "") + "   " + mine;
        var ft = this.text(root, line, -45, -287, 17, white, undefined, 1.4);
        this.fitWidth(ft, 560); // T180: dòng đáy dài tự thu trong dải đỏ
        if (this._message && this._rows && this._rows.length) {
            this.text(root, this._message, -107, -240, 16, [255, 180, 120]);
        }

        // J360: nút "Quà xếp hạng" (hộp quà lắc nhẹ + chữ) — bấm xem quà từng hạng của tab đang xem.
        this.renderRewardButton(root, res);

        // Nút đóng X đỏ.
        this.sprite(root, res + "close.png", 476, 240, 90, 93);
        this.hit(root, 476, 240, 100, 100, function () { self.onClose(); });
    },


    // ------------------------------------------------------------------ J360: nút + popup "Quà xếp hạng"
    renderRewardButton: function (root, res) {
        var bx = -470, by = 236;
        var bar = this.sprite(root, res + "rw_bar_gold.png", bx, by - 52, 300, 130);
        bar.setScale(0.5, 0.3);
        var gift = this.sprite(root, res + "rw_gift_red.png", bx, by + 4, 100, 104);
        gift.setScale(0.78);
        gift.runAction(cc.repeatForever(cc.sequence(
            cc.scaleTo(0.45, 0.9), cc.scaleTo(0.45, 0.78),
            cc.rotateTo(0.07, -7), cc.rotateTo(0.12, 7), cc.rotateTo(0.12, -5), cc.rotateTo(0.08, 0),
            cc.delayTime(0.5))));
        var lb = this.text(root, "Quà xếp hạng", bx, by - 52, 17, [255, 250, 220], undefined, 2);
        this.fitWidth(lb, 134);
        lb.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.7, 170), cc.fadeTo(0.7, 255))));
        this.hit(root, bx, by - 18, 150, 118, function () { this.openRewardPopup(); });
    },

    openRewardPopup: function () {
        if (this._rwPending || this._rwNode) return;
        this._rwPending = true;
        this._rwTab = this._tab;
        var self = this;
        Netty.shared().sendPackage("GetLbRewardTable", [this._tab]);
        this.scheduleOnce(function () { self._rwPending = false; }, 8);
    },

    closeRewardPopup: function () {
        if (this._rwNode) { this._rwNode.removeFromParent(true); this._rwNode = null; }
    },

    onRewardReply: function (pkg) {
        this._rwPending = false;
        if (pkgReader.getPkgError(pkg) || this._rwNode) return;
        var d = (pkg && pkg.data) || {};
        this.showRewardPopup(d);
    },

    // "còn 3 ngày 5 giờ" / "còn 5 giờ 20 phút"
    rwRemain: function (sec) {
        sec = Math.max(0, Math.floor(Number(sec) || 0));
        var dd = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), mm = Math.floor((sec % 3600) / 60);
        if (dd > 0) return "còn " + dd + " ngày " + hh + " giờ";
        return "còn " + hh + " giờ " + mm + " phút";
    },

    rwAmount: function (n) {
        n = Math.floor(Number(n) || 0);
        if (n >= 1000 && n % 1000 === 0) return (n / 1000) + "K";
        return String(n);
    },

    // Icon quà thật của game: Activity.getItemIcon (bảng số hiệu BOXDROPTYPE), vật phẩm có khung phẩm chất.
    rwIcon: function (parent, it, x, y, size) {
        var file = Activity.getItemIcon(it, "box");
        var img = null;
        if (file) {
            var row = Number(it.type) === 1 ? Config.item[it.item_id] : null;
            if (row && row.quality !== undefined && row.icon_id !== undefined && file.indexOf("#item_") === 0) {
                img = NumUnit.initImageTwo(x, y, file, "#item_frame_" + row.quality + ".png", parent);
            } else {
                img = NumUnit.initImage(x, y, file, parent);
            }
        }
        if (!img) {
            img = this.text(parent, "?", x, y, 20, [255, 255, 255]);
            return img;
        }
        var w = img.width || 100, h = img.height || 100;
        img.setScale(size / Math.max(w, h));
        return img;
    },

    showRewardPopup: function (d) {
        var self = this, res = "res/leaderboard/";
        var win = cc.director.getWinSize();
        var node = cc.Node.create();
        this.addChild(node, 20);
        this._rwNode = node;
        var tab = d.tab === "power" ? "power" : "recharge";

        // Nền tối + chạm ngoài đóng.
        var shade = cc.DrawNode.create();
        shade.drawPoly(this.rect(0, 0, win.width, win.height), cc.color(0, 0, 0, 160), 0, cc.color(0, 0, 0, 160));
        node.addChild(shade);
        var outside = cc.Node.create();
        outside.setContentSize(cc.size(win.width, win.height));
        var om = cc.Menu.create(new cc.MenuItemSprite(outside, null, function () { self.closeRewardPopup(); }, self));
        om.setPosition(win.width / 2, win.height / 2);
        node.addChild(om);

        var root = cc.Node.create();
        root.setPosition(win.width / 2, win.height / 2);
        root.setScale(Math.min(win.width / 1136, win.height / 640));
        node.addChild(root, 1);

        // Chạm TRONG khung thì nuốt (không đóng).
        var inner = cc.Node.create();
        inner.setContentSize(cc.size(700, 620));
        var im = cc.Menu.create(new cc.MenuItemSprite(inner, null, function () {}, self));
        im.setPosition(0, 0);
        root.addChild(im);

        // Nền xanh đậm bán trong suốt sau khung (phần giữa khung trong suốt) + khung tuyết.
        this.box(root, -208, -200, 416, 372, [8, 24, 66, 235]);
        var fr = cc.Sprite.create(res + "rw_frame.png", cc.rect(0, 0, 560, 544));
        fr.setScale(700 / 560, 620 / 544);
        root.addChild(fr);

        // Tiêu đề
        var bar = this.sprite(root, res + "rw_bar_red.png", 0, 150, 300, 105);
        bar.setScale(1.12, 0.6);
        var title = this.text(root, tab === "power" ? "Quà Top BXH Lực Chiến" : "Quà Top BXH Nạp", 0, 148, 22, [255, 240, 190], undefined, 2.2);
        this.fitWidth(title, 290);
        this.text(root, "Chốt kỳ: " + this.rwRemain(d.next_settle_sec) + "  (kỳ " + (d.cycle_label || "7 ngày") + ")", 0, 104, 16, [255, 226, 130]);

        // Các dòng hạng: gom theo mốc server trả; hiển thị đúng thứ tự.
        var rows = d.rows || [];
        var y0 = 80, step = 31;
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i], y = y0 - i * step;
            this.box(root, -190, y - 14, 380, 28, i < 3 ? [70, 40, 10, 150] : [20, 50, 110, 150]);
            this.stroke(root, -190, y - 14, 380, 28, i < 3 ? [255, 205, 90, 170] : [110, 170, 255, 120], 1);
            var mk = r.rank_start <= 1 ? "rw_medal_gold" : r.rank_start === 2 ? "rw_medal_silver" : r.rank_start === 3 ? "rw_medal_bronze" : r.rank_start <= 5 ? "rw_medal_blue" : "rw_medal_purple";
            var md = this.sprite(root, res + mk + ".png", -158, y, 120, 75);
            md.setScale(0.5);
            var rk = r.rank_start === r.rank_end ? "" + r.rank_start : r.rank_start + "-" + r.rank_end;
            this.text(root, rk, -158, y - 1, rk.length > 3 ? 12 : 16, [255, 255, 255], undefined, 2);
            var x = -122, its = r.items || [];
            for (var k = 0; k < its.length; k++) {
                this.rwIcon(root, its[k], x + 13, y, 26);
                var al = this.text(root, "x" + this.rwAmount(its[k].amount), x + 29, y, 14, [255, 246, 200], undefined, 1.4);
                al.setAnchorPoint(cc.p(0, 0.5));
                x += 29 + al.getContentSize().width + 8;
            }
        }
        // Lưu ý
        var tail = "Quà gửi qua thư khi chốt kỳ.";
        var notes = [];
        if (tab === "recharge") notes.push("Top 1: khung động + avatar Naruto Cửu Vĩ; Top 2–3: khung TOP NẠP. " + tail);
        else notes.push("Top 1: avatar động Naruto/Sasuke/Itachi + khung TOP SERVER. " + tail);
        var note = cc.LabelTTF.create("Lưu ý: " + notes[0], font.font_name, 12, cc.size(390, 36), cc.TEXT_ALIGNMENT_CENTER, cc.VERTICAL_TEXT_ALIGNMENT_CENTER);
        note.setPosition(0, y0 - Math.max(rows.length, 5) * step - 14);
        note.setColor(cc.color(255, 226, 150));
        root.addChild(note);
        // J488: tháng 12 — dải 3 khung động quà VĨNH VIỄN (server gửi promo_frames; client cũ bỏ qua). Hẹp ±150 để không đè cây thông/người tuyết.
        var pfs = d.promo_frames || [];
        if (pfs.length && typeof LbReward !== "undefined") {
            var py = note.getPositionY() - 54, cw = 300 / pfs.length;
            this.box(root, -150, py - 30, 300, 62, [50, 16, 80, 225]);
            this.stroke(root, -150, py - 30, 300, 62, [255, 205, 90, 200], 1);
            this.text(root, "Tháng 12 tặng thêm khung VĨNH VIỄN mỗi tuần", 0, py + 21, 11, [255, 236, 140], undefined, 1.4);
            for (var q = 0; q < pfs.length; q++) {
                var pcfg = LbReward.CFG["f" + pfs[q].id], cx = -150 + cw * q + 19, cy = py - 7;
                if (!pcfg) continue;
                try {
                    LbReward.ensure("frame", pfs[q].id);
                    var psp = new cc.Sprite("#" + pcfg.alias);
                    psp.setScale(36 / (pcfg.fit || 200));
                    psp.setPosition(cx, cy);
                    root.addChild(psp, 2);
                } catch (ePf) { cc.log("promo frame " + pfs[q].id + ": " + ePf); }
                var pl = cc.LabelTTF.create(pfs[q].label + "\n" + pcfg.name.replace(/^Khung /, ""), font.font_name, 10, cc.size(cw - 38, 34), cc.TEXT_ALIGNMENT_LEFT, cc.VERTICAL_TEXT_ALIGNMENT_CENTER);
                pl.setAnchorPoint(cc.p(0, 0.5));
                pl.setPosition(cx + 19, cy);
                pl.setColor(cc.color(255, 246, 210));
                root.addChild(pl, 2);
            }
        }

        // Nút X
        var cl = this.sprite(root, res + "rw_close.png", 312, 262, 80, 88);
        cl.setScale(0.72);
        var chit = cc.Node.create();
        chit.setContentSize(cc.size(70, 70));
        var cm = cc.Menu.create(new cc.MenuItemSprite(chit, null, function () { self.closeRewardPopup(); }, self));
        cm.setPosition(312, 262);
        root.addChild(cm);
    },

    switchTab: function (key) {
        if (this._pending || this._tab === key) return;
        this._tab = key;
        this._rows = null;
        this.render();
        this.request(key);
    },

    renderRows: function (root, x, top, w, h) {
        var rowH = 70, gap = 15.5;                       // nhịp 132 px của mock × 0.6639
        var all = (rowH + gap) * this._rows.length;
        var innerH = Math.max(h, all);
        var scroll = ccui.ScrollView.create();
        scroll.setAnchorPoint(cc.p(0.5, 0));
        scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scroll.setSize(cc.size(w, h));
        scroll.setInnerContainerSize(cc.size(w, innerH));
        scroll.setPosition(x + w / 2, top - h);
        root.addChild(scroll, 2);
        this._scroll = scroll;

        for (var i = 0; i < this._rows.length; i++) {
            var row = this.row(this._rows[i], 875.7, rowH); // T180: vùng cuộn hẹp hơn dòng để không che viền vàng phải
            // ccui.ScrollView: x=0 la mep TRAI vung cuon (khong phai tam), nen dong dat x=0.
            row.setPosition(0, innerH - rowH - (rowH + gap) * i);
            scroll.addChild(row);
        }
    },

    // Một dòng: nền cắt từ mock (hạng 1 vàng, hạng 2 và >=4 xanh, hạng 3 đỏ) — nền đã xoá
    // sạch chữ/avatar/số in sẵn, mọi thứ hiển thị đều do code vẽ nên luôn đúng dữ liệu.
    row: function (data, w, h) {
        var node = cc.Node.create();
        node.setContentSize(cc.size(w, h));
        node.setAnchorPoint(cc.p(0, 0));
        var res = "res/leaderboard/";
        var isMe = !!(this._me && this._me.id === data.id);
        var white = [255, 250, 236], cy = h / 2;
        var rank = Number(data.rank) || 0;
        var bg = rank === 1 ? "row_gold.png" : (rank === 3 ? "row_red.png" : "row_blue.png");
        this.sprite(node, res + bg, w / 2, cy, w, h);

        // Huy hiệu 1ST/2ND/3RD; từ hạng 4 là SỐ hạng.
        if (rank >= 1 && rank <= 3) {
            this.sprite(node, res + "medal_" + rank + ".png", 80, cy, 110, 98).setScale(0.62);
        } else {
            this.text(node, String(rank), 80, cy, 30, [255, 226, 132], cc.TEXT_ALIGNMENT_CENTER, 2);
        }

        // Avatar 60x60 + khung: đúng nguồn màn đấu trường (CrossPkRankItemRender.js:37)
        // T172: KHÔNG scale avatar và khung riêng theo cỡ ảnh (khung có lề trong suốt ⇒ bị co nhỏ, nằm LỌT
        // TRONG avatar). Ghép như bảng gốc (NumUnit.initImageTwo: 2 ảnh cỡ thật, cùng tâm) rồi thu CẢ CỤM
        // một hệ số theo cỡ avatar ⇒ khung luôn ôm ngoài avatar đúng tỉ lệ như Đấu Trường.
        var icon = cc.Sprite.create(gamePlayer.getIcon(data.icon));
        var frame = null;
        try { frame = cc.Sprite.create(gamePlayer.getFrame(data.icon)); } catch (e) { frame = null; }
        var av = cc.Node.create();
        av.setPosition(186, cy); // 186 (không 194): khung 801–811 rộng 1.8× avatar không chạm ô LV (x 246)
        icon.setPosition(0, 0);
        av.addChild(icon);
        if (frame) {
            frame.setPosition(0, 0);
            av.addChild(frame);
        }
        var isz = icon.getContentSize();
        av.setScale(62 / (Math.max(isz.width || 0, isz.height || 0) || 62));
        node.addChild(av);

        // Ô "LV60" nhỏ dạng pill nền nâu.
        this.box(node, 246, cy - 20, 80, 40, [70, 40, 22, 255]);
        this.stroke(node, 246, cy - 20, 80, 40, [214, 170, 92, 255], 1.6);
        this.text(node, "LV" + (data.lv || 0), 286, cy, 19, [255, 232, 190]);

        // Tên giữa dòng.
        var name = String(data.name || "").substring(0, 16);
        this.fitWidth(this.text(node, name, 439, cy, 22, white, cc.TEXT_ALIGNMENT_CENTER, 1.8), 225);

        // Ô giá trị: in sẵn ở đuôi ảnh dòng (đã xoá số) + biểu tượng (kiếm / kim cương) + số căn phải.
        var pw = this._tab === "power";
        // Tâm ô biểu tượng in sẵn trong ảnh dòng = (629, cy+2) — Claude đo trên row_*.png 13/11. Kim cương 30x26 (bộ ảnh người dùng) vẽ 1:1; kiếm 37x24 rời (bộ ảnh người dùng).
        this.sprite(node, res + (pw ? "icon_sword.png" : "icon_diamond.png"), 629, cy + 2, pw ? 37 : 30, pw ? 24 : 26);
        var v = this.text(node, this.fmt(this._tab, data.value), 806, cy, 20, [255, 226, 132],
            cc.TEXT_ALIGNMENT_RIGHT, 1.8);
        v.setAnchorPoint(1, 0.5);
        if (v.getContentSize().width > 145) { v.setAnchorPoint(1, 0.5); v.setScale(145 / v.getContentSize().width); } // T180: số tiền dài thu lại, không chạm mép ô // gán anchorX trực tiếp làm viền chữ (web) vẽ lệch thành bóng mờ bên trái
        if (isMe) this.stroke(node, 1, 1, w - 2, h - 2, [255, 226, 120, 255], 2.5);
        return node;
    }
});
(function(){
function badgeSprite(pressed){
    // Ignore transparent padding in the supplied 1792x2400 artwork so the
    // visible badge, rather than its empty canvas, matches neighboring icons.
    var sprite=cc.Sprite.create('res/battlepass_dev/icon.png',cc.rect(108,146,1577,1604));
    if(pressed) sprite.setColor(cc.color(210,180,140));
    return sprite;
}
function installBadge(layer){
    var host=layer.zhuangPanMenu;
    if(host&&!host._battlePassBadge){
        var children=host.getChildren();
        // J165: có HAI icon mới (Battle Pass + Bảng Xếp Hạng) nên dãn chuỗi icon thêm một ô 105.
        for(var i=0;i<children.length;i++){
            if(children[i].getPositionX()>=100) children[i].setPositionX(children[i].getPositionX()+210);
        }
        var item=new cc.MenuItemSprite(badgeSprite(false),badgeSprite(true),function(){
            cc.director.getRunningScene().addChild(new BattlePassDevView(),9999);
        },layer);
        item.setPosition(105,0);
        // Use the crop rect, not getContentSize(): before icon.png finishes loading the size is 0 and
        // the scale became Infinity (a giant BATTLE PASS image covered the village).
        var badgeSize=cc.size(1577,1604);
        item.setScale(75/Math.max(badgeSize.width,badgeSize.height));
        try {
            var effect = NumUnit.onEffectforever(item, badgeSize.width/2, badgeSize.height/2, "skeleton_main_recharge", "texture_main_recharge", "effect_main_recharge");
            if(effect) effect.setScale(1.05*Math.max(badgeSize.width,badgeSize.height)/500);
        } catch(ignore){}
        host.addChild(item);
        host._battlePassBadge=item;
    }
    // J165: icon BẢNG XẾP HẠNG đứng NGAY CẠNH icon Battle Pass (ô 210), mở màn
    // var LeaderboardView trong MainScene.js.
    if(host&&!host._leaderboardBadge){
        // T172: ảnh 256x226 — vòng cúp Ø206 tâm (128,106.5 tính từ trên) + chữ BXH ĐÈ lên mép dưới vòng như
        // MEDAL/BATTLE PASS. Crop đúng khung, KHÔNG dùng getContentSize() (ảnh chưa nạp ⇒ scale Infinity).
        var LB_W=256,LB_H=226,LB_CX=128,LB_CY=LB_H-106.5,LB_D=206;
        var lbSprite=function(pressed){
            var sprite=cc.Sprite.create('res/leaderboard/icon.png',cc.rect(0,0,LB_W,LB_H));
            if(pressed) sprite.setColor(cc.color(210,180,140));
            return sprite;
        };
        var lbItem=new cc.MenuItemSprite(lbSprite(false),lbSprite(true),function(){
            cc.director.getRunningScene().addChild(new LeaderboardView(),99999);
        },layer);
        lbItem.setPosition(210,0);
        // Vòng tròn MEDAL/BATTLE PASS đo trên màn = ~70 (ui_live 13/11) ⇒ vòng BXH cũng 70 (trước 96/260 ⇒ vòng ~78, to hơn hàng).
        var lbScale=70/LB_D;
        lbItem.setScale(lbScale);
        // Vòng sáng vàng chạy quanh như MEDAL (cùng spine effect_main_recharge, cỡ nhìn thấy 0.95×0.9 theo vòng 68→70).
        try {
            var lbFx=NumUnit.onEffectforever(lbItem, LB_CX, LB_CY, "skeleton_main_recharge", "texture_main_recharge", "effect_main_recharge");
            if(lbFx) lbFx.setScale(0.88/lbScale);
        } catch(ignore){}
        // Tia lấp lánh vàng: 3 ngôi sao lần lượt loé (to dần + xoay, mờ đi) ở vị trí ngẫu nhiên trên viền vòng.
        // T172b: bản đầu KHÔNG thấy trên máy — sao 64px cộng sáng (ONE) đặt ĐÚNG viền bạc ⇒ vàng+trắng = trắng,
        // chìm vào viền; lại chỉ ~30px, loé 0.35 s. Nay: ảnh 96px vàng đậm viền cam (rõ trên viền bạc lẫn trời),
        // vẽ alpha THƯỜNG, to ~40px màn, đặt chéo ra NGOÀI mép viền ở nửa trên (nửa dưới có chữ BXH), 4 sao dày hơn.
        var LB_SPOTS=[45,135,90,15,165,60,120]; // độ, 0 = phải, 90 = đỉnh
        var twinkle=function(star,idx,delay){
            var spot=idx;
            var place=cc.callFunc(function(){
                spot=(spot+1+Math.floor(Math.random()*3))%LB_SPOTS.length;
                var a=(LB_SPOTS[spot]+Math.random()*16-8)*Math.PI/180,r=LB_D*0.5*(0.95+Math.random()*0.12);
                star.setPosition(LB_CX+Math.cos(a)*r,LB_CY+Math.sin(a)*r);
                star.setRotation(Math.random()*45);star.setScale(0);star.setOpacity(255);
            });
            var peak=(34+Math.random()*12)/96/lbScale; // 34–46 px trên màn
            star.runAction(cc.sequence(cc.delayTime(delay),cc.callFunc(function(){
                star.runAction(cc.repeatForever(cc.sequence(place,
                    cc.spawn(cc.scaleTo(0.25,peak),cc.rotateBy(0.7,60)),
                    cc.delayTime(0.15),
                    cc.spawn(cc.scaleTo(0.3,0),cc.fadeOut(0.3)),
                    cc.delayTime(0.25+Math.random()*0.45))));
            })));
        };
        for(var si=0;si<4;si++){
            var star=cc.Sprite.create('res/leaderboard/sparkle.png',cc.rect(0,0,96,96));
            star.setScale(0);
            lbItem.addChild(star,10);
            twinkle(star,si*2,si*0.4);
        }
        host.addChild(lbItem);
        host._leaderboardBadge=lbItem;
    }
}
var update=MainSceneLayer.prototype.updateZhuanPanPos;
MainSceneLayer.prototype.updateZhuanPanPos=function(){
    update.apply(this,arguments);
    installBadge(this);
};
var enter=MainSceneLayer.prototype.onEnter;
MainSceneLayer.prototype.onEnter=function(){
    enter.apply(this,arguments);
    installBadge(this);
};
})();

/* Team raid UI; appended to MainScene.js so packaged clients need no jsList changes. */
var RaidTeam = {
    rewardName:function(source){var id=Number(source&&(source.rewardItemId||source.candyId)||10210);return id===10140?'Bí Ngô':(id===10210?'kẹo':('vật phẩm #'+id));},
    offset:0,
    seen:{},
    bossCatalog:[
        {id:1,name:'Dễ',heroId:17001,tailId:16101,lineup:'Kaguya + Nhất Vĩ',reward:20},
        {id:2,name:'Thường',heroId:17001,tailId:16201,lineup:'Kaguya + Nhị Vĩ',reward:30},
        {id:3,name:'Khó',heroId:17001,tailId:16301,lineup:'Kaguya + Tam Vĩ',reward:40},
        {id:4,name:'Ác Mộng',heroId:17001,tailId:16401,lineup:'Kaguya + Tứ Vĩ',reward:60}
    ],
    bossInfo:function(id){for(var i=0;i<this.bossCatalog.length;i++)if(this.bossCatalog[i].id===id)return this.bossCatalog[i];return this.bossCatalog[0];},
    damageSummary:function(bm){
        var damage=bm.replaydata.data.d||{};
        function rows(group){return (group||[]).map(function(unit){
            var value=Number(damage[String(unit.id)]);
            return {id:unit.id,hero:unit.hero,dmgTotal:isFinite(value)&&value>=0?value:0};
        });}
        // View-only rows: never overwrite combat units or infer damage from current HP.
        return {attackGroupBackup:rows(bm.attackGroupBackup),defenceGroupBackup:rows(bm.defenceGroupBackup)};
    },
    // Cosmetic children belong to the character, so disposal removes actions and native nodes.
    decorateBoss:function(character,room,bm){
        if(!room||!character||character._raidDarkArt||!character.armature)return;
        var defenders=bm.defenceGroupBackup||bm.defenceGroup||[],isDefender=false;
        for(var i=0;i<defenders.length;i++)if(defenders[i].id===character.data.id)isDefender=true;
        if(!isDefender)return;
        character._raidDarkArt=true;character.armature.setColor(cc.color(153,91,198));
        var aura=cc.DrawNode.create();
        // Layered translucent flame silhouette; no extra skeletons or per-frame JS callbacks.
        for(var j=0;j<5;j++){var w=58-j*9,h=152-j*18;
            aura.drawPoly([cc.p(-w,-50),cc.p(-w*.85,h*.25),cc.p(-w*.45,h*.8),cc.p(-8,h*.46),cc.p(0,h),cc.p(w*.4,h*.65),cc.p(w,h*.2),cc.p(w,-50)],cc.color(137+j*13,15,178-j*9,12),0,cc.color(0,0,0,0));}
        aura.setPosition(0,-8);character.addChild(aura,-2);
        aura.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(1.3,150),cc.fadeTo(1.3,255))));
        var seal=new cc.Node(),ink=cc.DrawNode.create();
        function ring(radius,color){var points=[];for(var n=0;n<48;n++){var a=n*Math.PI/24;points.push(cc.p(Math.cos(a)*radius,Math.sin(a)*radius));}ink.drawPoly(points,cc.color(0,0,0,0),1.5,color);}
        ring(66,cc.color(206,67,225,210));ring(58,cc.color(111,42,165,220));ring(38,cc.color(237,67,153,200));
        for(var k=0;k<8;k++){var a=k*Math.PI/4,r=48;ink.drawPoly([cc.p(Math.cos(a)*r,Math.sin(a)*r),cc.p(Math.cos(a+.12)*55,Math.sin(a+.12)*55),cc.p(Math.cos(a+.24)*r,Math.sin(a+.24)*r)],cc.color(214,65,206,185),0,cc.color(0,0,0,0));}
        seal.addChild(ink);seal.setPosition(0,-62);seal.setScaleY(.34);character.addChild(seal,-1);
        ink.runAction(cc.repeatForever(cc.rotateBy(18,360)));
    },
    open:function(){if(this.view)return;this.view=new RaidTeamView();cc.director.getRunningScene().addChild(this.view,10000);},
    installReplay:function(){
        if(ReplayLayer.prototype._raidInstalled)return;
        ReplayLayer.prototype._raidInstalled=true;
        var add=ReplayLayer.prototype.addCharacter;
        if(add)ReplayLayer.prototype.addCharacter=function(character){var result=add.apply(this,arguments);if(this.bm&&this.bm._raid)RaidTeam.decorateBoss(character,this.bm._raid,this.bm);return result;};
        var ready=ReplayLayer.prototype.onDataReady,render=ReplayLayer.prototype.render,end=ReplayLayer.prototype.onBattleEnd;
        ReplayLayer.prototype.onDataReady=function(){
            this.timepoint=0;this.endViewadded=false;
            ready.apply(this,arguments);
            if(this.bm._raid){if(this._btn_speed)this._btn_speed.setVisible(false);BattleManager.shared().setSpeed(1);this._raidCountdown=new cc.LabelTTF('Đang chờ đồng đội…','Arial',24);this._raidCountdown.setPosition(cc.winSize.width/2,cc.winSize.height-100);this.addChild(this._raidCountdown,999);}
        };
        ReplayLayer.prototype.render=function(dt){
            var raid=this.bm&&this.bm._raid;
            if(!raid)return render.apply(this,arguments);
            this.renderView(dt);this._characterLayer.updateZOrder(dt);
            var elapsed=Math.max(0,Date.now()+RaidTeam.offset-raid.playAt),max=this.bm.replaydata.data.maxframetime;
            var target=Math.min(max,Math.floor(elapsed/16)*16),steps=0;
            if(this._raidCountdown){var wait=raid.playAt-Date.now()-RaidTeam.offset;this._raidCountdown.setVisible(wait>0);if(wait>0)this._raidCountdown.setString('Bắt đầu sau '+Math.ceil(wait/1000)+' giây');}
            // Catch up event-by-event, including summons/revives; never skip directly to HP snapshots.
            while(this.timepoint+16<=target&&steps++<240){this.timepoint+=16;this._time=Math.max(0,max-this.timepoint);this.refreshPosHpMp();this.dispatchAction();}
            this.onCountdown();
            if(elapsed>=max&&this.timepoint+16>max&&!this.endViewadded){this.endViewadded=true;this.onBattleEnd();}
        };
        ReplayLayer.prototype.onBattleEnd=function(){
            if(!this.bm._raid)return end.apply(this,arguments);
            this.unschedule(this.render);this.battleEnded=true;
            var r=this.bm._raid,layer=new cc.LayerColor(cc.color(12,18,30,235));
            var label=new cc.LabelTTF((r.win?'CHIẾN THẮNG':'CHƯA HẠ ĐƯỢC BOSS')+'\n'+(r.win?'Mỗi thành viên nhận '+r.reward+' '+RaidTeam.rewardName(r):'Không nhận thưởng')+'\nTổng sát thương: '+r.damage,'Arial',26);
            label.setPosition(cc.winSize.width/2,cc.winSize.height/2+55);layer.addChild(label);
            var bm=this.bm;
            function action(text,x,callback){var item=new cc.MenuItemImage(UiRes.button_middle_up,UiRes.button_middle_down,callback);
                item.setScaleX(220/item.width);item.setScaleY(54/item.height);
                var title=new cc.LabelTTF(text,'Arial',23);title.setScaleX(item.width/220);title.setScaleY(item.height/54);title.setPosition(item.width/2,item.height/2);item.addChild(title);
                var menu=new cc.Menu(item);menu.setPosition(x,cc.winSize.height/2-75);layer.addChild(menu);}
            action('Dữ liệu',cc.winSize.width/2-130,function(){layer.addChild(new FightEndDataView(RaidTeam.damageSummary(bm)),10);});
            action('Về phòng Raid',cc.winSize.width/2+130,function(){RaidTeam._reopen=true;Loading.loadRes(res_main,function(){cc.director.runScene(new MainScene());});});
            this.addChild(layer,9999);
        };
    },
    play:function(data){
        try{
            var replay=JSON.parse(data.fightData);if(!replay.bm||!(replay.maxframetime>0))throw Error('Replay rỗng');
            var bm=BattleModle.getModleFromString(replay.bm.split(','));
            bm.atk_name='Đội Raid '+data.room.code;bm.def_name='Kaguya Hắc Hóa · '+RaidTeam.bossInfo(data.room.bossId).name;bm.atk_lv=bm.def_lv=1;
            var rpd=new ReplayData(bm);rpd.data=replay;bm.replaydata=rpd;bm.result=replay.result;bm._raid=data.room;bm.resetForReplay();
            RaidTeam.installReplay();var bg=Cache.pkBg||'res/background/bg_1001.jpg';
            Loading.loadRes(NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]),function(){RaidTeam.seen[data.room.raidId]=true;var scene=new ReplayScene();scene.setReplayData(bg,bm,false);cc.director.runScene(scene);});
        }catch(e){NumUnit.prompts('Không mở được replay Raid. Vào lại phòng để thử lại.');}
    }
};
var RaidTeamView=BaseLayer.extend({
    ctor:function(){this._super();this._pending=false;this._data=null;this._msg='Đang tải…';this._heroPage=0;this._bossId=1;this._code='';this._loadingReplay=false;this.renderRaid();this.requestRaid('RaidInfo',[]);this.schedule(this.pollRaid,1);},
    pollRaid:function(){if(!this._pending&&!this._loadingReplay&&!this._picker)this.requestRaid('RaidInfo',[]);},
    requestRaid:function(cmd,args){
        if(this._pending)return;this._pending=true;var self=this,sent=Date.now();
        var timeout=function(){if(self._pending){self._pending=false;EventDispatcher.shared().removeListenerByDelgate(self,cmd);self._msg='Mất kết nối. Đang thử lại…';self.renderRaid();}};
        EventDispatcher.shared().addListener(cmd,function(command,packet){
            EventDispatcher.shared().removeListenerByDelgate(self,cmd);self.unschedule(timeout);self._pending=false;
            if(pkgReader.getPkgError(packet)){self._msg=(packet&&packet.msg)||'Không thực hiện được. Kiểm tra phòng, ninja hoặc chìa khóa sắt.';self.renderRaid();return;}
            var d=packet.data;RaidTeam.offset=d.serverNow-(sent+Date.now())/2;var previous=self._data;self._data=d;self._msg='';
            if(cmd==='RaidReplay'){self._loadingReplay=true;self.unschedule(self.pollRaid);RaidTeam.play(d);return;}
            if(cmd!=='RaidInfo'||!previous||JSON.stringify(previous.room)!==JSON.stringify(d.room)||previous.keyCount!==d.keyCount)self.renderRaid();
            if(d.room&&d.room.state==='replay'&&!self._loadingReplay&&!RaidTeam.seen[d.room.raidId])self.requestRaid('RaidReplay',[]);
        },this);
        Netty.shared().sendPackage(cmd,args);this.scheduleOnce(timeout,cmd==='RaidStart'?125:12);
    },
    txt:function(root,text,x,y,size,color){var n=new cc.LabelTTF(String(text),'Arial',size||18);n.setPosition(x,y);n.setColor(color||cc.color(240,226,195));root.addChild(n);return n;},
    button:function(root,text,x,y,callback){var n=new cc.MenuItemFont(text,callback,this);n.setFontSize(20);var menu=new cc.Menu(n);menu.setPosition(x,y);root.addChild(menu);return n;},
    renderRaid:function(){
        if(this._root)this._root.removeFromParent(true);var root=this._root=new cc.LayerColor(cc.color(13,22,36,250),1080,610);root.setIgnoreAnchorPointForPosition(false);root.setAnchorPoint(.5,.5);root.setPosition(cc.winSize.width/2,cc.winSize.height/2);root.setScale(Math.min(cc.winSize.width/1120,cc.winSize.height/650));this.addChild(root);
        this.txt(root,'RAID BOSS · HỢP CHIẾN',540,565,30);this.button(root,'Đóng',1005,565,function(){this.removeFromParent(true);});
        var d=this._data,r=d&&d.room;
        this.txt(root,'Mỗi người 1 ninja · 2–5 người · Thưởng theo độ khó · 1 chìa khóa sắt/người/trận',540,525,18);
        this.txt(root,'Chìa khóa sắt: '+(d?d.keyCount:0)+' · Không giới hạn lượt/ngày',540,492,16);
        if(this._msg)this.txt(root,this._msg,540,455,16,cc.color(255,170,90));
        if(!r){
            var names=RaidTeam.bossCatalog.map(function(b){return b.name;});this.txt(root,'Chọn Boss: '+names[this._bossId-1],325,380,23);
            this.button(root,'Đổi Boss',325,330,function(){this._bossId=this._bossId%RaidTeam.bossCatalog.length+1;this.renderRaid();});
            this.button(root,'TẠO PHÒNG',325,260,function(){this.requestRaid('RaidCreate',[this._bossId]);});
            this.txt(root,'Nhập mã phòng của bạn bè',790,380,21);
            var edit=this._input=new cc.EditBox(cc.size(240,50),new cc.Scale9Sprite(UiRes.button_blue_up));edit.setPosition(790,320);edit.setFontSize(24);edit.setMaxLength(6);edit.setPlaceHolder('Mã phòng 6 số');edit.setString(this._code);edit.setDelegate({editBoxTextChanged:function(box,text){this._code=text;}.bind(this)});root.addChild(edit);
            this.button(root,'VÀO PHÒNG',790,250,function(){this._code=this._input.getString();this.requestRaid('RaidJoin',[this._code]);});
            this.txt(root,'Tạo phòng → gửi mã → góp ninja → chủ phòng bắt đầu',540,140,20);return;
        }
        this.txt(root,'MÃ PHÒNG: '+r.code+'   ·   '+RaidTeam.bossInfo(r.bossId).name,540,445,24,cc.color(255,207,90));
        for(var i=0;i<5;i++){var m=r.members[i],y=390-i*43;this.txt(root,m?((m.playerId===r.hostId?'★ ':'')+m.name+'  ·  '+(m.heroId?this.heroName(m.heroId):'Chưa chọn ninja')):'— Chờ đồng đội —',300,y,18);}
        if(r.state==='waiting'){
            var heroes=gamePlayer.getHeros||[],pages=Math.max(1,Math.ceil(heroes.length/5));this._heroPage=Math.min(this._heroPage,pages-1);
            this.txt(root,'CHỌN NINJA CỦA BẠN',800,390,20);
            for(var j=0;j<5;j++){var hero=heroes[this._heroPage*5+j];if(hero)(function(h,index,self){self.button(root,self.heroName(h.id),800,345-index*36,function(){self.requestRaid('RaidSelect',[h.id]);});})(hero,j,this);}
            this.button(root,'‹',700,140,function(){this._heroPage=(this._heroPage+pages-1)%pages;this.renderRaid();});this.txt(root,(this._heroPage+1)+'/'+pages,800,140,16);this.button(root,'›',900,140,function(){this._heroPage=(this._heroPage+1)%pages;this.renderRaid();});
            if(r.hostId===gamePlayer.id)this.button(root,'BẮT ĐẦU',540,70,function(){this._msg='Đang chốt đội hình và tính trận…';this.requestRaid('RaidStart',[]);this.renderRaid();});
            else this.txt(root,'Chờ chủ phòng bắt đầu',540,70,19);
        }else if(r.state==='replay'&&RaidTeam.seen[r.raidId]){
            this.txt(root,r.win?'THẮNG · Đã nhận '+r.reward+' '+RaidTeam.rewardName(r):'THUA · Không nhận thưởng',800,320,20);
            this.txt(root,'Tổng sát thương: '+r.damage,800,270,18);
            this.txt(root,'Rời phòng để lập đội đánh lượt mới',800,220,16);
        }else this.txt(root,r.state==='simulating'?'Đang tính trận… Cả đội vui lòng chờ.':'Đang tải replay chung…',800,300,19);
        this.button(root,'Rời phòng',150,70,function(){this.requestRaid('RaidLeave',[]);});
    },
    heroName:function(id){var list=gamePlayer.getHeros||[];for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i].name||('Ninja '+id);try{return ConfigHero.getConfig(id).name||('Ninja '+id);}catch(ignore){return 'Ninja '+id;}},
    onExit:function(){if(RaidTeam.view===this)RaidTeam.view=null;this.unscheduleAllCallbacks();EventDispatcher.shared().removeListenerByDelgate(this);this._super();}
});
(function(){
    function eventSprite(pressed){
        var boss=Config.hero[17001]||Config.hero[16101];
        var sprite=cc.Sprite.create();sprite.setContentSize(cc.size(100,100));
        var rim=cc.DrawNode.create();
        rim.drawDot(cc.p(50,54),46,cc.color(239,190,82));
        rim.drawDot(cc.p(50,54),42,cc.color(67,38,18));
        sprite.addChild(rim);
        var portrait=cc.Sprite.create('#head_'+boss.icon+'.jpg');
        portrait.setColor(cc.color(173,100,218));
        portrait.setPosition(50,54);
        if(cc._renderType===cc.game.RENDER_TYPE_CANVAS){
            // Canvas mode cannot clip with a DrawNode stencil (the portrait vanished); fit a square inside the rim.
            portrait.setScale(60/Math.max(portrait.width,portrait.height));
            sprite.addChild(portrait);
        }else{
            var stencil=cc.DrawNode.create();stencil.drawDot(cc.p(50,54),39,cc.color(255,255,255));
            // Bản web WebGL: ngưỡng alpha < 1 bắt stencil qua phép thử alpha, DrawNode không có texture ⇒ mặt nạ rỗng, mất chân dung. Web cắt theo hình học (không ngưỡng); native giữ nguyên.
            var clip=cc.ClippingNode.create();clip.setStencil(stencil);if(cc.sys.isNative)clip.setAlphaThreshold(0.5);
            portrait.setScale(80/Math.min(portrait.width,portrait.height));
            clip.addChild(portrait);sprite.addChild(clip);
        }
        var label=new cc.LabelTTF('RAID BOSS','Arial',19);
        label.setPosition(50,-8);
        label.setColor(cc.color(255,224,142));
        label.enableStroke(cc.color(45,22,10),2);
        sprite.addChild(label);
        if(pressed)sprite.setColor(cc.color(190,190,190));
        return sprite;
    }
    RaidTeam.installEventEntry=function(layer){
        var host=layer.zhuangPanMenu;
        if(!host||host._raidEventEntry)return;
        // Reserve the first event slot, directly after the main Activity buttons.
        var children=host.getChildren();
        for(var i=0;i<children.length;i++)children[i].setPositionX(children[i].getPositionX()+105);
        var item=new cc.MenuItemSprite(eventSprite(false),eventSprite(true),function(){RaidTeam.open();},layer);
        item.setPosition(0,0);
        var size=item.getContentSize();
        item.setScale(72/Math.max(size.width,size.height));
        host.addChild(item);
        host._raidEventEntry=item;
        // Keep later event icons on screen when more activities are enabled.
        var columns=Math.max(1,Math.floor((cc.winSize.width-host.getPositionX()-48)/105)+1);
        children=host.getChildren();
        for(var j=0;j<children.length;j++){
            var slot=Math.round(children[j].getPositionX()/105);
            children[j].setPosition((slot%columns)*105,-Math.floor(slot/columns)*100);
        }
    };
    var update=MainSceneLayer.prototype.updateZhuanPanPos;
    MainSceneLayer.prototype.updateZhuanPanPos=function(){
        if(update)update.apply(this,arguments);
        // J279: icon làng giờ là Huyết Nguyệt (CoBoss), KHÔNG gắn thêm icon RAID BOSS cũ nữa.
        CoBoss.installEntry(this);
        Xmas.ensureEntry(this);
        OnlineGift.installEntry(this);
    };
    var enter=MainSceneLayer.prototype.onEnter;
    // J279b2: lối vào làng giờ mở "Huyết Nguyệt Thảo Phạt" (CoBoss). Giữ RaidTeam để tham chiếu/thử cũ,
    // nhưng KHÔNG gắn icon thứ hai (thiết kế: một lối vào duy nhất, cùng vị trí icon RAID BOSS cũ).
    MainSceneLayer.prototype.onEnter=function(){enter.apply(this,arguments);var self=this;try{CoBoss.registerItemAliases();}catch(eA){}try{Hero.preloadSkinHeads();}catch(eH){}CoBoss.installEntry(this);CoBoss.installInviteWatcher(this);try{Xmas.installEntry(this);}catch(eX){}try{OnlineGift.installEntry(this);}catch(eO){}
        // zhuangPanMenu có thể được dựng SAU onEnter ⇒ thử lại vài nhịp (idempotent, không nhân đôi icon).
        this.scheduleOnce(function(){CoBoss.installEntry(self);},0.6);
        this.scheduleOnce(function(){CoBoss.installEntry(self);},1.8);
        this.scheduleOnce(function(){CoBoss.installEntry(self);},4);
        this.scheduleOnce(function(){CoBoss.installEntry(self);},8);
        if(CoBoss._reopen){CoBoss._reopen=false;this.scheduleOnce(function(){CoBoss.open();},0.6);}
        if(RaidTeam._reopen){RaidTeam._reopen=false;this.scheduleOnce(function(){RaidTeam.open();},.3);}};
})();

/* Existing game sprites and the chapter hero-card component; no external UI assets. */
// Beveled double rim drawn above the existing game frame, independent of atlas tint.
RaidTeamView.prototype.rim=function(parent,w,h,active){
    var ink=cc.DrawNode.create(),gold=active?cc.color(248,207,116):cc.color(168,128,71);
    function outline(inset,cut,color,line){var l=inset,b=inset,r=w-inset,t=h-inset;ink.drawPoly([cc.p(l+cut,b),cc.p(r-cut,b),cc.p(r,b+cut),cc.p(r,t-cut),cc.p(r-cut,t),cc.p(l+cut,t),cc.p(l,t-cut),cc.p(l,b+cut)],cc.color(0,0,0,0),line,color);}
    outline(2,9,cc.color(6,10,14,255),2);outline(4,8,gold,1.5);outline(8,5,cc.color(93,75,49,220),1);
    // Short corner brackets give the small member cards the same visual language.
    for(var i=0;i<4;i++){var x=i%2?w-12:12,y=i<2?12:h-12,dx=i%2?-1:1,dy=i<2?1:-1;
        ink.drawPoly([cc.p(x+dx*15,y),cc.p(x,y),cc.p(x,y+dy*15)],null,2,gold,true);}
    parent.addChild(ink);return ink;
};
RaidTeamView.prototype.panel=function(parent,x,y,w,h,color,active){
    var n=new cc.LayerColor(color||cc.color(24,34,42,245),w,h);n.setPosition(x,y);parent.addChild(n);
    var frame=cc.Scale9Sprite.createWithSpriteFrameName('aboard_bag.png',cc.rect(12,12,16,16));frame.setContentSize(cc.size(w-12,h-12));frame.setAnchorPoint(cc.p(0,0));frame.setPosition(6,6);frame.setOpacity(95);n.addChild(frame);
    var sheen=new cc.LayerColor(cc.color(255,215,135,10),w-24,Math.min(38,h/3));sheen.setPosition(12,h-12-Math.min(38,h/3));n.addChild(sheen);
    this.rim(n,w,h,active);return n;
};
RaidTeamView.prototype.stage=function(host){
    var root=new cc.LayerColor(cc.color(11,17,23,253),1080,610);root.setIgnoreAnchorPointForPosition(false);root.setAnchorPoint(.5,.5);root.setPosition(cc.winSize.width/2,cc.winSize.height/2);root.setScale(Math.min(cc.winSize.width/1120,cc.winSize.height/650));(host||this).addChild(root);
    this.rim(root,1080,610,true);return root;
};
RaidTeamView.prototype.image=function(parent,resource,x,y,w,h){
    var n;try{n=cc.Sprite.create(resource);}catch(ignore){}if(!n)return null;
    n.setPosition(x,y);n.setScale(Math.min(w/n.width,h/n.height));parent.addChild(n);return n;
};
RaidTeamView.prototype.action=function(parent,text,x,y,callback,enabled,w){
    var item=new cc.MenuItemImage(UiRes.button_middle_up,UiRes.button_middle_down,callback,this);item.setScaleX((w||180)/item.width);item.setScaleY(48/item.height);
    var menu=new cc.Menu(item);menu.setPosition(x,y);parent.addChild(menu);
    var label=this.txt(parent,text,x,y,19);if(enabled===false){item.setEnabled(false);item.setColor(cc.color(110,110,110));label.setColor(cc.color(155,155,155));}return item;
};
RaidTeamView.prototype.heroName=function(id){var h=Config.hero[id];return h&&h.name?h.name:'Ninja '+id;};
RaidTeamView.prototype.bossChoices=function(){return this._data&&this._data.bosses&&this._data.bosses.length?this._data.bosses:RaidTeam.bossCatalog;};
RaidTeamView.prototype.bossInfo=function(id){var list=this.bossChoices();for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i];return list[0];};
RaidTeamView.prototype.portrait=function(parent,id,quality,x,y,size,dark){
    if(!id)return;var resource=Hero.getIconByHeroIdNQuality(id,quality||1);if(!resource){var h=Config.hero[id];resource=h?'#head_'+h.icon+'.jpg':null;}
    if(resource){if(String(resource).charAt(0)!=='#')resource='#head_'+resource+'.jpg';var portrait=this.image(parent,resource,x,y,size,size);if(dark&&portrait)portrait.setColor(cc.color(173,100,218));this.image(parent,'#head_quality_'+Math.max(1,Math.min(quality||1,25))+'.png',x,y,size+8,size+8);}
};
RaidTeamView.prototype.openHeroPicker=function(){
    if(this._picker||this._pending)return;var self=this,room=this._data&&this._data.room;if(!room||room.state!=='waiting')return;
    var selected=0;for(var i=0;i<room.members.length;i++)if(room.members[i].playerId===gamePlayer.id)selected=room.members[i].heroId;
    // Loading.loadRes replaces the whole scene; a popup must only populate the frame cache.
    Loading.addPlist(res_map);self._picker=new RaidHeroPicker(self,selected);self.addChild(self._picker,200);
};
RaidTeamView.prototype.renderRaid=function(){
    if(this._root)this._root.removeFromParent(true);
    var root=this._root=this.stage();
    var bg=this.image(root,'res/background/bg_1001.jpg',540,305,1080,610);if(bg){bg.setScaleX(1080/bg.width);bg.setScaleY(610/bg.height);bg.setOpacity(70);}
    this.panel(root,20,512,1040,78,cc.color(31,39,42,245),true);
    this.txt(root,'RAID BOSS · HỢP CHIẾN',540,557,29,cc.color(255,218,142));
    this.txt(root,'2–5 người · Mỗi người góp 1 ninja · 1 chìa khóa sắt/người/trận · Không giới hạn lượt',540,525,16);
    var close=new cc.MenuItemImage(UiRes.button_close_up,UiRes.button_close_down,function(){this.removeFromParent(true);},this);var cm=new cc.Menu(close);cm.setPosition(1020,557);root.addChild(cm);
    this.panel(root,42,470,300,34,cc.color(24,39,43,245));this.panel(root,706,470,330,34,cc.color(52,39,24,245));
    var d=this._data,r=d&&d.room,currentBoss=this.bossInfo(r?r.bossId:this._bossId),reward=r&&typeof r.rewardPreview==='number'?r.rewardPreview:currentBoss.reward;this.txt(root,'Chìa khóa sắt: '+(d?d.keyCount:0),145,488,18);this.txt(root,'Thắng: '+reward+' '+RaidTeam.rewardName(r||(d&&d.rules))+' / người',865,488,18,cc.color(255,213,105));
    if(!r){
        this.panel(root,42,123,478,335);this.panel(root,548,123,488,335);
        this.panel(root,56,397,450,47,cc.color(50,40,28,245),true);this.panel(root,562,397,460,47,cc.color(33,44,48,245));
        this.txt(root,'LẬP ĐỘI RAID',281,420,23,cc.color(255,218,142));this.txt(root,'VÀO PHÒNG BẠN BÈ',792,420,23,cc.color(255,218,142));
        var bosses=this.bossChoices(),boss=this.bossInfo(this._bossId);
        this.portrait(root,boss.heroId,1,108,309,74,true);this.txt(root,'+',158,309,24);this.portrait(root,boss.tailId,1,208,309,74,true);var bossName=this.txt(root,boss.name,355,340,21,cc.color(232,170,255));if(bossName.width>276)bossName.setScale(276/bossName.width);this.txt(root,boss.lineup,355,309,15);this.txt(root,'Thưởng: '+boss.reward+' '+RaidTeam.rewardName(d&&d.rules)+' / người',355,282,15,cc.color(255,213,105));
        this.action(root,'‹',286,258,function(){var list=this.bossChoices(),index=list.map(function(b){return b.id;}).indexOf(this._bossId);this._bossId=list[(index+list.length-1)%list.length].id;this.renderRaid();},true,64);this.action(root,'›',421,258,function(){var list=this.bossChoices(),index=list.map(function(b){return b.id;}).indexOf(this._bossId);this._bossId=list[(index+1)%list.length].id;this.renderRaid();},true,64);
        this.action(root,'TẠO PHÒNG',281,175,function(){this.requestRaid('RaidCreate',[this._bossId]);},!this._pending&&d&&d.keyCount>=1,230);
        this.txt(root,'Nhập mã 6 số do chủ phòng gửi',792,360,18);this.panel(root,635,248,314,88,cc.color(10,20,27,255),true);
        var edit=this._input=new cc.EditBox(cc.size(280,60),new cc.Scale9Sprite(UiRes.button_blue_up));edit.setPosition(792,292);edit.setFontSize(28);edit.setMaxLength(6);edit.setPlaceHolder('Mã phòng');edit.setString(this._code);edit.setDelegate({editBoxTextChanged:function(box,text){this._code=text;}.bind(this)});root.addChild(edit);
        this.action(root,'VÀO PHÒNG',792,175,function(){this._code=this._input.getString();this.requestRaid('RaidJoin',[this._code]);},!this._pending&&d&&d.keyCount>=1,230);
        this.panel(root,42,42,994,57,cc.color(20,29,34,245));this.txt(root,this._msg||'Gửi mã cho bạn bè → mỗi người chọn 1 ninja → bắt đầu',540,72,18);return;
    }
    var roomBoss=this.bossInfo(r.bossId);this.panel(root,42,382,994,78);this.portrait(root,roomBoss.heroId,1,85,421,44,true);this.portrait(root,roomBoss.tailId,1,145,421,44,true);
    this.txt(root,'Kaguya Hắc Hóa · '+roomBoss.name,425,433,21,cc.color(232,170,255));this.txt(root,roomBoss.lineup+' · Đội '+r.members.length+'/5',425,407,15);
    this.panel(root,705,391,196,60,cc.color(12,24,30,255),true);this.txt(root,'MÃ PHÒNG',803,437,14);this.txt(root,r.code,803,407,28,cc.color(255,221,116));
    var mine=null;for(var i=0;i<5;i++){
        var m=r.members[i],x=42+i*202,card=this.panel(root,x,127,186,238,m&&m.playerId===gamePlayer.id?cc.color(35,51,49,255):cc.color(23,32,42,250),m&&m.playerId===gamePlayer.id);
        this.panel(card,12,16,162,161,cc.color(12,21,29,200));
        if(!m){this.txt(card,'+',93,145,48,cc.color(109,122,124));this.txt(card,'VỊ TRÍ '+(i+1),93,202,13,cc.color(168,151,116));this.txt(card,'Chờ đồng đội',93,73,17);this.txt(card,'Gửi mã để mời bạn',93,42,13);continue;}
        if(m.playerId===gamePlayer.id)mine=m;
        this.image(card,gamePlayer.getIcon(m.icon||1010020),32,202,40,40);this.image(card,gamePlayer.getFrame(m.icon||1010020),32,202,44,44);
        var name=this.txt(card,m.name,116,208,16);if(name.width>116)name.setScale(116/name.width);this.txt(card,'Lv.'+(m.level||1)+(m.playerId===r.hostId?' · Chủ phòng':''),116,184,12,cc.color(223,187,109));
        if(m.heroId){this.portrait(card,m.heroId,m.heroQuality,93,119,84);var hn=this.txt(card,this.heroName(m.heroId),93,57,17);if(hn.width>170)hn.setScale(170/hn.width);this.txt(card,m.hasEntryKey?'Đã chọn · Đủ chìa':'Thiếu chìa khóa sắt',93,31,13,m.hasEntryKey?cc.color(141,231,164):cc.color(255,151,110));}
        else{this.image(card,UiRes.kuang_ninja,93,119,88,88);this.txt(card,'+',93,120,38);this.txt(card,'Đang chọn ninja',93,45,15,cc.color(232,197,133));}
        if(m.playerId===gamePlayer.id&&r.state==='waiting'){var hit=new cc.MenuItemFont('                     \n                     \n                     ',this.openHeroPicker,this);hit.setFontSize(22);var hm=new cc.Menu(hit);hm.setPosition(93,115);card.addChild(hm);}
    }
    if(r.state==='waiting'){
        this.action(root,mine&&mine.heroId?'ĐỔI NINJA':'CHỌN NINJA',540,88,this.openHeroPicker,!this._pending,220);
        var ready=r.members.length>=2&&r.members.every(function(m){return !!m.heroId&&m.hasEntryKey;});
        if(r.hostId===gamePlayer.id)this.action(root,'BẮT ĐẦU',883,73,function(){this._msg='Đang chốt đội hình…';this.requestRaid('RaidStart',[]);this.renderRaid();},ready&&!this._pending,230);
        else this.txt(root,'Chờ chủ phòng bắt đầu',878,73,17);
        this.txt(root,this._msg||(ready?'Đội hình đã đủ điều kiện xuất trận':'Cần ít nhất 2 người, mỗi người chọn ninja và có 1 chìa khóa sắt'),540,42,15);
    }else this.txt(root,r.state==='simulating'?'Đang tính trận…':(r.win?'CHIẾN THẮNG · Đã nhận '+r.reward+' '+RaidTeam.rewardName(r):'Trận kết thúc · Chưa hạ được boss'),675,75,20);
    this.action(root,'RỜI PHÒNG',171,73,function(){this.requestRaid('RaidLeave',[]);},r.state!=='simulating'&&!this._pending,200);
};
/* Reuse the chapter selector board, filters and FightEmbattleHeroItem cards. No chapter RPC/state writes. */
var RaidHeroPicker=BaseLayer.extend({
    ctor:function(owner,heroId){this._super();this.owner=owner;this.selected=heroId||0;this.filter=0;this.renderPicker();EventDispatcher.shared().addListener(EventConst.chooseHero,function(cmd,data){if(!data||!data[0])return;this.selected=data[0].id;this.drawHeroes();this.updatePreview();},this);},
    renderPicker:function(){
        var root=this.root=this.owner.stage(this);
        this.owner.panel(root,45,501,990,68,cc.color(31,39,42,245),true);this.owner.txt(root,'CHỌN NINJA THAM GIA RAID',540,542,26,cc.color(255,221,144));this.owner.txt(root,'Chọn 1 ninja của bạn · Xác nhận để góp vào đội',540,517,15);
        this.owner.panel(root,45,151,760,334,cc.color(10,22,36,220));this.owner.panel(root,821,151,214,334,cc.color(16,30,45,235));
        this.owner.txt(root,'VỊ TRÍ NINJA',928,461,18,cc.color(255,221,144));this.filterButtons=[];
        var labels=['Tất cả','Hàng trước','Hàng giữa','Hàng sau'];for(var i=0;i<4;i++)(function(index,self){self.filterButtons.push(self.owner.action(root,labels[index],928,413-index*65,function(){self.filter=index;self.drawHeroes();},true,174));})(i,this);
        this.scroll=ccui.ScrollView.create();this.scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);this.scroll.setTouchEnabled(true);this.scroll.setSize(cc.size(736,310));this.scroll.setPosition(57,163);this.scroll.setClippingEnabled(true);root.addChild(this.scroll);
        this.owner.panel(root,45,42,990,92,cc.color(12,25,37,235));this.preview=new cc.Node();root.addChild(this.preview);
        this.owner.action(root,'HỦY',703,87,this.closePicker.bind(this),true,150);this.owner.action(root,'XÁC NHẬN',920,87,function(){if(!this.selected){NumUnit.prompts('Hãy chọn 1 ninja');return;}var id=this.selected,owner=this.owner;this.closePicker();owner.requestRaid('RaidSelect',[id]);}.bind(this),true,190);
        this.updatePreview();
        this.drawHeroes();
    },
    drawHeroes:function(){
        this.scroll.removeAllChildren();var heroes=[];for(var i=0;i<gamePlayer.getHeros.length;i++){var h=new FightHeroConfig(gamePlayer.getHeros[i]);if(!this.filter||h.hero.type===this.filter){h.isChosen=h.id===this.selected;heroes.push(h);}}
        EmbattlePanel.prototype.onSortHero.call(this,heroes);var height=Math.max(310,Math.ceil(heroes.length/5)*151+12);this.scroll.setInnerContainerSize(cc.size(736,height));
        if(this.filterButtons)for(var b=0;b<this.filterButtons.length;b++)this.filterButtons[b].setColor(b===this.filter?cc.color(255,235,165):cc.color(175,185,195));
        for(var j=0;j<heroes.length;j++){
            var x=9+j%5*145,y=height-151-Math.floor(j/5)*151;
            var tile=this.owner.panel(this.scroll,x,y,136,140,heroes[j].isChosen?cc.color(61,60,34,245):cc.color(27,42,58,245),heroes[j].isChosen);
            var item=new FightEmbattleHeroItem(heroes[j]);item.setAnchorPoint(cc.p(0,0));item.setScale(.8);item.setPosition(26,44);tile.addChild(item);
            var label=this.owner.txt(tile,heroes[j].hero.name||('Ninja '+heroes[j].id),68,22,15);if(label.width>126)label.setScale(126/label.width);
        }
        if(!heroes.length)this.owner.txt(this.scroll,'Chưa có ninja ở vị trí này',368,155,19);
    },
    updatePreview:function(){this.preview.removeAllChildren();var h=null;for(var i=0;i<gamePlayer.getHeros.length;i++)if(gamePlayer.getHeros[i].id===this.selected)h=gamePlayer.getHeros[i];if(h)this.owner.portrait(this.preview,h.id,h.quality.quality,96,88,56);this.owner.txt(this.preview,this.selected?'ĐÃ CHỌN · '+this.owner.heroName(this.selected):'CHƯA CHỌN NINJA',338,102,19,cc.color(255,221,144));this.owner.txt(this.preview,'Chỉ áp dụng cho Raid · Không đổi đội hình đi ải',338,73,13);},
    closePicker:function(){this.owner._picker=null;this.removeFromParent(true);},
    onExit:function(){if(this.owner&&this.owner._picker===this)this.owner._picker=null;EventDispatcher.shared().removeListenerByDelgate(this);this._super();}
});

/* J154 — CẤU HÌNH GIAO DIỆN màn chính do admin đặt (server_state 'uiConfig', server/handlers/zzz_ui_config.js).
   7 khoá: recharge=btn_shop (:1026), sign=btn_sign_in (:1037), activity=btn_active (:1042),
   first_recharge=btn_gift (:1053), medal=nút vòng quay (:2821), battlepass=huy hiệu (installBadge :3341),
   raid=nút RAID (RaidTeam.installEventEntry :3549). Server đẩy lệnh `UiConfig` lúc Login và mỗi lần admin
   đổi; KHÔNG có lệnh/dữ liệu lỗi (server cũ) ⇒ giữ nguyên giao diện như trước, không ẩn gì. */
var UiConfigView = (function () {
    var CMD = "UiConfig";
    function hiddenMap(cfg) {
        var out = {}, list = cfg && cfg.hidden;
        if (!list || !list.length) return out;
        for (var i = 0; i < list.length; i++) out[String(list[i])] = true;
        return out;
    }
    // Ẩn/hiện node theo cấu hình, NHỚ trạng thái game đang đặt (btn_gift :1092-1112, btn_lvup) để bỏ
    // cấu hình không bật lại thứ game đang ẩn.
    function keep(node, hide) {
        if (!node) return;
        if (hide) {
            if (node._uiCfgHidden !== true) { node._uiCfgVisible = node.isVisible(); node._uiCfgHidden = true; }
            node.setVisible(false);
        } else if (node._uiCfgHidden === true) {
            node._uiCfgHidden = false;
            node.setVisible(node._uiCfgVisible !== false);
        }
    }
    // Hàng icon chính: xếp lại sát nhau từ x=230, cách 105 như vị trí gốc (:1028/:1038/:1043/:1054/:1060).
    // Trả x của khe kế tiếp để đặt hàng icon sự kiện.
    function layoutBar(layer, hidden) {
        var bar = layer._uiBar;
        if (!bar) return 230;
        var y = WINSIZE.height - 115, x = 230, keys = ["recharge", "sign", "activity", "first_recharge"];
        for (var i = 0; i < keys.length; i++) {
            var node = bar[keys[i]], hide = !!hidden[keys[i]];
            keep(node, hide);
            if (!node || hide) continue;
            node.setPosition(x, y);
            x += 105;
        }
        // Nút lên cấp không nằm trong 7 khoá nhưng phải dồn theo icon cuối (gốc: btn_gift.x + 105, :1060).
        if (bar.lvup) bar.lvup.setPosition(x, y + 1);
        // Hiệu ứng + chấm đỏ vẽ theo toạ độ icon lúc tạo (:1032/:1048/:1069/:1154) ⇒ dời theo.
        var eff = [[layer._effect_recharge, "recharge"], [layer._effect_activity, "activity"]];
        for (var e = 0; e < eff.length; e++) {
            var ef = eff[e][0], src = bar[eff[e][1]];
            if (!ef || !src) continue;
            keep(ef, !!hidden[eff[e][1]]);
            if (!hidden[eff[e][1]]) ef.setPosition(src.x, src.y);
        }
        var marks = [[layer.mark_sign_in, bar.sign], [layer.mark_active, bar.activity]];
        for (var m = 0; m < marks.length; m++) {
            var mk = marks[m][0], ic = marks[m][1];
            if (!mk || !ic) continue;
            mk.setPosition(ic.x + ic.width / 2 - 15, ic.y + ic.height / 2 - 15);
        }
        // Hàng sự kiện đứng ở btn_gift (gốc :2804-2812): btn_gift đang hiện ⇒ +105, bị ẩn ⇒ đúng chỗ đó.
        var gift = bar.first_recharge;
        if (!!hidden.first_recharge || !gift) return x;
        return gift.isVisible() ? x : x - 105;
    }
    // Hàng icon sự kiện (this.zhuangPanMenu, dựng lại mỗi lần updateZhuanPanPos): ẩn 3 khoá rồi xếp các
    // nút còn hiện sát nhau, cách 105 (giữ nguyên y; RaidTeam xếp cột riêng, cấu hình thắng sau cùng).
    function layoutEvents(layer, hidden) {
        var host = layer.zhuangPanMenu;
        if (!host || !host.getChildren) return;
        var ch = host.getChildren(), shown = [];
        for (var i = 0; i < ch.length; i++) {
            var node = ch[i];
            var key = node._uiKey || (node === host._battlePassBadge ? "battlepass" : (node === host._raidEventEntry ? "raid" : ""));
            var hide = !!(key && hidden[key]);
            keep(node, hide);
            if (!hide) shown.push(node);
        }
        shown.sort(function (a, b) { return a.getPositionX() - b.getPositionX(); });
        for (var j = 0; j < shown.length; j++) shown[j].setPosition(j * 105, shown[j].getPositionY());
    }
    function apply(layer, cfg) {
        if (!layer) return;
        var hidden = hiddenMap(cfg);
        var next = layoutBar(layer, hidden);
        if (layer.zhuangPanMenu) layer.zhuangPanMenu.setPosition(next, WINSIZE.height - 115);
        layoutEvents(layer, hidden);
    }
    function install(layer) {
        if (!layer || !layer._uiBar) return;
        if (!layer._uiCfgListening) {
            layer._uiCfgListening = true;
            // delegate=layer ⇒ onExit gọi removeListenerByDelgate tự bỏ (không rò listener).
            EventDispatcher.shared().addListener(CMD, function (cmd, data) {
                var err = pkgReader.getPkgError ? pkgReader.getPkgError(data) : null;
                if (err || !data || !data.data) return; // lỗi/server cũ: giữ nguyên
                layer._uiCfg = data.data;
                Cache.uiConfig = data.data; // GiftView đọc first_gift (GiftView.js initGift)
                apply(layer, layer._uiCfg);
            }, layer);
            // Quà nạp đầu vừa hiện lại do game ⇒ áp lại ngay (không để icon bị cấu hình ẩn lọt ra).
            EventDispatcher.shared().addListener(EventConst.GotReachargeGift, function () {
                apply(layer, layer._uiCfg || null);
            }, layer);
        }
        Netty.shared().sendPackage(CMD, []); // hỏi cấu hình mỗi lần vào màn chính
        if (layer._uiCfg) apply(layer, layer._uiCfg);
    }
    var upd = MainSceneLayer.prototype.updateZhuanPanPos;
    MainSceneLayer.prototype.updateZhuanPanPos = function () {
        if (upd) upd.apply(this, arguments);
        apply(this, this._uiCfg || null); // đứng SAU installBadge/RaidTeam: vị trí cuối là của cấu hình
    };
    var ent = MainSceneLayer.prototype.onEnter;
    MainSceneLayer.prototype.onEnter = function () {
        if (ent) ent.apply(this, arguments);
        install(this);
    };
    return {apply: apply, install: install};
})();

/* T181 — chữ luật tự khớp server (mainCtrl/RuleText.js): hỏi `RuleVars` mỗi lần vào màn chính; server tự đẩy lại khi số đổi. */
(function () {
    var ent = MainSceneLayer.prototype.onEnter;
    MainSceneLayer.prototype.onEnter = function () {
        if (ent) ent.apply(this, arguments);
        if (typeof RuleText !== "undefined") { RuleText.listen(); RuleText.refresh(true); }
    };
})();

/* J339 — hiệu ứng mùa ở làng (modules/season/SeasonFx.js): tuyết Giáng sinh / cánh hoa Tết, bật tắt bằng
   tunables `season.*`. RuleVars (RuleText.vars) có thể về SAU onEnter ⇒ thử lại vài nhịp, idempotent
   (cùng cấu hình thì không dựng thêm layer). Rời màn ⇒ gỡ sạch + unschedule. */
(function () {
    var ent = MainSceneLayer.prototype.onEnter;
    MainSceneLayer.prototype.onEnter = function () {
        if (ent) ent.apply(this, arguments);
        var self = this;
        var tryInstall = function () {
            try { SeasonFx.install(self); } catch (e) { cc.log("SeasonFx.install: " + e); }
        };
        tryInstall();
        this._seasonTry = tryInstall;
        this.schedule(tryInstall, 2);
    };
    var ext = MainSceneLayer.prototype.onExit;
    MainSceneLayer.prototype.onExit = function () {
        if (this._seasonTry) this.unschedule(this._seasonTry);
        try { SeasonFx.teardown(this); } catch (e2) { cc.log("SeasonFx.teardown: " + e2); }
        if (ext) ext.apply(this, arguments);
    };
})();
