/**
 * Created with JetBrains WebStorm.
 * User: a2xm
 * Date: 14-6-25
 * Time: 16:53
 * To change this template use File | Settings | File Templates.
 */


var BattleBox = cc.Sprite.extend({
    bg:null,
    effect_star:null,

    ctor:function(){
        this._super();
        this.bg = NumUnit.initImage(0, 0, UiFightRes.icon_goldbox, this, 1);
        this.collectBox();
    },

    collectBox:function(){
        var dl = cc.DelayTime.create(1);
        var mv = cc.MoveTo.create(.2,cc.p(WINSIZE.width - 60,WINSIZE.height-50));
        this.runAction(cc.Sequence.create(dl, mv, cc.CallFunc.create(function (view) {
            this.bg.setVisible(false);
            view.effect_star = NumUnit.onEffectOnce(view, 0,0, "skeleton_fight_box_star", "texture_fight_box_star", "effect_fight_box_star");
            view.effect_star.setLocalZOrder(2);
            EventDispatcher.shared().dispatchEvent(EventConst.itemBoxAddOne);
        } , this, this)));
    },

    onExit:function() {
        if(this.effect_star)
            juggler.remove(this.effect_star);
        this._super();
    }
})