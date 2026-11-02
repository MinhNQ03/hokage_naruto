/**
 * Created by Administrator on 2014/6/20.
 *
 * "掉落物品列表"
 */
ccui.Layout.extend = cc.Class.extend;

var FightEndDropBoxItem = ccui.Layout.extend({

    _obj: null,
    popup: null,

    ctor: function(obj) {
        this._super();

        this._obj = obj;
        this.init_bg();
    },

    init_bg: function() {

        var item = Config.item[this._obj.item_id];
        // var tactic = Config.tactics
        if (this._obj.type == BOXDROPTYPE_ITEM)          // 道具
        {
            var dropImg = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 1);
        } else if (this._obj.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
        {
            var dropImg = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 1);
            NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
        } else if (this._obj.type == BOXDROPTYPE_CHIP)     // 忍术碎片
        {
            var dropImg = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this, 1);
            NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
        } else if (this._obj.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
        {
            item = Config.equip[this._obj.item_id];
            var dropImg = NumUnit.initImageTwo(0, 0, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", this, 1);
            if (item.type == 2)
            {
                // 秘籍
                NumUnit.initLabelBlack(10, dropImg.y + 15, dropImg, 25, "Lv" + item.level, null, null, 0, 0, 0);
            }
        } else // 钻石/体力/điểm/exp VIP/nhẫn cụ/ninja: ảnh tra ở BẢNG SỐ HIỆU BOXDROPTYPE dùng chung
        {
            // Bug #125 (cùng lớp): danh sách thưởng chỉ vẽ 5/13 loại của box_drop; gặp KC/thể lực/điểm
            // thì `dropImg` là undefined ⇒ `dropImg.width` ném TypeError và CẢ danh sách thưởng trắng.
            var iconFile = Activity.getItemIcon(this._obj, "box");
            var dropImg = iconFile ? NumUnit.initImage(0, 0, iconFile, this, 1) : null;
        }
        if (!dropImg)
        {
            // Id lạ/không có trong config: vẫn hiện số lượng, KHÔNG vẽ ô trống, KHÔNG ném lỗi.
            NumUnit.initLabel(0, 0, this, 26, "×" + this._obj.amount, cc.color.WHITE);
            return;
        }

        var amountX = 0;
        if (this._obj.type == BOXDROPTYPE_GOLD)
        {
            amountX = dropImg.width + 100
        } else
        {
            amountX = dropImg.width - 10
        }

        var amount = NumUnit.initLabel(amountX, 22, dropImg, 26, this._obj.amount, cc.color.WHITE, null, 0, 0, 1);
        if (this._obj.amount <= 1)
            amount.visible = false;

        // 按住掉落图标时 显示提示
        var _this = this;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true, // 只会触发一个
            onTouchBegan: function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-dropImg.width / 2, -dropImg.height / 2, dropImg.width, dropImg.height);

                if (cc.rectContainsPoint(rect, locationInNode))
                {
                    // Tiền/điểm/nhẫn cụ không có dòng Config.item ⇒ không có bảng mô tả để mở.
                    if (!item)
                        return true;
                    _this.popup = PromptBoxManager.instance().getPromptContent(item);
                    var pos = dropImg.convertToWorldSpaceAR(cc.p(0, 0));
                    var hh = pos.y + dropImg.height / 2 + 10;
                    _this.popup.setPosition(pos.x, hh + _this.popup.height / 2);
                    if (_this.popup.height > WINSIZE.height - hh)
                        _this.popup.y = WINSIZE.height - _this.popup.height / 2 - 10;

                    cc.director.getRunningScene().addChild(_this.popup, 30);
                    return true;
                }
                return false;
            },

            onTouchEnded: function() {
                if (_this.popup)
                {
                    _this.popup.removeFromParent();
                    _this.popup = null;
                }
            }
        });
        cc.eventManager.addListener(onTouch, this);
    },

    onExit: function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }
});
