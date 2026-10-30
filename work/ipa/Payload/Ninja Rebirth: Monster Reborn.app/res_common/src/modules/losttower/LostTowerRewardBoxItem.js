/**
 * Created by chen36 on 2015/5/5.
 */
var LostTowerRewardBoxItem = cc.Layer.extend({

    _openBox : null,
    _box_btn : null,
    _rewardImg : null,       // 奖励物品
    _rewardName : null,
    _rewardNum : null,
    _costTxt : null,
    _stoneImg : null,
    _arrowsImg : null,
    _layer : 0,

    index : 0,

    ctor : function (boxIds, inx, layer) {
        this._super();

        this.index = inx;
        this._layer = layer;

        var len = boxIds.length;    // 总宝箱数
        if(len < 4) {
            this.initBoxClose(len);
            return ;
        }

        this.initBoxOpen(boxIds[inx]);

        // 物品开始进入宝箱
        EventDispatcher.shared().addListener(EventConst.LostItemStart, function() {
            this._rewardName.visible = false;
            this._rewardNum.visible = false;

            var moveto = cc.moveTo(0.5, this._openBox.x, this._openBox.y);
            var func = cc.callFunc(function() {
                this._openBox.setVisible(false);
                this._rewardImg.setVisible(false);
                this._box_btn.setVisible(true);
            }, this);

            if(inx == 0) {
                var funcEnd = cc.callFunc(function() {
                    EventDispatcher.shared().dispatchEvent(EventConst.LostItemEnd);
                }, this);
                this._rewardImg.runAction(cc.sequence(moveto, func, funcEnd));
            } else {
                this._rewardImg.runAction(cc.sequence(moveto, func));
            }
        }, this);
    },

    // 显示宝箱打开状态
    initBoxOpen : function(box_id) {
        this._openBox = NumUnit.initImage(0, -40, LostTowerRes.losttower_reward_open, this);

        this._box_btn = NumUnit.initButtonUI(LostTowerRes.losttower_reward_close, LostTowerRes.losttower_reward_close, this.toOpenBox, this);
        this._box_btn.setPosition(0, -40);
        this.addChild(this._box_btn);
        this._box_btn.setVisible(false);

        // 奖励图标
        this.addRewardImg(box_id);

        // 箭头图标
        this._arrowsImg = NumUnit.initImage(0, 20, LostTowerRes.losttower_reward_pointing, this);
        var move = cc.MoveBy.create(0.5, cc.p(0, 15));
        var action = cc.RepeatForever.create(cc.Sequence.create(move, move.reverse()));
        this._arrowsImg.runAction(action);
        this._arrowsImg.setVisible(false);

        // 花费钻石价钱
        this._costTxt = NumUnit.initLabel(0, -100, this, 24, "100", null, null, 0, 0, 1);
        this._stoneImg = NumUnit.initImage(20, this._costTxt.y, UiRes.icon_money, this);
        this._stoneImg.setScale(0.5);
        this._costTxt.setVisible(false);
        this._stoneImg.setVisible(false);
    },

    // 显示宝箱关闭状态
    initBoxClose: function(len) {
        this._box_btn = NumUnit.initButtonUI(LostTowerRes.losttower_reward_close, LostTowerRes.losttower_reward_close, this.toOpenBox, this);
        this._box_btn.setPosition(0, -40);
        this.addChild(this._box_btn);

        // 箭头图标
        this._arrowsImg = NumUnit.initImage(0, 40, LostTowerRes.losttower_reward_pointing, this);
        var move = cc.MoveBy.create(0.5, cc.p(0, 15));
        var action = cc.RepeatForever.create(cc.Sequence.create(move, move.reverse()));
        this._arrowsImg.runAction(action);

        // 花费钻石价钱
        var num = ConfigGlobalVar["TOWER_BOX_" + (5 - len) + "_STONE"];
        this._costTxt = NumUnit.initLabel(0, -100, this, 24, num, null, null, 0, 0, 1);
        this._stoneImg = NumUnit.initImage(20, this._costTxt.y, UiRes.icon_money, this);
        this._stoneImg.setScale(0.5);
    },

    // 设置是否可点
    setTouch: function(touch) {
        this._box_btn.setTouchEnabled(touch);
    },

    // 显示花费钻石、和提示箭头
    showStone: function(num) {
        this._arrowsImg.setVisible(true);
        if(parseInt(num) > 0) {
            this._costTxt.setVisible(true);
            this._stoneImg.setVisible(true);
            this._costTxt.setString(num);
        }
    },

    // 奖励图标
    addRewardImg : function (box_id) {
        var config = Config.box_drop_item[box_id];

        var item = Config.item[config.item_id];
        if(config.type == BOXDROPTYPE_ITEM) {            // 道具
            item = Config.item[config.item_id];
            this._rewardImg = NumUnit.initImageTwo(0, 95, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this);
        } else if(config.type == BOXDROPTYPE_SOUL) {     // 英雄魂魄
            item = Config.item[config.item_id];
            this._rewardImg = NumUnit.initClippingImage(0, 95, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this);
        } else if(config.type == BOXDROPTYPE_CHIP) {     // 忍术碎片
            item = Config.item[config.item_id];
            this._rewardImg = NumUnit.initClippingImage(0, 95, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this);
        } else if(config.type == BOXDROPTYPE_EQUIP) {    // 忍术（装备）
            item = Config.equip[config.item_id];
            this._rewardImg = NumUnit.initImageTwo(0, 95, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", this);
        }
        this._rewardImg.setScale(0.6);

        this._rewardNum = NumUnit.initLabel(40, 80, this, 24, "×" + (2 * config.amount), null, null, 0, 0, 0);
        this._rewardName = NumUnit.initLabel(0, 35, this, 20, item.name, null, null, 120);
        this._rewardName.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
    },

    // 开宝箱
    toOpenBox : function () {
        EventDispatcher.shared().addListener(SVRCMD.OpenTowerBox,function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.OpenTowerBox);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var target = cc.director.getRunningScene();
            var layer = new LostTowerRewardView(data.data["item"]);
            target.addChild(layer, 1);

            var lay = data.data.layer;
            var boxs = [lay["box_1_id"], lay["box_2_id"], lay["box_3_id"], lay["box_4_id"]];
            EventDispatcher.shared().dispatchEvent(EventConst.LostOpenBox, this.index, boxs);
            this.removeFromParent();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.OpenTowerBox, [this._layer]);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});