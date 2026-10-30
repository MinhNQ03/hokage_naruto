/**
 * Created by Administrator on 2015/5/7.
 */

var LostTowerShowReward = cc.Layer.extend({

    _bg: null,
    _bgLayer:null,
    _boxs: null,
    _boxPos: null,      // 宝箱坐标
    _rewardTips: null,  // 奖励提示

    ctor:function(data) {
        this._super();

        this._bg = NumUnit.initScale9Sprite(0, 0, 650, 260, this, 16);

        var boxIds = [];
        for(var i = 1; i <= 4; i++) {
            var id = data["box_" + i + "_id"];
            if(id > 0)
                boxIds.push(id);
        }

        this._boxs = [];
        this._boxPos = [];
        var len = boxIds.length;
        if(len <= 0) {
            NumUnit.initLabel(this._bg.width / 2, this._bg.height / 2, this._bg, 24, LANSTR.LostTowerView_rewardover);
            return ;
        }

        // 打乱ID
        if(len == 4) {
            for(var k = 0; k < 4; k++) {
                var num1 = Math.floor(Math.random() * 4);
                var num2 = Math.floor(Math.random() * 4);
                if(num1 != num2) {
                    var boxId = boxIds[num1];
                    boxIds[num1] = boxIds[num2];
                    boxIds[num2] = boxId;
                }
            }
        }

        for(var j = 0; j < len; j++) {
            this._boxs[j] = new LostTowerRewardBoxItem(boxIds, j, data.layer);
            this._boxPos[j] = cc.p(this._bg.width / len / 2 * (1 + 2 * j), this._bg.height / 2);
            this._boxs[j].setPosition(this._boxPos[j]);
            this._bg.addChild(this._boxs[j], 1);
        }

        // 左上角奖励提示
        var _this = this;
        var updateTips = function() {
            if(_this._rewardTips) {
                _this._rewardTips.removeFromParent();
                _this._rewardTips = null;
            }
            _this._rewardTips = new cc.Node();
            _this._rewardTips.setPosition(20, _this._bg.height - 40);
            _this._bg.addChild(_this._rewardTips);
            var txt = NumUnit.initLabel(0, 0, _this._rewardTips, 24, LANSTR.ShopSellView_get, null, null, 0, 0, 0);

            var n = 0;
            for(var m = 0; m < len; m++) {
                if(boxIds[m] == 0)
                    continue ;
                var img = _this.addRewardImg(boxIds[m]);
                img.setPosition(txt.getContentSize().width + 30 + 70*n, 0);
                _this._rewardTips.addChild(img);
                n++;
            }

            if(n == 0) {
                NumUnit.initLabel(_this._bg.width / 2, _this._bg.height / 2, _this._bg, 24, LANSTR.LostTowerView_rewardover);
                txt.setString("");
            }
        };

        updateTips();
        if(len == 4) {
            _this._rewardTips.visible = false;
        }

        // 打开宝箱
        EventDispatcher.shared().addListener(EventConst.LostOpenBox, function(cmd, index, boxs) {
            var len = this._boxs.length - 1;
            for(var i = 0, j = 0; i < len; i++, j++) {
                if(i == index)
                    j++;
                this._boxs[i] = this._boxs[j];
                this._boxs[i].index = i;
                this._boxPos[i] = cc.p(this._bg.width / len / 2 * (1 + 2 * i), this._bg.height / 2);
            }
            this._boxs.pop();
            this._boxPos.pop();
            this.startMove();

            var isNone = true;
            for(var n = 0; n < boxIds.length; n++) {
                isNone = true;
                for(var m in boxs) {
                    if(boxIds[n] == boxs[m]) {
                        isNone = false;
                        boxs[m] = 0;
                        break ;
                    }
                }
                if(isNone) {
                    boxIds[n] = 0;
                }
            }

            updateTips();
        }, this);

        // 少于4个，可不选
        if(len < 4)
            return ;

        this.addMark();

        // 物品进入宝箱结束
        EventDispatcher.shared().addListener(EventConst.LostItemEnd, function() {
            this.startMove();
        }, this);
    },

    // 开始移动
    startMove: function() {
        for(var i = 0; i < this._boxs.length; i++) {
            this.boxMove(i);
        }
    },

    // 宝箱移动
    boxMove: function(index) {
        var delay0 = cc.delayTime(0.3);
        var moveto0 = cc.moveTo(0.5, this._bg.width / 2, this._bg.height / 2);
        var delay = cc.delayTime(0.3);
        var moveto1 = cc.moveTo(0.5, this._boxPos[index]);
        var showFunc = cc.callFunc(function() {
            this._boxs[index].showStone(ConfigGlobalVar["TOWER_BOX_" + (5 - this._boxs.length) + "_STONE"]);
            this._boxs[index].setTouch(true);
        }, this);

        this._boxs[index].setTouch(false);
        if(index == 0) {
            var callfunc = cc.callFunc(function() {
                if(!this._bgLayer)
                    return ;
                this._rewardTips.visible = true;
                cc.eventManager.removeListeners(this._bgLayer);
                this._bgLayer.removeFromParent();
                this._bgLayer = null;
            }, this);
            this._boxs[index].runAction(cc.sequence(delay0, moveto0, delay, moveto1, showFunc, callfunc));
        } else {
            this._boxs[index].runAction(cc.sequence(delay0, moveto0, delay, moveto1, showFunc));
        }
    },

    // 遮罩 屏蔽下层点击
    addMark:function() {
        this._bgLayer = new cc.LayerColor(cc.color(0,0,0,1), WINSIZE.width, WINSIZE.height);
        this._bgLayer.setPosition(WINSIZE.width/2, WINSIZE.height/2);
        cc.director.getRunningScene().addChild(this._bgLayer, 10);

        var isStart = false;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan:function() {
                return true;
            },
            onTouchEnded:function() {
                if(!isStart) {
                    isStart = true;
                    EventDispatcher.shared().dispatchEvent(EventConst.LostItemStart);
                }
            }
        }), this._bgLayer);
    },

    // 奖励图标
    addRewardImg : function (box_id) {
        var config = Config.box_drop_item[box_id];

        var img = null;
        var item = Config.item[config.item_id];
        if(config.type == BOXDROPTYPE_ITEM) {            // 道具
            item = Config.item[config.item_id];
            img = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", null);
        } else if(config.type == BOXDROPTYPE_SOUL) {     // 英雄魂魄
            item = Config.item[config.item_id];
            img = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, null);
        } else if(config.type == BOXDROPTYPE_CHIP) {     // 忍术碎片
            item = Config.item[config.item_id];
            img = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, null);
        } else if(config.type == BOXDROPTYPE_EQUIP) {    // 忍术（装备）
            item = Config.equip[config.item_id];
            img = NumUnit.initImageTwo(0, 0, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", null);
        }
        img.setScale(0.6);

        NumUnit.initLabel(img.width - 10, 20, img, 30, "×" + (2 * config.amount), null, null, 0, 0, 1);

        return img;
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});