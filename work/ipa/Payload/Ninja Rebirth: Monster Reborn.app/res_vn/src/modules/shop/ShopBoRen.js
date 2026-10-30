/**
 * Created by WHK on 2016/2/29.
 */

var ShopBoRen = BaseLayer.extend({

    _bg: null,

    ctor: function () {
        this._super();
    },

    addRes: function() {
        this._super(res_shop_ninja);
    },

    initLayer: function () {
        this._super();

        this.initBg();

        // 获取魂魄商店信息
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetSoulShopInfo);
        EventDispatcher.shared().addListener(SVRCMD.GetSoulShopInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetSoulShopInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.initItems(data.data);
        }, this);

        Loading.add();
        var playerId = (typeof gamePlayer !== "undefined" && gamePlayer && gamePlayer.id) ? gamePlayer.id : 0;
        Netty.shared().sendPackage(SVRCMD.GetSoulShopInfo, [playerId]);
    },

    initBg: function() {
        var bg = this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height/2 - 60, resPlist.shop_ninja_bg, this, 1);

        this._speak_bg = cc.Scale9Sprite.createWithSpriteFrameName("shop_talk_bg.png", cc.rect(50, 10, 70, 30));
        this._txt_speak = NumUnit.initLabel(25, 30, this._speak_bg, 24, LANSTR.ShopNinja_yishouwan, null, null, 500,0,0);
        this._speak_bg.width = 50 + this._txt_speak.getContentSize().width;
        this._speak_bg.height = 26 + this._txt_speak.getContentSize().height;
        this._speak_bg.anchorX = 0;
        this._speak_bg.anchorY = 0.5;
        this._speak_bg.x = 190;
        this._speak_bg.y = bg.height + 10;
        this._speak_bg.setOpacity(0);
        this._txt_speak.setOpacity(0);
        bg.addChild(this._speak_bg, 2);

        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose, 1);

        var title = NumUnit.initImage(bg.width/2, bg.height+35, resPlist.shop_title_floor, bg);
        NumUnit.initImage(title.width / 2, 45, resPlist.shop_boren, title);
        var tips_hei = NumUnit.initImage(bg.width/2, bg.height - 50, resPlist.shop_tips_hei, bg);
        NumUnit.initLabel(tips_hei.width/2, tips_hei.height / 2, tips_hei, 24, LANSTR.ShopNinja_update24, gameColor.gold);

        var btn_head = new cc.MenuItemImage(resPlist.shop_boren_head, resPlist.shop_boren_head, this.toSpeak, this);
        btn_head.setPosition(120, bg.height+30);

        var menu = cc.Menu.create(btn_head);
        menu.setPosition(0, 0);
        bg.addChild(menu, 1);
    },

    initItems: function (data) {
        if(data && ((data.heroIds && data.heroIds.length > 0) || (data.buyedHeroIds && data.buyedHeroIds.length > 0))) {
            var boxIds = {};
            try {
                boxIds = (typeof data.boxIds === "string") ? JSON.parse(data.boxIds) : (data.boxIds || {});
            } catch (e) {
                boxIds = { "1": 4204, "2": 4205, "3": 4206 };
            }
            var heroIds = data.heroIds || [];             // 可买的IDs
            var buyedHeroIds = data.buyedHeroIds || [];   // 已买的IDs
            var souls = [];                         // 要显示的魂魄信息
            var hads = [];                          // 已买过的魂魄

            for(var m in buyedHeroIds) {
                hads[buyedHeroIds[m]] = buyedHeroIds[m];
            }

            var IDs = hads.slice(0);                // 要显示的魂魄ID

            var len_hero = heroIds.length;
            var len = len_hero + buyedHeroIds.length;
            if(len > 3)
                len = 3;

            for(var k = 0; k < len - buyedHeroIds.length; k++) {
                var num = Math.floor(Math.random() * len_hero);
                while(IDs[num]) {
                    num++;
                    if(num >= len_hero)
                        num = 0;
                }
                IDs[num] = heroIds[num];
            }

            for(var j in IDs) {
                souls.push(gamePlayer.findSoul(IDs[j]));
            }

            var index = 1;
            for(var i = 0; i < 3; i++) {
                var soul = souls[i];
                if(!soul)
                    break ;

                while(index <= 3) {
                    if(boxIds[index])
                        break;

                    index++;
                }
                var panel = this.addItems(soul, hads[soul.merge_id], boxIds[index], index);
                panel.x = this._bg.width / 2 - 280 * (1 - i);
                panel.y = 230;
                index++;
            }

        } else {
            NumUnit.initLabel(this._bg.width / 2, this._bg.height / 2 + 40, this._bg, 26, LANSTR.ShopNinja_nomore, gameColor.gold);
            NumUnit.initLabel(this._bg.width / 2, this._bg.height / 2, this._bg, 26, LANSTR.ShopNinja_growup6, gameColor.gold);
        }
    },

    addItems: function (soul, had, drop_id, index) {
        var panel = NumUnit.initImage(0, 0, resPlist.shop_panel_boren, this._bg, 1);

        var btn_buy = NumUnit.initButtonUI(resPlist.shop_box_panel,resPlist.shop_box_panel, this.onBuy, this);
        btn_buy.setPosition(panel.width / 2, panel.height - 110);
        btn_buy.index = index;
        btn_buy.drop_id = drop_id;
        panel.addChild(btn_buy);

        btn_buy.panel = panel;
        panel.box = NumUnit.initImage(btn_buy.x, btn_buy.y, resPlist.shop_box_close, panel, 1);

        var btn_see = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSee, this);
        btn_see.setPosition(panel.width / 2, 150);
        btn_see.setScale(0.8);
        btn_see.drop_id = drop_id;
        NumUnit.initLabelBlack(btn_see.width / 2, btn_see.height / 2, btn_see, 28, LANSTR.ShopStone_look);
        panel.btn_see = btn_see;

        var menu = new cc.Menu(btn_see);
        menu.setPosition(0, 0);
        panel.addChild(menu);

        var img = NumUnit.initClippingImage(panel.width/2 - 20, 70, "#head_" + soul.icon_id + ".jpg", "#bag_hun_iconlevel_" + soul.quality + ".png", UiRes.hun_mask, panel);
        NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);

        NumUnit.initLabel(img.x + 55, 35, panel, 26, "×" + 20, gameColor.shop_title, null, 0,0,0);

        if(had || !drop_id) {
            this.setItemGrey(panel);
        } else {
            panel.tag = soul.merge_id;
        }

        return panel;
    },

    // 设置已购买
    setItemGrey: function (panel) {
        panel.tag = 0;

        if(panel.box) {
            panel.box.removeFromParent();
            panel.box = null;
        }
        panel.btn_see.setEnabled(false);

        var box = NumUnit.initImage(panel.width / 2, panel.height - 110, resPlist.shop_box_open, panel, 1);

        var grey = NumUnit.initImage(panel.width/2, panel.height/2 - 3, resPlist.shop_panel_grey, panel, 3);
        grey.setScaleY(2.65);
        NumUnit.initImage(panel.width - 80, panel.height / 2, resPlist.shop_sell_out, panel, 4);
    },

    // 点击购买
    onBuy: function (targe) {
        if(targe.panel.tag > 0) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuySoulShopItem);
            EventDispatcher.shared().addListener(SVRCMD.BuySoulShopItem, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuySoulShopItem);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                var drop_item = Config.box_drop_item[targe.drop_id];
                if(!drop_item) {
                    NumUnit.prompts(LANSTR.TreasureBoxView_bugfail);
                    return ;
                }

                var items = (data.data && data.data.extraItems) ? data.data.extraItems : [];
                items.unshift(drop_item);

                var popup = new TreasurePopup(items, [], BoxType.BOREN_SHOP, null, true);
                this.addChild(popup, 5);

                this.setItemGrey(targe.panel);
            }, this);

            Loading.add();
            var playerId = (typeof gamePlayer !== "undefined" && gamePlayer && gamePlayer.id) ? gamePlayer.id : 0;
            Netty.shared().sendPackage(SVRCMD.BuySoulShopItem, [targe.panel.tag, targe.index, playerId]);
        } else {
            this.toSpeak(LANSTR.ShopNinja_yishouwan);
        }
    },

    // 查看
    onSee: function (targe) {
        var reward = new ShopBoRenReward(targe.drop_id);
        cc.director.getRunningScene().addChild(reward, 5);
    },

    onClose: function () {
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetSoulShopInfo);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuySoulShopItem);
        this._super();
    },

    // 点击卖完物品时，显示
    toSpeak:function(str) {
        this._speak_bg.stopAllActions();
        this._txt_speak.stopAllActions();

        if(typeof (str) === "string") {
            this._txt_speak.setString(str);
        } else {
            var dialogs = Config.dialogShop[ShopType.SHOP_BOREN];
            var len = dialogs.length;
            var index = Math.floor(Math.random()*len);
            var str_new = NumUnit.splitStr(dialogs[index]["text"], 500, null, 24).join('\n');
            this._txt_speak.setString(str_new);
        }
        this._speak_bg.width = 50 + this._txt_speak.getContentSize().width;
        this._speak_bg.height = 26 + this._txt_speak.getContentSize().height;
        this._txt_speak.y = this._speak_bg.height/2;

        this._speak_bg.setOpacity(255);
        this._txt_speak.setOpacity(255);
        var delay = cc.DelayTime.create(4.0);
        var fade = cc.FadeTo.create(1.0, 0);
        this._speak_bg.runAction(cc.Sequence.create(delay, fade));
        this._txt_speak.runAction(cc.Sequence.create(delay.clone(), fade.clone()));
    }
});