/**
 * Created by chen36 on 2015/4/2.
 *
 * "秘籍镶嵌"界面
 */
var InlayView = cc.Layer.extend({

    _bg : null,
    _posArr:null,
    _img_head:null,
    _btn_head:null,
    _inlayArr : null,
    _curSelectedPos:null,
    _curSelectedHero:null,
    _curSelectedTactic:null,
    _curEquipedTacticRenders:null,
     // 秘籍技能加成属性
    _label_proTxt_3:null,
    _label_proTxt_4:null,
    _label_proTxt_7:null,
    _label_proTxt_8:null,
    _label_proTxt_9:null,
    _label_proTxt_12:null,
    _label_proTxt_20:null,
    _label_proTxt_24:null,
    _label_proTxt_59:null,
    _label_proTxt_60:null,

    ctor : function () {
        this._super();
        this._curEquipedTacticRenders = [];
        this.init_bg();
    },

    init_bg : function () {
        this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2 - 50, 870, 400, this, 16);

        this._inlayArr = [
            {x:this._bg.x + 60, y:this._bg.y + 60},
            {x:this._bg.x + 180, y:this._bg.y + 140},
            {x:this._bg.x + 300, y:this._bg.y + 60},
            {x:this._bg.x + 270, y:this._bg.y - 80},
            {x:this._bg.x + 90, y:this._bg.y - 80},
            {x:this._bg.x + 185, y:this._bg.y}];

        //属性类型表
        this._posArr = [SKILLEFFECT_MAXHP,SKILLEFFECT_PHYSICDMGUP,SKILLEFFECT_PHYSICDEFUP, SKILLEFFECT_PHYSICCRIT,SKILLEFFECT_PHYSICDAMAGEABSORB,
            SKILLEFFECT_POWER,SKILLEFFECT_MAGICDAMAGEABSORB,SKILLEFFECT_MAGICDEFUP,SKILLEFFECT_MAGICDMGUP,SKILLEFFECT_MAGICCRIT];


        // 属性面板
        NumUnit.initImage(this._bg.x + 180, this._bg.y, SchoolRes.school_zhenfa, this);
        // 秘籍槽位数组
        for(var i = 1; i <= this._inlayArr.length;i++){
            var tacticSlot = new HeroTacticItemRender(i);
            if(tacticSlot){
                tacticSlot.setPosition(this._inlayArr[i-1]);
                this.addChild(tacticSlot);
                this._curEquipedTacticRenders.push(tacticSlot);
            }
        }

        for(var j = 0;j < this._posArr.length;j++){
            var posX = this._bg.x-220;
            if(j == 0){
                posX+= 32;
            }else if(j>0 && j <6){
                posX+= 12;
            }
            NumUnit.initImage(posX, this._bg.y+150-35*j, "#school_property_"+ this._posArr[j] + ".png", this);
            this["_label_proTxt_"+ this._posArr[j]] = NumUnit.initLabel(this._bg.x-140, this._bg.y+150-35*j, this, 20, "0", null, null, 0, 0, 0);
        }

        this.onSelectHero(null, gamePlayer.getHeros[0]);
        this._curSelectedHero = gamePlayer.getHeros[0];

        EventDispatcher.shared().addListener(EventConst.TacticEquip, this.onTacticEquip, this);
        EventDispatcher.shared().addListener(EventConst.TacticSelect, this.onTacticSelect, this);
        EventDispatcher.shared().addListener(EventConst.updateTailsHero, this.onSelectHero, this);
        EventDispatcher.shared().addListener(EventConst.TacticUpgrade, this.onTacticUpgrade, this);
        EventDispatcher.shared().addListener(EventConst.TacticDischarge, this.onTacticDischarge, this);
    },

    /**
     * 秘籍升级
     */
    onTacticUpgrade: function () {
        if(!this._curSelectedHero) return;
        this.updateEquipTactics(this._curSelectedHero.config.id);
    },

    /**
     * 秘籍卸下
     * @param event
     * @param data
     */
    onTacticDischarge: function (event) {
        if(!this._curSelectedTactic){
            NumUnit.prompts(LANSTR.InlayView_tacticNotExisted);
            return;
        }
        EventDispatcher.shared().addListener(SVRCMD.UnWearSecret, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UnWearSecret);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }
            this._curSelectedTactic = null;
            NumUnit.prompts(LANSTR.InlayView_tacticDischarge);
            this.updateEquipTactics(this._curSelectedHero.config.id);
            EventDispatcher.shared().dispatchEvent(EventConst.TacticRefresh);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UnWearSecret, [this._curSelectedTactic.id]);
    },

    /**
     * 选中秘籍槽位
     * @param event
     * @param pos
     */
    onTacticSelect: function (event, pos, selectedTactic) {
        this._curSelectedPos = pos;
        this._curSelectedTactic = selectedTactic;
        var tactics = Tactic.getTacticsByPos(pos);
        Tactic.onSortTactics(tactics);
        if(!tactics || (!tactics.length&&!this._curSelectedTactic)){
            NumUnit.prompts(LANSTR.TacticSelectView_noTacticCanEquip);
            return;
        }

        // Exclude all EXP scrolls (30104, 30105, 30106, 30107) from being inlaid/equipped
        var expScrollIds = [30104, 30105, 30106, 30107];
        var arr =[];
        for(var i in tactics) {
            if(expScrollIds.indexOf(tactics[i].equipId) === -1)
                arr.push(tactics[i]);
        }

        var tacticSelect = new TacticSelectView(arr);
        var scene = cc.director.getRunningScene();
        scene.addChild(tacticSelect);
    },

    /**
     * 秘籍装备
     */
    onTacticEquip: function (event, data) {
        EventDispatcher.shared().addListener(SVRCMD.WearSecret, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.WearSecret);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }
            NumUnit.prompts(LANSTR.InlayView_tacticEquip);
            this.updateEquipTactics(this._curSelectedHero.config.id);
            EventDispatcher.shared().dispatchEvent(EventConst.TacticRefresh);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.WearSecret, [this._curSelectedHero.config.id, this._curSelectedPos, data.id]);
    },

    /**
     * 选中英雄
     * @param event
     * @param data
     */
    onSelectHero: function (event, data) {
        if(!data) return;
        if(!this._img_head && !this._btn_head){
            var icon_id = Hero.getHeroAwakenIconId(data);
            this._img_head = NumUnit.initImage(this._bg.x-this._bg.width/2 + 80, this._bg.y + this._bg.height/2 - 60, "#head_" + icon_id + ".jpg", this);
            this._btn_head = NumUnit.initButtonUI("#head_quality_" + data.quality.quality + ".png", "#head_quality_" + data.quality.quality + ".png", this.onChoose, this);
            this._btn_head.setPosition(this._img_head.x, this._img_head.y);
            this._img_head.scale = 0.75;
            this._btn_head.scale = 0.75;
            this.addChild(this._btn_head);

            //var txt_click = NumUnit.initLabel(this._img_head.x + 10, this._img_head.y - 55, this, 20, LANSTR.TailsUpgrade_changehero, null, null, 80, 0, 0.5, 1);
            //txt_click.setDimensions(cc.size(this._img_head.width, 0));
            // 选择秘籍按钮
            var select_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onChoose, this);
            select_btn.setPosition(this._img_head.x, this._img_head.y - 80);
            NumUnit.initLabelYellow(select_btn.width/2, select_btn.height/2, select_btn, 26, LANSTR.TailsUpgrade_changeheroTxt);
            select_btn.setScale(0.8);
            var menu = cc.Menu.create(select_btn);
            menu.setPosition(0, 0);
            this.addChild(menu);

            // T51: nút "Chuyển bí kíp" — đổi toàn bộ bí kíp (không gồm ngọc) giữa ninja này và ninja khác
            var swap_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onSwapSecrets, this);
            swap_btn.setPosition(this._img_head.x, this._img_head.y - 150);
            NumUnit.initLabelYellow(swap_btn.width/2, swap_btn.height/2, swap_btn, 24, "Chuyển bí kíp");
            swap_btn.setScale(0.8);
            var swap_menu = cc.Menu.create(swap_btn);
            swap_menu.setPosition(0, 0);
            this.addChild(swap_menu);

        }else{
            var icon_id = Hero.getHeroAwakenIconId(data);
            this._img_head.setSpriteFrame("head_" + icon_id + ".jpg");
            this._btn_head.loadTextureNormal("head_quality_" + data.quality.quality + ".png", ccui.Widget.PLIST_TEXTURE);
            this._btn_head.loadTexturePressed("head_quality_" + data.quality.quality + ".png", ccui.Widget.PLIST_TEXTURE);
        }
        this._curSelectedHero = data;
        this.updateEquipTactics(data.config.id);
    },

    /**
     * 刷新秘籍槽位
     * @param hero_id
     */
    updateEquipTactics: function (hero_id) {
        if(!hero_id) return;
        var equipTactics = Tactic.getTacticsByHeroId(hero_id);
        if(!equipTactics) return;
        for(var i in this._curEquipedTacticRenders){
            this._curEquipedTacticRenders[i].setData(null);
            for(var j in equipTactics){
                if(this._curEquipedTacticRenders[i]._pos == equipTactics[j].equipPos){
                    this._curEquipedTacticRenders[i].setData(equipTactics[j]);
                }
            }
        }
        for(var k in this._posArr){
            var property = Tactic.getTacticPropertyByEffectType(this._posArr[k], hero_id);
            this["_label_proTxt_"+ this._posArr[k]].string = property;
        }
    },

    /**
     * T51: chọn ninja đích rồi gửi SwapSecrets [ninja đang xem, ninja đích]
     */
    onSwapSecrets: function () {
        if(!this._curSelectedHero) return;
        var self = this;
        var curId = this._curSelectedHero.config.id;
        var pick = new SelectHeadTails(true, function (hero) {
            var otherId = hero.config.id;
            EventDispatcher.shared().addListener(SVRCMD.SwapSecrets, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SwapSecrets);
                Loading.remove();
                if (pkgReader.getPkgError(data)) {
                    return;
                }
                NumUnit.prompts("Đã chuyển bí kíp");
                this.updateEquipTactics(this._curSelectedHero.config.id);
                EventDispatcher.shared().dispatchEvent(EventConst.TacticRefresh);
            }, self);
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SwapSecrets, [curId, otherId]);
        }, this._curSelectedHero.id);
        this.addChild(pick);
    },

    /**
     * 选择头像
     */
    onChoose: function () {
        var selectHead = new SelectHeadTails(true);
        this.addChild(selectHead);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});