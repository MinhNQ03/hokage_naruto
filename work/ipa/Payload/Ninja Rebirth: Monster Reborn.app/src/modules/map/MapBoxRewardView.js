/**
 * Created by chen36 on 2015/5/27.
 *
 * "副本星级奖励--界面"
 */
var MapBoxRewardView = BaseLayer.extend({

    _curBox : null,
    _bg : null,
    _starNum : null,

    ctor : function (curPage, curBox, starNum) {
        this._super();

        this._curBox = curBox;
        this._starNum = starNum;

        var bjgImg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, MapRes.MapBox_bjg, this);
        bjgImg.setScale(4.0);

        var sprite = new cc.Sprite.create();
        sprite.setPosition(WINSIZE.width/2, WINSIZE.height/2);
        this.addChild(sprite);

        var len = 10;
        for(var i = 0; i < len; i++)
        {
            var img = NumUnit.initImage(0, 0, MapRes.MapBox_guangbiao, sprite, null, 0.5, 0);
            img.setOpacity(100);
            img.setRotation(360/len*i);
        }

        var a = cc.RotateBy.create(10.0, 360);
        var action = cc.RepeatForever.create(cc.Sequence.create(a));
        sprite.runAction(action);

        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, MapRes.MapBox_bg, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 20, this._bg.y + this._bg.height/2 - 10, this, this.onClose);

        var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toGetReward, this);
        NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, 28, LANSTR.MapBoxRewardView_get);
        var menu = cc.Menu.create(btn);
        menu.setPosition(this._bg.x, this._bg.y - this._bg.height/2 + 60);
        this.addChild(menu);

        var str = curPage;
        if(curPage < 10)
            str = "0" + curPage;
        var titleImg = NumUnit.initImage(this._bg.x, this._bg.y + this._bg.height/2 - 50, "#star_reward_title_" + str + ".png", this);
        var starNumTxt = NumUnit.initLabel(this._bg.x - 20, titleImg.y - 40, this, 26, curBox.target_count);
        var starImg = NumUnit.initImage(this._bg.x + 20, starNumTxt.y, UiRes.icon_star_light, this);
        starImg.setScale(0.6);

        var rewards = [];
        if(curBox.item1_type > 0) {
            var reward = new HonorReward();
            reward.item_id = curBox.item1_id;
            reward.amount = curBox.item1_count;
            reward.item_type = curBox.item1_type;
            rewards.push(reward);
        }
        if(curBox.item2_type > 0) {
            var reward = new HonorReward();
            reward.item_id = curBox.item2_id;
            reward.amount = curBox.item2_count;
            reward.item_type = curBox.item2_type;
            rewards.push(reward);
        }
        if(curBox.item3_type > 0) {
            var reward = new HonorReward();
            reward.item_id = curBox.item3_id;
            reward.amount = curBox.item_3_count;
            reward.item_type = curBox.item3_type;
            rewards.push(reward);
        }

        for(var i = 0; i < rewards.length; i++) {
            var icon_reward = TaskReward.getIconByMapReward(this._bg.x - 120 + 120 * i, this._bg.y, this, rewards[i], 0.9);
            NumUnit.initLabel(icon_reward.x, icon_reward.y - 60, this, 24, "×" + rewards[i].amount);
        }
    },

    toGetReward : function () {
        if(this._starNum < this._curBox.target_count) {
            NumUnit.prompts(LANSTR.MapBoxRewardView_wufalingqu);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.ReceiveAchievement, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReceiveAchievement);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            EventDispatcher.shared().dispatchEvent(EventConst.updateMapStarBox, []);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ReceiveAchievement, [this._curBox.id]);
    },

    onExit : function() {
        this._super();
    }
});