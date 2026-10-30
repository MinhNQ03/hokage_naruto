/**
 * Created by WHK on 2016/6/22.
 */

var ShopBoRenReward = BaseLayer.extend({

    _bg: null,
    _box: null,
    _had: 0,

    ctor: function (drop_id) {
        this._super();
        this.bgTouch = true;

        var drop_item = Config.box_drop_item[drop_id];
        var item = null;
        if(drop_item) {
            item = Config.item[drop_item.item_id];
        }

        if(!item) {
            NumUnit.prompts(LANSTR.ShopNinja_nonereward);
            return ;
        }

        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.awaken_task_bg, this);
        var img = null
        if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
        {
            img = NumUnit.initClippingImage(bg.width/2 - 70, bg.height - 70, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg);
        }
        else if(item.item_type == ITEMTYPE_CHIP)    // 忍术碎片
        {
            img = NumUnit.initClippingImage(bg.width/2 - 70, bg.height - 70, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg);
        }
        else if(item.item_type == ITEMTYPE_HEROHEAD)
        {
            img = NumUnit.initImageTwo(bg.width/2 - 70, bg.height - 70, "#head_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", bg);
        }
        else    // 道具
        {
            img = NumUnit.initImageTwo(bg.width/2 - 70, bg.height - 70, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", bg);
        }

        img.setScale(0.9);
        var txt_name = NumUnit.initLabel(bg.width / 2 - 5, bg.height - 95, bg, 24, item.name + "×" + drop_item.amount, null, null, 0, 0, 0);
        txt_name.x = bg.width / 2 - (txt_name.width - img.width * 0.9) / 2;
        img.x = txt_name.x - img.width / 2;

        NumUnit.initLabel(bg.width / 2, 50, bg, 30, LANSTR.ShopNinja_otherreward);
    }
});