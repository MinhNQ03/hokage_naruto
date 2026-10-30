/**
 * Created by Administrator on 2014/9/22.
 *
 * "膜拜奖励"界面
 */
var WorshipRewardView = BaseLayer.extend({

    ctor : function(type) {
        this._super();

        this.init_bg(type);
    },

    init_bg : function(type) {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 700, 400, this, 2);

        NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 40, this, 30, LANSTR.WorshipRewardView_reward, gameColor.gold);
        var getTxt = NumUnit.initLabel(bg.x - 80, bg.y + 10, this, 30, LANSTR.WorshipRewardView_getsp);
        var spImg = NumUnit.initImage(bg.x + 30, getTxt.y, UiRes.icon_food, this);
        var rewardNum = NumUnit.initLabel(spImg.x + spImg.width/2 + 40, getTxt.y, this, 30, "");

        if(type == 1)
            rewardNum.setString(ConfigGlobalVar.WORSHIP_FREE_SP);
        else if(type == 2)
            rewardNum.setString(ConfigGlobalVar.WORSHIP_GOLD_SP);
        else
            rewardNum.setString(ConfigGlobalVar.WORSHIP_STONE_SP);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        sure_btn.setPosition(bg.x, bg.y - bg.height/2 + 70);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.WorshipRewardView_sure);
        var menu = cc.Menu.create(sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    }
});