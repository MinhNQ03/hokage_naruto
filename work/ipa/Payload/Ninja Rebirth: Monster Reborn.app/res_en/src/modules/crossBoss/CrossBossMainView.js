
/**
 * Created by Administrator on 2024/8/17
 *
 *  跨服boss主界面
 */
var CrossBossMainView = BaseLayer.extend({

    _targe : null,
    _reward_hourly : null,  // 当前排名可累计数值
    _reward_total : null,   // 累计可以领取奖励数值

    _txt_remain:null,       // 剩余次数文字
    _txt_times:null,        // 挑战次数文本
    _txt_time_cold:null,    // 冷却时间文本
    _txt_pk_again:null,     // 可再次挑战
    _img_stone_clear:null,  // 宝石图－重置
    _txt_stone_clear:null,  // 宝石花费－重置
    _btn_clear:null,        // 重置按钮

    _txt_buy:null,          // 花费文字
    _img_stone_buy:null,    // 宝石图－购买
    _txt_stone_cost:null,   // 宝石花费－购买
    _txt_times_buy:null,    // 购买次数
    _btn_buy:null,          // 购买按钮

    _defend_bg : null,      // 防守阵容底

    _def_id_arr : [],       // 防守阵容id

    _myDataInfo : null,     // 竞技场个人信息
    _myRank : null,         // 当前排名
    _fightCount : null,     // 挑战次数
    rankList :[],
    gap : 20,
    _maxCount: 5,
    _lastHeros : "",
    _jingyingCount : 0,
    _jinyingCost: 0,


    ctor:function(targe) {
        this._super();

        this._targe = targe;
        this._def_id_arr = [];
        this.rankList = [];
        this._lastHeros = "";
        this._jingyingCount = 0;
        this._jinyingCost = 0;

        MAINSCENE.currentViewStatus = MAINSCENE.CROSS_SHADOW;
    },



    addRes:function() {
        this._super(res_shadow);
    },

    initLayer:function() {
        this._super();

        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 20, MapRes.Map_fightgo_bg, this);
        var di = NumUnit.initImage(bg.width/2, bg.height - 55, MapRes.intro_bg, bg, 1);
        di.setScaleY(2.1);
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose, 3);

        // 获取个人信息
        EventDispatcher.shared().addListener(SVRCMD.CrossBossInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossBossInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode || !data.data) {
                return;
            }

            this._rankData = data.data
            this._rankData.rank = this._rankData.rank == -1 ? 9999 : this._rankData.rank;
            this._rankData.total_damage = this._rankData.total_damage == -1 ? 0 : this._rankData.total_damage;
            this._myRank = this._rankData.rank;
            this._lastHeros = this._rankData.join_hero_ids;
            this._jingyingCount = this._rankData.fightJingYingCount;

            gamePlayer.crossRankLv = this._rankData.boss_lv


            this.doRankData(this._rankData)
            this.initBg();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossBossInfo, []);
    },

    doRankData: function(datas)
    {
        var defaultData =
        {
            "group_name":"",
            "icon":10010,
            "player_name":"",
            "rank":1,
            "server_id":0,
            "lv":80,
            "max_lv":99,
            "min_lv":80
        }

        var rankDic = {}
        var rank = [70, 90, 110, 130, 150, 170, 190, 210, 230, 300]
        for(var i = 0; i < rank.length-1; i++){
            var key = "ranks_" + rank[i];
            rankDic[key] = JSON.parse(JSON.stringify(defaultData));
            rankDic[key].lv = rank[i];
            rankDic[key].min_lv = rank[i];
            rankDic[key].max_lv = rank[i+1]-1;
        }


        for(k in datas.all_ranks)
        {
            rankDic[k] = datas.all_ranks[k]
            rankDic[k].lv = rankDic[k].min_lv
        }

        for(k in rankDic)
        {
            this.rankList.push(rankDic[k])
        }


        this.rankList.sort(function(a, b) {
            return a.lv - b.lv;
        });
    },


    initBg:function() {
        var level = NumUnit.initLabel(40, this._bg.height - 60, this._bg, 28, "Lv:" + this._rankData.min_lv + "~" + this._rankData.max_lv, null, null, 0,0,0);

        var btn_explain = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        btn_explain.setPosition(460, level.y);
        NumUnit.initLabelWithStrParser(btn_explain.width/2, btn_explain.height/2, btn_explain,LANSTR.PkView_explain,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_rank = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onPkRank, this);
        btn_rank.setPosition(btn_explain.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_rank.width/2, btn_rank.height/2, btn_rank,LANSTR.PkView_rank,null,null, null,null, null,null,null, gameColor.btn_yellow,3);


        var menu = cc.Menu.create(btn_explain, btn_rank);
        menu.setPosition(0,0);
        this._bg.addChild(menu, 3);


        var txt_rank_my = NumUnit.initImage(40, level.y - 60, resPlist.txt_rank_my, this._bg, 2, 0);       // 我的排名
        this._txt_rank_my = NumUnit.initLabelBMF(txt_rank_my.x + 97, txt_rank_my.y+10, this._bg, 16, this._myRank, font.font_rank_fnt, 0);
        this._txt_rank_my.setLocalZOrder(2);

        NumUnit.initLabel(635, this._txt_rank_my.y-12, this._bg, 46, this._rankData.fightCount +  "/" + this._maxCount);
        NumUnit.initLabel(280, this._txt_rank_my.y-12, this._bg, 40, "DMG:"+this._rankData.total_damage, cc.color.RED, null, null, null, 0, 0.5);
        this.initBossTabs();
        this.initScorll();
    },



    onExplain : function() {
        var explain = new CrossBossExplain();
        this._targe.addChild(explain, 20);
    },

    onPkRank : function() {
        EventDispatcher.shared().addListener(SVRCMD.CrossBossRank, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossBossRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            var rank = new CrossBossRankView(data.data.ranks, this._rankData, this.rankList);
            this._targe.addChild(rank, 20);
        }, this);

        Loading.add();
        var level = this._rankData.boss_lv
        Netty.shared().sendPackage(SVRCMD.CrossBossRank, [level]);
    },


    initScorll:function()
    {
        var scroll_W = this._bg.width - 40
        var itemW = 200
        var scroll_H = this._bg.height - 158;

        var bg = NumUnit.initScale9Sprite(this._bg.width / 2, scroll_H + 10, scroll_W, scroll_H, this._bg, 1, null, 0.5, 1);


        var len = this.rankList.length;
        var all_itemW = (itemW + this.gap) * this.rankList.length;      // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0, 0))
        scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(all_itemW, scroll_H));
        scrollView.setPosition(0, 0);
        bg.addChild(scrollView, 1);


        var offx = 0
        var level = gamePlayer.team_lv
        for(var n = 0; n < this.rankList.length; n++)
        {
            var data = this.rankList[n]
            data.isCanJoin = this._rankData.boss_lv == data.lv
            data.isCountFull = this._rankData.fightCount >= this._maxCount;
            var item = new CrossBossMainViewItem(data, this._targe, this._lastHeros, this._jinyingCost);
            item.setAnchorPoint(0, 0)
            item.setPosition((itemW+ this.gap) * n, 0);
            scrollView.addChild(item);

            if(this._rankData.boss_lv == data.lv)
            {

                offx = (itemW + this.gap) * n
                offx = offx > (all_itemW - scroll_W) ? all_itemW - scroll_W : offx
            }

            if(data.isCanJoin)
            {
                this.curCrossBossMainViewItem = item;
                item.setType(this.btn_select);
            }

        }


        var onUpdate = function()
        {

            scrollView.getInnerContainer().setPosition(-offx, 0)
        }

        this.scheduleOnce(onUpdate, 0.1);
    },

    // 初值化boss 难度标签
    initBossTabs : function(){
        this.tabName = [];
        this.btn_select = MAPCONST.TAB_COMMON;

        this.tabName.push(LANSTR.MapMainLayer_tabName01);
        this.tabName.push(LANSTR.MapMainLayer_tabName02);

        // 普通页签
        this.common_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
        this.common_btn.x = 765;
        this.common_btn.y = this._bg.height - 115;
        this.common_btn.tag = MAPCONST.TAB_COMMON;
        NumUnit.initLabelWithStrParser(this.common_btn.width / 2, this.common_btn.height / 2, this.common_btn, LANSTR.MapMainLayer_tabName01, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

        // 精英页签
        var elite_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
        elite_btn.x = this.common_btn.x + 106;
        elite_btn.y = this.common_btn.y;
        elite_btn.tag = MAPCONST.TAB_ELITE;
        NumUnit.initLabelWithStrParser(elite_btn.width / 2, elite_btn.height / 2, elite_btn, LANSTR.MapMainLayer_tabName02, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字


        var menu_tabs = cc.Menu.create(this.common_btn, elite_btn);
        menu_tabs.x = 0;
        menu_tabs.y = 0;
        this._bg.addChild(menu_tabs, 2);

        // 选中页签时加一层假的覆盖其上
        this.img_select = cc.Sprite.create(UiRes.button_small_blue_choose);
        this.img_select.x = this.common_btn.x + this.btn_select * 104;
        this.img_select.y = this.common_btn.y;
        // 页签上的文字
        var tabName = NumUnit.stringParser(this.tabName[this.btn_select]);
        this.img_select_txt = NumUnit.initLabelBlue(this.img_select.width / 2, this.img_select.height / 2, this.img_select, Cache.languageConfig.MapMainLayer_labelSize, tabName, cc.color.YELLOW);
        this._bg.addChild(this.img_select, 2);


        var good = Config.goods2[ConfigGoods2.ID_World_Boss_BUY][this._jingyingCount+1]

        this._img_stone_buy = NumUnit.initImage(846, this.common_btn.y + 50, UiRes.icon_money, this._bg);
        this._img_stone_buy.scale = 0.5;
        this._txt_stone_cost = NumUnit.initLabel(65, 22, this._img_stone_buy, 48, good.price + "", null, null, 0,0,0);
        this._img_stone_buy.setVisible(false)

        this._jinyingCost = good.price || 0;
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this.btn_select == btn.tag)
            return;

        this.btn_select = btn.tag;
        this.img_select.x = this.common_btn.x + this.btn_select * 104;
        var tabName = NumUnit.stringParser(this.tabName[this.btn_select]);
        this.img_select_txt.setString(tabName);

        this._img_stone_buy.setVisible(this.btn_select == MAPCONST.TAB_ELITE)
        if(this.curCrossBossMainViewItem)
        {
            this.curCrossBossMainViewItem.setType(this.btn_select);
        }
    },

    onExit : function() {
        if(this._defend_bg)
        cc.eventManager.removeListeners(this._defend_bg);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._def_id_arr = [];
        this._super();
    }
});
