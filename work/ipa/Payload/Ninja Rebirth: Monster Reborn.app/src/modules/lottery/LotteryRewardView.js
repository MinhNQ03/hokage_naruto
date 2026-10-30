/**
 * Created by chen36 on 2015/2/3.
 *
 * "抽奖-中奖界面"
 */
var LotteryRewardView = BaseLayer.extend({

    ctor : function (icon, item) {
        this._super();

        var bjgImg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, LotteryConst.res_lottery_bjg, this);
        bjgImg.setScale(4.0);

        var sprite = new cc.Sprite.create();
        sprite.setPosition(WINSIZE.width/2, WINSIZE.height/2);
        this.addChild(sprite);

        var len = 10;
        for(var i = 0; i < len; i++)
        {
            var img = NumUnit.initImage(0, 0, LotteryConst.res_lottery_guangbiao, sprite, null, 0.5, 0);
            img.setOpacity(100);
            img.setRotation(360/len*i);
        }

        var a = cc.RotateBy.create(10.0, 360);
        var action = cc.RepeatForever.create(cc.Sequence.create(a));
        sprite.runAction(action);

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, LotteryConst.res_Lottery_reward_bg, this);

        NumUnit.initImage(bg.x, bg.y + 130, LotteryConst.res_lottery_title_bg, this);
        NumUnit.initImage(bg.x, bg.y + 170, LotteryConst.res_lottery_gxzj, this);
        NumUnit.initImage(bg.x - 200, bg.y - 20, LotteryConst.res_lottery_hbmr, this);

        var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        btn.setPosition(bg.x, bg.y - 80);
        NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, 28, LANSTR.confirm);
        var menu = cc.Menu.create(btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        var reward_bg = NumUnit.initImage(bg.x, bg.y + 40, LotteryConst.res_reward_frame, this);
        var reward_txt = NumUnit.initLabel(bg.x, reward_bg.y - 70, this, 22, item);
        reward_txt.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        reward_txt.setDimensions(cc.size(290, 0));

        if(icon){
            icon.setScale(0.7);
            icon.setPosition(reward_bg.x, reward_bg.y);
            this.addChild(icon);
        }
    }
});