/**
 * Created by Administrator on 2014/5/27.
 *
 */

var FightGoDropItem = cc.Layer.extend({

    popup : null,
    _obj : null,

    ctor : function (obj) {
        this._super();
        this._obj = obj;
        this.init();
    },

    init : function () {

        var item = Config.item[this._obj.item_id];
        if(this._obj.type == BOXDROPTYPE_ITEM)          // 道具
        {
            var dropImg = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 1);
        }
        else if(this._obj.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
        {
            var dropImg = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 1);
            NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg, 1);
        }
        else if(this._obj.type == BOXDROPTYPE_CHIP)     // 忍术碎片
        {
            var dropImg = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 1);
            NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg, 1);
        }
        else if(this._obj.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
        {
            item = Config.equip[this._obj.item_id];
            var dropImg = NumUnit.initImageTwo(0, 0, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 1);
        }

        // 按住掉落图标时 显示提示
        var _this = this;
        var onTouch = cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : true, // 只会触发一个
            onTouchBegan : function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-dropImg.width/2, -dropImg.height/2, dropImg.width, dropImg.height);

                if(cc.rectContainsPoint(rect, locationInNode))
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
                if(_this.popup) {
                    _this.popup.removeFromParent();
                    _this.popup = null;
                }
            }
        });
        cc.eventManager.addListener(onTouch, this);
    },

    onExit : function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }
});