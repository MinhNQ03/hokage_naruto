/**
 * Created by Administrator on 2014/6/16.
 *
 * "战斗结果"界面
 */

var FightResult = BaseLayer.extend({

    _size : null,

    ctor : function (callback) {
        this._super();

        this._size = cc.director.getWinSize();
        this.bgTouch = true;
        this.callback = callback
    },

    // 胜利
    init_win : function () {
        var callfun1 = cc.callFunc(function() {
            this._effect_light = NumUnit.onEffectforever(this, this._size.width/2, this._size.height/2 + 30, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        }, this);

        var title_win = NumUnit.initImage(this._size.width/2, this._size.height/2 + 30, FightEndRes.title_win, this, 1);
        title_win.scale = 0;

        var scaleto = cc.scaleTo(0.2, 1);
        scaleto.easing(cc.easeBackOut());
        var delay1 = cc.delayTime(0.2);
        title_win.runAction(cc.sequence(scaleto, delay1, callfun1));
    },

    // 失败
    init_fail : function () {
        var title_fail = NumUnit.initImage(this._size.width/2, this._size.height/2 + 30, FightEndRes.title_failed, this, 1);
        title_fail.scale = 0;

        var scaleto = cc.scaleTo(0.2, 1);
        scaleto.easing(cc.easeBackOut());
        var delay1 = cc.delayTime(0.2);
        var callfun1 = cc.callFunc(function() {
            this._effect_light = NumUnit.onEffectforever(this, this._size.width/2, this._size.height/2 + 30, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        }, this);

        title_fail.runAction(cc.sequence(scaleto, delay1, callfun1));
    },

    onClose : function () {
        this._super()
        if (this.callback) {
            this.callback()
        }
    },

    refreshView : function(result) {
        if(result) {
            this.init_win()
        } else {
            this.init_fail()
        }
    },

    onExit : function () {
        if(this._effect_light)
            juggler.remove(this._effect_light);

        this._super();
    }
});
