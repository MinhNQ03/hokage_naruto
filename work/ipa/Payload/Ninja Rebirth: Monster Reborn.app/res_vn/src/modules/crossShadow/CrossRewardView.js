/**
 * Created by Administrator on 2014/12/9.
 *
 * "领取奖励界面"
 */
var CrossRewardView = BaseLayer.extend({

    _bg : null,
    _reward_num : null,

    ctor : function(point) {
        this._super();

        this.init_bg(point);
    },

    init_bg : function (point) {
        this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 600, 400, this, 2);
        var title = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 60, this, 30, LANSTR.RewardView_yingzhijiangli, gameColor.gold);
        var zs_left = NumUnit.initImage(title.x - 200, title.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(title.x + 200, title.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.getReward, this);
        sure_btn.setPosition(this._bg.x, this._bg.y - this._bg.height/2 + 60);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.RewardView_sure);
        var menu = cc.Menu.create(sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        var get_txt = NumUnit.initLabel(this._bg.x - 120, this._bg.y, this, 26, LANSTR.RewardView_getjiangli);
        var icon_shadow = NumUnit.initImage(this._bg.x + 60, get_txt.y, UiRes.cs_shadow_coin, this);
        this._reward_num = NumUnit.initLabel(icon_shadow.x + 50, get_txt.y, this, 26, "X " + point, null, null, 0,0,0);
    },

    getReward : function() {
        this.onClose();
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});