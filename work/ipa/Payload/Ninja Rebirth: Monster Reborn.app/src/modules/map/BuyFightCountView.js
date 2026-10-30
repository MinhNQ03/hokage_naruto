/**
 * Created by Administrator on 2014/8/12.
 */
var BuyFightCountView = BaseLayer.extend({

    _id : null,
    _difficult : null,
    _resetCount : null,

    ctor : function(id, difficult, resetCount) {
        this._super();

        this._id = id;
        this._difficult = difficult;
        this._resetCount = resetCount;

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 400, 300, this, 2);

        var buyFightCountString = cc.formatStr(LANSTR.BuyFightCountView_reset, Config.goods2[9201][this._resetCount+1].price);
        var txt = NumUnit.initLabel(WINSIZE.width/2, 400, this, 28, buyFightCountString, cc.color.WHITE, null, 340);
        var buyFightContinueStr = cc.formatStr(LANSTR.BuyFightCountView_continue, this._resetCount);
        var continueTxt = NumUnit.initLabel(WINSIZE.width/2, 340, this, 28, buyFightContinueStr, cc.color.WHITE, null, 340);

        var cancel_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        cancel_btn.setPosition(bg.x - 100, bg.y - 80);
        NumUnit.initLabelYellow(cancel_btn.width/2, cancel_btn.height/2, cancel_btn, 30, LANSTR.BuyFightCountView_cancel);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toReset, this);
        sure_btn.setPosition(bg.x + 100, cancel_btn.y);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.BuyFightCountView_sure);

        var menu = cc.Menu.create(cancel_btn, sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toReset : function() {
        EventDispatcher.shared().addListener(SVRCMD.ResetChapter, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ResetChapter);
            Loading.remove();
            var errorcode= pkgReader.getPkgError(data);
            if(errorcode)
                return;

            cc.log("重置");
            var count = Config.chapter[this._id].per_day_count;
            EventDispatcher.shared().dispatchEvent(EventConst.updateFightGoViewInfro, [-count]);
            EventDispatcher.shared().dispatchEvent(EventConst.updateResetCount, [this._resetCount+1]);
            this.onClose();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ResetChapter, [this._id, this._difficult]);
    }
});