/**
 * Created by chen36 on 2015/12/15.
 *
 * "变态版本新手奖励界面"
 */
var AbnormalRewardView = BaseLayer.extend({

    ctor : function () {
        this._super();
    },

    addRes:function() {
        this._super(res_biantai);
    },

    initLayer : function () {
        this._super();

        var bjgImg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.biantai_bjg, this);
        bjgImg.setScale(4.0);

        var sprite = cc.Sprite.create();
        sprite.setPosition(WINSIZE.width/2, WINSIZE.height/2);
        this.addChild(sprite);

        var len = 10;
        for(var i = 0; i < len; i++)
        {
            var img = NumUnit.initImage(0, 0, resPlist.biantai_guangbiao, sprite, null, 0.5, 0);
            img.setOpacity(100);
            img.setRotation(360/len*i);
        }

        var a = cc.RotateBy.create(10.0, 360);
        var action = cc.RepeatForever.create(cc.Sequence.create(a));
        sprite.runAction(action);

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.biantai_bg, this);

        var get_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.getReward, this);
        get_btn.setPosition(bg.x, bg.y - bg.height/2 + 80);
        NumUnit.initLabelWithStrParser(get_btn.width/2, get_btn.height/2, get_btn, LANSTR.AbnormalRewardView_get, null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu = cc.Menu.create(get_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    getReward : function () {
        EventDispatcher.shared().addListener(SVRCMD.ReceiveVipGiftBag, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReceiveVipGiftBag);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            gameGuide.setGuideStep(7);
            EventDispatcher.shared().dispatchEvent(EventConst.biantaiGuide);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ReceiveVipGiftBag, [0]);
    }
});