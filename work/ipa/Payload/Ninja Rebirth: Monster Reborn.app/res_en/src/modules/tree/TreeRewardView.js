/**
 * Created by chen36 on 2015/3/4.
 *
 * "摇钱树奖励界面"
 */
var TreeRewardView = BaseLayer.extend({
    
    ctor : function (data, item) {
        this._super();

        var bjgImg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, TreeRes.tree_bjg, this);
        bjgImg.setScale(4.0);

        var sprite = new cc.Sprite.create();
        sprite.setPosition(WINSIZE.width/2, WINSIZE.height/2);
        this.addChild(sprite);

        var len = 10;
        for(var i = 0; i < len; i++)
        {
            var img = NumUnit.initImage(0, 0, TreeRes.tree_guangbiao, sprite, null, 0.5, 0);
            img.setOpacity(100);
            img.setRotation(360/len*i);
        }

        var a = cc.RotateBy.create(10.0, 360);
        var action = cc.RepeatForever.create(cc.Sequence.create(a));
        sprite.runAction(action);

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, TreeRes.tree_reward_bg, this);

        NumUnit.initImage(bg.x, bg.y + 130, TreeRes.tree_title_bg, this);
        NumUnit.initImage(bg.x, bg.y + 170, TreeRes.tree_gxzj, this);

        var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        btn.setPosition(bg.x, bg.y - 80);
        NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, 28, LANSTR.confirm);
        var menu = cc.Menu.create(btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        var reward_bg = NumUnit.initImage(bg.x, bg.y + 40, TreeRes.tree_reward_frame, this);
        var reward_txt = NumUnit.initLabel(bg.x, reward_bg.y - 70, this, 22, item + "x" + (data.item_amount || ""));
        reward_txt.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        reward_txt.setDimensions(cc.size(290, 0));

        if(data){
            var rewardIcon = this.getRewardIcon(data);
            rewardIcon.setScale(0.68);
            rewardIcon.setPosition(reward_bg.x, reward_bg.y);
            this.addChild(rewardIcon);
        }
    },

    /**
     * 获取奖励icon
     * @param reward
     * @returns {cc.Sprite}
     */
    getRewardIcon: function (reward) {
        var iconImg = null;
        var rewardSprite= cc.Sprite.create();
        switch (reward.item_type){
            case ActiveItem.TYPE_ITEM:
                var item = Config.item[reward.item_id];
                iconImg = NumUnit.getIconImageByData(item);
                rewardSprite.addChild(iconImg);
                PromptBoxManager.instance().addPrompBoxToTarget(rewardSprite, item);
                break;
            case ActiveItem.TYPE_EQUIP:
                var equip = Config.equip[reward.item_id];
                iconImg = NumUnit.getIconImageByData(equip);
                rewardSprite.addChild(iconImg);
                PromptBoxManager.instance().addPrompBoxToTarget(rewardSprite, equip);
                break;
            case ActiveItem.TYPE_GOLD:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), rewardSprite);
                break;
            case ActiveItem.TYPE_STONE:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), rewardSprite);
                break;
            case ActiveItem.TYPE_SP:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), rewardSprite);
                break;
            case ActiveItem.TYPE_PK:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), rewardSprite);
                break;
            case ActiveItem.TYPE_PK2:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), rewardSprite);
                break;
            case ActiveItem.TYPE_WORLD:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), rewardSprite);
                break;
            case ActiveItem.TYPE_UNION:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION), rewardSprite);
                break;
            case ActiveItem.TYPE_TEAMEXP:
                iconImg = NumUnit.initImage(0, 0, UiRes.icon_exp, rewardSprite);
                break;
        }
        // 数量
        if(iconImg && reward.item_amount){
            NumUnit.initLabelBlack(iconImg.x+10, -34, rewardSprite, 24, "×" + reward.item_amount, cc.color.WHITE);
        }
        return rewardSprite;
    },
});