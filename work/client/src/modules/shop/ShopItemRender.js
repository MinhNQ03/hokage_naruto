/**
 * Created by Administrator on 2014/7/9.
 */

var ShopItemRender = ccui.Layout.extend({

    ctor:function(data, targe) {
        this._super();
        this.anchorX = this.anchorY = 0.5;

        var itemBg = NumUnit.initButtonUI(resPlist.shop_panel_gold, resPlist.shop_panel_gold, function() {
            if(data.onSell) {
                var buyView = new ShopBuyView(data, targe.shop_type);
                targe.addChild(buyView, 5);
            } else {
                targe.toSpeak(LANSTR.ShopNinja_yishouwan);
            }
        }, this);

        if(!data.onSell) {
            var grey = NumUnit.initImage(itemBg.width/2, itemBg.height/2 - 3, resPlist.shop_panel_grey, this, 3);
            grey.setScaleY(1.35);
            NumUnit.initImage(itemBg.width - 80, itemBg.height - 80, resPlist.shop_sell_out, this, 4);
        }

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        if(data.discount < 1) {
            NumUnit.initImage(0, itemBg.height, "#daze_" + (data.discount*10) + ".png", this, 1, 0, 1);
        }

        var img = null;
        var itemData = null;    // 物品信息

        if(data.type == BOXDROPTYPE_ITEM)          // 道具
        {
            itemData = gamePlayer.findItem(data.item_id);
            img = NumUnit.initImageTwo(itemBg.width/2, itemBg.height - 60, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", this);
        }
        else if(data.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
        {
            itemData = gamePlayer.findItem(data.item_id);
            img = NumUnit.initClippingImage(itemBg.width/2, itemBg.height - 60, "#head_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, this);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
        }
        else if(data.type == BOXDROPTYPE_CHIP)     // 忍术碎片
        {
            itemData = gamePlayer.findItem(data.item_id);
            img = NumUnit.initClippingImage(itemBg.width/2, itemBg.height - 60, "#equip_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, this);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
        }
        else if(data.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
        {
            itemData = Config.equip[data.item_id];
            img = NumUnit.initImageTwo(itemBg.width/2, itemBg.height - 60, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", this);
        }

        var str_name = itemData.name;
        if(data.amount > 1) {
            str_name += "×" + data.amount;
        }
        var txt_name = NumUnit.initLabel(itemBg.width/2 + 10, 65, this, Cache.languageConfig.ShopItemRender_nameSize, str_name, gameColor.shop_title, null, 200);
        txt_name.setLocalZOrder(2);
        txt_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var color = cc.color.WHITE;
        var price = parseInt(data.price * data.discount);
        if(this.getMoney(data.price_type) < price)
            color = cc.color.RED;
        NumUnit.initLabel(itemBg.width/2, 32, this, 24, price, color);

        var icon = NumUnit.initImage(55, 32, ShopPriceType.getTexture(data.price_type), this);
        icon.scaleX = icon.scaleY = 0.7;
    },

    // 获得当前金钱数
    getMoney:function(type) {
        if(type == ShopPriceType.PRICE_GOLD)
            return gamePlayer.gold;
        else if(type == ShopPriceType.PRICE_STONE)
            return gamePlayer.stone;
        else if(type == ShopPriceType.PRICE_WAR)
            return gamePlayer.ninja_point;
        else if(type == ShopPriceType.PRICE_PK)
            return gamePlayer.arena_point;
        else if(type == ShopPriceType.PRICE_UNION)
            return gamePlayer.group_point;
        else if(type == ShopPriceType.PRICE_SHADOW)
            return gamePlayer.dark_arena_point;
        else if(type == ShopPriceType.PRICE_CS_SHADOW)
            return gamePlayer.cs_dark_arena_point;
        else if(type == ShopPriceType.PRICE_CS_UNION)
            return gamePlayer.cs_group_point;
    }
});