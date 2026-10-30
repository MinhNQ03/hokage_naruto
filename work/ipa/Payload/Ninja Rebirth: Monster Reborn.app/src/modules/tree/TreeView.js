/**
 * Created by chen36 on 2015/3/3.
 *
 * "摇钱树界面"
 */
var TreeView = BaseLayer.extend({

    _data : null,
    _tree_bg : null,
    _leaf : null,
    _costInfo : null,
    _awardItems : null, //当前摇钱树奖品数组
    _allAwardItems : null,
    _endIndex:null, //抽中奖品索引
    _endRewardLog : null, //抽中奖励记录
    _touchDisableLayer : null, //触摸屏蔽层
    _rewardArr : null,    // 奖励物品数组
    pos : null,

    _blayer : null,

    ctor : function (data) {
        this._data = data;
        this._awardItems = [];
        this._allAwardItems = this._data.items;
        this.pos = [];
        this._rewardArr = [];
        this._blayer = false;
        this._super();
    },

    addRes : function () {
        if(!cc.sys.isNative) {
            this._super(res_tree_bone);
        } else  {
            this._super(res_tree);
        }
    },

    initLayer : function () {
        this._super();

        // 背景
        var tree_bg = this._tree_bg = NumUnit.onEffectforever(this, WINSIZE.width/2, WINSIZE.height/2 + 60, "skeleton_lottery_tree", "texture_lottery_tree", "effect_lottery_tree");
        // 落叶动画
        this._leaf = NumUnit.onEffectforever(this, WINSIZE.width/2 + 200, WINSIZE.height/2 + 60, "skeleton_lottery_leaf", "texture_lottery_leaf", "effect_lottery_leaf", 1);
        // 关闭按钮
        NumUnit.initBtnClose(tree_bg.x + 320, tree_bg.y + 200, this, this.onClose);
        // 抽奖按钮
        var draw_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onDrawFrame, this);
        draw_btn.setPosition(tree_bg.x, tree_bg.y - 300);
        NumUnit.initLabelYellow(draw_btn.width/2, draw_btn.height/2, draw_btn, 24, LANSTR.TreeView_yaoyiyao);
        var menu_draw = cc.Menu.create(draw_btn);
        menu_draw.setPosition(0, 0);
        this.addChild(menu_draw);
        // 抽奖描述
        this._costInfo = NumUnit.initLabel(tree_bg.x, draw_btn.y - 50, this, 22, "");

        this.pos = [
            {x : tree_bg.x - 100, y : tree_bg.y + 110, scale : 0.45},
            {x : tree_bg.x - 150, y : tree_bg.y - 90, scale : 0.45},
            {x : tree_bg.x + 200, y : tree_bg.y - 50, scale : 0.45},
            {x : tree_bg.x + 120, y : tree_bg.y - 70, scale : 0.45},
            {x : tree_bg.x + 75, y : tree_bg.y + 60, scale : 0.45},
            {x : tree_bg.x + 150, y : tree_bg.y + 150, scale : 0.54},
            {x : tree_bg.x + 220, y : tree_bg.y + 50, scale : 0.54},
            {x : tree_bg.x - 220, y : tree_bg.y - 30, scale : 0.54},
            {x : tree_bg.x - 20, y : tree_bg.y + 160, scale : 0.54},
            {x : tree_bg.x - 0, y : tree_bg.y + 20, scale : 0.54},
            {x : tree_bg.x - 130, y : tree_bg.y + 15, scale : 0.54},
            {x : tree_bg.x + 70, y : tree_bg.y + 200, scale : 0.72}
        ];

        this._touchDisableLayer = new cc.LayerColor(cc.color(0,0,0,1));
        this.addChild(this._touchDisableLayer, 2);
        this._touchDisableLayer.visible = false;
        var layer = this._touchDisableLayer;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan:function() {
                if(!layer.visible) return false;
                return true;
            }
        }), this._touchDisableLayer);

        this.commitData();
    },

    commitData : function () {
        if(!this._data || !this._allAwardItems) return;

        var costTxt = cc.formatStr(LANSTR.TreeView_cost, this._data.basic.stone_cost);
        this._costInfo.setString(costTxt);

        // 奖励物品
        this._awardItems.length = 0;
        for(var i = 0;i< this._allAwardItems.length;i++){
            this._awardItems.push(this._allAwardItems[i]);
        }
        if(!this._awardItems.length) return;
        for(var i = 0; i < this._awardItems.length; i++)
        {
            var reward = this._awardItems[i];
            var rewardSprite= this.getRewardIcon(reward);
            rewardSprite.setScale(this.pos[i].scale);
            reward.index = i;
            rewardSprite.x = this.pos[i].x;
            rewardSprite.y = this.pos[i].y;
            this._rewardArr.push(rewardSprite);
            this.addChild(this._rewardArr[i]);
        }
    },

    getRewardIcon : function (reward) {
        var iconImg = null;
        //var rewardSprite= cc.Sprite.create();
        var item_bg = NumUnit.initImage(0, 120, TreeRes.tree_item_bg, null, null, 0.5, 1);
        switch (reward.item_type){
            case ActiveItem.TYPE_ITEM:
                var item = Config.item[reward.item_id];
                iconImg = NumUnit.getIconImageByData(item);
                iconImg.setPosition(item_bg.width/2, item_bg.width/2);
                item_bg.addChild(iconImg);
                PromptBoxManager.instance().addPrompBoxToTarget(iconImg, item);
                break;
            case ActiveItem.TYPE_EQUIP:
                var equip = Config.equip[reward.item_id];
                iconImg = NumUnit.getIconImageByData(equip);
                iconImg.setPosition(item_bg.width/2, item_bg.width/2);
                item_bg.addChild(iconImg);
                PromptBoxManager.instance().addPrompBoxToTarget(iconImg, equip);
                break;
            case ActiveItem.TYPE_GOLD:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), item_bg);
                break;
            case ActiveItem.TYPE_STONE:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), item_bg);
                break;
            case ActiveItem.TYPE_SP:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), item_bg);
                break;
            case ActiveItem.TYPE_PK:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), item_bg);
                break;
            case ActiveItem.TYPE_PK2:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), item_bg);
                break;
            case ActiveItem.TYPE_WORLD:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), item_bg);
                break;
            case ActiveItem.TYPE_UNION:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION), item_bg);
                break;
            case ActiveItem.TYPE_TEAMEXP:
                iconImg = NumUnit.initImage(item_bg.width/2, item_bg.width/2, UiRes.icon_exp, item_bg);
                break;
        }
        // 数量
        if(iconImg && reward.item_amount){
            NumUnit.initLabelBlack(iconImg.x+10, 20, item_bg, 24, "×" + reward.item_amount, cc.color.WHITE);
        }
        return item_bg;
    },

    onDrawFrame : function () {
        if(this._blayer)    return;

        if(gamePlayer.stone < this._data.basic.stone_cost) {
            NumUnit.prompts(LANSTR.LotteryView_diamondNotEnough);
            return;
        }

        this._blayer = true;
        this._touchDisableLayer.visible = true;
        EventDispatcher.shared().addListener(SVRCMD.Lucky, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Lucky);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                this._touchDisableLayer.visible = false;
                this._blayer = false;
                return;
            }

            this._endRewardLog = data.data.logs[0];
            this._endIndex = this.getRewardItem().index; //抽中奖品索引

            this.onShakeTree();
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.Lucky, [this._data.basic.id, LotteryConst.tab_diamond_index, 1]); // 活动ID，当前抽奖类型

    },

    getRewardItem: function () {
        for(var i = 0;i< this._awardItems.length;i++) {
            var reward = this._awardItems[i];
            if(this._endRewardLog.seq == reward.seq){
                return reward;
            }
        }
    },

    /**
     * 开始摇动
     */
    onShakeTree : function () {
        for(var i = 0; i < this._rewardArr.length; i++)
        {
            var time = Math.random()*0.3 + 0.3;
            var angle = (Math.random()*2 - 1) * 8;
            var a1 = cc.RotateBy.create(time, angle);
            var a2 = cc.RotateBy.create(time, -angle);
            var a3 = a1.reverse();
            var a4 = a2.reverse();

            var action = cc.RepeatForever.create(cc.Sequence.create(a1, a3, a2, a4));
            this._rewardArr[i].runAction(action);
        }

        this.scheduleOnce(function() {
            var rewardData = this.getRewardItem();
            var rewardIcon = this.getRewardIcon(rewardData);
            this.addChild(rewardIcon);
            for(var i = 0; i < this._awardItems.length; i++)
            {
                if(this._awardItems[i].seq == rewardData.seq) {
                    rewardIcon.setPosition(this.pos[i].x, this.pos[i].y);
                    rewardIcon.setScale(this.pos[i].scale);
                    rewardIcon.setCascadeOpacityEnabled(true);
                    var a1 = cc.MoveTo.create(1.0, cc.p(this.pos[i].x, 200));
                    var a2 = cc.FadeOut.create(0.5);
                    var a3 = cc.callFunc(this.removeAllChildren, rewardIcon);

                    var action = cc.Sequence.create(a1, a2, a3);
                    rewardIcon.runAction(action);

                    this._rewardArr[i].setVisible(false);
                    this.onResultFrame();
                    break;
                }
            }
        }, 3.0);
    },

    /**
    * 停止摇动
    */
    onStopShake : function () {
        for(var i = 0; i < this._rewardArr.length; i++)
        {
            this._rewardArr[i].stopAllActions();
            this._rewardArr[i].setRotation(0);
        }
    },

    /**
     * 抽奖结束
     */
    onResultFrame : function () {
        this.onStopShake();
        var _this = this;
        this.scheduleOnce(function() {
            _this._touchDisableLayer.visible = false;
            _this._blayer = false;
            var target = cc.director.getRunningScene();
            var rewardData = this.getRewardItem();
            var rewardIcon = this.getRewardIcon(rewardData);

            var item = Config.item[this._endRewardLog.item] || ""
            if(rewardData.item_type == 2)
            {
                item = Config.equip[this._endRewardLog.item] || ""
            }

            var name = (item && item.name) || "";
            var intro = Activity.getItemName2(name);
            var rewardView = new TreeRewardView(rewardData, intro);
            target.addChild(rewardView);
            for(var i = 0; i < _this._awardItems.length; i++) {
                _this._rewardArr[i].setVisible(true);
            }
        }, 1.5);
    },

    onExit: function () {
        if(this._tree_bg) {
            juggler.remove(this._tree_bg);
        }
        if(this._leaf) {
            juggler.remove(this._leaf);
        }
        Loading.removeRes(res_tree);
        this._super();
    }
});
