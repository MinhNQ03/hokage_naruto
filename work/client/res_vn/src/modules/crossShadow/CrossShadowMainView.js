
/**
 * Created by Administrator on 2014/12/8.
 *
 * "影之竞技场" 界面
 */
var CrossShadowMainView = BaseLayer.extend({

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


    ctor:function(targe) {
        this._super();

        this._targe = targe;
        this._def_id_arr = [];
        this.rankList = [];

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
        EventDispatcher.shared().addListener(SVRCMD.CrossDarkArenaAllRankInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossDarkArenaAllRankInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode || !data.data) {
                return;
            }

            this._rankData = data.data
            this._myDataInfo = this._rankData.my_info;
            this._myRank = this._myDataInfo.cur_rank;

            gamePlayer.crossRankLv = this._myDataInfo.lv


            this.doRankData(this._rankData)
            this.initBg();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossDarkArenaAllRankInfo, []);
    },

    doRankData: function(datas)
    {
        for(k in datas)
        {
            var data = datas[k]
            if(k!= "my_info")
            {
                this.rankList.push(data)
            }
        }

        this.rankList.sort(function(a, b) {
            return a.lv - b.lv;
        });
    },


    initBg:function() {
        var level = NumUnit.initLabel(40, this._bg.height - 60, this._bg, 28, "Lv:" + this._myDataInfo.min_lv + "~" + this._myDataInfo.max_lv, null, null, 0,0,0);

        var btn_explain = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        btn_explain.setPosition(460, level.y);
        NumUnit.initLabelWithStrParser(btn_explain.width/2, btn_explain.height/2, btn_explain,LANSTR.PkView_explain,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_rank = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onPkRank, this);
        btn_rank.setPosition(btn_explain.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_rank.width/2, btn_rank.height/2, btn_rank,LANSTR.PkView_rank,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_fight_notes = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onFightNotes, this);
        btn_fight_notes.setPosition(btn_rank.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_fight_notes.width/2, btn_fight_notes.height/2, btn_fight_notes,LANSTR.PkView_notes,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_exchange = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_up, this.onSHop, this);
        btn_exchange.setPosition(btn_fight_notes.x + 130, btn_explain.y);
        NumUnit.initLabelYellow(btn_exchange.width/2, btn_exchange.height/2, btn_exchange, 24, LANSTR.PkView_exchange);

        var menu = cc.Menu.create(btn_explain, btn_rank, btn_fight_notes, btn_exchange);
        menu.setPosition(0,0);
        this._bg.addChild(menu, 3);


        var txt_rank_my = NumUnit.initImage(40, level.y - 60, resPlist.txt_rank_my, this._bg, 2, 0);       // 我的排名
        this._txt_rank_my = NumUnit.initLabelBMF(txt_rank_my.x + 97, txt_rank_my.y+10, this._bg, 16, this._myRank, font.font_rank_fnt, 0);
        this._txt_rank_my.setLocalZOrder(2);

        //var now_txt = NumUnit.initImage(30, this._bg.y + 100, ShadowRes.now_rank_jilei, this._bg, 2, 0);
        var shadow_icon = NumUnit.initImage(460, level.y - 60, UiRes.cs_shadow_coin, this._bg, 2);
        shadow_icon.scale = 0.75
        var hour_str = cc.formatStr(LANSTR.ShadowView_xiaoshi, this._myDataInfo.hour_point);
        this._reward_hourly = NumUnit.initLabel(shadow_icon.x + 30, shadow_icon.y, this._bg, 26, hour_str, null, null, 0,0,0);

        //var reward_txt = NumUnit.initImage(25, now_txt.y - 120, ShadowRes.get_reward, this._bg, 2, 0);
        var shadow_icon2 = NumUnit.initImage(shadow_icon.x + 170, level.y - 60, UiRes.cs_shadow_coin, this._bg, 2);
        shadow_icon2.scale = 0.75
        this._reward_total = NumUnit.initLabel(shadow_icon2.x + 40, shadow_icon2.y, this._bg, 26, this._myDataInfo.total_point, null, null, 0,0,0);

        var get_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.getRewrad, this);
        get_btn.setPosition(this._bg.width - this._reward_total.getContentSize().width - 65, level.y - 60);
        NumUnit.initLabelYellow(get_btn.width/2, get_btn.height/2, get_btn, 24, LANSTR.ShadowView_get);
        get_btn.scale = 0.9
        var menu_reward = cc.Menu.create(get_btn);
        menu_reward.setPosition(0,0);
        this._bg.addChild(menu_reward, 3);

        this.initScorll();
    },

  

    onExplain : function() {
        var explain = new CrossShadowExplain();
        this._targe.addChild(explain, 20);
    },

    onPkRank : function() {
        EventDispatcher.shared().addListener(SVRCMD.CrossDarkArenaRank, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossDarkArenaRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;   
            }

            var rank = new CrossShadowRankView(data.data.ranks, this._myDataInfo, this.rankList);
            this._targe.addChild(rank, 20);
        }, this);

        Loading.add();
        var level = this._myDataInfo.lv
        Netty.shared().sendPackage(SVRCMD.CrossDarkArenaRank, [level]);
    },

    onFightNotes : function() {
        var note = new CrossShadowFightNotes();
        this._targe.addChild(note, 20);
    },

    onSHop : function() {
        var shop = new ShopNinja(ShopType.SHOP_CS_SHADOW, ConfigGoods2.ID_CS_SHOP_SHADOW);
        this._targe.addChild(shop, 20);
    },

    getRewrad : function() {
        cc.log("领取奖励");
        EventDispatcher.shared().addListener(SVRCMD.CrossReceiceDarkArenaRecordPoint, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossReceiceDarkArenaRecordPoint);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            if(!data.data)
                return;

            if(data.data.point > 0) {
                var reward = new CrossRewardView(data.data.point);
                this._targe.addChild(reward, 20);

            } else {
                NumUnit.prompts(LANSTR.ShadowView_nownogetreward);
            }

            this._reward_total.setString(data.data.left_point || "0");
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossReceiceDarkArenaRecordPoint, []);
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
            data.isCanJoin = this._myDataInfo.lv == data.lv
            var item = new CrossShadowMainViewItem(data, this._targe, this, this.rankList);
            item.setAnchorPoint(0, 0)
            item.setPosition((itemW+ this.gap) * n, 0);
            scrollView.addChild(item);

            if(this._myDataInfo.lv == data.lv)
            {             

                offx = (itemW + this.gap) * n
                offx = offx > (all_itemW - scroll_W) ? all_itemW - scroll_W : offx
            }

        }


        var onUpdate = function()
        {

            scrollView.getInnerContainer().setPosition(-offx, 0)
        }

        this.scheduleOnce(onUpdate, 0.1);
    },

    onExit : function() {
        if(this._defend_bg)
        cc.eventManager.removeListeners(this._defend_bg);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._def_id_arr = [];
        this._super();
    }
});