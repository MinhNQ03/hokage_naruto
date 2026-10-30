/**
 * Created by Administrator on 2014/9/24.
 */

var GiftItem = cc.Sprite.extend({

    _obj:null,
    popup: null,

    ctor: function (data) {
        this._super();

        this._obj = data;
        var dropImg = null;
        var item = null;

        if(data.type == BOXDROPTYPE_ITEM)     // 道具
        {
            item = Config.item[data.item_id];
            dropImg = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 2);
        }
        else if(data.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
        {
            item = Config.item[data.item_id];
            dropImg = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 2);
            NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
        }
        else if(data.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
        {
            item = Config.equip[data.item_id];
            dropImg = NumUnit.initImageTwo(0, 0, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 2);
        }
        else if(data.type == BOXDROPTYPE_CHIP)     // 忍术碎片
        {
            item = Config.item[data.item_id];
            dropImg = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 2);
            NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
        }
        else if (data.type == BOXDROPTYPE_HERO)     // 英雄
        {
            item = Config.hero[data.item_id];
            var hero = new Hero(Config.hero[data.item_id]);
            dropImg = NumUnit.initImageTwo(0, 0, "#head_" + hero.config.icon + ".jpg", "#head_quality_" + hero.quality.quality + ".png", this);
            //NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
            //NumUnit.initImage(name_floor.x - 90, name_floor.y, "#head_" + item.icon + ".jpg", this.bg, 1);
        }
        else if (data.type == BOXDROPTYPE_GOLD) // 金币
        {
            dropImg = NumUnit.initImageTwo(0, 0, UiRes.icon_gold_big, "#item_frame_1.png", this, 2);
        }
        else if (data.type == BOXDROPTYPE_SP)  // 体力
        {
            dropImg = NumUnit.initImageTwo(0, 0, UiRes.icon_sp_big, "#item_frame_1.png", this, 2);
        }
        else if (data.type == BOXDROPTYPE_COIN) // 钻石
        {
            dropImg = NumUnit.initImageTwo(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), "#item_frame_1.png", this, 2);
        }

        // 数量
        NumUnit.initLabelBlack(dropImg.width - 10, 5, dropImg, 24, "×" + data.amount, null, null, 0,0,1,0);

        // 按住掉落图标时 显示提示
        var _this = this;
        var onTouch = cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : true, // 只会触发一个
            onTouchBegan : function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-dropImg.width/2, -dropImg.height/2, dropImg.width, dropImg.height);

                if(cc.rectContainsPoint(rect, locationInNode) && item)
                {
                    _this.popup = PromptBoxManager.instance().getPromptContent(item);
                    var pos = dropImg.convertToWorldSpaceAR(cc.p(0, 0));
                    var hh = pos.y + dropImg.height/2 + 10;
                    _this.popup.setPosition(pos.x, hh + _this.popup.height/2);
                    if(_this.popup.height > WINSIZE.height - hh)
                        _this.popup.y = WINSIZE.height - _this.popup.height / 2 - 10;

                    cc.director.getRunningScene().addChild(_this.popup, 30);
                    return true;
                }
                return false;
            },

            onTouchEnded : function () {
                if(_this.popup)
                    _this.popup.removeFromParent();
            }
        });
        cc.eventManager.addListener(onTouch, this);
    },

    onExit : function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }
});
