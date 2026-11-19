/**
 * Created by Administrator on 2014/6/11.
 * "背包左侧弹窗"界面
 */
var BagItemPopup = cc.Layer.extend({

    _bg : null,
//    _num : null, // 拥有件数
    _obj : null,
    _heroHad : null,
    _ownTxt : null,

    ctor : function (obj) {
        this._super();

        this.init_bg(obj);
    },

    init_bg : function (obj) {
        this._obj = obj;

        this._bg = NumUnit.initImage(0, 0, resPlist.board_explain, this);

        if(this._obj.bag_type == ITEMTYPE_SOUL)  // 魂魄
        {
            var img = NumUnit.initClippingImage(this._bg.width/2 - 110, this._bg.height - 80, "#head_" + this._obj.config.icon_id + ".jpg", "#bag_hun_iconlevel_" + this._obj.config.quality + ".png", UiRes.hun_mask, this._bg);
            NumUnit.initImage(img.x - img.width/2 + 20, img.y+img.height/2 - 20, UiRes.bag_icon_hun, this._bg);
        }
        else if(this._obj.bag_type == BAGCONST.GAG_TYPE_EQUIP)   // 忍术
        {
            var img = NumUnit.initImageTwo(this._bg.width/2 - 110, this._bg.height - 80, "#equip_" + this._obj.config.img_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", this._bg);
        }
        else if(this._obj.bag_type == ITEMTYPE_ANIMAL)   // 尾兽
        {
            var img = NumUnit.initImageTwo(this._bg.width/2 - 110, this._bg.height - 80, "#item_" + this._obj.config.icon_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", this._bg);
        }
        else if(this._obj.bag_type == ITEMTYPE_EXP || this._obj.bag_type == ITEMTYPE_MOPUP || this._obj.bag_type == ITEMTYPE_SELLMONEY || this._obj.bag_type == ITEMTYPE_TREASURE
                || this._obj.bag_type == ITEMTYPE_BOX_ALl || this._obj.bag_type == ITEMTYPE_BOX_SINGLE)    // 消耗品
        {
            var img = NumUnit.initImageTwo(this._bg.width/2 - 110, this._bg.height - 80, "#item_" + this._obj.config.icon_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", this._bg);
        }
        else if(this._obj.bag_type == ITEMTYPE_CHIP)   // 碎片
        {
            var img = NumUnit.initClippingImage(this._bg.width/2 - 100, this._bg.height - 80, "#equip_" + this._obj.config.icon_id + ".jpg", "#bag_hun_iconlevel_" + this._obj.config.quality + ".png", UiRes.hun_mask, this._bg);
            NumUnit.initImage(img.x - img.width/2 + 20, img.y+img.height/2 - 20, UiRes.bag_icon_piece, this._bg);
        }

        var name = NumUnit.initLabel(this._bg.width/2 + 50, this._bg.height - 60, this._bg, Cache.languageConfig.BagItemPopup_nameSize, obj.config.name, cc.color.WHITE, null, 220);
        NumUnit.initImage(name.x, name.y - 50, resPlist.name_floor_1, this._bg);
        var ownStr = cc.formatStr(LANSTR.BagItemPopup_own, obj.amount);
        this._ownTxt = NumUnit.initLabel(name.x + 10, name.y - 50, this._bg, 26, ownStr, cc.color.YELLOW);

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateBagEquipAmount, function(cmd, data) {
            if(_this._obj.id == data.equip_id)
                _this._ownTxt.setString(cc.formatStr(LANSTR.BagItemPopup_own, data.amount));
        }, Delgate.delgate_BagItem);
        EventDispatcher.shared().addListener(EventConst.updateBagItemAmount, function(cmd, data) {
            if(_this._obj.id == data.item_id)
                _this._ownTxt.setString(cc.formatStr(LANSTR.BagItemPopup_own, data.amount));
        }, Delgate.delgate_BagItem);

        // 属性
        var explain;
        if(obj.config.func) {
            explain = NumUnit.initLabel(20, 0, null, 22, obj.config.func, gameColor.gold, null, this._bg.width-80, 0, 0, 1);
        } else {
            var str1 = "";
            var strArr = EquipView.fightIntro(obj.config);
            var strLength = strArr.length;
            if(strArr.length > 3)
                strLength = 3;
            for(var i = 0; i < strLength; i++) {
                str1 += strArr[i];
            }
            str1 = str1.substr(0, str1.length - 1);    // 把"/n"删除
            explain = NumUnit.initLabel(20, 0, null, 22, str1, gameColor.gold, null, 290, 0, 0, 1);
            explain.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);

            var str2 = "";  //  超过四属性，另加一列
            if(strArr.length > 3) {
                for(var i = 3; i < strArr.length; i++) {
                    str2 += strArr[i];
                }
                str2 = str2.substr(0, str2.length - 1);    // 把"/n"删除
                var explain2 = NumUnit.initLabel(165, 0, null, 22, str2, gameColor.gold, null, 290, 0, 0, 1);
                explain2.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);
            }
        }
        var height = explain.getContentSize().height;
        var explain_bg = NumUnit.initScale9Sprite(this._bg.width/2, this._bg.height/2+120, this._bg.width-40, height + 40, this._bg, 3, 0, 0.5, 1);
        explain.y = explain_bg.height - 20;
        explain_bg.addChild(explain);
        if(explain2) {
            explain2.y = explain_bg.height - 20;
            explain_bg.addChild(explain2);
        }

        // 描述
        var hei = explain_bg.y - explain_bg.height - 170;
        var intro = NumUnit.initLabel(25, explain_bg.y - explain_bg.height - 20, this._bg, 22, obj.config.intro, cc.color.WHITE, null, this._bg.width-50, hei, 0, 1);
        if(obj.config.intro2.length && LANSTR.language != "en" && LANSTR.language != "th")
            NumUnit.initLabel(25, intro.y - intro.getContentSize().height, this._bg, 22, obj.config.intro2, gameColor.gold, null, this._bg.width-50, 0, 0, 1);

        if(obj.bag_type == ITEMTYPE_EXP)    // 使用按钮（经验书）
        {
            var details_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onUsePopup, this);
            details_btn.setPosition(this._bg.width/2 - 75, 60);

            NumUnit.initLabelWithStrParser(details_btn.width/2, details_btn.height/2, details_btn, LANSTR.BagItemPopup_shiyong, null, null, null, 0, 0, null, null, gameColor.btn_yellow);
            //NumUnit.initLabelYellow(details_btn.width/2, details_btn.height/2, details_btn, 26, LANSTR.BagItemPopup_shiyong);
        }
        else if(obj.bag_type == ITEMTYPE_CHIP)  // 合成按钮
        {
            var details_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onCompoundPopup, this);
            details_btn.setPosition(this._bg.width/2 - 75, 60);
            NumUnit.initLabelWithStrParser(details_btn.width/2, details_btn.height/2, details_btn, LANSTR.BagItemPopup_hecheng, null, null, null, 0, 0, null, null, gameColor.btn_yellow);
            //NumUnit.initLabelYellow(details_btn.width/2, details_btn.height/2, details_btn, 26, LANSTR.BagItemPopup_hecheng);
        }
        else if(obj.bag_type == ITEMTYPE_TREASURE || obj.bag_type == ITEMTYPE_BOX_ALl || obj.bag_type == ITEMTYPE_BOX_SINGLE)    // 使用按钮（获得物品）
        {
            var details_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onUseItem, this);
            details_btn.setPosition(this._bg.width/2 - 75, 60);
            NumUnit.initLabelWithStrParser(details_btn.width/2, details_btn.height/2, details_btn, LANSTR.BagItemPopup_shiyong, null, null, null, 0, 0, null, null, gameColor.btn_yellow);
            //NumUnit.initLabelYellow(details_btn.width/2, details_btn.height/2, details_btn, 26, LANSTR.str);
        }
//        else                                // 详情按钮
//        {
//            var details_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onDetailsPopup, this);
//            details_btn.setPosition(this._bg.width/2 - 75, this._bg.height/2 - 200);
//            NumUnit.initLabelYellow(details_btn.width/2, details_btn.height/2, details_btn, 30, "详情");
//        }

        // 出售
        var sell_btn = null;
        if(obj.bag_type == ITEMTYPE_BOX_SINGLE){

            sell_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onUseItem10, this);
            sell_btn.setPosition(this._bg.width/2 + 75, 60);
            NumUnit.initLabelYellow(sell_btn.width/2, sell_btn.height/2, sell_btn, 26, LANSTR.BagItemPopup_shiyongx10);
        }
        else{
            sell_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onSellPopup, this);
            sell_btn.setPosition(this._bg.width/2 + 75, 60);
            NumUnit.initLabelYellow(sell_btn.width/2, sell_btn.height/2, sell_btn, 26, LANSTR.BagItemPopup_sell);
        }

        if(details_btn)
            var menu = cc.Menu.create(details_btn, sell_btn);
        else
            var menu = cc.Menu.create(sell_btn);
        menu.setPosition(0, 0);
        this._bg.addChild(menu);

        // 出售单价栏
//        var sell_bg = NumUnit.initImage(this._bg.width/2, this._bg.height/2 - 110, BagRes.bag_panel_money, this._bg);
        NumUnit.initLabel(this._bg.width/2 - 70, 130, this._bg, 26, LANSTR.BagItemPopup_selldanjia);
        var goldImg = NumUnit.initImage(this._bg.width/2 + 20, 130, UiRes.icon_gold, this._bg);
        goldImg.setScale(0.8);
        var price = NumUnit.initLabel(this._bg.width/2 + 55, 130, this._bg, 26, obj.config.sell_price, cc.color.WHITE, null, 0, 0, 0);

        EventDispatcher.shared().addListener(SVRCMD.Hero2Soul, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }

            this._heroHad.push(data.data["heroId"]);
        }, this);
    },

    onUsePopup : function () {
        cc.log("使用");
        var layer = new BagUsePopupLayer(this._obj);
        this.parent.addChild(layer, 3);
    },

    onCompoundPopup : function () {
        cc.log("合成");
        var layer = new BagCompoundPopupLayer(this._obj);
        this.parent.addChild(layer, 3);
    },

    onDetailsPopup : function () {
        cc.log("查看详情");

    },

    onSellPopup : function () {
        cc.log("出售");
        var layer = new BagSellPopupLayer(this._obj);
        this.parent.addChild(layer, 3);
    },

    canUseBoxItem: function(count) {
        if (gamePlayer.findItemNum(this._obj.id) < count) {
            NumUnit.prompts(LANSTR.error_14000);
            return false;
        }
        if (gamePlayer.team_lv < this._obj.config.item_com_coin) {
            NumUnit.prompts(LANSTR.error_common_level_limit);
            return false;
        }
        return true;
    },

    showBoxDropItems: function(items) {
        if (!items || items.length === 0) {
            NumUnit.prompts(LANSTR.error_common_level_limit);
            return;
        }
        var num = gamePlayer.findItemNum(this._obj.id);
        if (num > 0)
            this._ownTxt.setString(cc.formatStr(LANSTR.BagItemPopup_own, num));
        else
            EventDispatcher.shared().dispatchEvent(EventConst.delBagPopup);
        var layer = new PartnerNinjaToolPopup(items);
        cc.director.getRunningScene().addChild(layer, 200);
        EventDispatcher.shared().dispatchEvent(EventConst.updateBag);
    },

    onUseItem10: function() {
        if (!this.canUseBoxItem(10))
            return;
        if (this._useBoxItemPending)
            return;

        this._useBoxItemPending = true;
        BagMainLayer.USE_ITEM = true;
        Loading.add();

        EventDispatcher.shared().addListener(SVRCMD.UseItem, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseItem);
            Loading.remove();
            BagMainLayer.USE_ITEM = false;
            this._useBoxItemPending = false;
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
                return;
            this.showBoxDropItems(data.data.items);
        }, this);

        Netty.shared().sendPackage(SVRCMD.UseItem, [this._obj.id, 0, 10]);
    },

    onUseItem : function () {
        cc.log("使用 获得物品");
        if (this._obj.config.item_type == ITEMTYPE_BOX_SINGLE && !this.canUseBoxItem(1))
            return;
        if (this._useBoxItemPending)
            return;

        this._heroHad = [];
        this._useBoxItemPending = true;
        BagMainLayer.USE_ITEM = true;

        EventDispatcher.shared().addListener(SVRCMD.UseItem, function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseItem);
            Loading.remove();
            BagMainLayer.USE_ITEM = false;
            this._useBoxItemPending = false;
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            // 宝箱道具
            if(this._obj.config.item_type == ITEMTYPE_BOX_ALl || this._obj.config.item_type == ITEMTYPE_BOX_SINGLE){
                this.showBoxDropItems(data.data.items);
            }
            else{

                var box_type = BoxType.GOLD_BOX;
                if(this._obj.id == 10090)
                    box_type = BoxType.BRONZE_BOX;
                else if (this._obj.id == 10100)
                    box_type = BoxType.MYSTER_BOX;

                var num = gamePlayer.findItemNum(this._obj.id);
                if(num > 0)
                    this._ownTxt.setString(cc.formatStr(LANSTR.BagItemPopup_own, num));
                else
                    EventDispatcher.shared().dispatchEvent(EventConst.delBagPopup);
                // J320: BagMain bỏ qua push Item/Equip khi USE_ITEM ⇒ phải làm mới túi NGAY khi có kết quả
                // (trước đây chỉ làm mới khi bấm OK trên TreasurePopup ⇒ nhãn các ô nhận thêm đồ bị cũ)
                EventDispatcher.shared().dispatchEvent(EventConst.updateBag);
                var popup = new TreasurePopup(data.data.items, this._heroHad, box_type, null, true);
                cc.director.getRunningScene().addChild(popup, 20);
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UseItem, [this._obj.id, 0, 1]);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
        this._super();
    }
});