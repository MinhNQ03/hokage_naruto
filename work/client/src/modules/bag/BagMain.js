/**
 * Created by Administrator on 2014/6/10.
 *
 * "背包"主界面
 */
var BagMainLayer = BaseLayer.extend({

    _bg: null,
    _select: 0, // 当前选中页签
    _sprite_select: null,  // 页签选中时，加一层图在上面
    _sprite_select_txt: null,
    _layer: null,

    _scrollView: null,
    _scroll_W: 0,     // 滚动条宽 高
    _scroll_H: 0,
    _itemH: 100, // 单个物品的高度
    _gap: 10, // 滚动条间个物品间距

    _all_arr: null,   // 全部物品
    _soul_arr: null,  // 魂魄
    _consume_arr: null,  // 消耗品（加经验道具、扫荡劵、卖钱道具）
    _chip_arr: null,  // 碎片
    _equip_arr: null, // 忍术

    _now_all: null, // 当前滚动条显示数组

    tabName: [],
    //        [LANSTR.BagMainLayer_tabName01, LANSTR.BagMainLayer_tabName02, LANSTR.BagMainLayer_tabName03, LANSTR.BagMainLayer_tabName04, LANSTR.BagMainLayer_tabName05, LANSTR.BagMainLayer_tabName06],

    ctor: function() {
        this.onEase = false;
        this._super();
    },

    addRes: function() {
        this._super(res_bag);
    },

    initLayer: function() {
        this._super();

        this.tabName.push(LANSTR.BagMainLayer_tabName01);
        this.tabName.push(LANSTR.BagMainLayer_tabName02);
        this.tabName.push(LANSTR.BagMainLayer_tabName03);
        this.tabName.push(LANSTR.BagMainLayer_tabName04);
        this.tabName.push(LANSTR.BagMainLayer_tabName05);
        this.tabName.push(LANSTR.BagMainLayer_tabName06);

        MAINSCENE.currentViewStatus = MAINSCENE.FIGHT_AREA_VIEW;

        this.init_bg();

        this._all_arr = [];
        this._soul_arr = [];
        this._consume_arr = [];
        this._chip_arr = [];
        this._equip_arr = [];
        BagMainLayer.USE_ITEM = false;

        for (var i = 0; i < gamePlayer.items.length; i++)
        {
            if (gamePlayer.items[i].bag_type == ITEMTYPE_HEADFRAME)
                continue;
            this._all_arr.push(gamePlayer.items[i]);
        }
        for (var j = 0; j < gamePlayer.equips.length; j++)
        {
            this._all_arr.push(gamePlayer.equips[j]);
        }
        this.init_data();
    },

    init_bg: function() {

        this._bg = NumUnit.initImage(WINSIZE.width / 2 + 140, WINSIZE.height / 2 - 30, BagRes.bag_mainpanel, this, 1);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 1);

        this._scroll_W = this._bg.width - 60;
        this._scroll_H = this._bg.height - 60;

        // 页签
        var tablt_select = cc.Menu.create();
        for (var i = 0; i < BAGCONST.BAG_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this._bg.x + this._bg.width / 2 + btn.width - 35;
            btn.y = this._bg.y + this._bg.height / 2 - 75 * (i + 1);
            btn.tag = BAGCONST.BAG_TAB_ALL + i;
            NumUnit.initLabelBlack(btn.width - 50, btn.height / 2, btn, Cache.languageConfig.BagMainLayer_labelSize, this.tabName[i], null, null, 0, 0);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select, 0);

        // 选中页签时加一层假的覆盖其上
        this._sprite_select = NumUnit.initImage(btn.x, this._bg.y + this._bg.height / 2 - 75 * (this._select % 1000 + 1), resPlist.tap_down, this, 2, 1);
        this._sprite_select_txt = NumUnit.initLabelBlack(this._sprite_select.width - 50, this._sprite_select.height / 2, this._sprite_select, Cache.languageConfig.BagMainLayer_labelSize, this.tabName[0], gameColor.brown, null, 0, 0);

        var _this = this;
        // 监听背包忍术（装备）数据
        EventDispatcher.shared().addListener(SVRCMD.Equip, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
                return;

            if (BagMainLayer.USE_ITEM)
                return;
            _this.updateBagEquip(data.data);
        }, Delgate.delgate_BagView);

        // 监听背包道具数据
        EventDispatcher.shared().addListener(SVRCMD.Item, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
                return;
            if (BagMainLayer.USE_ITEM)
                return;
            _this.updateBagItem(data.data);
        }, Delgate.delgate_BagView);

        // 更新背包
        EventDispatcher.shared().addListener(EventConst.updateBag, function() {
            _this._all_arr = [];
            for (var i = 0; i < gamePlayer.items.length; i++)
            {
                if (gamePlayer.items[i].bag_type == ITEMTYPE_HEADFRAME)
                    continue;
                _this._all_arr.push(gamePlayer.items[i]);
            }
            for (var j = 0; j < gamePlayer.equips.length; j++)
            {
                _this._all_arr.push(gamePlayer.equips[j]);
            }
            _this.init_data();
        }, Delgate.delgate_BagView);

        // 删除背包左侧界面
        EventDispatcher.shared().addListener(EventConst.delBagPopup, function() {
            if (_this._layer)
            {
                _this._layer.removeFromParent();
                _this._layer = null;
            }
        }, Delgate.delgate_BagView);
    },

    // 背包物品数据
    init_data: function() {

        // 切换页签时先删除之前的
        if (this._scrollView)
        {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        this._now_all = [];
        if (this._select == BAGCONST.BAG_TAB_ALL)         // 全部
        {
            this._now_all = this._all_arr;
            this._now_all.sort(function(a, b){
                if(a.bag_type == ITEMTYPE_BOX_SINGLE)
                    return -1;
                else if(b.bag_type == ITEMTYPE_BOX_SINGLE)
                {
                    return 1
                }
                else{
                    return 0
                }
            });
        }
        else if (this._select == BAGCONST.BAG_TAB_SOUL)   // 魂魄
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_SOUL)
                    this._now_all.push(this._all_arr[i]);
            }
        }
        else if (this._select == BAGCONST.BAG_TAB_NINJUTSU)   // 忍术
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == BAGCONST.GAG_TYPE_EQUIP)
                    this._now_all.push(this._all_arr[i]);
            }
        }
        else if (this._select == BAGCONST.BAG_TAB_ANIMAL)   // 尾兽
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_ANIMAL)
                    this._now_all.push(this._all_arr[i]);
            }
        }
        else if (this._select == BAGCONST.BAG_TAB_CONSUMABLES)   // 消耗品
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_EXP || this._all_arr[i].bag_type == ITEMTYPE_MOPUP ||
                    this._all_arr[i].bag_type == ITEMTYPE_SELLMONEY || this._all_arr[i].bag_type == ITEMTYPE_TREASURE || this._all_arr[i].bag_type == ITEMTYPE_BOX_SINGLE)
                    this._now_all.push(this._all_arr[i]);
            }


            this._now_all.sort(function(a, b){
                if(a.bag_type == ITEMTYPE_BOX_SINGLE)
                    return -1;
                else if(b.bag_type == ITEMTYPE_BOX_SINGLE)
                {
                    return 1
                }
                else{
                    return 0
                }
            });
        }
        else if (this._select == BAGCONST.BAG_TAB_CHIP)   // 碎片
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_CHIP)
                    this._now_all.push(this._all_arr[i]);
            }
        }

        var len = this._now_all.length; // 物品个数
        if (len <= 0)
            return;
        var all_bag_height = (this._itemH + this._gap) * (Math.ceil(len / 4)); // 全部物品总高度

        if (all_bag_height < this._scroll_H)
            all_bag_height = this._scroll_H;

        // 创建滚动条
        this._scrollView = ccui.ScrollView.create();
        // 设置滑动方向
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        // 总区域大小
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_bag_height));
        this._scrollView.setPosition(cc.p(this._bg.x - this._bg.width / 2 + 30, this._bg.y - this._bg.height / 2 + 30));
        // 裁切类型(及遮罩)
        this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        // 是否回弹
        this.addChild(this._scrollView, 2);

        // 显示滚动条上物品
        for (var i = 0; i < len; i++)
        {
            var btn = ccui.Button.create();
            btn.anchorX = btn.anchorY = 0.5;
            if (this._now_all[i].bag_type == ITEMTYPE_SOUL)  // 魂魄
            {
                btn.loadTextures("bag_hun_iconlevel_" + this._now_all[i].config.quality + ".png", "bag_hun_iconlevel_" + this._now_all[i].config.quality + ".png", "", ccui.Widget.PLIST_TEXTURE);
            }
            else if (this._now_all[i].bag_type == ITEMTYPE_EQUIP)   // 忍术
            {
                btn.loadTextures("equip_" + this._now_all[i].config.img_id + ".jpg", "equip_" + this._now_all[i].config.img_id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
            }
            else if (this._now_all[i].bag_type == ITEMTYPE_ANIMAL)   // 尾兽
            {
                btn.loadTextures("item_" + this._now_all[i].config.icon_id + ".jpg", "item_" + this._now_all[i].config.icon_id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
            }
            else if (this._now_all[i].bag_type == ITEMTYPE_EXP || this._now_all[i].bag_type == ITEMTYPE_MOPUP || this._now_all[i].bag_type == ITEMTYPE_SELLMONEY || this._now_all[i].bag_type == ITEMTYPE_TREASURE
                || this._now_all[i].bag_type == ITEMTYPE_BOX_ALl || this._now_all[i].bag_type == ITEMTYPE_BOX_SINGLE)    // 消耗品
            {
                btn.loadTextures("item_" + this._now_all[i].config.icon_id + ".jpg", "item_" + this._now_all[i].config.icon_id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
            }
            else if (this._now_all[i].bag_type == ITEMTYPE_CHIP)   // 碎片
            {
                btn.loadTextures("bag_hun_iconlevel_" + this._now_all[i].config.quality + ".png", "bag_hun_iconlevel_" + this._now_all[i].config.quality + ".png", "", ccui.Widget.PLIST_TEXTURE);
            }

            var index = i % 4;
            if (index == 0)
                btn.x = this._scroll_W / 8;
            else if (index == 1)
                btn.x = this._scroll_W / 8 * 3;
            else if (index == 2)
                btn.x = this._scroll_W / 8 * 5;
            else
                btn.x = this._scroll_W / 8 * 7;
            btn.y = all_bag_height - this._itemH / 2 - (this._itemH + this._gap) * parseInt(i / 4) + this._gap / 2 - 10;
            btn.tag = i;
            this._scrollView.addChild(btn);

            if (this._now_all[i].bag_type == ITEMTYPE_SOUL)  // 魂魄
            {
                NumUnit.initClippingImage(btn.x, btn.y, "#head_" + this._now_all[i].config.icon_id + ".jpg", "#bag_hun_iconlevel_" + this._now_all[i].config.quality + ".png", UiRes.hun_mask, this._scrollView);
                NumUnit.initImage(btn.x - btn.width / 2 + 25, btn.y + btn.height / 2 - 20, UiRes.bag_icon_hun, this._scrollView);
            }
            else if (this._now_all[i].bag_type == ITEMTYPE_CHIP)   // 碎片
            {
                NumUnit.initClippingImage(btn.x, btn.y, "#equip_" + this._now_all[i].config.icon_id + ".jpg", "#bag_hun_iconlevel_" + this._now_all[i].config.quality + ".png", UiRes.hun_mask, this._scrollView);
                NumUnit.initImage(btn.x - btn.width / 2 + 20, btn.y + btn.height / 2 - 20, UiRes.bag_icon_piece, this._scrollView);
                var piece = Config.equip[this._now_all[i].config.merge_id];
                if (this._now_all[i].amount >= piece.forge_amount)
                {
                    NumUnit.initImage(btn.x - btn.width / 2 + 15, btn.y - btn.height / 2 + 15, BagRes.bag_icon_greenconfirm, this._scrollView);
                }
            }
            else
            {
                NumUnit.initImage(btn.x, btn.y, "#item_frame_" + this._now_all[i].config.quality + ".png", this._scrollView);
            }

            var num = NumUnit.initLabel(btn.x + btn.width / 2 - 10, btn.y - btn.height / 2 + 15, this._scrollView, 26, this._now_all[i].amount, cc.color.WHITE, null, 0, 0, 1);
            if (this._now_all[i].amount <= 1)
            {
                num.visible = false;
            }

            btn.addTouchEventListener(this.touchEvent, this);
        }
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.init_data();
        this._sprite_select.y = this._bg.y + this._bg.height / 2 - 75 * (this._select + 1);
        this._sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    // 点击按钮 左侧弹出弹窗
    touchEvent: function(sender, type) {
        switch (type)
        {
            case ccui.Widget.TOUCH_ENDED:
                if (this._layer)
                {
                    this._layer.removeFromParent();
                    // 删除监听
                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);

                    this._layer = new BagItemPopup(this._now_all[sender.tag]);
                    this._layer.setPosition(this._bg.x - this._bg.width / 2 - 195, this._bg.y);
                    this.addChild(this._layer);

                    return;
                }

                this._layer = new BagItemPopup(this._now_all[sender.tag]);
                this._layer.setPosition(0, this._bg.y);
                this.addChild(this._layer);

                var action1 = cc.MoveTo.create(0.3, cc.p(this._bg.x - this._bg.width / 2 - 195, this._layer.y));
                this._layer.runAction(cc.Sequence.create(action1));

                break;
            default:
                break;
        }
    },

    // 更新忍术
    updateBagEquip: function(data) {
        var isNewEquip = true;  // 更新的装备是否为新装备 true为是
        for (var i in this._all_arr)
        {
            if (this._all_arr[i].id == data.equip.equip_id)
            {
                isNewEquip = false;
                if (data.equip.amount <= 0)
                {
                    this._all_arr.splice(i, 1);
                    this._layer.removeFromParent();
                    // 删除监听
                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
                    this._layer = null;
                    this.init_data();
                    return;
                }
                this._all_arr[i].amount = data.equip.amount;
                this.init_data();
                EventDispatcher.shared().dispatchEvent(EventConst.updateBagEquipAmount, data.equip);
            }
        }
        // 碎片合成装备（当前背包没有该装备时）
        if (isNewEquip && Config.equip[data.equip.equip_id] && data.equip.amount > 0)
        {
            var equip = new Equip(Config.equip[data.equip.equip_id]);
            equip.bag_type = ITEMTYPE_EQUIP;
            equip.amount = data.equip.amount;
            this._all_arr.push(equip);
            this.init_data();
            EventDispatcher.shared().dispatchEvent(EventConst.updateBagEquipAmount, data.equip);
        }
    },

    // 更新道具
    updateBagItem: function(data) {
        var isNewItem = true;
        for (var i in this._all_arr)
        {
            if (this._all_arr[i].id == data.item.item_id)
            {
                isNewItem = false;
                if (data.item.amount <= 0)
                {
                    this._all_arr.splice(i, 1);
                    this._layer.removeFromParent();
                    // 删除监听
                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
                    this._layer = null;
                    this.init_data();
                    return;
                }
                this._all_arr[i].amount = data.item.amount;
                this.init_data();
                EventDispatcher.shared().dispatchEvent(EventConst.updateBagItemAmount, data.item);
                return;
            }
        }
        if (isNewItem && Config.item[data.item.item_id] && data.item.amount > 0)
        {
            var item = new Item(Config.item[data.item.item_id]);
            item.bag_type = item.config.item_type;
            item.amount = data.item.amount;
            this._all_arr.push(item);
            this.init_data();
            EventDispatcher.shared().dispatchEvent(EventConst.updateBagItemAmount, data.item);
        }
    },

    onClose: function() {
        this.parent.selectNone();
        if (MainSceneLayer.openDropMenu && this.parent.drop_menu)
            this.parent.drop_menu.openMenu();
        this._super();
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagView);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkActivity);
        EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [gameArmy.pk_def_str]);
        EventDispatcher.shared().dispatchEvent(EventConst.updateUnionWarArmy, [gameArmy.union_war_str]);
        this._super();
    }
});


BagMainLayer.USE_ITEM = false;  // 使用道具获得物品
