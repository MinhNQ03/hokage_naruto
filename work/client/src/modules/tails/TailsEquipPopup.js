/**
 * Created by Administrator on 2015/5/15.
 */

var TailsEquipPopup = BaseLayer.extend({

    _bg : null,
    _obj : null,
    _numMax : null,     // 至满经验需要多少数量

    _num_now : 0,       // 当前数量
    _num_old : 0,       // 之前数量 (对比)
    _num_now_txt : null,
    _exp : 0,           // 单个经验数
    _getExp : null,     // 当前经验总数

    ctor : function (obj, num, targe) {
        this._super();

        this._obj = obj;
        this._num_now = num || 0;
        this._num_old = this._num_now;

        this.init_bg(obj);

        // 至满经验需要多少数量
        var remainExp = targe.getRemainExp(this._num_now * this._exp);
        this._numMax = Math.ceil(remainExp / this._exp);
        if(this._numMax > this._obj.amount)
            this._numMax = this._obj.amount;
    },

    init_bg : function (obj) {
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, resPlist.board_explain, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose, 1);

        if(obj.bag_type == ITEMTYPE_EQUIP) {          // 装备
            NumUnit.initImageTwo(75, this._bg.height - 75, "#equip_" + obj.config.img_id + ".jpg", "#item_frame_" + obj.config.quality + ".png", this._bg);
            this._exp = obj.config.forge_coin;
        } else if(obj.bag_type == ITEMTYPE_ANIMAL) {    // 尾兽
            NumUnit.initImageTwo(75, this._bg.height - 75, "#item_" + obj.config.icon_id + ".jpg", "#item_frame_" + obj.config.quality + ".png", this._bg);
            this._exp = obj.config.add_weishou_exp;
        } else {
            return ;
        }

        var name = NumUnit.initLabel(this._bg.width/2 - 60, this._bg.height - 55, this._bg, Cache.languageConfig.BagSellPopupLayer_labelSize, obj.config.name, null, null, 220, null, 0);
        var ownStr = cc.formatStr(LANSTR.BagItemPopup_own, obj.amount);
        NumUnit.initLabel(name.x, name.y - 45, this._bg, 28, ownStr, gameColor.gold, null,null,null,0);

        // 每个增加尾兽经验
        var sell_bg = NumUnit.initImage(this._bg.width/2, this._bg.height/2 + 90, BagRes.bag_sell_frame, this._bg);
        var txt_exp = NumUnit.initLabel(25, sell_bg.height/2, sell_bg, 26, LANSTR.TailsEquip_exp, gameColor.gold, null,0,0,0);
        NumUnit.initLabel(txt_exp.x + txt_exp.getContentSize().width, txt_exp.y, sell_bg, 28, this._exp, null, null, 0, 0, 0);

        // 请选择使用数量
        NumUnit.initLabel(30, sell_bg.y - 50, this._bg, 26, LANSTR.TailsEquip_num, gameColor.sky, null,0,0,0);

        var num_floor = NumUnit.initScale9Sprite(this._bg.width/2, sell_bg.y - 120, this._bg.width - 50, 70, this._bg, 3);
        // 减少、增加按钮
        var minus_btn = new cc.MenuItemImage(BagRes.button_minus_up, BagRes.button_minus_down, this.onMinusFrame, this);
        minus_btn.setPosition(60, num_floor.y);
        var add_btn = new cc.MenuItemImage(BagRes.button_add_up, BagRes.button_add_down, this.onAddFrame, this);
        add_btn.setPosition(224, num_floor.y);
        // 最大按钮
        var max_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onMaxFrame, this);
        max_btn.setPosition(312, num_floor.y);
        NumUnit.initLabelWithStrParser(max_btn.width/2, max_btn.height/2, max_btn, LANSTR.BagSellPopupLayer_max, null, null, null, 0, 0, null, null, gameColor.btn_blue);

        // 当前数量
        this._num_now_txt = NumUnit.initLabel(142, num_floor.y, this._bg, 26, this._num_now + "/" + obj.amount);

        // 增加尾兽经验总数
        var getMoney_bg = NumUnit.initImage(this._bg.width/2, 140, BagRes.bag_sell_frame, this._bg);
        var txt_exp_all = NumUnit.initLabel(25, getMoney_bg.height/2, getMoney_bg, 26, LANSTR.TailsEquip_expall, gameColor.gold, null, 0,0,0);
        this._getExp = NumUnit.initLabel(txt_exp_all.x + txt_exp_all.getContentSize().width, txt_exp_all.y, getMoney_bg, 28, this._exp * this._num_now, null,null,0,0,0);

        // 确认选择
        var btn_select = new cc.MenuItemImage(UiRes.button_big_up, UiRes.button_big_down, this.onSelect, this);
        btn_select.setPosition(this._bg.width/2, 55);
        NumUnit.initLabelYellow(btn_select.width/2, btn_select.height/2, btn_select, 30, LANSTR.TailsEquip_confirm);

        var menu = cc.Menu.create(minus_btn, add_btn, max_btn, btn_select);
        menu.setPosition(0, 0);
        this._bg.addChild(menu);
    },

    // 确认选择
    onSelect : function () {
        var id = this._obj.id.toString();
        if(this._obj.bag_type == ITEMTYPE_EQUIP) {
            TailsUpgrade.use_equips[id] = this._num_now;
        } else {
            TailsUpgrade.use_items[id] = this._num_now;
        }

        var exp = this._exp * (this._num_now - this._num_old);
        if(exp != 0)
            EventDispatcher.shared().dispatchEvent(EventConst.updateTailsEquip, exp, this._num_now);
        this.onClose();
    },

    // 减少
    onMinusFrame : function () {
        if(this._num_now <= 0)
            return;

        this._num_now--;
        this._num_now_txt.setString(this._num_now + "/" + this._obj.amount);

        this._getExp.setString(this._exp * this._num_now);
    },

    // 增加
    onAddFrame : function () {
        if(this._num_now >= this._numMax) {
            if(TailsUpgrade.max_level || this._num_now < this._obj.amount) {
                NumUnit.prompts(LANSTR.TailsEquipItemRender_maxlv);
            } else {
                NumUnit.prompts(LANSTR.LotteryView_itemNotEnough);
            }
            return;
        }

        this._num_now++;
        this._num_now_txt.setString(this._num_now + "/" + this._obj.amount);

        this._getExp.setString(this._exp * this._num_now);
    },

    // 加到最大
    onMaxFrame : function () {
        if(this._num_now >= this._numMax) {
            if(TailsUpgrade.max_level || this._num_now < this._obj.amount) {
                NumUnit.prompts(LANSTR.TailsEquipItemRender_maxlv);
            } else {
                NumUnit.prompts(LANSTR.LotteryView_itemNotEnough);
            }
            return;
        }

        this._num_now = this._numMax;
        this._num_now_txt.setString(this._num_now + "/" + this._obj.amount);

        this._getExp.setString(this._exp * this._num_now);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_TailsEquip);
        this._super();
    }
});