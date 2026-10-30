/**
 * Created by WHK on 2016/1/23.
 */

var LvGiftView = BaseLayer.extend({

    _data: null,
    _canGet: false,  // 可以领取

    ctor: function (data, canget) {
        this._super();

        this._data = data;
        this._canGet = canget;

        this.initBg();
    },

    initBg: function () {
        var bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.lvup_popup, this);
        var intro_bg = NumUnit.initImage(bg.width/2, bg.height - 40, MapRes.intro_bg, bg);
        intro_bg.setScaleX(0.58);
        NumUnit.initImage(intro_bg.x, intro_bg.y - 2, resPlist.lvup_title, bg, 1);

        NumUnit.initBtnClose(bg.width - 10, bg.height - 10, bg, this.onClose, 2, this);

        var btn_get = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toget, this);
        btn_get.setPosition(bg.width / 2, 50);
        NumUnit.initLabelWithStrParser(btn_get.width/2, btn_get.height/2, btn_get,LANSTR.GiftView_getnow,null,null, null, null,null,null, null,gameColor.btn_yellow,3);

        var menu = cc.Menu.create(btn_get);
        menu.setPosition(0,0);
        bg.addChild(menu);


        // 奖励
        NumUnit.initLabel(30, bg.height - 85, bg, 24, cc.formatStr(LANSTR.GiftView_golvget, this._data.lv), null, null, 0, 0, 0);

        if(this._data.sp > 0) {
            var icon_exp = NumUnit.initImage(bg.width / 2 - 90, bg.height / 2 + 10, UiRes.icon_exp, bg);
            var txt_1 = NumUnit.initLabel(icon_exp.x, icon_exp.y - 55, bg, 20, LANSTR.GiftView_teamexp + "×" + this._data.exp, null, null, 180, 25);
            txt_1.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

            var icon_sp = NumUnit.initImage(bg.width / 2 + 90, bg.height / 2 + 10, UiRes.icon_food, bg);
            var txt_2 = NumUnit.initLabel(icon_sp.x, icon_sp.y - 55, bg, 20, LANSTR.sp + "×" + this._data.sp, null, null, 180, 25);
            txt_2.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        } else {
            var icon_exp = NumUnit.initImage(bg.width / 2 - 150, bg.height / 2 + 10, UiRes.icon_exp, bg);
            var txt_1 = NumUnit.initLabel(icon_exp.x, icon_exp.y - 55, bg, 20, LANSTR.GiftView_teamexp + "×" + this._data.exp, null, null, 150, 25);
            txt_1.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

            var dropImg = null;
            var scale = 0.7;
            var itemCount = 0;
            for(var k = 1; k <= 2; k++) {
                var item = Config.item[this._data["item_id_" + k]];
                var xx = bg.width / 2 + 150 * (k - 1);
                var yy = bg.height / 2 + 10;
                if (item) {
                    itemCount = itemCount + 1;
                    if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
                    {
                        dropImg = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg);
                        NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
                    }
                    else if(item.item_type == ITEMTYPE_CHIP)    // 忍术碎片
                    {
                        dropImg = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, bg);
                        NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
                    }
                    else    // 道具
                    {
                        dropImg = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", bg);
                    }

                    dropImg.scale = scale;
                    var txt_2 = NumUnit.initLabel(dropImg.x, dropImg.y - 55, bg, 20, item.name + "×" + this._data["item_amount_" + k], null, null, 150, 25);
                    txt_2.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
                }
            }

            if (itemCount <= 0) {
                // 没有道具奖励
                // 设置经验显示居中
                icon_exp.x = bg.width / 2;
                txt_1.x = bg.width / 2;
            }
        }
    },

    // 领取
    toget: function () {
        if(!this._canGet) {
            NumUnit.prompts(LANSTR.error_18003);
            return ;
        }

        EventDispatcher.shared().addListener(SVRCMD.GetLvReward, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.onClose();

            Netty.shared().sendPackage(SVRCMD.GetLvRewardInfo, []);  // 刷新礼包可领取
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetLvReward, [this._data.id]);
    },

    onClose: function () {
        this._super();
        gamePlayer.lvCanOpen = true;
    }
});
