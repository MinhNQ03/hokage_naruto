/**
 * Created by Administrator on 2014/8/13.
 */
var ExchangeRewardView = BaseLayer.extend({

    _itemArr : null,
    _title : "",
    _need_name : "",
    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

    ctor : function(arr, title, need_name) {
        this._super();

        this._itemArr = arr;
        this._title = title;
        this._need_name = need_name;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.change_frame, this);

        var txt_title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 25, this, 28, this._title, gameColor.orange, null, 0,0,0.5,1);
        txt_title.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        sure_btn.setPosition(bg.x, bg.y - bg.height/2 + 70);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 24, LANSTR.ExchangeRewardView_sure);
        var menu = cc.Menu.create(sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        this.scroll_W = bg.width - 60;
        this.scroll_H = bg.height - 240;

        var scrollView = ccui.ScrollView.create();
        scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        var need_len = 0;
        var xiaohao,items_name, txt_get;
        if(this._need_name) {
            xiaohao = NumUnit.initLabel(20, 0, null, 24, LANSTR.ExchangeRewardView_xiaohao, gameColor.orange, null, 0,0,0,1);
            items_name = NumUnit.initLabel(xiaohao.x + xiaohao.width, 0, null, 24, this._need_name, null, null, this.scroll_W - xiaohao.width - 30, 0, 0, 1);
            txt_get = NumUnit.initLabel(20, 0, null, 24, LANSTR.ExchangeRewardView_get, gameColor.orange, null, 0,0,0,1);
            need_len = items_name.height + 30;
        }

        var len = this._itemArr.length;
        var all_height = 45 * len + need_len;
        if(all_height < this.scroll_H)
            all_height = this.scroll_H;

        var xx = 40;
        var yy = all_height - need_len - 20;
        var item = null;
        var equip = null;
        var dropImg = null;

        if(this._need_name) {
            xiaohao.y = all_height;
            items_name.y = all_height;
            txt_get.y = all_height - items_name.height;
            scrollView.addChild(xiaohao);
            scrollView.addChild(items_name);
            scrollView.addChild(txt_get);
            xx = 90;
        }

        for(var i in this._itemArr) {
            var scale = 0.4;
            if(this._itemArr[i].type == ActiveItem.TYPE_ITEM)
            {
                item = Config.item[this._itemArr[i].item_id];
                if(!item)
                    continue ;
                if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
                {
                    dropImg = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                    NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
                }
                else if(item.item_type == ITEMTYPE_CHIP)    // 忍术碎片
                {
                    dropImg = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                    NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
                }
                else if(item.item_type == ITEMTYPE_HEROHEAD)
                {
                    dropImg = NumUnit.initImageTwo(xx, yy, "#head_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", scrollView, 0,0);
                }
                else    // 道具
                {
                    dropImg = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", scrollView, 0,0);
                }
                dropImg.scaleX = dropImg.scaleY = scale;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_EQUIP)    // 忍术（装备）
            {
                equip = Config.equip[this._itemArr[i].item_id];
                if(!equip)
                    continue ;
                dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_GOLD)     // 金币
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_STONE)    // 钻石
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_SP)        // 体力
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_PK)     // 普通竞技点
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_PK2)     // 影之竞技点
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_WORLD)     // 忍界点
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.6;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_UNION)     // 公会点
            {
                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.7;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_TEAMEXP)     // 小队经验
            {
                dropImg = NumUnit.initImage(xx, yy, UiRes.icon_exp, scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale = 0.55;
            }
            else if(this._itemArr[i].type == ActiveItem.TYPE_NINJA_TOOL)     // 忍具
            {
                itemData = Config.ninja_tool[this._itemArr[i].item_id];
                if(!itemData)
                    continue ;
                dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = scale;
            }

            // 数量
            NumUnit.initLabel(dropImg.x + 45, dropImg.y, scrollView, 22, "×" + this._itemArr[i].amount, gameColor.orange, null, 0,0,0);
            yy -= 45;
        }

        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_height));
        scrollView.setPosition(cc.p(bg.x - this.scroll_W/2, bg.y - this.scroll_H/2));
        this.addChild(scrollView);
    }
});
