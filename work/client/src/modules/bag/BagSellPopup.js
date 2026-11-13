/**
 * Created by Administrator on 2014/6/11.
 *
 *  "背包出售"弹窗界面
 */
var BagSellPopupLayer = BaseLayer.extend({

    _size : null,
    _bg : null,
    _obj : null,

    _sell_num : 1,   // 出售数量
    _sell_num_txt : null,
    _getPrice : null,   // 获得金钱数

    ctor : function (obj) {
        this._super();
        this._size = cc.director.getWinSize();

        this.init_bg(obj);
    },

    init_bg : function (obj) {
        this._obj = obj;
        this._bg = NumUnit.initImage(this._size.width/2, this._size.height/2 - 30, resPlist.board_explain, this);

        if(this._obj.bag_type == ITEMTYPE_SOUL)  // 魂魄
        {
            var img = NumUnit.initClippingImage(75, this._bg.height - 75, "#head_" + this._obj.config.icon_id + ".jpg", "#bag_hun_iconlevel_" + this._obj.config.quality + ".png", UiRes.hun_mask, this._bg);
            NumUnit.initImage(img.x - img.width/2 + 20, img.y+img.height/2 - 20, UiRes.bag_icon_hun, this._bg);
        }
        else if(this._obj.bag_type == BAGCONST.GAG_TYPE_EQUIP)   // 忍术
        {
            var img = NumUnit.initImageTwo(75, this._bg.height - 75, "#equip_" + this._obj.config.img_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", this._bg);
        }
        else if(this._obj.bag_type == ITEMTYPE_ANIMAL)   // 尾兽
        {
            var img = NumUnit.initImageTwo(75, this._bg.height - 75, "#item_" + this._obj.config.icon_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", this._bg);
        }
        else if(this._obj.bag_type == ITEMTYPE_EXP || this._obj.bag_type == ITEMTYPE_MOPUP || this._obj.bag_type == ITEMTYPE_SELLMONEY || this._obj.bag_type == ITEMTYPE_TREASURE)    // 消耗品
        {
            var img = NumUnit.initImageTwo(75, this._bg.height - 75, "#item_" + this._obj.config.icon_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", this._bg);
        }
        else if(this._obj.bag_type == ITEMTYPE_CHIP)   // 碎片
        {
            var img = NumUnit.initClippingImage(75, this._bg.height - 75, "#equip_" + this._obj.config.icon_id + ".jpg", "#bag_hun_iconlevel_" + this._obj.config.quality + ".png", UiRes.hun_mask, this._bg);
            NumUnit.initImage(img.x - img.width/2 + 20, img.y+img.height/2 - 20, UiRes.bag_icon_piece, this._bg);
        }

        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onCloseFrame, 1);

        var name = NumUnit.initLabel(this._bg.width/2 - 60, this._bg.height - 55, this._bg, Cache.languageConfig.BagSellPopupLayer_labelSize, obj.config.name, null, null, 220, null, 0);
        var ownStr = cc.formatStr(LANSTR.BagItemPopup_own, obj.amount);
        NumUnit.initLabel(name.x, name.y - 45, this._bg, 28, ownStr, gameColor.gold, null,null,null,0);

        /** 出售单价 */
        var sell_bg = NumUnit.initImage(this._bg.width/2, this._bg.height/2 + 90, BagRes.bag_sell_frame, this._bg);
        NumUnit.initLabel(25, sell_bg.height/2, sell_bg, 26, LANSTR.BagSellPopupLayer_selldanjia, gameColor.gold, null,0,0,0);
        var goldImg = NumUnit.initImage(sell_bg.width/2, sell_bg.height/2, UiRes.icon_gold, sell_bg);
        goldImg.setScale(0.65);
        var price = NumUnit.initLabel(goldImg.x + 30, goldImg.y, sell_bg, 28, obj.config.sell_price, cc.color.WHITE, null, 0, 0, 0);

        /** 选择出售数量 */
        NumUnit.initLabel(30, sell_bg.y - 50, this._bg, 26, LANSTR.BagSellPopupLayer_choosesellnum, gameColor.sky, null,0,0,0);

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

        // Thanh kéo chọn số lượng bán (đồng bộ với −/+/Max)
        var selfp = this;
        this._slider = NumUnit.createQtySlider(this._bg, this._bg.width/2, num_floor.y - 47, this._bg.width - 100, 1, Math.max(1, obj.amount), this._sell_num, function(n) {
            selfp._sell_num = n;
            selfp.refreshSell(true);
        });

        // 出售数量
        this._sell_num_txt = NumUnit.initLabel(142, num_floor.y, this._bg, 26, this._sell_num + "/" + obj.amount);

        /**  获得金钱 */
        var getMoney_bg = NumUnit.initImage(this._bg.width/2, 140, BagRes.bag_sell_frame, this._bg);
        NumUnit.initLabel(25, getMoney_bg.height/2, getMoney_bg, 26, LANSTR.BagSellPopupLayer_getgold, gameColor.gold, null, 0,0,0);
        var getGoldImg = NumUnit.initImage(getMoney_bg.width/2, getMoney_bg.height/2, UiRes.icon_gold, getMoney_bg);
        getGoldImg.setScale(0.65);
        this._getPrice = NumUnit.initLabel(getGoldImg.x + 30, getGoldImg.y, getMoney_bg, 28, obj.config.sell_price * this._sell_num, null,null,0,0,0);

        /** 出售 */
        var sell_btn = new cc.MenuItemImage(UiRes.button_big_up, UiRes.button_big_down, this.onSellFrame, this);
        sell_btn.setPosition(this._bg.width/2, 55);
        NumUnit.initLabelYellow(sell_btn.width/2, sell_btn.height/2, sell_btn, 30, LANSTR.BagSellPopupLayer_suresell);

        var menu = cc.Menu.create(minus_btn, add_btn, max_btn, sell_btn);
        menu.setPosition(0, 0);
        this._bg.addChild(menu);

    },

    onSellFrame : function () {
        if(this._obj.bag_type == BAGCONST.GAG_TYPE_EQUIP)   // 忍术
        {
            EventDispatcher.shared().addListener(SVRCMD.SellEquip, function(cmd, data){
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SellEquip);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    if(errorcode == ERRORCODE.SEVER_ERROR) {
                        cc.log(pkgReader.getErrorMsg(data));
                    }
                    return;
                }
                cc.log("成功卖出");
                this.onCloseFrame();
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SellEquip, [this._obj.id, this._sell_num]);
        }
        else    // 道具
        {
            EventDispatcher.shared().addListener(SVRCMD.SellItem, function(cmd, data){
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SellItem);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    if(errorcode == ERRORCODE.SEVER_ERROR) {
                        cc.log(pkgReader.getErrorMsg(data));
                    }
                    return;
                }
                cc.log("成功卖出");
                this.onCloseFrame();
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SellItem, [this._obj.id, this._sell_num]);
        }
    },

    refreshSell : function (fromSlider) {
        this._sell_num_txt.setString(this._sell_num + "/" + this._obj.amount);
        this._getPrice.setString(this._obj.config.sell_price * this._sell_num);
        if (!fromSlider && this._slider)
            this._slider.setValue(this._sell_num);
    },

    onMinusFrame : function () {
        if(this._sell_num <= 1)
            return;
        cc.log("减少");
        this._sell_num--;
        this.refreshSell();
    },

    onAddFrame : function () {
        if(this._sell_num >= this._obj.amount)
            return;
        cc.log("增加");
        this._sell_num++;
        this.refreshSell();
    },

    onMaxFrame : function () {
        if(this._sell_num == this._obj.amount)
            return;
        cc.log("加到最大");
        this._sell_num = this._obj.amount;
        this.refreshSell();
    },

    onCloseFrame : function () {
        this.onClose();
    }
});