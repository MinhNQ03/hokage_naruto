/**
 * Created by Administrator on 2014/7/9.
 */

var ShopBuyView = BaseLayer.extend({

    _data:null,
    shop_type:0,
    _bg : null,

    ctor:function(data, type) {
        this._super();

        this.bgTouch = true;
        this._data = data;
        this.shop_type = type;

        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width/2, WINSIZE.height/2, resPlist.board_explain, this);

        var img = null;
        var itemData = null;    // 物品信息
        var num = 0;            // 玩家拥有物品数量

        if(data.type == BOXDROPTYPE_ITEM)          // 道具
        {
            itemData = gamePlayer.findItem(data.item_id);
            img = NumUnit.initImageTwo(bg.width/2 - 110, bg.height - 90, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", bg);
            num = gamePlayer.findItemNum(data.item_id);
        }
        else if(data.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
        {
            itemData = gamePlayer.findItem(data.item_id);
            img = NumUnit.initClippingImage(bg.width/2 - 110, bg.height - 90, "#head_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, bg);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
            num = gamePlayer.findItemNum(data.item_id);
        }
        else if(data.type == BOXDROPTYPE_CHIP)     // 忍术碎片
        {
            itemData = gamePlayer.findItem(data.item_id);
            img = NumUnit.initClippingImage(bg.width/2 - 110, bg.height - 90, "#equip_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, bg);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
            num = gamePlayer.findItemNum(data.item_id);
        }
        else if(data.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
        {
            itemData = Config.equip[data.item_id];
            img = NumUnit.initImageTwo(bg.width/2 - 110, bg.height - 90, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", bg);
            num = gamePlayer.findEquipNum(data.item_id);
        }

        var txt_name = NumUnit.initLabel(bg.width/2 + 70, bg.height - 70, bg, Cache.languageConfig.ShopBuyView_nameSize, itemData.name, cc.color.WHITE, null, 250);
        NumUnit.initImage(txt_name.x, txt_name.y - 50, resPlist.name_floor_1, bg);
        NumUnit.initLabel(txt_name.x + 10, txt_name.y - 50, bg, 26, LANSTR.ShopBuyView_yongyou + num + LANSTR.ShopBuyView_jian, cc.color.YELLOW);

        // 属性
        var explain;
        if(itemData.func) {
            explain = NumUnit.initLabel(20, 0, null, 20, itemData.func, gameColor.gold, null, 290, 0, 0, 1);
        } else {
            var str1 = "";
            var strArr = EquipView.fightIntro(itemData);
            var strLength = strArr.length;
            if(strArr.length > 3)
                strLength = 3;
            for(var i = 0; i < strLength; i++) {
                str1 += strArr[i];
            }
            str1 = str1.substr(0, str1.length - 1);    // 把"/n"删除
            explain = NumUnit.initLabel(20, 0, null, 20, str1, gameColor.gold, null, 290, 0, 0, 1);
            explain.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);

            var str2 = "";  //  超过四属性，另加一列
            if(strArr.length > 3) {
                for(var i = 3; i < strArr.length; i++) {
                    str2 += strArr[i];
                }
                str2 = str2.substr(0, str2.length - 1);    // 把"/n"删除
                var explain2 = NumUnit.initLabel(165, 0, null, 20, str2, gameColor.gold, null, 290, 0, 0, 1);
                explain2.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);
            }
        }
        var height = explain.getContentSize().height;
        var explain_bg = NumUnit.initScale9Sprite(bg.width/2, bg.height/2+110, 320, height + 40, bg, 1, 0, 0.5, 1);
        explain.y = explain_bg.height - 20;
        explain_bg.addChild(explain);
        if(explain2) {
            explain2.y = explain_bg.height - 20;
            explain_bg.addChild(explain2);
        }

        // 描述
        var hei = explain_bg.y - explain_bg.height - 180;
        var txt_1 = NumUnit.initLabel(25, explain_bg.y - explain_bg.height - 20, bg, 20, itemData.intro, null, null, 300, hei, 0, 1);
        if(itemData.intro2.length > 0 && LANSTR.language != "en" && LANSTR.language != "th")
            NumUnit.initLabel(25, txt_1.y - txt_1.getContentSize().height, bg, 20, itemData.intro2, gameColor.gold, null, 300, null, 0, 1);

        // 购买
        var buy_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onBuy, this);
        buy_btn.setPosition(bg.width/2, bg.height/2 - 200);
        NumUnit.initLabelWithStrParser(buy_btn.width/2, buy_btn.height/2, buy_btn,LANSTR.ShopBuyView_buy,null,null, null, null,null,null,null, gameColor.btn_yellow,3);

        var menu = cc.Menu.create(buy_btn);
        menu.setPosition(0, 0);
        bg.addChild(menu);

        // 购买单价栏
        //var buy_bg = NumUnit.initImage(bg.width/2, bg.height/2 - 110, BagRes.bag_panel_money, bg);
        NumUnit.initLabelThree(30, bg.height/2 - 120, bg, 26, LANSTR.ShopBuyView_goumai, data.amount, LANSTR.ShopBuyView_jian, cc.color.WHITE, gameColor.gold);
        var goldImg = NumUnit.initImage(bg.width/2 + 10, bg.height/2 - 120, ShopPriceType.getTexture(data.price_type), bg);
        goldImg.setScale(0.8);
        NumUnit.initLabel(goldImg.x + 30, goldImg.y, bg, 26, parseInt(data.price * data.discount), gameColor.gold, null, 0, 0, 0);
    },

    // 购买
    onBuy:function () {
        if(gamePlayer.getPrice(this._data.price_type) < parseInt(this._data.price * this._data.discount)) {
            NumUnit.prompts(ShopPriceType.getPriceName(this._data.price_type) + LANSTR.ShopGold_buzu);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.BuyShopGoods, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyShopGoods);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.onClose();
            Loading.add();
            // 1 = client có bản vá rows_add (J169) — server mới trả hàng vá
            Netty.shared().sendPackage(SVRCMD.ShopInfo, [this.shop_type, 1]);
            NumUnit.prompts(LANSTR.ShopBuyView_buysucceed);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyShopGoods, [this._data.id, this.shop_type, this._data.boxDropId]);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});