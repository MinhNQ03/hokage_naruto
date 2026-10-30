/**
 * Created by chen36 on 2015/5/5.
 *
 * "宝箱奖励界面"
 */
var NOEndRewardView = BaseLayer.extend({

    ctor : function (data) {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 480, 300, this, 2);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        title_floor.setScaleX(0.6);
        var zs_left = NumUnit.initImage(title_floor.x - 160, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 160, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 30, this, 30, LANSTR.LostTowerRewardView_get);

        var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        btn.setPosition(bg.x, bg.y - bg.height/2 + 50);
        NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, 28, LANSTR.LostTowerRewardView_sure);
        var menu = cc.Menu.create(btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        if(!data)
            return ;

        var reward = [];
        for (var id in data)
        {
            reward.push(data[id]);
        }

        var len = reward.length;
        var xx = bg.width/2 - 60*(len-1); 
        var yy = bg.height/2;

        for(var id in reward) {
            var item = new GiftItem(reward[id]);
            item.setPosition(xx, yy);
            bg.addChild(item, 1);
            xx += 120;
        }

        // var item = null;
        // var xx = bg.width / 2;
        // var yy = bg.height / 2 + 30;
        // if(data.type == BOXDROPTYPE_ITEM) {            // 道具
        //     item = Config.item[data.item_id];
        //     NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", bg);
        // } else if(data.type == BOXDROPTYPE_SOUL) {     // 英雄魂魄
        //     item = Config.item[data.item_id];
        //     NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg);
        // } else if(data.type == BOXDROPTYPE_CHIP) {     // 忍术碎片
        //     item = Config.item[data.item_id];
        //     NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg);
        // } else if(data.type == BOXDROPTYPE_EQUIP) {    // 忍术（装备）
        //     item = Config.equip[data.item_id];
        //     NumUnit.initImageTwo(xx, yy, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", bg);
        // }

        // NumUnit.initLabel(xx, 100, bg, 24, item.name + " ×" + data.amount);
    }
});