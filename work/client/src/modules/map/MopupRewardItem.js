/**
 * Created by Administrator on 2014/6/17.
 */
var MopupRewardItem = ccui.Widget.extend({

    popup : null,
    _target : null,

    ctor : function (obj, target) {
        this._super();
        this.init_data(obj, target);
    },

    init_data : function (obj, target) {

        var item = Config.item[obj.item_id];
        var equip = Config.equip[obj.item_id];
        var itemImg = null;
        if((obj.type == BOXDROPTYPE_ITEM || obj.type == BOXDROPTYPE_SOUL || obj.type == BOXDROPTYPE_CHIP) && !item) return;
        if(obj.type == BOXDROPTYPE_EQUIP && !equip) return;
        if(obj.type == BOXDROPTYPE_ITEM)          // 道具
        {
            var itemImg = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 1);
        }
        else if(obj.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
        {
            var itemImg = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 1);
            NumUnit.initImage(- itemImg.width/2 + 20, itemImg.height/2 - 20, UiRes.bag_icon_hun, this, 2);
        }
        else if(obj.type == BOXDROPTYPE_CHIP)     // 忍术碎片
        {
            var itemImg = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 1);
            NumUnit.initImage(- itemImg.width/2 + 20, itemImg.height/2 - 20, UiRes.bag_icon_piece, this, 2);
        }
        else if(obj.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
        {
            var itemImg = NumUnit.initImageTwo(0, 0, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", this, 1);
        }
        else if(obj.type == BOXDROPTYPE_CONUT)   // 点数
        {
            var itemImg = NumUnit.initImageTwo(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), "#item_frame_1.png", this, 2);
        }

        else if(obj.type == BOXDROPTYPE_GOLD)
        {
            itemImg = NumUnit.initImageTwo(0, 0, UiRes.icon_gold_big, "#item_frame_1.png", this, 2);
        }
        else if(obj.type == BOXDROPTYPE_COIN)
        {
            itemImg = NumUnit.initImageTwo(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), "#item_frame_1.png", this, 2);
        }
        else if(obj.type == BOXDROPTYPE_PK)
        {
            itemImg = NumUnit.initImageTwo(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), "#item_frame_1.png", this, 2);
        }
        else if(obj.type == BOXDROPTYPE_SP)
        {
            itemImg = NumUnit.initImageTwo(0, 0, UiRes.icon_sp_big, "#item_frame_1.png", this, 2);
        }
        else if(obj.type == BOXDROPTYPE_SHADOW)
        {
            itemImg = NumUnit.initImageTwo(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), "#item_frame_1.png", this, 2);
        }

        if(!itemImg) return;
        var amount = NumUnit.initLabel(itemImg.width - 20, 15, itemImg, 26, obj.amount, cc.color.WHITE);
        if(obj.amount <= 1)
            amount.visible = false;

        // 按住掉落图标时 显示提示
    //    var _this = this;
    //    _this._target = target;
    //    var onTouch = cc.EventListener.create({
    //        event : cc.EventListener.TOUCH_ONE_BY_ONE,
    //        swallowTouches : true,
    //        onTouchBegan : function(touch, event) {
    //            var locality = event.getCurrentTarget();
    //            var locationInNode = locality.convertToNodeSpace(touch.getLocation());
    //            var rect = cc.rect(-itemImg.width/2, -itemImg.height/2, itemImg.width, itemImg.height);
    //
    //            if(cc.rectContainsPoint(rect, locationInNode))
    //            {
    //                var txt_name = null;
    //                var intro = null;
    //                var intro2 = null;
    //                var hei2 = 0;
    //                var item_num = 0;
    //                if(obj.type == BOXDROPTYPE_ITEM || obj.type == BOXDROPTYPE_SOUL || obj.type == BOXDROPTYPE_CHIP)          // 道具、英雄魂魄、忍术碎片
    //                {
    //                    txt_name = NumUnit.initLabel(20, 0, null, 20, Config.item[obj.item_id].name + "\n", cc.color.WHITE, null, 0, 0, 0, 1);
    //                    intro = NumUnit.initLabel(20, 0, null, 20, Config.item[obj.item_id].func + "\n\n" + Config.item[obj.item_id].intro, cc.color.WHITE, null, 260, 0, 0, 1);
    //                    if(Config.item[obj.item_id].intro2.length > 0)
    //                    {
    //                        intro2 = NumUnit.initLabel(20, 0, null, 20, Config.item[obj.item_id].intro2, gameColor.gold, null, 260, 0, 0, 1);
    //                        hei2 = intro2.getContentSize().height;
    //                    }
    //                    item_num = gamePlayer.findItemNum(obj.item_id);
    //                }
    //                else if(obj.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
    //                {
    //                    txt_name = NumUnit.initLabel(20, 0, null, 20, Config.equip[obj.item_id].name + "\n", cc.color.WHITE, null, 0, 0, 0, 1);
    //                    intro = NumUnit.initLabel(20, 0, null, 20, Config.equip[obj.item_id].intro, cc.color.WHITE, null, 260, 0, 0, 1);
    //                    item_num = gamePlayer.findEquipNum(obj.item_id);
    //                }
    //
    //                if(!intro)
    //                    return;
    //
    //                var txt_num = NumUnit.initLabel(235, 0, null, 18, LANSTR.FightGoView_hasnum + item_num, gameColor.gold, null, 0,0,1,1);
    //
    //                // 随文字大小而变
    //                var hei_name = txt_name.getContentSize().height;
    //                var hei = intro.getContentSize().height;
    //                var hei_num = txt_num.getContentSize().height + 5;
    //                var scene = cc.director.getRunningScene();
    //                _this.popup = NumUnit.initScale9Sprite(0, 0, 300, hei_name + hei + hei2 + hei_num + 40, scene, 2);
    //                _this.popup.setPosition(itemImg.width/2, _this.popup.height/2 + itemImg.height + 10);
    //
    //                txt_name.y = _this.popup.height - 20;
    //                intro.y = _this.popup.height - hei_name - 20;
    //                txt_num.y = _this.popup.height - hei_name - hei - hei2 - 25;
    //                _this.popup.addChild(txt_name);
    //                _this.popup.addChild(intro);
    //                _this.popup.addChild(txt_num);
    //                if(intro2) {
    //                    intro2.y = _this.popup.height - hei_name - hei - 20;
    //                    _this.popup.addChild(intro2);
    //                }
    //
    //                return true;
    //            }
    //            return false;
    //        },
    //
    //        onTouchEnded : function() {
    //            if(_this.popup)
    //                _this.popup.removeFromParent();
    //        }
    //    });
    //    cc.eventManager.addListener(onTouch, this);
    }
});
