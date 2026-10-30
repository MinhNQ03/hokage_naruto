/**
 * Created by chen36 on 2015/5/5.
 */
var NoEndRewardBoxItem = cc.Layer.extend({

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


    ctor : function (chapterId, difficult) {
        this._super();
        this._chapterId = chapterId;
        this._difficult = difficult
        this.initBoxClose(1);
    },

    // 显示宝箱关闭状态
    initBoxClose : function(len) {
        this._bg = NumUnit.initScale9Sprite(0, 0, 650, 260, this, 16);

        this.node = cc.Node.create()
        this._bg.addChild(this.node)
        this._box_btn = NumUnit.initButtonUI(LostTowerRes.losttower_reward_close, LostTowerRes.losttower_reward_close, this.toOpenBox, this);
        this._box_btn.setPosition(325, 80);
        this.node.addChild(this._box_btn);

        // 箭头图标
        this._arrowsImg = NumUnit.initImage(325, 160, LostTowerRes.losttower_reward_pointing, this.node);
        var move = cc.MoveBy.create(0.5, cc.p(0, 15));
        var action = cc.RepeatForever.create(cc.Sequence.create(move, move.reverse()));
        this._arrowsImg.runAction(action);


    },


    // 开宝箱
    toOpenBox : function () {
        EventDispatcher.shared().addListener(SVRCMD.OpenNoEndTowerBox,function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.OpenNoEndTowerBox);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var target = cc.director.getRunningScene();

            var box_id_arr = [];
            for (var i in Config.chapter_box[this._chapterId])
            {
                box_id_arr.push(Config.chapter_box[this._chapterId][i].box_id);
            }

            var boxId = box_id_arr[0]
            // Use server-granted amounts; old servers retain their original display.
            var rewards = (data.data && data.data.rewards) || Config.box_drop[boxId];
            var layer = new NOEndRewardView(rewards);
            target.addChild(layer, 1);

            EventDispatcher.shared().dispatchEvent(EventConst.LostOpenBox, data.data);
            this.node.removeFromParent();
            NumUnit.initLabel(this._bg.width / 2, this._bg.height / 2, this._bg, 24, LANSTR.LostTowerView_rewardover);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.OpenNoEndTowerBox, [this._difficult]);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});