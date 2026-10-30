/**
 * Created by Administrator on 2014/7/17.
 */

var TailsEquipItemRender = ccui.Layout.extend({

    _equip:null,        // 装备和专门喂尾兽的道具
    _equip_amount:0,    // 装备数量
    _num_now:0,         // 当前数量
    _txt_amount:null,   // 装备数量文本
    _icon_del:null,     // 减去图标
    _targe:null,

    ctor:function(equip, targe) {
        this._super();
        this._equip = equip;
        this._targe = targe;

        var tex_name = "item_" + equip.config.icon_id + ".jpg";
        if(equip.bag_type == ITEMTYPE_EQUIP)
            tex_name = "equip_" + equip.config.img_id + ".jpg";

        var btn_equip = ccui.Button.create();
        btn_equip.loadTextures(tex_name, tex_name, "", ccui.Widget.PLIST_TEXTURE);
        btn_equip.addTouchEventListener(this.touchEvent ,this);

        this.setSize(cc.size(btn_equip.width, btn_equip.height));
        btn_equip.setPosition(btn_equip.width / 2, btn_equip.height / 2);
        this.addChild(btn_equip);
        btn_equip.tag = equip.id; // icon 存入 tag

        NumUnit.initImage(btn_equip.x, btn_equip.y,  "#item_frame_" + equip.config.quality + ".png", this, 1);
        this._txt_amount = NumUnit.initLabel(btn_equip.width/2, 15, this, 26, equip.amount);

        this._icon_del = NumUnit.initImage(btn_equip.width - 11, btn_equip.height - 11, resPlist.icon_jian, this, 2);
        this._icon_del.visible = false;

        this._equip_amount = equip.amount;

        // 清空待喂养的装备
        EventDispatcher.shared().addListener(EventConst.clearTailsEquip, function() {
            this._num_now = 0;
            this._txt_amount.setString(equip.amount);
            this._icon_del.visible = false;
        }, this);
    },

    touchEvent:function(sender, type) {
        switch (type) {
            case ccui.Widget.TOUCH_BEGAN:
                this.setScale(0.7);
                break;
            case ccui.Widget.TOUCH_MOVED:
                break;
            case ccui.Widget.TOUCH_ENDED:
                this.setScale(0.8);
                this.onSelect();
                break;
            case ccui.Widget.TOUCH_CANCELED:
                this.setScale(0.8);
                break;
            default:
                break;
        }
    },

    // 选择装备
    onSelect:function() {
        if(TailsUpgrade.max_level && this._num_now == 0) {
            NumUnit.prompts(LANSTR.TailsEquipItemRender_maxlv);
            return ;
        }

        var popup = new TailsEquipPopup(this._equip, this._num_now, this._targe);
        cc.director.getRunningScene().addChild(popup, 2);

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateTailsEquip, function(cmd, expChange, num) {
            if(num > 0) {
                _this._txt_amount.setString(num + "/" + _this._equip.amount);
                _this._icon_del.visible = true;
            } else {
                _this._txt_amount.setString(_this._equip.amount);
                _this._icon_del.visible = false;
            }

            _this._num_now = num;
        }, Delgate.delgate_TailsEquip);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});