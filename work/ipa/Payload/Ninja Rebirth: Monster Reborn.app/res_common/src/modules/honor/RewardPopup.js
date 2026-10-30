/**
 * Created by Administrator on 2014/6/12.
 */

var RewardPopup = BaseLayer.extend({

    _func: null,

    ctor: function(data, func) {
        this._super();
        this._func = func;

        NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.mission_popup, this);
        NumUnit.initLabel(WINSIZE.width / 2, WINSIZE.height / 2 + 80, this, 28, LANSTR.RewardPopup_wancheng + data.config.name, gameColor.gold);
        NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2 + 12, resPlist.mission_popup_floor, this);

        var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        btn.setPosition(WINSIZE.width / 2, WINSIZE.height / 2 - 70);
        this.addChild(btn);
        NumUnit.initLabelYellow(btn.x, btn.y, this, 30, LANSTR.RewardPopup_sure);

        var len = data.rewards.length;
        if (len <= 0)
            return;
        for (var i = 0; i < len; i++)
        {
            var icon = TaskReward.getIcon(WINSIZE.width / 2 - 40 - 90 * (len - 1) + 180 * i, WINSIZE.height / 2 + 12, this, data.rewards[i], 1);
            if (data.id == Mission.TYPE_VIP)
                NumUnit.initLabel(icon.x + 35, icon.y, this, 28, "×" + (data.rewards[i].amount + Math.max(gamePlayer.vip_lv - 1, 0) * 10), gameColor.gold, null, 0, 0, 0);
            else
                NumUnit.initLabel(icon.x + 35, icon.y, this, 28, "×" + data.rewards[i].amount, gameColor.gold, null, 0, 0, 0);
        }
    },

    onClose: function() {
        if (this._func)
            this._func();
        EventDispatcher.shared().dispatchEvent(EventConst.getHonorReward);
        this._super();
    }
});


var TaskReward = {
    TYPE_ITEM: 1,         // 道具
    TYPE_EQUIP: 2,        // 忍术（装备）
    TYPE_TEAM_EXP: 3,     // 小队EXP
    TYPE_GOLD: 4,         // 金币
    TYPE_STONE: 5,        // 钻石
    TYPE_SOUL: 6,         // 英雄魂魄
    TYPE_EQUIP_DEBRIS: 7, // 忍术碎片
    TYPE_SP: 8,            // 体力
    TYPE_GROUP_COIN: 9,   // 工会货币
    TYPE_VIP_EXP: 10      // vip 经验
};

/**
 *  返回图片大小相同
 * @returns {Image}
 */
TaskReward.getIcon = function(xx, yy, targe, reward, scale) {
    var type = reward.item_type;
    var id = reward.item_id;
    if (!scale)
        scale = 1;

    var texture = "";
    var img = null;

    switch (type)
    {
        case TaskReward.TYPE_ITEM:
            img = NumUnit.initImageTwo(xx, yy, "#item_" + Config.item[id].icon_id + ".jpg", "#item_frame_" + Config.item[id].quality + ".png", targe);
            img.scaleX = img.scaleY = 0.62 * scale;
            return img;
            break;
        case TaskReward.TYPE_EQUIP:
            img = NumUnit.initImageTwo(xx, yy, "#equip_" + Config.equip[id].img_id + ".jpg", "#item_frame_" + Config.equip[id].quality + ".png", targe);
            img.scaleX = img.scaleY = 0.62 * scale;
            return img;
        case TaskReward.TYPE_TEAM_EXP:
            texture = UiRes.icon_exp;
            break;
        case TaskReward.TYPE_GOLD:
            texture = UiRes.icon_gold;
            break;
        case TaskReward.TYPE_STONE:
            texture = UiRes.icon_money;
            break;
        case TaskReward.TYPE_SOUL:
            img = NumUnit.initClippingImage(xx, yy, "#head_" + Config.item[id].icon_id + ".jpg", "#bag_hun_iconlevel_" + Config.item[id].quality + ".png", UiRes.hun_mask, targe);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
            img.scaleX = img.scaleY = 0.56 * scale;
            return img;
        case TaskReward.TYPE_EQUIP_DEBRIS:
            img = NumUnit.initClippingImage(xx, yy, "#equip_" + Config.equip[id].img_id + ".jpg", "#item_frame_" + Config.equip[id].quality + ".png", UiRes.hun_mask, targe);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
            img.scaleX = img.scaleY = 0.62 * scale;
            return img;
        case TaskReward.TYPE_SP:
            texture = UiRes.icon_food;
            break;
        case TaskReward.TYPE_VIP_EXP:
            texture = res.icon_vipexp;
            break;
        default:
            texture = UiRes.icon_gold;
            break;
    }

    img = NumUnit.initImage(xx, yy, texture, targe);
    img.scaleX = img.scaleY = scale;
    return img;
};

/**
 *  返回图片大小相同(星级奖励用)
 * @returns {Image}
 */
TaskReward.getIconByMapReward = function(xx, yy, target, reward, scale) {
    var type = reward.item_type;
    var id = reward.item_id;
    if (!scale)
        scale = 1;

    var texture = "";
    var img = null;

    switch (type)
    {
        case TaskReward.TYPE_ITEM:
            img = NumUnit.initImageTwo(xx, yy, "#item_" + Config.item[id].icon_id + ".jpg", "#item_frame_" + Config.item[id].quality + ".png", target);
            img.scaleX = img.scaleY = scale;
            return img;
        case TaskReward.TYPE_EQUIP:
            img = NumUnit.initImageTwo(xx, yy, "#equip_" + Config.equip[id].img_id + ".jpg", "#item_frame_" + Config.equip[id].quality + ".png", target);
            img.scaleX = img.scaleY = scale;
            return img;
        case TaskReward.TYPE_TEAM_EXP:
            texture = UiRes.icon_exp;
            break;
        case TaskReward.TYPE_GOLD:
            texture = UiRes.icon_gold_big;
            break;
        case TaskReward.TYPE_STONE:
            texture = UiRes.icon_stone_big;
            break;
        case TaskReward.TYPE_SOUL:
            img = NumUnit.initClippingImage(xx, yy, "#head_" + Config.item[id].icon_id + ".jpg", "#bag_hun_iconlevel_" + Config.item[id].quality + ".png", UiRes.hun_mask, target);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
            img.scaleX = img.scaleY = scale;
            return img;
        case TaskReward.TYPE_EQUIP_DEBRIS:
            img = NumUnit.initClippingImage(xx, yy, "#equip_" + Config.equip[id].img_id + ".jpg", "#item_frame_" + Config.equip[id].quality + ".png", UiRes.hun_mask, target);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
            img.scaleX = img.scaleY = scale;
            return img;
        case TaskReward.TYPE_SP:
            texture = UiRes.icon_sp_big;
            break;
        case TaskReward.TYPE_VIP_EXP:
            texture = UiRes.icon_exp_big;
            break;
        default:
            texture = UiRes.icon_gold_big;
            break;
    }

    img = NumUnit.initImageTwo(xx, yy, texture, "#item_frame_4.png", target);
    img.scaleX = img.scaleY = scale;
    return img;
};

/**
 *  创建图片 并返回对应物品 属性与图片
 * @param data
 * @returns {Array}
 */
TaskReward.addAndGetItem = function(data, xx, yy, targe, scale) {
    var img = null;
    var item = {};
    if (!scale)
        scale = 1;

    switch (data.item_type)
    {
        case TaskReward.TYPE_ITEM:
            item = Config.item[data.item_id];
            img = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", targe, 1);
            break;
        case TaskReward.TYPE_EQUIP:
            item = Config.equip[data.item_id];
            img = NumUnit.initImageTwo(xx, yy, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", targe, 1);
            break;
        case TaskReward.TYPE_TEAM_EXP:
            item.intro = LANSTR.RewardPopup_taskreward01;
            item.intro2 = "";
            img = NumUnit.initImage(xx, yy, UiRes.icon_exp, targe, 1);
            break;
        case TaskReward.TYPE_GOLD:
            item.intro = LANSTR.RewardPopup_taskreward02;
            item.intro2 = "";
            img = NumUnit.initImage(xx, yy, UiRes.icon_gold, targe, 1);
            break;
        case TaskReward.TYPE_STONE:
            item.intro = LANSTR.RewardPopup_taskreward03;
            item.intro2 = "";
            img = NumUnit.initImage(xx, yy, UiRes.icon_money, targe, 1);
            break;
        case TaskReward.TYPE_SOUL:
            item = Config.item[data.item_id];
            img = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, targe, 1);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
            break;
        case TaskReward.TYPE_EQUIP_DEBRIS:
            item = Config.item[data.item_id];
            img = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, targe, 1);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
            break;
        case TaskReward.TYPE_SP:
            item.intro = LANSTR.RewardPopup_taskreward04;
            item.intro2 = "";
            img = NumUnit.initImage(xx, yy, UiRes.icon_food, targe, 1);
            break;
        case TaskReward.TYPE_VIP_EXP:
            item.intro = LANSTR.VipExp;
            item.intro2 = "";
            img = NumUnit.initImage(xx, yy, res.icon_vipexp, targe, 1);
            break;
    }

    if (img)
        img.scaleX = img.scaleY = scale;

    return [item, img];
};
