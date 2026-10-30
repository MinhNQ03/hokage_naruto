/**
 * Created by chen36 on 2015/8/28.
 *
 * "觉醒装备-主界面"
 */
var AwakenEquipView = BaseLayer.extend({

    _equip : null,
    _forge_item : null,
    _num_my : null,
    _txt_my : null,

    ctor : function (equip) {
        this._super();

        this._equip = equip;

        this.init_bg();
    },

    init_bg : function () {
        var comingBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.board_explain_hecheng, this, 0);
        NumUnit.initBtnClose(comingBg.x + comingBg.width/2, comingBg.y + comingBg.height/2, this, this.onClose, 2);

        var title_equip = NumUnit.initImageTwo(70, comingBg.height - 45, "#equip_" + this._equip.img_id + ".jpg", "#item_frame_" + this._equip.quality + ".png", comingBg);
        title_equip.scale = 0.57;
        NumUnit.initImage(title_equip.x, title_equip.y - 14, resPlist.frame_point, comingBg, 1);

        var equip_name = NumUnit.initLabel(comingBg.width/2, comingBg.height - 125, comingBg, Cache.languageConfig.EquipView_comingNameSize, this._equip.name, cc.color.RED, null, 250);
        equip_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var targe_img = NumUnit.initImageTwo(comingBg.width/2, 330, "#equip_" + this._equip.img_id + ".jpg", "#item_frame_" + this._equip.quality + ".png", comingBg);
        targe_img.scale = 0.8;

        NumUnit.initImage(targe_img.x, targe_img.y - 70, resPlist.icon_hecheng, comingBg);

        this._forge_item = Config.item[this._equip.forge_id];
        if(!this._forge_item)
            return ;
        var img_item = NumUnit.initClippingImage(comingBg.width/2, 200, "#equip_" + this._forge_item.icon_id + ".jpg", null, UiRes.hun_mask, comingBg);
        var btn_item = NumUnit.initButtonUI("#bag_hun_iconlevel_" + this._equip.quality + ".png", "#bag_hun_iconlevel_" + this._equip.quality + ".png", this.comingItem, this);
        btn_item.scaleX = btn_item.scaleY = 0.6;
        btn_item.setPosition(img_item.x, img_item.y);
        comingBg.addChild(btn_item);
        NumUnit.initImage(20, img_item.height - 20, UiRes.bag_icon_piece, img_item);
        img_item.scaleX = img_item.scaleY = 0.6;

        this._num_my = gamePlayer.findItemNum(this._forge_item.id);
        this._txt_my = NumUnit.initLabel(comingBg.width/2, img_item.y - 45, comingBg, 20, this._num_my, gameColor.orange,null,0,0,1);
        NumUnit.initLabel(comingBg.width/2, this._txt_my.y, comingBg, 20, "/" + this._equip.forge_amount, gameColor.orange,null,0,0,0);
        if(this._num_my < this._equip.forge_amount)
            this._txt_my.color = cc.color.RED;

        NumUnit.initLabel(comingBg.width/2 - 50, 115, comingBg, 22, LANSTR.EquipView_hechenghuafei, gameColor.orange);
        var cost_gold = NumUnit.initLabel(comingBg.width/2 + 50, 115, comingBg, 22, this._forge_item.item_com_coin, gameColor.orange);
        var cost_img = NumUnit.initImage(cost_gold.x + cost_gold.getContentSize().width/2 + 5, cost_gold.y, UiRes.icon_gold, comingBg, 0,0);
        cost_img.scaleX = cost_img.scaleY = 0.5;

        // 合成按钮
        var compound_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
            if(this._num_my >= this._equip.forge_amount) {
                // 碎片合成
                EventDispatcher.shared().addListener(SVRCMD.UseItem,function(cmd,data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseItem);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode) {
                        return;
                    }

                    // 合成成功，改变信息
                    NumUnit.prompts(LANSTR.EquipView_hechengsuccess);
                    this._num_my = gamePlayer.findItemNum(this._forge_item.id);
                    this._txt_my.setString(this._num_my);
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.UseItem, [this._forge_item.id, 0,0]);
            } else {
                NumUnit.prompts(LANSTR.EquipView_nothecheng);
            }
        }, this);

        compound_btn.setPosition(comingBg.width / 2, 50);
        comingBg.addChild(compound_btn);
        NumUnit.initLabelYellow(compound_btn.x, compound_btn.y, comingBg, 30, LANSTR.EquipView_hecheng);

    },

    // 查看碎片来源
    comingItem:function() {
        var comingBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.board_explain_from, this, 1);

        var title_equip = NumUnit.initImage(70, comingBg.height - 45, "#equip_" + this._equip.img_id + ".jpg", comingBg);
        title_equip.scale = 0.57;
        var title_btn = NumUnit.initButtonUI("#item_frame_" + this._equip.quality + ".png", "#item_frame_" + this._equip.quality + ".png", function() {
            comingBg.removeFromParent();
            comingBg = null;
            this._num_my = gamePlayer.findItemNum(this._forge_item.id);
            this._txt_my.setString(this._num_my);
        }, this);
        title_btn.scale = 0.57;
        title_btn.setPosition(title_equip.x, title_equip.y);
        comingBg.addChild(title_btn, 1);

        NumUnit.initImage(title_equip.x + 50, title_equip.y, resPlist.icon_small_arrow, comingBg);
        var title_equip2 = NumUnit.initClippingImage(title_equip.x + 100, title_equip.y, "#equip_" + this._equip.img_id + ".jpg", "#bag_hun_iconlevel_" + this._equip.quality + ".png", UiRes.hun_mask, comingBg);
        NumUnit.initImage(20, title_equip2.height - 20, UiRes.bag_icon_piece, title_equip2);
        title_equip2.scale = 0.58;
        NumUnit.initImage(title_equip2.x, title_equip2.y - 14, resPlist.frame_point, comingBg, 1);

        var equip_name = NumUnit.initLabel(comingBg.width/2, comingBg.height - 125, comingBg, Cache.languageConfig.EquipView_comingNameSize, this._equip.name, cc.color.RED, null, 250);
        equip_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var img_equip = NumUnit.initClippingImage(70, 352, "#equip_" + this._equip.img_id + ".jpg", "#bag_hun_iconlevel_" + this._equip.quality + ".png", UiRes.hun_mask, comingBg);
        NumUnit.initImage(20, img_equip.height - 20, UiRes.bag_icon_piece, img_equip);
        img_equip.scaleX = img_equip.scaleY = 0.65;
        NumUnit.initLabel(img_equip.x + 40, img_equip.y, comingBg, 26, LANSTR.EquipView_huodetujing, gameColor.orange,null,0,0,0);

        NumUnit.initImage(comingBg.width/2, 318, resPlist.hun_coming_line, comingBg, 1);

        var back_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
            comingBg.removeFromParent();
            comingBg = null;
            this._num_my = gamePlayer.findItemNum(this._forge_item.id);
            this._txt_my.setString(this._num_my);
        }, this);

        back_btn.setPosition(comingBg.width / 2, 50);
        comingBg.addChild(back_btn);
        NumUnit.initLabelYellow(back_btn.x, back_btn.y, comingBg, 30, LANSTR.EquipView_back);

        var item = gamePlayer.findItem(this._equip.forge_id);
        this.initScroll(comingBg, item);
    },

    initScroll:function(bg, equip) {
        var IDs = equip.drop_chapters.split("/");

        if(IDs[0] == 0) {
            NumUnit.initLabel(bg.width/2, bg.height/2, bg, 26, LANSTR.EquipView_nonedrop, gameColor.orange);
            return ;
        }
        var chapters = [];
        for(var i in IDs) {
            chapters.push(Config.chapter[IDs[i]]);
        }
        var len = chapters.length;
        if(len <= 0)
            return ;

        for(var i in chapters) {
            var item = new ComingItemRender(chapters[i], this);
            item.setPosition(bg.width/2, 280 - i*77);
            bg.addChild(item);
        }
    },

    updateEquip : function () {

    },

    onExit : function() {
        // 更新觉醒主界面信息
        EventDispatcher.shared().dispatchEvent(EventConst.updateAwakenView);

        this._super();
    }
});