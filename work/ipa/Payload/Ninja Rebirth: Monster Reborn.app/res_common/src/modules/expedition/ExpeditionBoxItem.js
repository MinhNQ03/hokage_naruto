/**
 * Created by Administrator on 2014/7/10.
 */
ccui.Layout.extend = cc.Class.extend;

var ExpeditionBoxItem = ccui.Layout.extend({

    itemImg : null,
    equipImg : null,
    goldImg : null,
    heroImg : null,
    soulImg : null,
    chipImg : null,
    countImg : null,

    ctor : function (obj) {
        this._super();
        this.setSize(cc.size(100, 50));

        if(obj.type == BOXDROPTYPE_ITEM) // 道具
        {
            var amount = obj.amount;
            var item = Config.item[obj.item_id];
            this.itemImg = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this);
            this.itemImg.setScale(0.5);
            NumUnit.initLabel(this.itemImg.x + 50, this.itemImg.y, this, 22, "X" + amount);
        }
        else if(obj.type == BOXDROPTYPE_EQUIP)   // 忍术（装备）
        {
            var amount = obj.amount;
            var equip = Config.equip[obj.item_id];
            this.equipImg = NumUnit.initImageTwo(0, 0, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", this);
            this.equipImg.setScale(0.5);
            NumUnit.initLabel(this.equipImg.x + 50, this.equipImg.y, this, 22, "X" + amount);
        }
        else if(obj.type == BOXDROPTYPE_HERO)    // 英雄
        {
            var amount = obj.amount;
            var hero = new Hero(Config.hero[obj.item_id]);
            this.heroImg = NumUnit.initImageTwo(0, 0, "#head_" + hero.config.icon + ".jpg", "#head_quality_" + hero.quality.quality + ".png", this);
            this.heroImg.setScale(0.5);
            NumUnit.initLabel(this.heroImg.x + 50, this.heroImg.y, this, 22, "X" + amount);
        }
        else if(obj.type == BOXDROPTYPE_GOLD)    // 金币
        {
            var amount = obj.amount;
            this.goldImg = NumUnit.initImage(0, 0, UiRes.icon_gold, this);
            this.goldImg.setScale(0.8);
            NumUnit.initLabel(this.goldImg.x + 60, this.goldImg.y, this, 22, amount);
        }
        else if(obj.type == BOXDROPTYPE_SOUL)    // 英雄魂魄
        {
            var amount = obj.amount;
            var item = Config.item[obj.item_id];
            this.soulImg = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this);
            NumUnit.initImage(20, this.soulImg.height - 20, UiRes.bag_icon_hun, this.soulImg);
            this.soulImg.setScale(0.5);
            NumUnit.initLabel(this.soulImg.x + 50, this.soulImg.y, this, 22, "X" + amount);
        }
        else if(obj.type == BOXDROPTYPE_CHIP)    // 忍术碎片
        {
            var amount = obj.amount;
            var item = Config.item[obj.item_id];
            this.chipImg = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this);
            NumUnit.initImage(20, this.chipImg.height - 20, UiRes.bag_icon_piece, this.chipImg);
            this.chipImg.setScale(0.5);
            NumUnit.initLabel(this.chipImg.x + 50, this.chipImg.y, this, 22, "X" + amount);
        }
        else if(obj.type == BOXDROPTYPE_CONUT)   // 点数
        {
            var amount = obj.amount;
            this.countImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), this);
//            this.countImg.setScale(0.8);
            NumUnit.initLabel(this.countImg.x + 50, this.countImg.y, this, 22, "X" + amount);
        }
    }
});