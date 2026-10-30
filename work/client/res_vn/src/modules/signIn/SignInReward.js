/**
 * Created by Administrator on 2014/8/8.
 */

var SignInReward = BaseLayer.extend({

    _bg : null,

    ctor:function(data) {
        this._super();
        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 400, 0, null, 2);
        var bg = this._bg = null;

        if(data.twice_drop_vip_lv > 0 && gamePlayer.vip_lv >= data.twice_drop_vip_lv) {
            sprite.height = 470;
            bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

            NumUnit.initLabelTwoColor(80, bg.height - 40, bg, 28, "VIP " + data.twice_drop_vip_lv, gameColor.gold, LANSTR.SignInReward_getdouble, cc.Color.WHITE, 0, 0.5);

            var txt_2 = NumUnit.initLabel(50, bg.height-240, bg, 26, LANSTR.SignInReward_getewai, null, null, 0,0,0);
            var img_2 = TaskReward.getIcon(bg.width/2-20, txt_2.y - 60, bg, data, 1.1);
            NumUnit.initLabel(img_2.x + 60, img_2.y, bg, 26, "×" + data.amount);
        } else {
            sprite.height = 370;
            bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

            NumUnit.initLabel(bg.width/2, bg.height - 40, bg, 28, LANSTR.SignInReward_get);

            if(data.twice_drop_vip_lv > 0) {
                NumUnit.initLabel(bg.width/2, 110, bg, 26, "VIP " + data.twice_drop_vip_lv + LANSTR.SignInReward_kelengqudouble, gameColor.gold);
            }
        }

        var txt_1 = NumUnit.initLabel(50, bg.height-100, bg, 26, LANSTR.SignInReward_reward, null, null, 0,0,0);
        var img_1 = TaskReward.getIcon(bg.width/2-20, txt_1.y - 60, bg, data, 1.1);
        NumUnit.initLabel(img_1.x + 60, img_1.y, bg, 26, "×" + data.amount);

        var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, 30, LANSTR.SignInReward_sure);
        var menu = cc.Menu.create(btn);
        menu.setPosition(bg.width / 2, 50);
        bg.addChild(menu);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});