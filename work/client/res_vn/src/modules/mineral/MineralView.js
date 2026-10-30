/**
 * Created by Administrator on 2014/10/8.
 */

var MineralView = BaseLayer.extend({

    _frame: null,        // 外框
    _hold_num: 0,        // 同时占领个数
    _hold_max: 2,        // 同时最大占领个数
    _hold_num_today: 0,  // 今日占领个数
    _hold_max_today: 6,  // 今日最大占领个数
    _plunder_num: 2,     // 可掠夺次数
    _plunder_max: 2,     // 最大掠夺次数
    allData: null,
    pageView: null,
    page_now: 0,         // 当前页数
    leftBtn: null,
    rightBtn: null,
    _time_remain: 0,     // 剩余时间

    node_hold: null,     // 占领文字集合
    node_plunder: null,  // 掠夺文字集合
    node_find: null,     // 重新查找

    txt_all_gold: null,
    txt_all_stone: null,
    txt_hold_had: null,
    txt_hold_time: null,
    txt_hold_upvip: null,
    txt_hold_num: null,
    txt_hold_num_today: null,

    txt_plunder_times: null,
    txt_plunder_upvip: null,

    ctor: function() {
        this.allData = [];
        MineralData.heros = [];

        this.page_now = 0;
        this._hold_max = 2 + Math.floor(gamePlayer.vip_lv / 6);
        this._hold_max_today = 6 + Math.floor(gamePlayer.vip_lv / 3);
        this._plunder_max = 2 + gamePlayer.vip_lv;
        this._time_remain = 3600 * parseInt(ConfigGlobalVar.TREASURE_FULL_HORE);

        MAINSCENE.currentViewStatus = MAINSCENE.MINERAL_VIEW;
        this._super();
    },

    addRes: function() {
        this._super(res_mineral);
    },

    initLayer: function() {
        // 外框
        this._frame = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.judian_frame, this, 1);
        NumUnit.initImage(this._frame.width / 2, this._frame.height - 50, resPlist.judian_text_judian, this._frame);

        // 回退按钮
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 3);

        EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var dailyCount = data.data["dailyCount"];
            if (dailyCount)
            {
                this._hold_num_today = dailyCount["DUG_COUNT"] || 0;
                var count = dailyCount["PLUNDER_COUNT"] || 0;
                this._plunder_num = this._plunder_max - count;
            }

            Netty.shared().sendPackage(SVRCMD.GetTreasureDropMulti, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.GetTreasureDropMulti, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetTreasureDropMulti);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            var mulit = data.data["mulit"];
            if (mulit)
                MineralData.mulit = mulit + 1;
            else
                MineralData.mulit = 1;

            Netty.shared().sendPackage(SVRCMD.GetAllHeroStatus, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.GetAllHeroStatus, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllHeroStatus);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var heros = data.data.heros;
            for (var i in heros)
            {
                for (var j in gamePlayer.getHeros)
                {
                    if (heros[i].hero_id == gamePlayer.getHeros[j].id)
                    {
                        gamePlayer.getHeros[j].idle = heros[i].status;
                        break;
                    }
                }
            }

            Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var group = data.data;
            if (group["playerGroup"])
                MineralView.group_name = group["group"]["name"];
            else
                MineralView.group_name = "";

            Netty.shared().sendPackage(SVRCMD.PlayerTreasure, []);
        }, this);

        // 获取初始信息
        EventDispatcher.shared().addListener(SVRCMD.PlayerTreasure, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerTreasure);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var treasures = data.data["treasures"];
            for (var j in treasures)
            {
                if (treasures[j].can_pick == 1)
                {
                    var v = treasures.splice(j, 1);
                    treasures.unshift(v[0]);
                }
            }

            for (var i in treasures)
            {
                var vo = new PlunderVo(treasures[i]);
                this.allData.push(vo);
                MineralData.heros = MineralData.heros.concat(vo.hero_ids);
                if (vo.type != MineralData.TYPE_PLUNDER)
                    this._hold_num++;
            }

            // 掠夺结束 胜利后 给个假数据显示
            if (MineralData.PlunderWin && MineralData.PlunderData)
            {
                MineralData.PlunderData.can_pick = 1;
                MineralData.PlunderData.status = MineralData.REWARD_LITTLE;
                MineralData.PlunderData.type = MineralData.TYPE_REWARD;
                this.allData.unshift(MineralData.PlunderData);
            } else if (!MineralData.PlunderWin && MineralData.PlunderData)
            {
                this.page_now = this.allData.length;
            }

            MineralData.PlunderData = null;
            MineralData.PlunderWin = false;

            this.allData.push(new PlunderVo());

            this.initView();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyInfo, []);

        // 购买掠夺次数更新
        EventDispatcher.shared().addListener(EventConst.updatePlunderTimes, function(cmd, data) {
            this._plunder_num = data;
            this.txt_plunder_times.setString(LANSTR.Mineral_plundernum + this._plunder_num + "/" + this._plunder_max);
            this.initScroll();
        }, this);
    },

    initView: function() {
        // 左翻页
        this.leftBtn = new cc.MenuItemImage(UiRes.button_arrow_left, UiRes.button_arrow_left, this.onBeforeMap, this);
        this.leftBtn.x = 60;
        this.leftBtn.y = WINSIZE.height / 2 - 60;
        this.leftBtn.visible = false;

        // 右翻页
        this.rightBtn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onNextMap, this);
        this.rightBtn.x = WINSIZE.width - 60;
        this.rightBtn.y = this.leftBtn.y;
        //this.rightBtn.visible = false;

        // 防守记录
        var defBtn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.seeDefNotes, this);
        defBtn.setPosition(WINSIZE.width / 2 - 360, WINSIZE.height / 2 - 210);
        NumUnit.initLabelWithStrParser(defBtn.width / 2, defBtn.height / 2, defBtn, LANSTR.Mineral_defnote, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        // 规则
        var explainBtn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        explainBtn.setPosition(WINSIZE.width / 2 - 210, defBtn.y);
        NumUnit.initLabelYellow(explainBtn.width / 2, explainBtn.height / 2, explainBtn, 26, LANSTR.Mineral_rule);

        NumUnit.initImage(this.width / 2, defBtn.y, resPlist.judian_panel, this, 3);

        this.txt_hold_num = NumUnit.initLabel(WINSIZE.width / 2 - 430, WINSIZE.height / 2 + 160, this, Cache.languageConfig.MineralView_colonyTimeSize, LANSTR.Mineral_holdnumnow + "0/" + this._hold_max, cc.color.YELLOW, null, 0, 0, 0);
        this.txt_hold_num_today = NumUnit.initLabel(this.txt_hold_num.x, this.txt_hold_num.y - 35, this, Cache.languageConfig.MineralView_colonyTimeSize, LANSTR.Mineral_holdnumall + "0/" + this._hold_max_today, cc.color.YELLOW, null, 0, 0, 0);
        this.txt_hold_upvip = NumUnit.initLabel(this.txt_hold_num.x, this.txt_hold_num_today.y - 35, this, Cache.languageConfig.MineralView_colonyTimeSize, LANSTR.Mineral_tobevip, cc.color.YELLOW, null, 0, 0, 0);
        this.txt_hold_num.setLocalZOrder(3);
        this.txt_hold_num_today.setLocalZOrder(3);
        this.txt_hold_upvip.setLocalZOrder(3);

        var menu = cc.Menu.create(this.leftBtn, this.rightBtn, defBtn, explainBtn);
        menu.setPosition(0, 0);
        this.addChild(menu, 3);

        var a1 = cc.moveBy(1.0, cc.p(-15, 0));
        var a2 = cc.moveBy(1.0, cc.p(15, 0));
        var action1 = cc.repeatForever(cc.sequence(a1, a1.reverse()));
        var action2 = cc.repeatForever(cc.sequence(a2, a2.reverse()));
        this.leftBtn.runAction(action1);
        this.rightBtn.runAction(action2);

        this.initText();
        this.initScroll();
        this.updatePageDot(1);

        // 更新pageview显示
        EventDispatcher.shared().addListener(EventConst.updateMineral, function(cmd, data) {
            if (!data)
                return;
            this.page_now = data[0];
            var vo = data[1];       // 详细数据

            if (vo == null)
            {
                // 原来有敌方，再查找后无敌方
                if (data[2] && data[2].type != MineralData.TYPE_NONE)
                {  // 在掠夺页
                    this.allData.splice(this.page_now, 1);
                } else
                {                                                // 在首页
                    this.allData[this.page_now] = new PlunderVo();
                    for (var i in this.allData)
                    {
                        if (this.allData[i].type == MineralData.TYPE_PLUNDER)
                        {
                            this.allData.splice(parseInt(i), 1);
                            break;
                        }
                    }
                }
                this.page_now = this.allData.length - 1;
            }
            else if (vo.type == MineralData.TYPE_REWARD)
            {
                this.allData.splice(this.page_now, 1);  // 领奖励 删除当前页
                this.page_now = 0;
                if (vo.player_id == gamePlayer.id)       // 掠夺 领奖不减 页数跳至最后一页
                    this._hold_num--;
                else
                    this.page_now = this.allData.length - 1;
            }
            else
            {
                if (this._hold_num < this._hold_max && vo.type == MineralData.TYPE_HOLD)
                {    // 新占领一地
                    this._hold_num++;
                    this._hold_num_today++;
                    this.allData.push(new PlunderVo());
                } else
                {
                    var hadPlunder = false;     // 检查是否已有掠夺
                    if (vo.type == MineralData.TYPE_PLUNDER)
                    {
                        for (var i in this.allData)
                        {
                            if (this.allData[i].type == MineralData.TYPE_PLUNDER)
                            {
                                this.page_now = parseInt(i);    // 有掠夺地，页数更新
                                hadPlunder = true;
                                break;
                            }
                        }
                    }
                    if (!hadPlunder)     // 没有掠夺地
                        this.allData.push(new PlunderVo());
                }

                // 属性更新
                this.allData[this.page_now] = vo;
            }

            this.initScroll();
        }, this);
    },

    initText: function() {
        // 占领
        this.node_hold = cc.Node.create();
        this.node_hold.setContentSize(this._frame.width, this._frame.height);
        this._frame.addChild(this.node_hold, 2);
        this.node_hold.visible = false;

        this.txt_hold_had = cc.Node.create();
        this.txt_hold_had.setContentSize(this._frame.width, 40);
        this.txt_hold_had.setPosition(this._frame.width / 2 + 110, this._frame.height - 140);
        this.node_hold.addChild(this.txt_hold_had);

        var txt_1 = NumUnit.initLabel(0, 0, this.txt_hold_had, 26, LANSTR.Mineral_addall, cc.color.YELLOW, null, 0, 0, 0);
        var icon_1 = NumUnit.initImage(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, UiRes.icon_gold, this.txt_hold_had);
        icon_1.scale = 0.6;
        var txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this.txt_hold_had, 26, "0", cc.color.YELLOW, null, 0, 0, 0);
        var icon_2 = NumUnit.initImage(txt_2.x + txt_2.getContentSize().width + 45, icon_1.y, UiRes.icon_money, this.txt_hold_had);
        icon_2.scale = 0.6;
        NumUnit.initLabel(icon_2.x + 25, icon_2.y, this.txt_hold_had, 26, "0", cc.color.YELLOW, null, 0, 0, 0);

        this.txt_hold_time = NumUnit.initLabel(this.txt_hold_had.x, this.txt_hold_had.y - 35, this.node_hold, 26, LANSTR.Mineral_remaintime + NumUnit.getHourString(this._time_remain), cc.color.YELLOW, null, 0, 0, 0);

        // 掠夺
        this.node_plunder = cc.Node.create();
        this.node_plunder.setContentSize(this._frame.width, this._frame.height);
        this._frame.addChild(this.node_plunder, 2);
        this.node_plunder.visible = false;

        this.txt_plunder_times = NumUnit.initLabel(this._frame.width - 280, this._frame.height - 140, this.node_plunder, Cache.languageConfig.MineralView_preyTimeSize, LANSTR.Mineral_plundernum + "0/" + this._plunder_max, cc.color.YELLOW, null, 0, 0, 0);
        this.txt_plunder_upvip = NumUnit.initLabel(this.txt_plunder_times.x, this.txt_plunder_times.y - Cache.languageConfig.MineralView_vipInfoDy, this.node_plunder, Cache.languageConfig.MineralView_vipInfoSize, LANSTR.Mineral_vipplunder, cc.color.YELLOW, null, 300, 0, 0);

        // 掠夺 —— 重新查找按钮
        this.node_find = cc.Node.create();
        this.node_find.setContentSize(this._frame.width, this._frame.height);
        this._frame.addChild(this.node_find, 2);
        this.node_find.visible = false;

        var btn_find = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onPlunder, this);
        var menu = cc.Menu.create(btn_find);
        menu.setPosition(this._frame.width - 130, 85);
        this.node_find.addChild(menu);
        NumUnit.initLabelYellow(btn_find.width / 2, btn_find.height / 2, btn_find, 26, LANSTR.Mineral_findnew);
        var icon_gold = NumUnit.initImage(menu.x - 30, menu.y + 50, UiRes.icon_gold, this.node_find);
        icon_gold.scale = 0.6;
        NumUnit.initLabel(icon_gold.x + 25, icon_gold.y, this.node_find, 26, MineralData.FIND_GOLD, cc.color.YELLOW, null, 0, 0, 0);
    },

    initScroll: function() {
        if (this.pageView)
            this.pageView.removeFromParent();

        this.pageView = ccui.PageView.create();
        this.pageView.setSize(cc.size(920, 520));
        this.pageView.setPosition(WINSIZE.width / 2 - this.pageView.width / 2, WINSIZE.height / 2 - this.pageView.height / 2 - 30);
        this.addChild(this.pageView, 0);

        // 可以占领
        var holdCan = true;
        if (this._hold_num >= this._hold_max)
            holdCan = false;

        var holdMaxCan = true;
        if (this._hold_num_today >= this._hold_max_today)
            holdMaxCan = false;

        // 可以抢夺
        var plunderCan = true;
        if (this._plunder_num <= 0)
            plunderCan = false;

        for (var i = 0; i < this.allData.length; i++)
        {
            var item = new MineralItemRender(this.allData[i], i, holdCan, holdMaxCan, plunderCan);
            this.pageView.addPage(item);
        }

        this.pageView.addEventListener(this.pageViewEvent.bind(this));
        this.pageView.getInnerContainer().forceDoLayout()
        this.pageView.getInnerContainer().requestDoLayout()
        this.pageView.forceDoLayout()
        this.pageView.requestDoLayout()

        this.pageView.scrollToPage(this.page_now);      // 刷新页数
        this.updatePage();
    },

    pageViewEvent: function(sender, type) {
        switch (type)
        {
            case ccui.PageView.EVENT_TURNING:
            case ccui.ScrollView.EVENT_AUTOSCROLL_ENDED:

                var pageView = sender;

                var page = pageView.getCurrentPageIndex();
                if (this.page_now != page)
                {     // 防止单击也触发
                    this.page_now = page;
                    this.updatePage();
                }
                break;
            default:
                break;
        }
    },

    updatePage: function() {
        if (this.page_now == 0)
        {
            this.leftBtn.visible = false;
        } else
        {
            this.leftBtn.visible = true;
        }
        if (this.page_now == this.allData.length - 1)
        {
            this.rightBtn.visible = false;
        } else
        {
            this.rightBtn.visible = true;
        }

        this.updateTxt(this.page_now);
        this.updatePageDot(this.page_now + 1);
    },

    // 上一页
    onBeforeMap: function() {
        this.page_now--;
        this.pageView.scrollToPage(this.page_now);  // 只滚动页面
        this.updatePage();  // 更新页面
    },

    // 下一页
    onNextMap: function() {
        this.page_now++;
        this.pageView.scrollToPage(this.page_now);
        this.updatePage();
    },

    // 更新表面文本
    updateTxt: function(inx) {
        this.node_hold.visible = false;
        this.node_plunder.visible = false;
        this.node_find.visible = false;
        this.unschedule(this.upTime);
        this.pageView.setTouchEnabled(true);

        this.txt_hold_num.setString(LANSTR.Mineral_holdnumnow + this._hold_num + "/" + this._hold_max);
        this.txt_hold_num_today.setString(LANSTR.Mineral_holdnumall + this._hold_num_today + "/" + this._hold_max_today);

        if (this.allData[inx].type == MineralData.TYPE_HOLD)                  // 占领
        {
            var allTime = Math.floor((Cache.getServerTime() - this.allData[inx].create_time * 1000) / 1000);
            if (allTime < 0)
            {
                cc.log(allTime + "...........时间有误！！");
                allTime = 0;
            }
            var times = Math.floor(allTime / 180);    // N 个 3分钟
            this._time_remain = 3600 * parseInt(ConfigGlobalVar.TREASURE_FULL_HORE) - allTime;

            var txt_1 = null;
            var txt_2 = null;
            var icon_1 = null;
            var icon_2 = null;

            this.txt_hold_had.removeAllChildren();
            if (this.allData[inx].types == MineralData.HOLD_CUN)
            {
                txt_1 = NumUnit.initLabel(0, 0, this.txt_hold_had, 26, LANSTR.Mineral_addall, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImage(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, UiRes.icon_gold, this.txt_hold_had);
                icon_1.scale = 0.6;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this.txt_hold_had, 26, 5 * Math.floor(times * MineralData.getCunRes(this.allData[inx].player_lv) / 20), cc.color.YELLOW, null, 0, 0, 0);
            }
            else if (this.allData[inx].types == MineralData.HOLD_GANG)
            {
                txt_1 = NumUnit.initLabel(0, 0, this.txt_hold_had, 26, LANSTR.Mineral_addall, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_1002.jpg", "#item_frame_2.png", this.txt_hold_had);
                icon_1.scale = 0.35;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this.txt_hold_had, 26, 5 * Math.floor(times * MineralData.getGangRes(this.allData[inx].player_lv) / 20), cc.color.YELLOW, null, 0, 0, 0);
            }
            else if (this.allData[inx].types == MineralData.HOLD_LIN)
            {
                txt_1 = NumUnit.initLabel(0, 0, this.txt_hold_had, 26, LANSTR.Mineral_addall, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_6001.jpg", "#item_frame_2.png", this.txt_hold_had);
                icon_1.scale = 0.35;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this.txt_hold_had, 26, 5 * Math.floor(times * MineralData.getLinRes(this.allData[inx].player_lv) / 20), cc.color.YELLOW, null, 0, 0, 0);
            }
            icon_2 = NumUnit.initImage(txt_2.x + txt_2.getContentSize().width + 45, icon_1.y, UiRes.icon_money, this.txt_hold_had);
            icon_2.scale = 0.6;
            NumUnit.initLabel(icon_2.x + 25, icon_2.y, this.txt_hold_had, 26, 5 * Math.floor(times * (MineralData.getStone() / 20)), cc.color.YELLOW, null, 0, 0, 0);

            this.txt_hold_time.setString(LANSTR.Mineral_remaintime + NumUnit.getHourString(this._time_remain));
            this.schedule(this.upTime, 1);

            this.node_hold.visible = true;
        }
        else if (this.allData[inx].type == MineralData.TYPE_PLUNDER)          // 掠夺
        {
            this.txt_plunder_times.setString(LANSTR.Mineral_plundernum + this._plunder_num + "/" + this._plunder_max);
            this.node_plunder.visible = true;
            this.node_find.visible = true;
        }
        else if (this.allData[inx].type == MineralData.TYPE_REWARD)           // 奖励
        {
            if (this.allData[inx].status == MineralData.REWARD_ALL)
            {
                NumUnit.prompts(LANSTR.Mineral_getall);
            } else if (this.allData[inx].status == MineralData.REWARD_LITTLE)
            {
                if (this.allData[inx].player_id == gamePlayer.id)
                    NumUnit.prompts(LANSTR.Mineral_beplunder);
                else
                    NumUnit.prompts(LANSTR.Mineral_plunderman);
            }
        }
        else        // 在选择界面 显示掠夺次数
        {
            this.txt_plunder_times.setString(LANSTR.Mineral_plundernum + this._plunder_num + "/" + this._plunder_max);
            this.node_plunder.visible = true;
        }
    },

    upTime: function() {
        this._time_remain--;
        this.txt_hold_time.setString(LANSTR.Mineral_remaintime + NumUnit.getHourString(this._time_remain));
        if (this._time_remain <= 0)
        {
            this.unschedule(this.upTime);
            this.allData[this.page_now].type = MineralData.TYPE_REWARD;
            this.allData[this.page_now].can_pick = 1;
            EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this.page_now, this.allData[this.page_now]]);
        }
    },

    // 更新地图下方页数显示（圆点）(参数为当前所在页数)
    updatePageDot: function(pageIndex) {
        if (this._pageDotView)
        {
            this._pageDotView.removeFromParent();
            this._pageDotView = null;
        }

        this._pageDotView = cc.Sprite.create();
        this._pageDotView.setPosition(0, 0);
        this.addChild(this._pageDotView, 4);

        var n = this.allData.length; // 总页数
        var index = n - pageIndex;
        var width = n * 22; // 整体宽度
        var sp = (width - n * 16) / n;
        for (var i = 0; i < n; i++)
        {
            NumUnit.initImage(16 * (n - i - 1) + sp * (n - i - 1) + sp / 2 + (WINSIZE.width - width) / 2 + 10, WINSIZE.height / 2 - 210, UiFightRes.page_normal, this._pageDotView);
        }
        NumUnit.initImage(16 * (n - index - 1) + sp * (n - index - 1) + sp / 2 + (WINSIZE.width - width) / 2 + 10, WINSIZE.height / 2 - 210, UiFightRes.page_select, this._pageDotView);
    },

    // 重新查找 （掠夺）
    onPlunder: function() {
        this.node_plunder.visible = false;
        this.node_find.visible = false;
        this.pageView.setTouchEnabled(false);
        EventDispatcher.shared().dispatchEvent(EventConst.findNewMineral);
    },

    // 防守记录
    seeDefNotes: function() {
        EventDispatcher.shared().addListener(SVRCMD.PlunderHistorys, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlunderHistorys);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var history = data.data["historys"];
            var datas = [];
            for (var i in history)
            {
                var note = new MineralNotesVo(history[i]);
                datas.push(note);
            }

            var note = new MineralNotes(datas);
            this.addChild(note, 5);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlunderHistorys, []);
    },

    // 规则
    onExplain: function() {
        var explain = new MineralExplain();
        this.addChild(explain, 5);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        MineralData.heros = [];
        this._super();
    }
});

MineralView.group_name = "";
