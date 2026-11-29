/**
 * Created by Administrator on 2014/6/19.
 *
 * "背包碎片合成"弹窗界面
 */
var BagCompoundPopupLayer = BaseLayer.extend({

    _obj : null,
    _equip : null,

    _comingBg1 : null,
    _comingBg2 : null,

    ctor : function (obj) {
        this._super();
        this.bgTouch = true;

        this._obj = obj;
        this.init_bg();
    },

    init_bg : function () {
        var comingBg = this._comingBg1 = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2 - 30, resPlist.board_explain_hecheng, this, 0);
        NumUnit.initBtnClose(comingBg.x + comingBg.width/2 - 10, comingBg.y + comingBg.height/2 - 10, this, this.onClose, 3);

        var title_equip = NumUnit.initImageTwo(70, comingBg.height - 45, "#equip_" + this._obj.config.icon_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", comingBg);
        title_equip.scale = 0.57;
        NumUnit.initImage(title_equip.x, title_equip.y - 14, resPlist.frame_point, comingBg, 1);

        this._equip = Config.equip[this._obj.config.merge_id];
        var equip_name = NumUnit.initLabel(comingBg.width/2, comingBg.height - 125, comingBg, Cache.languageConfig.EquipView_comingNameSize, this._equip.name, cc.color.RED, null, 250);
        equip_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var targe_img = NumUnit.initImageTwo(comingBg.width/2, 330, "#equip_" + this._obj.config.icon_id + ".jpg", "#item_frame_" + this._obj.config.quality + ".png", comingBg);
        targe_img.scale = 0.8;

        NumUnit.initImage(targe_img.x, targe_img.y - 70, resPlist.icon_hecheng, comingBg);

        var img_item = NumUnit.initClippingImage(comingBg.width/2, 200, "#equip_" + this._obj.config.icon_id + ".jpg", null, UiRes.hun_mask, comingBg);
        var btn_item = NumUnit.initButtonUI("#bag_hun_iconlevel_" + this._obj.config.quality + ".png", "#bag_hun_iconlevel_" + this._obj.config.quality + ".png", this.comingItem, this);
        btn_item.scaleX = btn_item.scaleY = 0.6;
        btn_item.setPosition(img_item.x, img_item.y);
        comingBg.addChild(btn_item);
        NumUnit.initImage(20, img_item.height - 20, UiRes.bag_icon_piece, img_item);
        img_item.scaleX = img_item.scaleY = 0.6;

        var num_my = this._obj.amount;
        var txt_my = NumUnit.initLabel(comingBg.width/2, img_item.y - 45, comingBg, 20, num_my, gameColor.orange,null,0,0,1);
        NumUnit.initLabel(comingBg.width/2, txt_my.y, comingBg, 20, "/" + this._equip.forge_amount, gameColor.orange,null,0,0,0);
        if(num_my < this._equip.forge_amount)
            txt_my.color = cc.color.RED;

        // J441: nhãn + số tách 2 label cố định ±50px ⇒ chữ việt dài đè số ("Phí hợp thành500000"). Gộp 1 dòng giữa.
        var cost_gold = NumUnit.initLabel(comingBg.width/2 - 14, 115, comingBg, 22, String(LANSTR.BagCompoundPopupLayer_cost || "").replace(/[:：\s]+$/, "") + ": " +
            String(this._obj.config.item_com_coin || 0).replace(/\B(?=(\d{3})+(?!\d))/g, "."), gameColor.orange);
        var cost_img = NumUnit.initImage(cost_gold.x + cost_gold.getContentSize().width/2 + 18, cost_gold.y, UiRes.icon_gold, comingBg, 0,0);
        cost_img.scaleX = cost_img.scaleY = 0.5;

        // 合成按钮
        var compound_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
            if(num_my >= this._equip.forge_amount) {
              var self = this;
              QtyPicker.compound({ chipId: this._obj.id, per: this._equip.forge_amount, coin: this._obj.config.item_com_coin,
                  name: this._equip.name, send: function(k) {
                // 碎片合成
                EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.UseItem);
                EventDispatcher.shared().addListener(SVRCMD.UseItem,function(cmd,data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseItem);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode) {
                        return;
                    }

                    num_my = gamePlayer.findItemNum(this._obj.id);
                    txt_my.setString(num_my);
                    if(num_my < this._equip.forge_amount)
                        txt_my.color = cc.color.RED;
                }, self);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.UseItem, [self._obj.id, 0, k]);
              } });
            } else {
                NumUnit.prompts(LANSTR.BagCompoundPopupLayer_notcompound);
            }
        }, this);

        compound_btn.setPosition(comingBg.width / 2, 50);
        comingBg.addChild(compound_btn);
        NumUnit.initLabelYellow(compound_btn.x, compound_btn.y, comingBg, 30, LANSTR.BagCompoundPopupLayer_compound);
    },

    // 查看碎片来源
    comingItem:function() {
        var comingBg = this._comingBg2 = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2 - 30, resPlist.board_explain_from, this, 1);

        var title_equip = NumUnit.initImage(70, comingBg.height - 45, "#equip_" + this._equip.img_id + ".jpg", comingBg);
        title_equip.scale = 0.57;
        var title_btn = NumUnit.initButtonUI("#item_frame_" + this._equip.quality + ".png", "#item_frame_" + this._equip.quality + ".png", function() {
            comingBg.removeFromParent();
            comingBg = null;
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
        NumUnit.initLabel(img_equip.x + 40, img_equip.y, comingBg, 26, LANSTR.BagCompoundPopupLayer_tujing, gameColor.orange,null,0,0,0);

        var back_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
            comingBg.removeFromParent();
            comingBg = null;
        }, this);

        back_btn.setPosition(comingBg.width / 2, 50);
        comingBg.addChild(back_btn);
        NumUnit.initLabelYellow(back_btn.x, back_btn.y, comingBg, 30, LANSTR.BagCompoundPopupLayer_back);

        var item = gamePlayer.findItem(this._equip.forge_id);
        this.initScroll(comingBg, item);
    },

    initScroll:function(bg, equip) {
        var IDs = equip.drop_chapters.split("/");


        if(IDs[0] == 0) {
            NumUnit.initLabel(bg.width/2, bg.height/2, bg, 26, LANSTR.BagCompoundPopupLayer_notdrop, gameColor.orange);
            return ;
        }
        var chapters = [];
        for(var i in IDs) {
            chapters.push(Config.chapter[IDs[i]]);
        }
        var len = chapters.length;
        if(len <= 0)
            return ;

        var scroll_height = bg.height - 300
        var all_height = 80 * len    // 全部 head 的总高度
        if(all_height < scroll_height)
            all_height = scroll_height;


        // 创建滚动条
        var scrollView = ccui.ScrollView.create();


        for(var i in chapters) {
            var item = new ComingItemRender(chapters[i], this);
            item.setPosition(bg.width/2, all_height - i*80 - item.height / 2 + 5);
            scrollView.addChild(item);
        }

        // 设置滑动方向
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        scrollView.setSize(cc.size(bg.width, scroll_height));
        // 总区域大小
        scrollView.setInnerContainerSize(cc.size(bg.width, all_height));
        scrollView.setPosition(0, 85);
        bg.addChild(scrollView)

        // for(var i in chapters) {
        //     var item = new ComingItemRender(chapters[i], this);
        //     item.setPosition(bg.width/2, 280 - i*80);
        //     bg.addChild(item);
        // }
    },

    onExit : function() {
        if(this._comingBg1)
            cc.eventManager.removeListeners(this._comingBg1);
        if(this._comingBg2)
            cc.eventManager.removeListeners(this._comingBg2);
        this._super();
    }
});
