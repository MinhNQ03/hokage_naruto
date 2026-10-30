/**
 * Created by Administrator on 2014/7/9.
 */

var TreasureBoxView = BaseLayer.extend({

    _bronze_count: 0,        // 已抽次数 （免费）－铜
    _bronze_max_count: 0,    // 铜宝箱最大免费次数
    _bronze_time: 0,         // 上次抽的时间
    _gold_time: 0,           // 上次抽的时间
    _gold_all_time: 0,       // 金宝箱免费时长

    _first_gold_buy: 0,      // 第一次金币购买
    _first_stone_buy: 0,     // 第一次钻石购买
    _stone_times: 0,         // 钻石购买次数

    _heroHad: null,          // 已得英雄ID
    _boxTag: 1,              // 当前打开宝箱类型

    btn_see1: null,
    btn_see: null,

    _guideItem: null,

    ctor: function(guideItem) {
        this.onEase = false;
        this._super();
        this._guideItem = guideItem;

        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 1);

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
                this._bronze_count = dailyCount["BRONZE_BOX_TODAY_BUT_COUNT"] ? dailyCount["BRONZE_BOX_TODAY_BUT_COUNT"] : 0;
                this._bronze_time = dailyCount["BRONZE_BOX_LAST_BUT_TIME"] ? dailyCount["BRONZE_BOX_LAST_BUT_TIME"] : 0;
            }

            Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var dailyCount = data.data["playerInfo"];
            if (dailyCount)
            {
                this._stone_times = dailyCount["GOLD_BOX_COUNT"] ? dailyCount["GOLD_BOX_COUNT"] : 0;
                this._gold_time = dailyCount["GOLD_BOX_LAST_BUY_TIME"] ? dailyCount["GOLD_BOX_LAST_BUY_TIME"] : 0;
                this._first_gold_buy = dailyCount["FIRST_BUY_NONE_FREE_BRONZE_BOX"] ? dailyCount["FIRST_BUY_NONE_FREE_BRONZE_BOX"] : 0;
                this._first_stone_buy = dailyCount["FIRST_BUY_NONE_FREE_GOLD_BOX"] ? dailyCount["FIRST_BUY_NONE_FREE_GOLD_BOX"] : 0;
                gamePlayer.card_gold_time = dailyCount["PLAYER_GOLD_CARD_EXPIRE_TIME"] ? dailyCount["PLAYER_GOLD_CARD_EXPIRE_TIME"] : 0;        // 黄金月卡到期时间
                gamePlayer.card_platina_time = dailyCount["PLAYER_WHITE_GOLD_EXPIRE_TIME"] ? dailyCount["PLAYER_WHITE_GOLD_EXPIRE_TIME"] : 0;   // 白金月卡到期时间
            }

            // 是否有月卡
            if (gamePlayer.card_gold_time > 0 && gamePlayer.card_gold_time * 1000 - Cache.getServerTime() > 0)
                this._bronze_max_count = parseInt(ConfigGlobalVar.GOLD_CARD_USER_BRONZE_FREE_COUNT);
            else
                this._bronze_max_count = parseInt(ConfigGlobalVar.BRONZE_FREE_COUNT);
            if (gamePlayer.card_platina_time > 0 && gamePlayer.card_platina_time * 1000 - Cache.getServerTime() > 0)
                this._gold_all_time = parseInt(ConfigGlobalVar.WHITE_GOLD_CAED_GOLD_BOX_FREE_CD);
            else
                this._gold_all_time = parseInt(ConfigGlobalVar.GOLD_FREE_TIME);

            this.initBg();

            // 新手引导
            if (GameGuideStep == 2)
                gameGuide.continueStep(0, this.btn_see1);
            if (GameGuideStep == 3)
                gameGuide.onGuide(3, this.btn_see);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyInfo, []);
    },

    //    initBronzeCount:function() {
    //        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
    //            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
    //            Loading.remove();
    //            var errorcode = pkgReader.getPkgError(data);
    //            if (errorcode) {
    //                return;
    //            }
    //
    //            this._bronze_count = data.data["value"];
    //        }, this);
    //        Netty.shared().sendPackage(SVRCMD.DailyGet, ["BRONZE_BOX_TODAY_BUT_COUNT"]);
    //    },

    initBg: function() {

        var bronze = this.initBronze();
        bronze.setPosition(WINSIZE.width / 4 - 90, WINSIZE.height / 2 - 20);

        var gold = this.initGold();
        gold.setPosition(WINSIZE.width / 2, WINSIZE.height / 2 - 20);

        var myster = this.initMyster();
        myster.setPosition(WINSIZE.width / 4 * 3 + 90, WINSIZE.height / 2 - 20);

        EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var dailyCount = data.data["dailyCount"];
            if (dailyCount)
            {
                this._bronze_count = dailyCount["BRONZE_BOX_TODAY_BUT_COUNT"] ? dailyCount["BRONZE_BOX_TODAY_BUT_COUNT"] : 0;
                this._bronze_time = dailyCount["BRONZE_BOX_LAST_BUT_TIME"] ? dailyCount["BRONZE_BOX_LAST_BUT_TIME"] : 0;
            }
            Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var dailyCount = data.data["playerInfo"];
            if (dailyCount)
            {
                this._stone_times = dailyCount["GOLD_BOX_COUNT"] ? dailyCount["GOLD_BOX_COUNT"] : 0;
                this._gold_time = dailyCount["GOLD_BOX_LAST_BUY_TIME"] ? dailyCount["GOLD_BOX_LAST_BUY_TIME"] : 0;
                this._first_gold_buy = dailyCount["FIRST_BUY_NONE_FREE_BRONZE_BOX "] ? dailyCount["FIRST_BUY_NONE_FREE_BRONZE_BOX "] : 0;
                this._first_stone_buy = dailyCount["FIRST_BUY_NONE_FREE_GOLD_BOX"] ? dailyCount["FIRST_BUY_NONE_FREE_GOLD_BOX"] : 0;
                gamePlayer.card_gold_time = dailyCount["PLAYER_GOLD_CARD_EXPIRE_TIME"] ? dailyCount["PLAYER_GOLD_CARD_EXPIRE_TIME"] : 0;        // 黄金月卡到期时间
                gamePlayer.card_platina_time = dailyCount["PLAYER_WHITE_GOLD_EXPIRE_TIME"] ? dailyCount["PLAYER_WHITE_GOLD_EXPIRE_TIME"] : 0;   // 白金月卡到期时间
            }

            // 是否有月卡
            if (gamePlayer.card_gold_time > 0 && gamePlayer.card_gold_time * 1000 - Cache.getServerTime() > 0)
                this._bronze_max_count = parseInt(ConfigGlobalVar.GOLD_CARD_USER_BRONZE_FREE_COUNT);
            else
                this._bronze_max_count = parseInt(ConfigGlobalVar.BRONZE_FREE_COUNT);
            if (gamePlayer.card_platina_time > 0 && gamePlayer.card_platina_time * 1000 - Cache.getServerTime() > 0)
                this._gold_all_time = parseInt(ConfigGlobalVar.WHITE_GOLD_CAED_GOLD_BOX_FREE_CD);
            else
                this._gold_all_time = parseInt(ConfigGlobalVar.GOLD_FREE_TIME);

            // 刷新抽宝箱
            EventDispatcher.shared().dispatchEvent(EventConst.updateTreasure);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.Hero2Soul, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            this._heroHad.push(data.data["heroId"]);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.BuyBox, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            if (!data.data || !data.data.items)
            {
                NumUnit.prompts(LANSTR.TreasureBoxView_bugfail);
                return;
            }
            var popup = new TreasurePopup(data.data.items, this._heroHad, this._boxTag, this.btn_see);
            this.addChild(popup, 2);

            Netty.shared().sendPackage(SVRCMD.DailyInfo, []);
        }, this);
    },

    // 铜箱子
    initBronze: function() {
        var bg = NumUnit.initImage(0, 0, resPlist.treasure_bg_1, this);
        NumUnit.initImage(bg.width / 2, bg.height - 25, resPlist.treasure_title_1, bg);

        var _this = this;
        var node = cc.Node.create();
        node.setContentSize(cc.size(bg.width, bg.height));

        // 向上移
        var toSee = function() {
            var moveUp = cc.MoveTo.create(0.3, cc.p(0, bg.height + 100));
            node.runAction(moveUp);

            // 新手引导
            if (GameGuideStep == 2 && GuideSmallSteps == 1)
            {
                gameGuide.continueStep(GuideSmallSteps, this.btn_see1);
            }
        };

        // 向下移
        var toBack = function() {
            var moveDown = cc.MoveTo.create(0.3, cc.p(0, 0));
            node.runAction(moveDown);
        };

        // Paid draws only: always display the same price used by the server.
        var refreshPaidDraw = function() {
            icon_up.visible = icon_down.visible = true;
            cost_up.setString(Config.box[ConfigGlobalVar.NORMAL_BRONZE_ID].open_price);
            cost_down.setString(Config.box[ConfigGlobalVar.NORMAL_BRONZE_ID].open_price);
            free_time_up.visible = free_time_down.visible = false;
            remain_time_up[0].visible = remain_time_up[1].visible = false;
            remain_time_down[0].visible = remain_time_down[1].visible = false;
            first_gold.visible = false;
        };
        EventDispatcher.shared().addListener(EventConst.updateTreasure, refreshPaidDraw, this);

        // 上部
        var itemData = Config.expItem[10010];
        var img_item = NumUnit.initImageTwo(node.width / 2, node.height - 180, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", node);
        // NumUnit.initLabelWithStrParser(img_item.x, img_item.y - 90, node, LANSTR.TreasureBoxView_give, null, gameColor.gold);
        var first_gold = NumUnit.initLabelWithStrParser(img_item.x, img_item.y - 125, node, LANSTR.TreasureBoxView_firstgold, null, null, null, 250);
        first_gold.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        // if(this._first_gold_buy > 0) {
        //     first_gold.visible = false;
        // }

        first_gold.visible = false;

        var free_time_up = NumUnit.initLabelWithStrParser(node.width / 2, 160, node, LANSTR.TreasureBoxView_freecount, [this._bronze_max_count - this._bronze_count, this._bronze_max_count]);
        var remain_time_up = NumUnit.initLabelTwoColor(node.width / 2, 160, node, Cache.languageConfig.TreasureBoxView_remainSize, "00:00:00", gameColor.gold, LANSTR.TreasureBoxView_houfree, cc.color.WHITE,  0.5, 0.5);
        remain_time_up.visible = false;
        var floor_up = NumUnit.initImage(node.width / 2, 110, resPlist.shop_gold_floor, node);
        var icon_up = NumUnit.initImage(floor_up.x - floor_up.width / 2 + 5, floor_up.y, UiRes.icon_gold, node);
        icon_up.scaleX = icon_up.scaleY = 0.7;
        icon_up.visible = false;
        var cost_up = NumUnit.initLabelWithStrParser(floor_up.width / 2, floor_up.height / 2, floor_up, LANSTR.TreasureBoxView_free);

        this.btn_see1 = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, toSee, this);
        this.btn_see1.setPosition(node.width / 2, 42);
        NumUnit.initLabelWithStrParser(this.btn_see1.width / 2, this.btn_see1.height / 2, this.btn_see1, LANSTR.TreasureBoxView_look, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        // 下部
        var free_time_down = NumUnit.initLabelWithStrParser(node.width / 2, -260, node, LANSTR.TreasureBoxView_freecount, [this._bronze_max_count - this._bronze_count, this._bronze_max_count]);
        var remain_time_down = NumUnit.initLabelTwoColor(node.width / 2, -260, node, Cache.languageConfig.TreasureBoxView_remainSize, "00:00:00", gameColor.gold, LANSTR.TreasureBoxView_houfree, cc.color.WHITE,  0.5, 0.5);
        remain_time_down.visible = false;
        var floor_down = NumUnit.initImage(node.width / 2, -300, resPlist.shop_gold_floor, node);
        var icon_down = NumUnit.initImage(floor_down.x - floor_down.width / 2 + 5, floor_down.y, UiRes.icon_gold, node);
        icon_down.scaleX = icon_down.scaleY = 0.7;
        icon_down.visible = false;
        var cost_down = NumUnit.initLabelWithStrParser(floor_down.width / 2, floor_down.height / 2, floor_down, LANSTR.TreasureBoxView_free);

        // 刷新抽宝箱
        EventDispatcher.shared().dispatchEvent(EventConst.updateTreasure);

        var btn_one = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.buyOne, this);
        btn_one.setPosition(node.width / 2, -380);
        btn_one.tag = BoxType.BRONZE_BOX;
        NumUnit.initLabelWithStrParser(btn_one.width / 2, btn_one.height / 2, btn_one, LANSTR.TreasureBoxView_buyone, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        //var txt_buy_ten = NumUnit.initLabelWithStrParser(node.width/2, free_time_down.y - 190, node,LANSTR.TreasureBoxView_buytengive);
        var floor_ten = NumUnit.initImage(node.width / 2, floor_down.y - 190, resPlist.shop_gold_floor, node);
        var icon_ten = NumUnit.initImage(floor_ten.x - floor_ten.width / 2 + 5, floor_ten.y, UiRes.icon_gold, node);
        icon_ten.scaleX = icon_ten.scaleY = 0.7;
        var cost_ten = NumUnit.initLabel(floor_ten.width / 2, floor_ten.height / 2, floor_ten, Cache.languageConfig.TreasureBoxView_costSize, Config.box[ConfigGlobalVar.NORMAL_BRONZE_ID].open_price * 10 * ConfigGlobalVar.BRONZE_TEN_DISCOUNT);

        var btn_ten = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.buyTen, this);
        btn_ten.setPosition(node.width / 2, btn_one.y - 180);
        btn_ten.tag = BoxType.BRONZE_BOX;
        NumUnit.initLabelWithStrParser(btn_ten.width / 2, btn_ten.height / 2, btn_ten, LANSTR.TreasureBoxView_buyten, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        NumUnit.initImage(3, btn_ten.height + 1, resPlist.nine_lose, btn_ten, 1, 0, 1);

        var btn_back = new cc.MenuItemImage(resPlist.treasure_back, resPlist.treasure_back, toBack, this);
        btn_back.setPosition(node.width / 2, -220);

        var menu = cc.Menu.create(this.btn_see1, btn_back, btn_one, btn_ten);
        menu.setPosition(0, 0);
        node.addChild(menu);


        // 遮罩
        var mask = cc.ClippingNode.create();
        mask.width = bg.width;
        mask.height = bg.height - 100;
        mask.setPosition(0, 30);

        var stencil = cc.DrawNode.create();
        var rectangle = [cc.p(0, 0), cc.p(mask.width, 0),
        cc.p(mask.width, mask.height),
        cc.p(0, mask.height)];

        stencil.drawPoly(rectangle, cc.color.WHITE, 1, cc.color.WHITE);
        mask.stencil = stencil;

        mask.addChild(node);
        bg.addChild(mask);

        refreshPaidDraw.call(this);
        return bg;
    },

    // 金箱子
    initGold: function() {
        var bg = NumUnit.initImage(0, 0, resPlist.treasure_bg_2, this);
        NumUnit.initImage(bg.width / 2, bg.height - 25, resPlist.treasure_title_2, bg);

        var _this = this;
        var node = cc.Node.create();
        node.setContentSize(cc.size(bg.width, bg.height));

        // 向上移
        var toSee = function() {
            var moveUp = cc.MoveTo.create(0.3, cc.p(0, bg.height + 100));
            node.runAction(moveUp);

            // 新手引导
            if (GameGuideStep == 3 && GuideSmallSteps == 2)
            {
                gameGuide.continueStep(GuideSmallSteps, this.btn_see);
            }
        };

        // 向下移
        var toBack = function() {
            var moveDown = cc.MoveTo.create(0.3, cc.p(0, 0));
            node.runAction(moveDown);
        };

        // Paid draws only: always display the same price used by the server.
        var refreshPaidDraw = function() {
            icon_up.visible = icon_down.visible = true;
            cost_up.setString(Config.box[ConfigGlobalVar.NORMAL_GOLD_ID].open_price);
            cost_down.setString(Config.box[ConfigGlobalVar.NORMAL_GOLD_ID].open_price);
            free_time_up.visible = free_time_down.visible = false;
            remain_time_up[0].visible = remain_time_up[1].visible = false;
            remain_time_down[0].visible = remain_time_down[1].visible = false;
            first_stone.visible = false;
        };
        EventDispatcher.shared().addListener(EventConst.updateTreasure, refreshPaidDraw, this);

        // 上部
        var itemData = Config.expItem[10020];
        var img_item = NumUnit.initImageTwo(node.width / 2, node.height - 180, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", node);
        // NumUnit.initLabelWithStrParser(img_item.x, img_item.y - 90, node, LANSTR.TreasureBoxView_givelanse, null, gameColor.gold);
        var first_stone = NumUnit.initLabelWithStrParser(img_item.x, img_item.y - 125, node, LANSTR.TreasureBoxView_firstzuanshi, null, null, null, 250);
        first_stone.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        // if(this._first_stone_buy > 0) {
        //     first_stone.visible = false;
        // }
        first_stone.visible = false;

        var free_time_up = NumUnit.initLabelWithStrParser(node.width / 2, 160, node, LANSTR.TreasureBoxView_freecount, [1, 1]);
        var remain_time_up = NumUnit.initLabelTwoColor(node.width / 2, 160, node, Cache.languageConfig.TreasureBoxView_remainSize, "00:00:00", gameColor.gold, LANSTR.TreasureBoxView_houfree, cc.color.WHITE,  0.5, 0.5);
        remain_time_up.visible = false;
        var floor_up = NumUnit.initImage(node.width / 2, 110, resPlist.shop_gold_floor, node);
        var icon_up = NumUnit.initImage(floor_up.x - floor_up.width / 2 + 5, floor_up.y, UiRes.icon_money, node);
        icon_up.scaleX = icon_up.scaleY = 0.7;
        icon_up.visible = false;
        var cost_up = NumUnit.initLabelWithStrParser(floor_up.width / 2, floor_up.height / 2, floor_up, LANSTR.TreasureBoxView_free);

        this.btn_see = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, toSee, this);
        this.btn_see.setPosition(node.width / 2, 42);
        this.btn_see.setTag(100);
        NumUnit.initLabelWithStrParser(this.btn_see.width / 2, this.btn_see.height / 2, this.btn_see, LANSTR.TreasureBoxView_look, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);


        // 下部
        var free_time_down = NumUnit.initLabelWithStrParser(node.width / 2, -260, node, LANSTR.TreasureBoxView_freecount, [1, 1]);
        var remain_time_down = NumUnit.initLabelTwoColor(node.width / 2, -260, node, Cache.languageConfig.TreasureBoxView_remainSize, "00:00:00", gameColor.gold, LANSTR.TreasureBoxView_houfree, cc.color.WHITE,  0.5, 0.5);
        remain_time_down.visible = false;
        var floor_down = NumUnit.initImage(node.width / 2, -300, resPlist.shop_gold_floor, node);
        var icon_down = NumUnit.initImage(floor_down.x - floor_down.width / 2 + 5, floor_down.y, UiRes.icon_money, node);
        icon_down.scaleX = icon_down.scaleY = 0.7;
        icon_down.visible = false;
        var cost_down = NumUnit.initLabelWithStrParser(floor_down.width / 2, floor_down.height / 2, floor_down, LANSTR.TreasureBoxView_free);
        // var buy_times = NumUnit.initLabelWithStrParser(node.width/2, -335, node,LANSTR.TreasureBoxView_buyagain,[10 - this._stone_times%10],gameColor.gold);

        // 刷新抽宝箱
        EventDispatcher.shared().dispatchEvent(EventConst.updateTreasure);

        var btn_one = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.buyOne, this);
        btn_one.setPosition(node.width / 2, -380);
        btn_one.tag = BoxType.GOLD_BOX;
        NumUnit.initLabelWithStrParser(btn_one.width / 2, btn_one.height / 2, btn_one, LANSTR.TreasureBoxView_buyone, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        //var txt_buy_ten = NumUnit.initLabelWithStrParser(node.width/2, free_time_down.y - 190, node,LANSTR.TreasureBoxView_buytengivehero);
        var floor_ten = NumUnit.initImage(node.width / 2, floor_down.y - 190, resPlist.shop_gold_floor, node);
        var icon_ten = NumUnit.initImage(floor_ten.x - floor_ten.width / 2 + 5, floor_ten.y, UiRes.icon_money, node);
        icon_ten.scaleX = icon_ten.scaleY = 0.7;
        var cost_ten = NumUnit.initLabel(floor_ten.width / 2, floor_ten.height / 2, floor_ten, Cache.languageConfig.TreasureBoxView_costSize, Config.box[ConfigGlobalVar.NORMAL_GOLD_ID].open_price * 10 * ConfigGlobalVar.GOLD_TEN_DISCOUNT);

        var btn_ten = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.buyTen, this);
        btn_ten.setPosition(node.width / 2, btn_one.y - 180);
        btn_ten.tag = BoxType.GOLD_BOX;
        NumUnit.initLabelWithStrParser(btn_ten.width / 2, btn_ten.height / 2, btn_ten, LANSTR.TreasureBoxView_buyten, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        NumUnit.initImage(3, btn_ten.height + 1, resPlist.nine_lose, btn_ten, 1, 0, 1);

        var btn_back = new cc.MenuItemImage(resPlist.treasure_back, resPlist.treasure_back, toBack, this);
        btn_back.setPosition(node.width / 2, -220);

        var menu = cc.Menu.create(this.btn_see, btn_back, btn_one, btn_ten);
        menu.setPosition(0, 0);
        node.addChild(menu);


        // 遮罩
        var mask = cc.ClippingNode.create();
        mask.width = bg.width;
        mask.height = bg.height - 100;
        mask.setPosition(0, 30);

        var stencil = cc.DrawNode.create();
        var rectangle = [cc.p(0, 0), cc.p(mask.width, 0),
        cc.p(mask.width, mask.height),
        cc.p(0, mask.height)];

        stencil.drawPoly(rectangle, cc.color.WHITE, 1, cc.color.WHITE);
        mask.stencil = stencil;

        mask.addChild(node);
        bg.addChild(mask);

        refreshPaidDraw.call(this);
        return bg;
    },

    // 神秘箱子  与前两箱子差 y:30
    initMyster: function() {
        var bg = NumUnit.initImage(0, 0, resPlist.treasure_bg_3, this);
        NumUnit.initImage(bg.width / 2, bg.height - 25, resPlist.treasure_title_3, bg);

        // 向上移
        var toSee = function() {
            var moveUp = cc.MoveTo.create(0.3, cc.p(0, bg.height + 100));
            node.runAction(moveUp);
        };

        // 向下移
        var toBack = function() {
            var moveDown = cc.MoveTo.create(0.3, cc.p(0, 0));
            node.runAction(moveDown);
        };

        var node = cc.Node.create();
        node.setContentSize(cc.size(bg.width, bg.height));

        // 上部
        var itemData = Config.expItem[10030];
        var img_item = NumUnit.initImageTwo(node.width / 2, node.height - 180, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", node);
        NumUnit.initLabelWithStrParser(img_item.x, img_item.y - 90, node, LANSTR.TreasureBoxView_givesoul, null, gameColor.gold);
        NumUnit.initLabelWithStrParser(img_item.x, img_item.y - 135, node, LANSTR.TreasureBoxView_VIP11use);

        var floor_up = NumUnit.initImage(node.width / 2, 110, resPlist.shop_gold_floor, node);
        var icon_up = NumUnit.initImage(floor_up.x - floor_up.width / 2 + 5, floor_up.y, UiRes.icon_money, node);
        icon_up.scaleX = icon_up.scaleY = 0.7;
        var cost_up = NumUnit.initLabel(floor_up.width / 2, floor_up.height / 2, floor_up, Cache.languageConfig.TreasureBoxView_costSize, "3000");

        var btn_see2 = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, toSee, this);
        btn_see2.setPosition(node.width / 2, 42);
        NumUnit.initLabelWithStrParser(this.btn_see.width / 2, this.btn_see.height / 2, btn_see2, LANSTR.TreasureBoxView_look, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        // 下部
        NumUnit.initLabelWithStrParser(node.width / 2, -280, node, LANSTR.today_hot, null, gameColor.gold);

        var img = null;
        var ids = ConfigGlobalVar.MYSTER_BOX_IDS.split(",");
        var dd = new Date(Cache.getServerTime());
        var ww = dd.getDay();   // 今日是星期N
        if (ww == 7)
            ww = 0;
        var items = Config.box_drop[ids[ww]];
        var index = 1;  // 取前四个物品

        for (var i in items)
        {
            var data = items[i];
            if (!data)
                break;

            var xx = node.width / 2 - 60;
            var yy = -340;
            if (index == 2)
            {
                xx = node.width / 2 + 60;
            } else if (index == 3)
            {
                xx = node.width / 2 - 60;
                yy = -440;
            } else if (index == 4)
            {
                xx = node.width / 2 + 60;
                yy = -440;
            }

            if (data.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initClippingImage(xx, yy, "#head_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, node, 2);
                img.tag = itemData.quality;
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
                NumUnit.initLabel(img.width / 2, -15, img, Cache.languageConfig.TreasureBoxView_nameSize, itemData.name);
            }
            else if (data.type == BOXDROPTYPE_ITEM)          // 道具
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initImageTwo(xx, yy, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", node, 2);
                img.tag = itemData.quality;
                NumUnit.initLabel(img.width / 2, -15, img, Cache.languageConfig.TreasureBoxView_nameSize, itemData.name);
            }
            else if (data.type == BOXDROPTYPE_CHIP)     // 忍术碎片
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initClippingImage(xx, yy, "#equip_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, node, 2);
                img.tag = itemData.quality;
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
                NumUnit.initLabel(img.width / 2, -15, img, Cache.languageConfig.TreasureBoxView_nameSize, itemData.name);
            }
            else if (data.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
            {
                itemData = Config.equip[data.item_id];
                img = NumUnit.initImageTwo(xx, yy, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", node, 2);
                img.tag = itemData.quality;
                NumUnit.initLabel(img.width / 2, -15, img, Cache.languageConfig.TreasureBoxView_nameSize, itemData.name);
            }
            else if (data.type == BOXDROPTYPE_HERO)     // 英雄
            {
                itemData = new Hero(Config.hero[data.item_id]);
                img = NumUnit.initImageTwo(xx, yy, "#head_" + itemData.config.icon + ".jpg", "#head_quality_" + itemData.quality.quality + ".png", node, 2);
                img.tag = data.item_id; // hero_id 记下 id > 4
                NumUnit.initLabel(img.width / 2, -15, img, Cache.languageConfig.TreasureBoxView_heroSize, itemData.config.name);
            }

            img.scaleX = img.scaleY = 0.7;

            if (index == 4)
                break;
            index++;
        }

        var btn_back = new cc.MenuItemImage(resPlist.treasure_back, resPlist.treasure_back, toBack, this);
        btn_back.setPosition(node.width / 2, -220);

        var btn_one = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function(targe) {
            if (gamePlayer.vip_lv < 11)
            {
                NumUnit.prompts(LANSTR.TreasureBoxView_VIP11buy);
                return;
            }
            this.buyOne(targe);
        }, this);
        btn_one.setPosition(bg.width / 2, -560);
        btn_one.tag = BoxType.MYSTER_BOX;
        NumUnit.initLabelWithStrParser(btn_one.width / 2, btn_one.height / 2, btn_one, LANSTR.TreasureBoxView_buyone, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var menu = cc.Menu.create(btn_see2, btn_back, btn_one);
        menu.setPosition(0, 0);
        node.addChild(menu);

        // 遮罩
        var mask = cc.ClippingNode.create();
        mask.width = bg.width;
        mask.height = bg.height - 100;
        mask.setPosition(0, 30);

        var stencil = cc.DrawNode.create();
        var rectangle = [cc.p(0, 0), cc.p(mask.width, 0),
        cc.p(mask.width, mask.height),
        cc.p(0, mask.height)];

        stencil.drawPoly(rectangle, cc.color.WHITE, 1, cc.color.WHITE);
        mask.stencil = stencil;

        mask.addChild(node);
        bg.addChild(mask);

        return bg;
    },

    buyOne: function(targe) {
        // 设置引导步骤
        if (GameGuideStep == 2)
            gameGuide.setGuideStep(3);
        else if (GameGuideStep == 3)
            gameGuide.setGuideStep(4);

        this._heroHad = [];
        Loading.add();
        this._boxTag = targe.tag;
        Netty.shared().sendPackage(SVRCMD.BuyBox, [targe.tag, 1]);
    },

    buyTen: function(targe) {
        this._heroHad = [];
        Loading.add();
        this._boxTag = targe.tag;
        Netty.shared().sendPackage(SVRCMD.BuyBox, [targe.tag, 10]);
    },

    onClose: function() {
        this.removeFromParent(true);

        if (GameGuideStep == 4)
            gameGuide.onGuide(4, this._guideItem);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);

        EventDispatcher.shared().dispatchEvent(EventConst.redMarkBox, false);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkHonor);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkActivity);

        this._super();
    }
});
