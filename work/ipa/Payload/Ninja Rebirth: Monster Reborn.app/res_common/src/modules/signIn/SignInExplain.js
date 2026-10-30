/**
 * Created by Administrator on 2014/7/11.
 */

var SignInExplain = BaseLayer.extend({

    _bg : null,

    ctor:function() {
        this._super();
        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 460, 300, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        NumUnit.initLabel(bg.width/2, bg.height - 40, bg, 30, LANSTR.SignInExplain_shuoming);
        var intro1 = NumUnit.initLabel(bg.width/2, bg.height - 80, bg, 24, LANSTR.SignInExplain_intro1, null, null, 400, 0, 0.5, 1);
        var intro2 = NumUnit.initLabel(bg.width/2, intro1.y - intro1.getContentSize().height - 5, bg, 24, LANSTR.SignInExplain_intro2, null, null, 400, 0, 0.5, 1);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});