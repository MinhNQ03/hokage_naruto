/**
 * Created by Administrator on 2014/12/8.
 *
 * "跨服竞技场" 界面
 */
var CrossPkView = BaseLayer.extend({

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

    ctor:function(targe, rankList) {
        this._super();

        this._targe = targe;
        this._def_id_arr = [];
        this._rankList = rankList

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
        EventDispatcher.shared().addListener(SVRCMD.CrossArenaInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this._myDataInfo = data.data;
            this._myRank = data.data.rank.rank;
            this._fightCount = data.data.fightCount;
            // J304: 1v1 chỉ có MỘT đội hình (server trả team_num = 1); đọc số đội thay vì cứng 2.
            this._teamNum = Number(this._myDataInfo.team_num) || 1

            // 显示防守阵容
            gamePlayer.updateHerosSort();
            // var arr1 = [];
            // var arr2 = [];
            // var arr3 = [];
            // var len1 = 5;
            // var len2 = 10;
            // var len3 = 15;
            // if(gamePlayer.getHeros.length <= 5) {
            //     len1 = gamePlayer.getHeros.length;
            //     len2 = 0;
            //     len3 = 0;
            // } else if(gamePlayer.getHeros.length > 5 && gamePlayer.getHeros.length <= 10) {
            //     len1 = 5;
            //     len2 = gamePlayer.getHeros.length;
            //     len3 = 0;
            // } else if(gamePlayer.getHeros.length > 10 && gamePlayer.getHeros.length <= 15) {
            //     len1 = 5;
            //     len2 = 10;
            //     len3 = gamePlayer.getHeros.length;
            // }

            // for(var i = 0; i < len1; i++) {
            //     arr1.push(gamePlayer.getHeros[i].config.id);
            // }
            // for(var i = 5; i < len2; i++) {
            //     arr2.push(gamePlayer.getHeros[i].config.id);
            // }
            // for(var i = 10; i < len3; i++) {
            //     arr3.push(gamePlayer.getHeros[i].config.id);
            // }

            // 便利防守阵容Id
            // var def_heros_1 = null;
            // var def_heros_2 = null;
            // var def_heros_3 = null;
            // var arrId1 = [];
            // var arrId2 = [];
            // var arrId3 = [];

            for(var n = 0; n < this._teamNum; n++)
            {
                var index = n + 1
                var def = data.data.rank["def_heros_" + index]
                if(def.length > 0)
                {
                    if(index > 1){

                        var list = def.split(",");
                        var arrId = [];
                        for(var i = 0; i < list.length; i++){
                            arrId.push(Number(list[i]));
                        }

                        this._def_id_arr.push(arrId);
                    }
                    else{

                        var def_heros_1 = JSON.parse(def);
                        var arrId1 = [];
                        for(var i in def_heros_1) {
                            arrId1.push(def_heros_1[i].hero_id);
                        }
                        this._def_id_arr.push(arrId1);
                    }

                } 
                else  {
                    if(index == 1)
                    {
                        var arr1 = [];
                        var hero = gamePlayer.getHeros[n]
                        if(hero) arr1.push(hero.config.id)
                        this._def_id_arr.push(arr1);
                    }
                }

            }

            // if(data.data.rank.def_heros_1.length > 0)
            // {
            //     def_heros_1 = JSON.parse(data.data.rank.def_heros_1);
            //     for(var i in def_heros_1) {
            //         arrId1.push(def_heros_1[i].hero_id);
            //     }
            //     this._def_id_arr.push(arrId1);
            // } else  {
            //     this._def_id_arr.push(arr1);
            // }

            // if(data.data.rank.def_heros_2.length > 0)
            // {
            //     def_heros_2 = JSON.parse(data.data.rank.def_heros_2);
            //     for(var i in def_heros_2) {
            //         arrId2.push(def_heros_2[i].hero_id);
            //     }
            //     this._def_id_arr.push(arrId2);
            // } else {
            //     this._def_id_arr.push(arr2);
            // }

            // if(data.data.rank.def_heros_3.length > 0)
            // {
            //     def_heros_3 = JSON.parse(data.data.rank.def_heros_3);
            //     for(var i in def_heros_3) {
            //         arrId3.push(def_heros_3[i].hero_id);
            //     }
            //     this._def_id_arr.push(arrId3);
            // } else {
            //     this._def_id_arr.push(arr3);
            // }

            // 若初始没有防守阵容 则告诉服务器设置防守阵容
            if(data.data.rank.def_heros_1.length == 0)
            {
                var heroIdsList = []

                for(var n = 0; n < this._teamNum; n++)
                {
                    var heroIds = ""
                    for(var i in this._def_id_arr[n])
                    {
                        if(i == (this._def_id_arr[n].length-1))
                            heroIds += this._def_id_arr[n][i];
                        else
                            heroIds += this._def_id_arr[n][i] + ",";
                    }

                    heroIdsList[n] = heroIds
                }


                // for(var i in this._def_id_arr[0])
                // {
                //     if(i == (this._def_id_arr[0].length-1))
                //         heroIds1 += this._def_id_arr[0][i];
                //     else
                //         heroIds1 += this._def_id_arr[0][i] + ",";
                // }
                // for(var i in this._def_id_arr[1])
                // {
                //     if(i == (this._def_id_arr[1].length-1))
                //         heroIds2 += this._def_id_arr[1][i];
                //     else
                //         heroIds2 += this._def_id_arr[1][i] + ",";
                // }
                // for(var i in this._def_id_arr[2])
                // {
                //     if(i == (this._def_id_arr[2].length-1))
                //         heroIds3 += this._def_id_arr[2][i];
                //     else
                //         heroIds3 += this._def_id_arr[2][i] + ",";
                // }
                // J304: 1v1 chỉ 1 đội ⇒ heroIdsList[1] không tồn tại, gửi đội 2 rỗng (server bỏ qua).
                Netty.shared().sendPackage(SVRCMD.CrossSetArenaLineup, [2, heroIdsList[0], heroIdsList[1] || "", ""]);
            }

            this.initBg();

            this.isCooling = false;
            if(data.data.fightCount < 5) {
                var allTime = (Cache.getServerTime() - data.data.lastFightTime * 1000) / 1000;
                if(allTime < PkView.TIME_COLD) {
                    this.isCooling = true;
                    this.schedule(this.timeRunning, 1.0);
                }
            } else {
                this._txt_times[0].setString(0);
                this._txt_time_cold.visible = false;
                this._txt_pk_again.visible = false;
                this._img_stone_clear.visible = false;
                this._txt_stone_clear.visible = false;
                this._btn_clear.visible = false;
            }

            // 获取购买次数
            this.updateBuyTimes();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossArenaInfo, []);
    },

    // 获取购买次数
    updateBuyTimes:function() {
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(data.data.key != "PLAYER_GOODS2_COUNT_ID_12001") return;
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);

            var count = data.data["value"];

            _this._good = Config.goods2[ConfigGoods2.ID_CS_Arena_BUY][count + 1];
            if (!_this._good)
                _this._good = Config.goods2[ConfigGoods2.ID_CS_Arena_BUY][count];

            _this._txt_stone_cost.setString(_this._good.price);

            // 购买次数用完，不显示
            if(gamePlayer.vip_lv + 1 <= count) {
                _this._txt_buy.visible = false;
                _this._img_stone_buy.visible = false;
                _this._txt_stone_cost.visible = false;
                _this._txt_times_buy.visible = false;
                _this._btn_buy.visible = false;
            } else if(_this._fightCount >= 5){
                _this._txt_buy.visible = true;
                _this._img_stone_buy.visible = true;
                _this._txt_stone_cost.visible = true;
                _this._txt_times_buy.visible = true;
                _this._btn_buy.visible = true;
            }
        }, this);

        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_12001"]);
    },

    initBg:function() {
        var txt_rank_my = NumUnit.initImage(25, this._bg.height - 55, resPlist.txt_rank_my, this._bg, 2, 0);       // 我的排名

        this._txt_rank_my = NumUnit.initLabelBMF(txt_rank_my.x + 100, txt_rank_my.y+15, this._bg, 24, this._myRank, font.font_rank_fnt, 0);
        this._txt_rank_my.setLocalZOrder(2);
        if(this._myRank < 1000)
            this._txt_rank_my.x = txt_rank_my.x + 120;

        var btn_explain = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        btn_explain.setPosition(405, txt_rank_my.y);
        NumUnit.initLabelWithStrParser(btn_explain.width/2, btn_explain.height/2, btn_explain,LANSTR.PkView_explain,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_rank = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onPkRank, this);
        btn_rank.setPosition(btn_explain.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_rank.width/2, btn_rank.height/2, btn_rank,LANSTR.PkView_rank,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_fight_notes = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onFightNotes, this);
        btn_fight_notes.setPosition(btn_rank.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_fight_notes.width/2, btn_fight_notes.height/2, btn_fight_notes,LANSTR.PkView_notes,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        // var btn_exchange = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSHop, this);
        // btn_exchange.setPosition(btn_fight_notes.x + 160, btn_explain.y);
        // NumUnit.initLabelYellow(btn_exchange.width/2, btn_exchange.height/2, btn_exchange, 24, LANSTR.PkView_exchange);

        var menu = cc.Menu.create(btn_explain, btn_rank, btn_fight_notes);
        menu.setPosition(0,0);
        this._bg.addChild(menu, 3);

        // var now_txt = NumUnit.initImage(30, this._bg.y + 100, ShadowRes.now_rank_jilei, this._bg, 2, 0);
        // var shadow_icon = NumUnit.initImage(60, now_txt.y - 60, UiRes.cs_shadow_coin, this._bg, 2);
        // shadow_icon.scale = 0.75
        // var hour_str = cc.formatStr(LANSTR.ShadowView_xiaoshi, this._myDataInfo.hour_point);
        // this._reward_hourly = NumUnit.initLabel(shadow_icon.x + 30, shadow_icon.y, this._bg, 26, hour_str, null, null, 0,0,0);

        // var reward_txt = NumUnit.initImage(25, now_txt.y - 120, ShadowRes.get_reward, this._bg, 2, 0);
        // var shadow_icon2 = NumUnit.initImage(60, reward_txt.y - 60, UiRes.cs_shadow_coin, this._bg, 2);
        // shadow_icon2.scale = 0.75
        // this._reward_total = NumUnit.initLabel(shadow_icon2.x + 50, shadow_icon2.y, this._bg, 26, this._myDataInfo.total_point, null, null, 0,0,0);

        // var get_btn = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, this.getRewrad, this);
        // get_btn.setPosition(120, this._bg.y - this._bg.height/2 + 50);
        // NumUnit.initLabelYellow(get_btn.width/2, get_btn.height/2, get_btn, 24, LANSTR.ShadowView_get);
        // var menu_reward = cc.Menu.create(get_btn);
        // menu_reward.setPosition(0,0);
        // this._bg.addChild(menu_reward, 3);

        this._txt_remain = NumUnit.initImage(this._bg.width - 100, this._bg.y + 130, resPlist.txt_last_time, this._bg, 2);
        this._txt_times = NumUnit.initLabelTwoColor(this._txt_remain.x - 15, this._txt_remain.y - 60, this._bg, 26, (5-this._fightCount), cc.color.WHITE, "/5", cc.color.WHITE);
        this._txt_time_cold = NumUnit.initLabel(this._txt_remain.x, this._txt_remain.y - 70, this._bg, 22, LANSTR.PkView_10after, cc.color.RED);
        this._txt_pk_again = NumUnit.initLabel(this._txt_remain.x, this._txt_remain.y - 100, this._bg, 22, LANSTR.PkView_pkagain, cc.color.WHITE);
        this._img_stone_clear = NumUnit.initImage(this._txt_remain.x - 60, this._txt_remain.y - 150, UiRes.icon_money, this._bg);
        this._img_stone_clear.scaleX = this._img_stone_clear.scaleY = 0.6;
        this._txt_stone_clear = NumUnit.initLabel(this._img_stone_clear.x + 20, this._img_stone_clear.y, this._bg, 22, ConfigGlobalVar.CS_ARENA_CD_COST_STONE, null, null, 0,0,0);
        this._btn_clear = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onClear, this);
        this._btn_clear.setPosition(this._img_stone_clear.x + 100, this._img_stone_clear.y);
        NumUnit.initLabelYellow(this._btn_clear.width/2, this._btn_clear.height/2, this._btn_clear, 26, LANSTR.PkView_chongzhi);
        this._btn_clear.scaleX = this._btn_clear.scaleY = 0.7;

        this._txt_time_cold.visible = false;
        this._txt_pk_again.visible = false;
        this._img_stone_clear.visible = false;
        this._txt_stone_clear.visible = false;
        this._btn_clear.visible = false;

        this._txt_buy = NumUnit.initLabel(this._txt_remain.x - 35, this._txt_remain.y - 90, this._bg, 22, LANSTR.PkView_cost);
        this._img_stone_buy = NumUnit.initImage(this._txt_buy.x + 45, this._txt_buy.y, UiRes.icon_money, this._bg);
        this._img_stone_buy.scaleX = this._img_stone_buy.scaleY = 0.5;
        this._txt_stone_cost = NumUnit.initLabel(this._txt_buy.x + 70, this._txt_buy.y, this._bg, 22, "", null, null, 0,0,0);
        var timesBuyString = cc.formatStr(LANSTR.ShadowView_timesbuy, Config.goods2[ConfigGoods2.ID_CS_Arena_BUY][1].value);
        this._txt_times_buy = NumUnit.initLabel(this._txt_remain.x, this._txt_buy.y - 30, this._bg, 22, timesBuyString);
        this._btn_buy = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onBuy, this);
        this._btn_buy.setPosition(this._txt_remain.x, this._txt_buy.y - 70);
        NumUnit.initLabelYellow(this._btn_buy.width/2, this._btn_buy.height/2, this._btn_buy, 26, LANSTR.PkView_buy);
        this._btn_buy.scaleX = this._btn_buy.scaleY = 0.7;

        this._txt_buy.visible = false;
        this._img_stone_buy.visible = false;
        this._txt_stone_cost.visible = false;
        this._txt_times_buy.visible = false;
        this._btn_buy.visible = false;

        var menu_time = cc.Menu.create(this._btn_clear, this._btn_buy);
        menu_time.setPosition(0,0);
        this._bg.addChild(menu_time, 3);

        // 挑战
        var challenge_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toChallenge, this);
        challenge_btn.setPosition(this._txt_remain.x, this._bg.y - this._bg.height/2 + 50);
        NumUnit.initLabelWithStrParser(challenge_btn.width/2, challenge_btn.height/2, challenge_btn, LANSTR.ShadowView_challenge, null,null,null, 0,0,0.5,0.5, gameColor.btn_yellow, 3);
        var menu_challenge = cc.Menu.create(challenge_btn);
        menu_challenge.setPosition(0, 0);
        this._bg.addChild(menu_challenge, 3);

        // 防守阵容
        this._defend_bg = NumUnit.initScale9Sprite(this._bg.x + 20, this._bg.y - 40, 540, 420, this, 14, 2);
        var defend_txt = NumUnit.initImage(80, this._defend_bg.y + 110, resPlist.txt_def_team, this._defend_bg);

        var adjust_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toAdjust, this);
        adjust_btn.setPosition(450, defend_txt.y);
        NumUnit.initLabelWithStrParser(adjust_btn.width/2, adjust_btn.height/2, adjust_btn, LANSTR.ShadowView_tiaozheng, null,null,null, 0,0,0.5,0.5, gameColor.btn_yellow, 3);
        var menu_adjust = cc.Menu.create(adjust_btn);
        menu_adjust.setPosition(0, 0);
        this._defend_bg.addChild(menu_adjust);

        // var sprite = cc.Sprite.create();
        // this._defend_bg.addChild(sprite);

        // for(var i = 0; i < 3; i++) {
        //     var item = new CrossShadowDefendItemRender(i, this._def_id_arr[i]);
        //     sprite.addChild(item);
        //     item.x = this._defend_bg.width/2;
        //     item.y = this._defend_bg.height - 140 - i * 105;
        // }
        // 防守阵容
        this.updateDef()

        // 监听自己防守阵容
        EventDispatcher.shared().addListener(EventConst.updateCrossShadowDef, function (cmd, data) {

            // var sprite = cc.Sprite.create();
            // this._defend_bg.addChild(sprite);

            // var def_id_arr = [];
            // var def_id_1 = data[0].split(",");
            // var def_id_2 = data[1].split(",");
            // var def_id_3 = data[2].split(",");
            // def_id_arr.push(def_id_1);
            // def_id_arr.push(def_id_2);
            // def_id_arr.push(def_id_3);

            // for(var i = 0; i < 3; i++) {
            //     var item = new CrossShadowDefendItemRender(i, def_id_arr[i]);
            //     sprite.addChild(item);
            //     item.x = this._defend_bg.width/2;
            //     item.y = this._defend_bg.height - 140 - i * 105;
            // }

            var def_id_arr = [];
            for(var n = 0; n < this._teamNum; n++)
            {
                var def_id = data[n].split(",");
                def_id_arr.push(def_id)
            }
            this._def_id_arr = def_id_arr;
            this.updateDef()
        }, this);
    },

    updateDef:function()
    {

        if(this._scroview)
        {
            this._scroview.removeFromParent()
        }
        var scroll_W = this._defend_bg.width - 30
        var itemH = 104
        var scroll_H = this._defend_bg.height - 100;
        var tabgap = 0

        var all_itemH = (itemH + tabgap) * this._teamNum - tabgap  // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        // J304: 1v1 còn 1 đội ⇒ khối đội hình thấp hơn khung; canh GIỮA khung thay vì dồn xuống đáy
        // (trước đây 2 đội luôn đầy khung nên không lộ).
        var posY0 = 10 + Math.max(0, (scroll_H - all_itemH) / 2);
        scrollView.setPosition(this._defend_bg.width/2, posY0);
        this._defend_bg.addChild(scrollView);

        var x = scroll_W / 2
        var posy = all_itemH  - itemH / 2
        for(var n = 0; n < this._teamNum; n++)
        {
            var item = new CrossPkDefendItemRender(n, this._def_id_arr[n]);
            item.x = x
            item.y = posy
            posy = posy - tabgap - itemH
            scrollView.addChild(item);
        }

        this._scroview = scrollView
    },

    // 重置
    onClear:function() {
        if(gamePlayer.stone < ConfigGlobalVar.CS_ARENA_CD_COST_STONE) {
            NumUnit.prompts(LANSTR.PkView_zuanshibuzu);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.CrossClearArenaFightCD, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossClearArenaFightCD);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.getPlayerInfo(); // 刷新
            NumUnit.prompts(LANSTR.PkView_chongzhichenggong);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossClearArenaFightCD, []);
    },

    // 购买
    onBuy:function() {
        if(gamePlayer.getPrice(this._good.price_type) < this._good.price) {
            NumUnit.prompts(ConfigGoods2.getPriceName(this._good.price_type) + LANSTR.PkView_buzu);
            return ;
        }
        if(Config.goods2[ConfigGoods2.ID_CS_Arena_BUY].length - 1 <= this._good.buy_count) {
            NumUnit.prompts(LANSTR.PKView_jrgmcsym);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyGoods2);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.getPlayerInfo(); // 刷新
            NumUnit.prompts(LANSTR.PkView_buyok);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyGoods2, [ConfigGoods2.ID_CS_Arena_BUY]);
    },

    // 每秒运行
    timeRunning:function() {
        var allTime = Math.round((Cache.getServerTime() - this._myDataInfo.lastFightTime * 1000) / 1000);

        this._txt_time_cold.setString(NumUnit.getTimeString(PkView.TIME_COLD - allTime) + LANSTR.PkView_hou);
        if(!this._txt_time_cold.visible) {
            this._txt_time_cold.visible = true;
            this._txt_pk_again.visible = true;
            this._img_stone_clear.visible = true;
            this._txt_stone_clear.visible = true;
            this._btn_clear.visible = true;
        }

        if(allTime >= PkView.TIME_COLD) {
            this.unschedule(this.timeRunning);
            this._txt_time_cold.visible = false;
            this._txt_pk_again.visible = false;
            this._img_stone_clear.visible = false;
            this._txt_stone_clear.visible = false;
            this._btn_clear.visible = false;

            this.isCooling = false;
        }
    },

    // 获取玩家信息
    getPlayerInfo:function() {
        // 获取个人信息
        EventDispatcher.shared().addListener(SVRCMD.CrossArenaInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this._myDataInfo = data.data;
            this._myRank = data.data.rank.rank;
            this._fightCount = data.data.fightCount;

            this.unschedule(this.timeRunning);

            this._txt_times[0].setString(5 - data.data.fightCount);
            this._txt_rank_my.setString(data.data.rank.rank);

            this._txt_times[0].visible = true;
            this._txt_times[1].visible = true;

            this._txt_time_cold.visible = false;
            this._txt_pk_again.visible = false;
            this._img_stone_clear.visible = false;
            this._txt_stone_clear.visible = false;
            this._btn_clear.visible = false;

            this._txt_buy.visible = false;
            this._img_stone_buy.visible = false;
            this._txt_stone_cost.visible = false;
            this._txt_times_buy.visible = false;
            this._btn_buy.visible = false;

            this.isCooling = false;
            if(data.data.fightCount < 5) {
                var allTime = (Cache.getServerTime() - this._myDataInfo.lastFightTime * 1000) / 1000;
                if(allTime < PkView.TIME_COLD) {
                    this.isCooling = true;
                    this.schedule(this.timeRunning, 1.0);
                }
            } else {
                this._txt_times[0].setString(0);
                this._txt_time_cold.visible = false;
                this._txt_pk_again.visible = false;
                this._img_stone_clear.visible = false;
                this._txt_stone_clear.visible = false;
                this._btn_clear.visible = false;

                this.updateBuyTimes();
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossArenaInfo, []);
    },

    onExplain : function() {
        var explain = new CrossPkExplain();
        this._targe.addChild(explain, 20);
    },

    onPkRank : function() {
        EventDispatcher.shared().addListener(SVRCMD.CrossArenaRank, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossArenaRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            var rank = new CrossPkRankView(data.data.ranks, this._myDataInfo, this._rankList);
            this._targe.addChild(rank, 20);
        }, this);

        Loading.add();
        var level = gamePlayer.crossRankLv || NumUnit.getLevelPart(gamePlayer.team_lv)
        Netty.shared().sendPackage(SVRCMD.CrossArenaRank, [level]);
    },

    onFightNotes : function() {
        var note = new CrossPkFightNotes();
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
                // 服务会给提示
            }

            this._reward_total.setString(data.data.left_point || "0");
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossReceiceDarkArenaRecordPoint, []);
    },

    toChallenge : function() {
        if(this._fightCount >= 5) {
            NumUnit.prompts(LANSTR.PkFoeItemRender_cishuyongwan);
            return ;
        }

        if(this.isCooling) {
            NumUnit.prompts(LANSTR.PkFoeItemRender_lengque);
            return ;
        }

        cc.log("挑战");
        EventDispatcher.shared().addListener(SVRCMD.CrossMatchArenaFighters, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossMatchArenaFighters);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            var challenge = new CrossPKChallengeView(data.data, this._myDataInfo);
            this._targe.addChild(challenge, 20);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossMatchArenaFighters, []);
    },

    toAdjust : function() {
        cc.log("调整");
        var defArr = [];

        for(var n = 0; n < 2; n++)
        {

            if(n + 1 <= this._def_id_arr.length)
            {
                defArr.push(this._def_id_arr[n])
            }
            else{
                var arr1 = [];
                defArr.push(arr1);
            }

        }


        var layer = new CrossPKSetView(defArr);
        this._targe.addChild(layer, 20);
    },

    onExit : function() {
        if(this._defend_bg)
            cc.eventManager.removeListeners(this._defend_bg);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._def_id_arr = [];
        this._super();
    }
});
