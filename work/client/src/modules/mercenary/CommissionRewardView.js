/**
 * Created by Administrator on 2014/9/28.
 *
 * "获得佣金"界面
 */
var CommissionRewardView = BaseLayer.extend({

    _obj : null,
    _max_gold : null,

    ctor : function(obj, max_gold) {
        this._super();

        this._obj = obj;
        this._max_gold = max_gold;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 600, 400, this, 2);
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 60, this, 30, LANSTR.CommissionRewardView_title, gameColor.gold);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.getReward, this);
        sure_btn.setPosition(bg.x, bg.y - bg.height/2 + 60);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.CommissionRewardView_sure);
        var menu = cc.Menu.create(sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        var hireTxt = NumUnit.initLabel(bg.x - 15, bg.y + 60, this, 30, LANSTR.CommissionRewardView_hire, null, null, 0,0,1);
        var hireImg = NumUnit.initImage(bg.x + 15, hireTxt.y, UiRes.icon_gold, this);
        hireImg.setScale(0.8);
        var hireReward = NumUnit.initLabel(bg.x + 50, hireTxt.y, this, 30, this._obj.hire_gold, cc.color.WHITE, null, 0,0,0);

        var defendTxt = NumUnit.initLabel(hireTxt.x, bg.y - 10, this, 30, LANSTR.CommissionRewardView_defend, null, null, 0,0,1);
        var defendImg = NumUnit.initImage(hireImg.x, defendTxt.y, UiRes.icon_gold, this);
        defendImg.setScale(0.8);
        var defendReward = NumUnit.initLabel(hireReward.x, defendTxt.y, this, 30, this._obj.camp_gold, cc.color.WHITE, null, 0,0,0);

        if(this._obj.hire_point > 0) {   // T182: điểm cống hiến guild đã nhận nhờ cho thuê
            NumUnit.initLabel(bg.x, bg.y - 80, this, 26, "Cống hiến guild: +" + this._obj.hire_point, cc.color.GREEN);
        }

        if((this._obj.hire_gold + this._obj.camp_gold) > this._max_gold) {
            var maxGoldString = cc.formatStr(LANSTR.CommissionRewardView_max, this._max_gold);
            NumUnit.initLabel(bg.x, defendReward.y - 60, this, 26, maxGoldString);
        }
    },

    getReward : function() {
        this.onClose()
    }
});