/**
 * Created by Administrator on 2015/1/16.
 *
 * "忍者任务界面"
 */
var MissionView = BaseLayer.extend({
    _data: null,
    bg: null,
    _title: null,
    _level: null,
    _sp_txt: null,
    _complete_count_txt: null,
    _intro: null,
    _reward_exp: null,
    _reward_gold: null,
    _refresh_txt: null,
    _rewardSprite: null,
    _taskData: null, // 任务关卡信息
    _spImg: null,

    ctor: function(data) {
        this._data = data;
        this._super();
    },

    addRes: function() {
        this._super(res_ninjamisstion);
    },

    initLayer: function() {
        this._super();
        MAINSCENE.currentViewStatus = MAINSCENE.MISSION_VIEW;

        this.bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2 - 30, MissionRes.ninjamission_bg, this);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);

        // 关卡名
        var title_bg = NumUnit.initImage(WINSIZE.width / 2 - 150, this.bg.y + this.bg.height / 2 - 70, MissionRes.ninjamission_title_floor, this);
        this._title = NumUnit.initLabel(title_bg.x - title_bg.width / 2 + 50, title_bg.y, this, 36, "", cc.color.YELLOW, null, 0, 0, 0);

        // 说明按钮
        var explain_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        explain_btn.setPosition(this.bg.x + this.bg.width / 2 - 100, title_bg.y);
        NumUnit.initLabelWithStrParser(explain_btn.width / 2, explain_btn.height / 2, explain_btn, LANSTR.MissionView_explain, null, null, null, 0, 0, null, null, gameColor.btn_yellow);
        var menu_explain = cc.Menu.create(explain_btn);
        menu_explain.setPosition(0, 0);
        this.addChild(menu_explain);

        // 等级
        this._level = NumUnit.initImage(explain_btn.x - 120, explain_btn.y - 20, MissionRes.level_s, this);

        //体力消耗
        var sp_bg = NumUnit.initImage(this.bg.x - 250, title_bg.y - 60, MissionRes.ninjamission_floor, this);
        this._sp_txt = NumUnit.initLabel(sp_bg.x - 20, sp_bg.y, this, 22, "");
        this._spImg = NumUnit.initImage(this._sp_txt.x, this._sp_txt.y, UiRes.icon_food, this);
        this._spImg.setScale(0.6);

        //完成次数
        var complete_count_bg = NumUnit.initImage(this.bg.x + 80, sp_bg.y, MissionRes.ninjamission_floor, this);
        this._complete_count_txt = NumUnit.initLabel(complete_count_bg.x, complete_count_bg.y, this, 22, "");
        //介绍
        this._intro = NumUnit.initLabel(this.bg.x - this.bg.width / 2 + 50, this.bg.height - 150, this, 22, "", null, null, this.bg.width - 100, 0, 0, 1);
        //        this._intro.setDimensions(this.bg.width - 100, 80);

        // 任务奖励
        var rewardImg = NumUnit.initImage(this.bg.x - 250, this.bg.y + 40, MissionRes.ninjamission_reward, this);
        this._reward_exp = NumUnit.initLabel(this.bg.x + rewardImg.width / 2 - 230, rewardImg.y, this, 22, "", null, null, 0, 0, 0);
        this._reward_gold = NumUnit.initLabel(this._reward_exp.x + 300, rewardImg.y, this, 22, "", null, null, 0, 0, 1);
        var goldImg = NumUnit.initImage(this._reward_gold.x + 20, rewardImg.y, UiRes.icon_gold, this);
        goldImg.setScale(0.6);

        // 宝箱掉落
        this._rewardSprite = cc.Layer.create();
        this.addChild(this._rewardSprite);
        this._rewardSprite.setPosition(0, 0);

        // 刷新次数
        var refresh_bg = NumUnit.initImage(this.bg.x - this.bg.width / 2 + 160, this.bg.y - this.bg.height / 2 + 150, MissionRes.ninjamission_floor, this);
        this._refresh_txt = NumUnit.initLabel(refresh_bg.x, refresh_bg.y, this, 22, "");

        // 金币刷新
        var refrest_btn_gold = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRefrestByGold, this);
        refrest_btn_gold.setPosition(refresh_bg.x - 30, refresh_bg.y - 60);
        NumUnit.initLabelYellow(refrest_btn_gold.width / 2 - 20, refrest_btn_gold.height / 2, refrest_btn_gold, 20, LANSTR.MissionView_refresh + ConfigGlobalVar.TASK_GOLD_REFRESH_COST);
        var refrest_gold_img = NumUnit.initImage(refrest_btn_gold.width / 2 + 60, refrest_btn_gold.height / 2, UiRes.icon_gold, refrest_btn_gold);
        refrest_gold_img.setScale(0.6);

        // 钻石刷新
        var refrest_btn_money = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRefrestByMoney, this);
        refrest_btn_money.setPosition(refrest_btn_gold.x + 200, refrest_btn_gold.y);
        NumUnit.initLabelYellow(refrest_btn_money.width / 2 - 20, refrest_btn_money.height / 2, refrest_btn_money, 20, LANSTR.MissionView_refresh + ConfigGlobalVar.TASK_STONE_REFRESH_COST);
        var refrest_money_img = NumUnit.initImage(refrest_btn_money.width / 2 + 60, refrest_btn_money.height / 2, UiRes.icon_money, refrest_btn_money);
        refrest_money_img.setScale(0.6);

        NumUnit.initLabel(refrest_btn_money.x, refrest_btn_money.y - 50, this, 24, LANSTR.MissionView_onlylevelAS);

        // 开始任务
        var start_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toStart, this);
        start_btn.setPosition(this.bg.x + this.bg.width / 2 - 120, refresh_bg.y - 20);
        NumUnit.initLabelYellow(start_btn.width / 2, start_btn.height / 2, start_btn, 24, LANSTR.MissionView_start);

        // 一键完成
        var onekey_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.oneKeyComptele, this);
        onekey_btn.setPosition(start_btn.x, start_btn.y - 70);
        NumUnit.initLabelYellow(onekey_btn.width / 2 - 20, onekey_btn.height / 2, onekey_btn, 20, LANSTR.MissionView_onekey + " " + ConfigGlobalVar.TASK_SEEEP_STONE_COST);
        var onekey_money_img = NumUnit.initImage(onekey_btn.width / 2 + 60, onekey_btn.height / 2, UiRes.icon_money, onekey_btn);
        onekey_money_img.setScale(0.6);

        var menu = cc.Menu.create(refrest_btn_gold, refrest_btn_money, start_btn, onekey_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        this.commitData();
    },

    setData: function(data) {
        this._data = data;
        this.commitData();
    },

    commitData: function() {
        if (!this._data) return;
        this._taskData = Config.task[this._data.task_id];
        if (!this._taskData) return;
        this._title.string = this._taskData.name;
        var levelResName = this.getMissionIconByLevel(this._taskData.lv);
        if (levelResName)
        {
            this._level.setSpriteFrame(levelResName);
        }

        this._sp_txt.string = LANSTR.MissionView_costsp + this._taskData.cost_sp;
        this._spImg.x = this._sp_txt.x + this._sp_txt.width - 30;
        var countTxt = cc.formatStr(LANSTR.MissionView_complete, this._data.today_count, this._data.total_count);
        this._complete_count_txt.string = countTxt;
        this._intro.string = "    " + this._taskData.task_desc;
        this._reward_exp.string = this._taskData.team_exp + LANSTR.MissionView_exp;
        this._reward_gold.string = this._taskData.gold;
        var refreshStr = cc.formatStr(LANSTR.MissionView_refreshcount, this._data.gold_refresh_count, ConfigGlobalVar.TASK_GOLD_REFRESH_PER_DAY_COUNT);
        this._refresh_txt.string = refreshStr;

        this._rewardSprite.removeAllChildren();
        var drops = Config.box_drop[this._taskData.box_id];
        if (drops)
        {
            var box_arr = [];
            for (var i in drops)
            {
                box_arr.push(drops[i]);
            }

            box_arr.sort(function(a, b) {
                if (a.item_id < b.item_id)
                    return -1;
                else
                    return 1;
            });
            for (var i = 0; i < box_arr.length; i++)
            {
                var dropItem = new FightEndDropBoxItem(box_arr[i]);
                dropItem.x = this.bg.x - this.bg.width / 2 + 240 + i * 105;
                dropItem.y = this.bg.y - 45;
                dropItem.anchorX = 0;
                dropItem.anchorY = 0;
                this._rewardSprite.addChild(dropItem, 1);
            }
        }
    },

    /**
     * 根据等级获取
     * @param level
     */
    getMissionIconByLevel: function(level) {
        switch (level)
        {
            case MISSIONLEVEL_A:
                return MISSION_RES_A;
            case MISSIONLEVEL_B:
                return MISSION_RES_B;
            case MISSIONLEVEL_C:
                return MISSION_RES_C;
            case MISSIONLEVEL_D:
                return MISSION_RES_D;
            case MISSIONLEVEL_S:
                return MISSION_RES_S;
            default:
                return null;
        }
    },

    onExplain: function() {
        var explain = new ExplainView();
        this.addChild(explain);
    },

    //元宝刷新
    toRefrestByGold: function() {
        EventDispatcher.shared().addListener(SVRCMD.RefreshTask, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.RefreshTask);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) return;

            this.setData(data.data);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.RefreshTask, [1]);    // 1为金币刷新，2为钻石刷新
    },

    //金币刷新
    toRefrestByMoney: function() {
        if (gamePlayer.vip_lv < ConfigGlobalVar.TASK_STONE_REFRESH_VIP_LIMIT)
        {
            var limitString = cc.formatStr(LANSTR.MissionView_zuanshishuaxin, ConfigGlobalVar.TASK_STONE_REFRESH_VIP_LIMIT);
            NumUnit.prompts(limitString);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.RefreshTask, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.RefreshTask);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this.setData(data.data);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.RefreshTask, [2]);    // 1为金币刷新，2为钻石刷新
    },

    toStart: function() {
        if (this._data.today_count >= this._data.total_count)
        {
            NumUnit.prompts(LANSTR.MissionView_renwuwanchengcishuman);
            return;
        }
        if (gamePlayer.sp < this._taskData.cost_sp)
        {
            var curScene = cc.director.getRunningScene();
            NumUnit.confirm(LANSTR.FightGoView_buysp, function() {
                var shop = new ShopSp();
                curScene.addChild(shop, 27);
            });
            return;
        }
        var layer = new MissionEmbattleView(this._taskData);
        layer.setData(this._taskData);
        this.addChild(layer);
    },

    //一键完成
    oneKeyComptele: function() {
        var curScene = cc.director.getRunningScene();

        // LUẬT CHỦ GAME 2/11 (bug #152): nhiệm vụ bậc S không hoàn thành nhanh được (lv 5 =
        // MISSIONLEVEL_S, kể cả nhiệm vụ S thức tỉnh). Chặn ngay tại client, trước mọi lệnh gửi đi.
        if (this._taskData && this._taskData.lv == MISSIONLEVEL_S)
        {
            NumUnit.prompts("Nhiệm vụ bậc S không thể hoàn thành nhanh");
            return;
        }

        if (gamePlayer.vip_lv < ConfigGlobalVar.TASK_SWEEP_VIP_LIMIT)
        {
            var limitString = cc.formatStr(LANSTR.MissionView_yijianwancheng, ConfigGlobalVar.TASK_SWEEP_VIP_LIMIT);
            NumUnit.prompts(limitString);
            return;
        }

        if (this._data.today_count >= this._data.total_count)
        {
            NumUnit.prompts(LANSTR.MissionView_renwuwanchengcishuman);
            return;
        }

        if (gamePlayer.sp < this._taskData.cost_sp)
        {
            NumUnit.confirm(LANSTR.FightGoView_buysp, function() {
                var shop = new ShopSp();
                curScene.addChild(shop, 27);
            });
            return;
        }

        if (gamePlayer.stone < ConfigGlobalVar.TASK_SEEEP_STONE_COST)
        {
            NumUnit.confirm(LANSTR.MissionView_stonebuzu, function() {
                var shop = new ShopStone();
                curScene.addChild(shop, 27);
            });
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.TaskSweep, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.TaskSweep);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            Netty.shared().sendPackage(SVRCMD.TaskInfo, []);

            var drops = data.data.items; //任务完成掉落物品
            EventDispatcher.shared().addListener(SVRCMD.TaskInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.TaskInfo);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) return;

                var rewardView = new MissionRewardView(this._data.task_id, drops, 1);
                curScene.addChild(rewardView, 27);

                this.setData(data.data);
            }, this);

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.TaskSweep, []);
    }
});
