/**
 * Created by Administrator on 2014/5/21.
 *
 * 单件装备详情
 **/
var EquipView = BaseLayer.extend ({

    _equip: null,
    _hero: null,
    _targe:null,
    _callBack:null,
    _equip_num:null, // 装备数量文本
    _index:0,        // 准备位置
    _txt_btn:null,   // 主按钮上文字
    equipBtn: null,  // 装备确定按钮
    equipBg: null,   // 装备详细背景 －左
    _comingBg : null,

    gap:5,          // 滚动条间距
    scroll_W:0,
    scroll_H:0,
    _comingH:80,      // 单个 item 的高度

    ctor: function (hero, equip, index, callBack, targe) {
        this._super();

        this._hero = hero;
        this._equip = equip;
        this._index = index;
        this._callBack = callBack;
        this._targe = targe;
        this.bgTouch = true;

        NinjaMainLayer.lastEquip = equip;
        NinjaMainLayer.lastEquipIndex = index;

        this.init();

        // 新手引导
        if(GameGuideStep == 7) {
            gameGuide.continueStep(12, this.equipBtn);
        }
    },

    init: function () {

        this.equipBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.board_explain, this, 5);

        // 装备详细
        var img_equip = NumUnit.initImageTwo(80, this.equipBg.height - 80, "#equip_" + this._equip.config.img_id + ".jpg", "#item_frame_" + this._equip.config.quality + ".png", this.equipBg);
        var txt_name = NumUnit.initLabel(Cache.languageConfig.EquipView_namePosX, this.equipBg.height - 55, this.equipBg, Cache.languageConfig.EquipView_nameSize, this._equip.config.name, null, null,250,null,0);
        this._equip_num = NumUnit.initLabelWithStrParser(txt_name.x, txt_name.y - 45, this.equipBg,LANSTR.EquipView_yongyou,[gamePlayer.findEquipNum(this._equip.id)], gameColor.gold,null, null, null, 0);

        NumUnit.initLabel(40, 235, this.equipBg, Cache.languageConfig.EquipView_introSize, this._equip.config.intro, null, null, this.equipBg.width - 70,0,0,1);
        if(this._equip.config.level > this._hero.level)
            NumUnit.initLabel(txt_name.x, txt_name.y - 75, this.equipBg, 20, LANSTR.EquipView_levelxuqiu + this._equip.config.level, gameColor.orange, null, null, null,0);

        NumUnit.initScale9Sprite(this.equipBg.width/2, 380, this.equipBg.width - 40, 130, this.equipBg, 3,0,0.5,1);
        // 装备属性信息
        var str1 = "";
        var strArr = EquipView.fightIntro(this._equip.config);
        var strLength = strArr.length;
        if(strArr.length > 3)
            strLength = 3;
        for(var i = 0; i < strLength; i++) {
            str1 += strArr[i];
        }
        NumUnit.initLabel(50, 360, this.equipBg, Cache.languageConfig.EquipView_proSize, str1, gameColor.gold, null, 160, 0, 0, 1);

        var str2 = "";  //  超过三属性，另加一列
        if(strArr.length > 3) {
            for(var i = 3; i < strArr.length; i++) {
                str2 += strArr[i];
            }
            NumUnit.initLabel(195, 360, this.equipBg, Cache.languageConfig.EquipView_proSize, str2, gameColor.gold, null, 160, 0, 0, 1);
        }

        var equipBtn = this.equipBtn = new cc.MenuItemImage(UiRes.button_big_up, UiRes.button_big_down);
        var disBtn = cc.Sprite.create(UiRes.button_big_up);
        disBtn.color = cc.color.GRAY;
        equipBtn.setDisabledImage(disBtn);

        if (this._equip.status != Equip.EQUIP_NONE) {
            equipBtn.initWithCallback(this.onClose.bind(this));
            this._txt_btn = NumUnit.initLabelYellow(equipBtn.width / 2, equipBtn.height / 2, equipBtn, 30, LANSTR.EquipView_sure);    // 已装备，点击关闭
        } else {
            // 检查背包是否有此装备
            if (gamePlayer.findEquipNum(this._equip.id) > 0) {
                equipBtn.initWithCallback(this.toEquip.bind(this));
                this._txt_btn = NumUnit.initLabelYellow(equipBtn.width / 2, equipBtn.height / 2, equipBtn, 30, LANSTR.EquipView_equip);       // 包里有装备，点击装备
            } else if(gamePlayer.findForgeResult(this._equip)) {
                equipBtn.initWithCallback(this.comingEquip.bind(this));
                this._txt_btn = NumUnit.initLabelYellow(equipBtn.width / 2, equipBtn.height / 2, equipBtn, 30, LANSTR.EquipView_hecheng);       // 包里没装备，但可合成
                if(NinjaMainLayer.seeEquip) {
                    NinjaMainLayer.seeEquip = false;
                    this.comingEquip();
                }
            } else {
                equipBtn.initWithCallback(this.comingEquip.bind(this));
                this._txt_btn = NumUnit.initLabelYellow(equipBtn.width / 2, equipBtn.height / 2, equipBtn, 30, LANSTR.EquipView_look);       // 包里没装备，点击查看
                if(NinjaMainLayer.seeEquip) {
                    NinjaMainLayer.seeEquip = false;
                    this.comingEquip();
                }
            }
        }

        var menu = cc.Menu.create(equipBtn);
        menu.setPosition(this.equipBg.width / 2, 50);
        this.equipBg.addChild(menu);
    },

    // 穿上装备
    toEquip: function () {
        if(this._equip.config.level > this._hero.level) {
            NumUnit.prompts(LANSTR.EquipView_dengjibuzu);
            return ;
        }
        if(this._equip.config.quality > this._hero.quality.quality) {
            NumUnit.prompts(LANSTR.EquipView_pinzhibuzu);
            return ;
        }
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.LearnEquip,function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.LearnEquip);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            _this.onClose();
            _this._callBack.call(_this._targe, _this._index, _this._equip);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.LearnEquip, [this._equip.id, this._hero.id, this._index]);
    },

    // 查看装备来源面板
    comingEquip: function () {
        this.equipBtn.enabled = false;

        var comingBg = this._comingBg = null;
        var title_equip = null;
        var num_my = 0;
        var txt_my = null;
        var _this = this;
        // 无需碎片合成
        if(this._equip.config.forge_id <= 0)
        {
            comingBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.board_explain_from, this, 0);
            title_equip = NumUnit.initImageTwo(70, comingBg.height - 45, "#equip_" + this._equip.config.img_id + ".jpg", "#item_frame_" + this._equip.config.quality + ".png", comingBg);
            title_equip.scale = 0.57;
            NumUnit.initImage(title_equip.x, title_equip.y - 14, resPlist.frame_point, comingBg, 1);

            var equip_name = NumUnit.initLabel(comingBg.width/2, comingBg.height - 125, comingBg, Cache.languageConfig.EquipView_comingNameSize, this._equip.config.name, cc.color.RED, null, 250);
            equip_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
            var img_equip = NumUnit.initImageTwo(70, 352, "#equip_" + this._equip.config.img_id + ".jpg", "#item_frame_" + this._equip.config.quality + ".png", comingBg);
            img_equip.scaleX = img_equip.scaleY = 0.65;
            NumUnit.initLabel(img_equip.x + 40, img_equip.y, comingBg, 26, LANSTR.EquipView_huodetujing, gameColor.orange,null,0,0,0);

            NumUnit.initImage(comingBg.width/2, 318, resPlist.hun_coming_line, comingBg, 1);

            var back_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
                var tween_1 = Tween.create(this.equipBg, 0.3);
                tween_1.moveTo(WINSIZE.width / 2, WINSIZE.height / 2);
                var tween_2 = Tween.create(comingBg, 0.3);
                tween_2.moveTo(WINSIZE.width / 2, WINSIZE.height / 2);
                tween_2.onComplete = function() {
                    comingBg.removeFromParent();
                    comingBg = null;
                    _this.equipBtn.enabled = true;
                };
                juggler.add(tween_1);
                juggler.add(tween_2);
            }, this);

            back_btn.setPosition(comingBg.width / 2, 50);
            comingBg.addChild(back_btn);
            NumUnit.initLabelYellow(back_btn.x, back_btn.y, comingBg, 30, LANSTR.EquipView_back);

            var equip = Config.equip[this._equip.id];
            this.initScroll(comingBg, equip);
        }
        else    // 需要碎片合成
        {
            comingBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.board_explain_hecheng, this, 0);
            title_equip = NumUnit.initImageTwo(70, comingBg.height - 45, "#equip_" + this._equip.config.img_id + ".jpg", "#item_frame_" + this._equip.config.quality + ".png", comingBg);
            title_equip.scale = 0.57;
            NumUnit.initImage(title_equip.x, title_equip.y - 14, resPlist.frame_point, comingBg, 1);

            var equip_name = NumUnit.initLabel(comingBg.width/2, comingBg.height - 125, comingBg, Cache.languageConfig.EquipView_comingNameSize, this._equip.config.name, cc.color.RED, null, 250);
            equip_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

            var targe_img = NumUnit.initImageTwo(comingBg.width/2, 330, "#equip_" + this._equip.config.img_id + ".jpg", "#item_frame_" + this._equip.config.quality + ".png", comingBg);
            targe_img.scale = 0.8;

            NumUnit.initImage(targe_img.x, targe_img.y - 70, resPlist.icon_hecheng, comingBg);

            var forge_item = Config.item[this._equip.config.forge_id];
            var img_item = NumUnit.initClippingImage(comingBg.width/2, 200, "#equip_" + forge_item.icon_id + ".jpg", null, UiRes.hun_mask, comingBg);
            var btn_item = NumUnit.initButtonUI("#bag_hun_iconlevel_" + this._equip.config.quality + ".png", "#bag_hun_iconlevel_" + this._equip.config.quality + ".png", this.comingItem, this);
            btn_item.scaleX = btn_item.scaleY = 0.6;
            btn_item.setPosition(img_item.x, img_item.y);
            comingBg.addChild(btn_item);
            NumUnit.initImage(20, img_item.height - 20, UiRes.bag_icon_piece, img_item);
            img_item.scaleX = img_item.scaleY = 0.6;

            num_my = gamePlayer.findItemNum(forge_item.id);
            txt_my = NumUnit.initLabel(comingBg.width/2, img_item.y - 45, comingBg, 20, num_my, gameColor.orange,null,0,0,1);
            NumUnit.initLabel(comingBg.width/2, txt_my.y, comingBg, 20, "/" + this._equip.config.forge_amount, gameColor.orange,null,0,0,0);
            if(num_my < this._equip.config.forge_amount)
                txt_my.color = cc.color.RED;

            // J441: nhãn + số tách 2 label cố định ±50px ⇒ chữ việt dài đè số ("Phí hợp thành500000"). Gộp 1 dòng giữa.
            var cost_gold = NumUnit.initLabel(comingBg.width/2 - 14, 115, comingBg, 22, String(LANSTR.EquipView_hechenghuafei || "").replace(/[:：\s]+$/, "") + ": " +
                String(forge_item.item_com_coin || 0).replace(/\B(?=(\d{3})+(?!\d))/g, "."), gameColor.orange);
            var cost_img = NumUnit.initImage(cost_gold.x + cost_gold.getContentSize().width/2 + 18, cost_gold.y, UiRes.icon_gold, comingBg, 0,0);
            cost_img.scaleX = cost_img.scaleY = 0.5;

            // 合成按钮
            var compound_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
               if(num_my >= this._equip.config.forge_amount) {
                 var self = this;
                 QtyPicker.compound({ chipId: forge_item.id, per: this._equip.config.forge_amount, coin: forge_item.item_com_coin,
                     name: this._equip.config.name, send: function(k) {
                   // 碎片合成
                   EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.UseItem);
                   EventDispatcher.shared().addListener(SVRCMD.UseItem,function(cmd,data) {
                       EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseItem);
                       Loading.remove();
                       var errorcode = pkgReader.getPkgError(data);
                       if (errorcode) {
                           return;
                       }

                       // 合成成功，改变信息
                       NumUnit.prompts(LANSTR.EquipView_hechengsuccess);
                       EventDispatcher.shared().dispatchEvent(EventConst.updateEquip);

                   }, self);

                   Loading.add();
                   Netty.shared().sendPackage(SVRCMD.UseItem, [forge_item.id, 0, k]);
                 } });
               } else {
                   NumUnit.prompts(LANSTR.EquipView_nothecheng);
               }
            }, this);

            compound_btn.setPosition(comingBg.width / 2, 50);
            comingBg.addChild(compound_btn);
            NumUnit.initLabelYellow(compound_btn.x, compound_btn.y, comingBg, 30, LANSTR.EquipView_hecheng);
        }

        // 更新装备 碎片数量
        EventDispatcher.shared().addListener(EventConst.updateEquip, function() {
            var num = gamePlayer.findEquipNum(this._equip.id);
            var amountStr = NumUnit.stringParser(LANSTR.EquipView_yongyou, num);
            this._equip_num.setString(amountStr);
            if(num > 0 && !this.equipBtn.enabled) {
                this.equipBtn.enabled = true;
                this.equipBtn.initWithCallback(this.toEquip.bind(this));
                this._txt_btn.setString(LANSTR.EquipView_equip);
            }
            if(txt_my) {
                num_my = gamePlayer.findItemNum(forge_item.id);
                txt_my.setString(num_my);
                if(num_my < this._equip.config.forge_amount)
                    txt_my.color = cc.color.RED;
                else
                    txt_my.color = gameColor.orange;
            }
        }, this);

        // 初始展开
        var action1 = cc.MoveTo.create(0.3, cc.p((WINSIZE.width - this.equipBg.width) / 2, WINSIZE.height / 2));
        this.equipBg.runAction(action1);
        var action2 = cc.MoveTo.create(0.3, cc.p((WINSIZE.width + this.equipBg.width) / 2, WINSIZE.height / 2));
        comingBg.runAction(action2);
    },

    // 查看碎片来源
    comingItem:function() {
        var comingBg = NumUnit.initPopupBg((WINSIZE.width + this.equipBg.width) / 2, WINSIZE.height / 2, resPlist.board_explain_from, this, 1);

        var title_equip = NumUnit.initImage(70, comingBg.height - 45, "#equip_" + this._equip.config.img_id + ".jpg", comingBg);
        title_equip.scale = 0.57;
        var title_btn = NumUnit.initButtonUI("#item_frame_" + this._equip.config.quality + ".png", "#item_frame_" + this._equip.config.quality + ".png", function() {
            comingBg.removeFromParent();
            comingBg = null;
        }, this);
        title_btn.scale = 0.57;
        title_btn.setPosition(title_equip.x, title_equip.y);
        comingBg.addChild(title_btn, 1);

        NumUnit.initImage(title_equip.x + 50, title_equip.y, resPlist.icon_small_arrow, comingBg);
        var title_equip2 = NumUnit.initClippingImage(title_equip.x + 100, title_equip.y, "#equip_" + this._equip.config.img_id + ".jpg", "#bag_hun_iconlevel_" + this._equip.config.quality + ".png", UiRes.hun_mask, comingBg);
        NumUnit.initImage(20, title_equip2.height - 20, UiRes.bag_icon_piece, title_equip2);
        title_equip2.scale = 0.58;
        NumUnit.initImage(title_equip2.x, title_equip2.y - 14, resPlist.frame_point, comingBg, 1);

        var equip_name = NumUnit.initLabel(comingBg.width/2, comingBg.height - 125, comingBg, Cache.languageConfig.EquipView_comingNameSize, this._equip.config.name, cc.color.RED, null, 250);
        equip_name.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var img_equip = NumUnit.initClippingImage(70, 352, "#equip_" + this._equip.config.img_id + ".jpg", "#bag_hun_iconlevel_" + this._equip.config.quality + ".png", UiRes.hun_mask, comingBg);
        NumUnit.initImage(20, img_equip.height - 20, UiRes.bag_icon_piece, img_equip);
        img_equip.scaleX = img_equip.scaleY = 0.65;
        NumUnit.initLabel(img_equip.x + 40, img_equip.y, comingBg, 26, LANSTR.EquipView_huodetujing, gameColor.orange,null,0,0,0);

        NumUnit.initImage(comingBg.width/2, 318, resPlist.hun_coming_line, comingBg, 1);

        var back_btn = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, function() {
            comingBg.removeFromParent();
            comingBg = null;
        }, this);

        back_btn.setPosition(comingBg.width / 2, 50);
        comingBg.addChild(back_btn);
        NumUnit.initLabelYellow(back_btn.x, back_btn.y, comingBg, 30, LANSTR.EquipView_back);

        var item = gamePlayer.findItem(this._equip.config.forge_id);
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

    onClose:function() {
        NinjaMainLayer.lastEquip = null;
        NinjaMainLayer.lastEquipIndex = 0;
        NinjaMainLayer.seeEquip = false;
        this._super();
    },

    onExit : function() {
        if(GameGuideStep == 7) {
            gameGuide.setGuideStep(8);
            EventDispatcher.shared().dispatchEvent(EventConst.gameGuideStepComplete, [8]);
        }
        EventDispatcher.shared().removeListenerByDelgate(EventConst.updateEquip);
        if(this.equipBg)
            cc.eventManager.removeListeners(this.equipBg);
        if(this._comingBg)
            cc.eventManager.removeListeners(this._comingBg);
        this._super();
    }
});

// 装备属性信息  return Array
EquipView.fightIntro = function(equip) {
    var str = [];

    if(equip.hp > 0)
        str.push(LANSTR.EquipView_hp + equip.hp + "\n");
    if(equip.atk > 0)
        str.push(LANSTR.EquipView_atk + equip.atk + "\n");
    if(equip.mp > 0)
        str.push(LANSTR.EquipView_mp + equip.mp + "\n");
    if(equip.def > 0)
        str.push(LANSTR.EquipView_def + equip.def + "\n");
    if(equip.mp_def > 0)
        str.push(LANSTR.EquipView_mpdef + equip.mp_def + "\n");
    if(equip.cri > 0)
        str.push(LANSTR.EquipView_cri + parseInt(equip.cri*100) + "%\n");
    if(equip.mp_cri > 0)
        str.push(LANSTR.EquipView_mpcri + parseInt(equip.mp_cri*100) + "%\n");

    return str;
};