/**
 * Created by Administrator on 2014/7/11.
 */

var PkExplain = BaseLayer.extend({

    _bg : null,

    ctor: function (rank) {
        this._super();

        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 180, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 180, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, LANSTR.PkExplain_pkexplain, cc.color.YELLOW);

        var reward = null;
        var str_rank = "";
        for(var i in Config.pkReward) {
            var pkReward = Config.pkReward[i];
            if(rank <= pkReward.rank_end && rank >= pkReward.rank_start) {
                reward = Config.box_drop[pkReward.box_id];
                if(pkReward.rank_end == pkReward.rank_start) {
                    str_rank = LANSTR.PkExplain_keep + rank + LANSTR.PkExplain_getreward;
                } else {
                    str_rank = LANSTR.PkExplain_keep + pkReward.rank_start + LANSTR.PkExplain_zhidi + pkReward.rank_end + LANSTR.PkExplain_getreward;
                }
                break ;
            }
        }

        var intro1 = NumUnit.initLabel(40, bg.height - 80, bg, 24, str_rank, null, null, 0,0,0,1);

        var xx = 40;
        var yy = bg.height - 135;
        var item = null;
        var equip = null;
        var dropImg = null;

        for(var id in reward) {
            var scale = 0.4;
            if(reward[id].type == BOXDROPTYPE_GOLD)          // 金币
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), bg, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(reward[id].type == BOXDROPTYPE_COIN)     // 钻石
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), bg, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(reward[id].type == BOXDROPTYPE_PK)       // 竞技场点数
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), bg, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.8;
            }
            else if(reward[id].type == BOXDROPTYPE_ITEM)     // 道具
            {
                item = Config.item[reward[id].item_id];
                dropImg = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", bg, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale;
            }
            else if(reward[id].type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
            {
                equip = Config.equip[reward[id].item_id];
                dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", bg, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale;
            }
            else if(reward[id].type == BOXDROPTYPE_SOUL)     // 英雄魂魄
            {
                item = Config.item[reward[id].item_id];
                dropImg = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg, 0,0);
                NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
                dropImg.scaleX = dropImg.scaleY = scale;
            }
            else if(reward[id].type == BOXDROPTYPE_CHIP)     // 忍术碎片
            {
                item = Config.item[reward[id].item_id];
                dropImg = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg, 0,0);
                NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
                dropImg.scaleX = dropImg.scaleY = scale;
            }

            var txt_amount = NumUnit.initLabel(dropImg.x + 40, dropImg.y, bg, 22, "×" + reward[id].amount, gameColor.orange, null, 0,0,0);
            xx = xx + dropImg.width*scale + txt_amount.getContentSize().width + 15;
        }

        var intro2 = NumUnit.initLabel(40, bg.height - 165, bg, 24, LANSTR.PkExplain_pkintro2, null, null, 0,0,0,1);
        var intro3 = NumUnit.initLabel(40, bg.height - 195, bg, 22, LANSTR.PkExplain_pkintro3, gameColor.orange, null, 0,0,0,1);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});