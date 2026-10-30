/**
 * Created by chen36 on 2015/2/3.
 *
 * "抽奖-中奖界面"
 */
var LotteryRewardViewX10 = BaseLayer.extend({

    ctor : function (rewardList) {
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

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.Lottery_reward_bg2, this);

        NumUnit.initImage(bg.x, bg.y + 190, LotteryConst.res_lottery_title_bg, this);
        NumUnit.initImage(bg.x, bg.y + 230, LotteryConst.res_lottery_gxzj, this);

        var count = rewardList.length;
        for(var i = 0; i < count; i++){
            var reward = rewardList[i];
            var itemCell = this.createItem(reward.icon, reward.item);
            itemCell.setPosition(180 + (i % 5) * 100, 170 + Math.floor(i/5) * 110);
            bg.addChild(itemCell)
        }



        var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        btn.setPosition(bg.width/2, 70);
        NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, 28, LANSTR.confirm);
        var menu = cc.Menu.create(btn);
        menu.setPosition(0, 0);
        bg.addChild(menu);
    },

    createItem: function(icon, item)
    {
        var node = cc.Node.create();
        var reward_bg = NumUnit.initImage(0, 0, LotteryConst.res_reward_frame, node);

        if(icon){
            icon.setScale(0.7);
            icon.setPosition(reward_bg.x, reward_bg.y);
            node.addChild(icon);
        }

        return node;
    }
});