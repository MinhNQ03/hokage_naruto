/**
 * Created by Administrator on 2014/7/11.
 */

var PartnerNinjaToolPopup = BaseLayer.extend({

    ctor:function(items) {
        this._super();
        this._effect_light = NumUnit.onEffectforever(this, WINSIZE.width / 2, WINSIZE.height/2 + 150, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");

        var bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height/2, resPlist.tool_aboard_3, this);
        var btn_ok = this._btn_ok = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onCloseFrame, this);
        btn_ok.setPosition(bg.width/2 -20, 130);
        btn_ok.sclae = 0.8
        NumUnit.initLabelYellow(btn_ok.width/2, btn_ok.height/2, btn_ok, 30, LANSTR.TreasurePopup_sure);
        var menu = cc.Menu.create(btn_ok);
        menu.setPosition(0, 0);
        bg.addChild(menu, 1);

        var img = null;
        var itemData = null;    // 物品信息

        var count = items.length;
        var cols = count > 5 ? 5 : count;
        var spacingX = count > 5 ? 70 : 85;
        var spacingY = 95;
        var baseY = count > 5 ? 360 : 320;

        for(var i = 0; i < items.length; i++) {
            var data = items[i];
            if(!data) {
                this.onClose();
                return ;
            }

            var col = i % cols;
            var row = Math.floor(i / cols);
            var rowCount = Math.min(cols, count - row * cols);
            var xx = bg.width/2 - (Math.floor((rowCount - 1) / 2) * spacingX) - 20 + col * spacingX;
            var yy = baseY - row * spacingY;

            var name_label = null;
            var displayName = "";

            if(data.type == BOXDROPTYPE_ITEM)          // 道具
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initImageTwo(xx, yy, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", bg, 2);
                displayName = itemData.name;
            }
            else if(data.type == BOXDROPTYPE_CHIP)     // 忍术碎片
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initClippingImage(xx, yy, "#equip_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, bg, 2);
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
                displayName = itemData.name;
            }
            else if(data.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
            {
                itemData = Config.equip[data.item_id];
                img = NumUnit.initImageTwo(xx, yy, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", bg, 2);
                displayName = itemData.name;
            }
            else if(data.type == BOXDROPTYPE_NINJA_TOOL)     // 忍具道具
            {
                itemData = Config.ninja_tool[data.item_id];
                img = NumUnit.initImageTwo(xx, yy, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", bg, 2);
                displayName = itemData.name;
            }
            else if(data.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initClippingImage(xx, yy, "#head_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, bg, 2);
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
                displayName = itemData.name;
            }
            else if(data.type == BOXDROPTYPE_HERO)     // 英雄
            {
                itemData = new Hero(Config.hero[data.item_id]);
                img = NumUnit.initImageTwo(xx, yy, "#head_" + itemData.config.icon + ".jpg", "#head_quality_" + itemData.quality.quality + ".png", bg, 2);
                displayName = itemData.config.name;
            }
            else if(data.type == BOXDROPTYPE_GOLD)     // 金币
            {
                img = NumUnit.initImageTwo(xx, yy, UiRes.icon_gold_big, "#item_frame_1.png", bg, 2);
                displayName = LANSTR.gold;
            }
            else if(data.type == BOXDROPTYPE_COIN)     // 钻石
            {
                img = NumUnit.initImageTwo(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), "#item_frame_1.png", bg, 2);
                displayName = LANSTR.stone;
            }
            else if(data.type == BOXDROPTYPE_SP)       // 体力
            {
                img = NumUnit.initImageTwo(xx, yy, UiRes.icon_sp_big, "#item_frame_1.png", bg, 2);
                displayName = LANSTR.sp;
            }

            if(!img) {
                continue;
            }

            name_label = NumUnit.initLabel(img.width/2, Cache.languageConfig.TreasurePopup_namePosY, img, Cache.languageConfig.TreasurePopup_nameSize, displayName, gameColor.black, null, 140);
            name_label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

            if(data.amount > 1)
                NumUnit.initLabel(img.width - 10, 15, img, Cache.languageConfig.TreasurePopup_heroSize, data.amount, null, null, 0, 0, 1);

            img.scaleX = img.scaleY = count > 5 ? 0.6 : 0.7;
        }
        // this._box_show = DragonBonesNode.create("skeleton_box_show", "texture_box_show", "effect_box_show");
        // if(this._box_show) {
        //     this._box_show.setPosition(WINSIZE.width/2, WINSIZE.height-180);
        //     this.addChild(this._box_show);

        //     this._box_show.gotoAndPlay("effect", -1,-1,1);
        //     juggler.add(this._box_show);
        // }

    },


    onCloseFrame:function(){
        this.onClose();
    },

    onExit:function() {
        if(this._effect_light)
            juggler.remove(this._effect_light);

        this._super();
    }
});