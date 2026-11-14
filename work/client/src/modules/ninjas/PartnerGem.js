// 英雄宝石

var PartnerGem = BaseLayer.extend({
    bg: null,
    menu: null,
    _herosId: null,    // 显示过的忍者ID
    _herosRes: null,   // 显示过的忍者res

    ctor: function(heros, index) {
        this._super();
        this._gap = 10;
        this._itemH = 75;

        this._heros = heros;
        this._hero = heros[index];
        this._herosId = [];
        this._herosRes = [];
        if (!this._hero.link)
        {
            this._hero = this._hero.getUnzipObj();
        }
        this._index = index;

    },

    addRes: function() {
        this._super(res_school);
    },

    initLayer: function(){
        this.initBg();  
    },

    initBg: function() {
        var rightbg = this.bg = NumUnit.initImage(WINSIZE.width / 2 + 188, WINSIZE.height / 2, resPlist.ninjia_baseboard, this, 2);
        var leftbg = this.leftbg = NumUnit.initImage(WINSIZE.width / 2 - 255, WINSIZE.height / 2, resPlist.ninjia_baseboard_skill, this, 1);

        NumUnit.initImage(rightbg.width / 2, WINSIZE.height  - 100, resPlist.gem_title, rightbg);


        // // 关闭按钮
        NumUnit.initBtnClose(this.bg.width, this.bg.height - 10, this.bg, this.onClose, 4, this);

        // 左按钮
        var btn_left = NumUnit.initButtonUI(UiRes.button_arrow_left, UiRes.button_arrow_left, this.onLeft, this);
        btn_left.setPosition(50, WINSIZE.height / 2);
        this.addChild(btn_left, 8);
        // 右按钮
        var btn_right = NumUnit.initButtonUI(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onRight, this);
        btn_right.setPosition(WINSIZE.width - 50, WINSIZE.height / 2);
        this.addChild(btn_right, 8);

        // var gemBtn = NumUnit.initButtonUI(resPlist.gem_page_back, resPlist.gem_page_back, this.onClose, this);
        // gemBtn.setPosition(10, rightbg.height/2);
        // rightbg.addChild(gemBtn, 5);


        // 属性面板
        this.initAttr()
        //宝石装备

        var x = 120
        var y = 230
        this.gemList = []
        for(var i = 0; i <2; i++)
        {
            for (var j = 0; j < 3; j++)
            {            
                var index = j+1 + i*3
                var gemEquipBtn = NumUnit.initButtonUI(resPlist["gem"+ index], resPlist["gem"+ index], this.onUnEquipGen, this);
                gemEquipBtn.setPosition(x+j*120, y - i *130)
                rightbg.addChild(gemEquipBtn, 5);
                this.gemList[index] = gemEquipBtn;
            }
        }


        // // 忍者动画
         this.addScroll();

         // 刷新宝石
         this.refreshGems()

        this.initLeftbg()

        EventDispatcher.shared().addListener(EventConst.updateGem, function(cmd, data) {
            this.refreshScollView()
        }, this);
    },

    initAttr: function()
    {
        //属性类型表
        this._posArr = [SKILLEFFECT_MAXHP,SKILLEFFECT_PHYSICDMGUP,SKILLEFFECT_PHYSICDEFUP, SKILLEFFECT_MAGICDEFUP,SKILLEFFECT_MAGICDMGUP];

        for(var j = 0;j < this._posArr.length;j++){
            var posX = 365
            var image = NumUnit.initImage(posX, this.bg.height - 108 - 24*j, "#school_property_"+ this._posArr[j] + ".png", this.bg, 0, 1, 0.5);
            image.setScale(0.8);
            this["_label_proTxt_"+ this._posArr[j]] = NumUnit.initLabel(380, image.y-2, this.bg, 18, "0", null, null, 0, 0, 0);
        }

        // J170: 3 dòng chỉ số của đá mới ô 4/5/6. Gói KHÔNG có ảnh "#school_property_58/59/32.png" nên
        // dùng NHÃN CHỮ thay ảnh. "Bạo kích" gộp 59 (vật lý) + 60 (ninjutsu) như bảng chỉ số cũ.
        this._extraAttrArr = [
            {label: "Bạo kích", effects: [SKILLEFFECT_PHYSICCRIT]},
            {label: "Né tránh", effects: [SKILLEFFECT_SHANBI]},
            {label: "Hút máu", effects: [SKILLEFFECT_VAMPIRE]}
        ];
        for(var k = 0;k < this._extraAttrArr.length;k++){
            var rowY = this.bg.height - 108 - 24*(this._posArr.length + k);
            NumUnit.initLabel(365, rowY, this.bg, 18, this._extraAttrArr[k].label, null, null, 0, 0, 1);
            this._extraAttrArr[k].labelNode = NumUnit.initLabel(380, rowY - 2, this.bg, 18, "0", null, null, 0, 0, 0);
        }
        this.refreshAttr()
    },

    refreshAttr: function()
    {
        for(var k in this._posArr){
            var property = Tactic.getGemPropertyByEffectType(this._posArr[k], this._hero.id);
            this["_label_proTxt_"+ this._posArr[k]].string = property;
        }
        // J170: bảng chỉ số 3 dòng đá mới (ô 4/5/6). Bạo kích gộp hiệu ứng 59 + 60.
        if(this._extraAttrArr){
            for(var m = 0;m < this._extraAttrArr.length;m++){
                var row = this._extraAttrArr[m];
                row.labelNode.string = row.effects.length > 1
                    ? Tactic.getGemPropertyByEffectTypes(row.effects, this._hero.id)
                    : Tactic.getGemPropertyByEffectType(row.effects[0], this._hero.id);
            }
        }
    },

    // J170: ô 4/5/6 chỉ mở khi cấp ĐỘI đạt ngưỡng (ghim ở Config.js `GEM_SLOT456_OPEN_LV`, mặc định 90).
    isSlot456Locked: function(slot)
    {
        if(slot < 4) return false;
        var openLv = Number(ConfigGlobalVar.GEM_SLOT456_OPEN_LV || 90);
        return (Number(gamePlayer.team_lv) || 0) < openLv;
    },

    refreshGems: function()
    {
        for(var i in this.gemList){
            var gems = Tactic.getGemsByHeroId(this._hero.id)
            var btn = this.gemList[i]
            btn.removeAllChildren()
            btn.gem = null
            // J170: ô 4/5/6 (index 3/4/5) KHOÁ khi cấp đội chưa đủ — hiện chữ, không vẽ đá.
            btn.locked = this.isSlot456Locked(Number(i));
            if(btn.locked){
                var lockLb = NumUnit.initLabel(btn.width/2, btn.height/2, btn, 18, "Cấp " + Number(ConfigGlobalVar.GEM_SLOT456_OPEN_LV || 90) + " mở", null, null, 0, 0, 0.5);
                if(lockLb.width > btn.width - 4) lockLb.setScale((btn.width - 4) / lockLb.width);
                continue;
            }
            for(var j in gems)
            {
                var gem = gems[j]
                if(gem.equipPos == Number(i)+ Tactic.gemPosStart )
                {
                    // J170: máy chưa cập nhật nóng có thể thiếu `equipData` ⇒ bỏ qua viên đó.
                    if(!gem.equipData) continue;
                    var tactic = NumUnit.initImage(btn.width/2, btn.height/2+12, "#equip_" + gem.equipData.id + ".jpg", btn);
                    tactic.scale = 0.85
                    NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + gem.equipData.quality + ".png", tactic);
                    var nameLb = NumUnit.initLabel(btn.width/2, 8, btn, 18, gem.equipData.name, gameColor.black);
                    if(nameLb.width > btn.width - 4) nameLb.setScale((btn.width - 4) / nameLb.width);
                    btn.gem = gem
                    break
                }
            }

        }

    },

    initLeftbg: function()
    {
        this._scroll_W = 395;
        this._scroll_H = 270;
        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setAnchorPoint(cc.p(0.5, 0.5));
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setPosition(this.leftbg.width/2-5, this.leftbg.height/2 + 145);
        this.leftbg.addChild(this._scrollView, 2);

        this._leftBorad =  NumUnit.initImage(this.leftbg.width / 2, 150, resPlist.gem_board, this.leftbg);

        this.refreshScollView()
    },

    refreshScollView: function()
    {
        var info = this.getDatas()
        var data = info[0] //Tactic.getAllGems()
        var count = info[1] 
        this._scrollView.removeAllChildren();
        this._leftBorad.removeAllChildren()
        var all_itemH = (this._itemH + this._gap) * Math.ceil(count/4) + 20;
        if(all_itemH < this._scroll_H)
            all_itemH = this._scroll_H;
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_itemH));

        var i = 0
        for(var k in data){
            var gem = data[k].list[0]
            var tactic = NumUnit.initButtonUI("#equip_" + gem.equipData.id + ".jpg", "#equip_" + gem.equipData.id + ".jpg", this.onSelectTactic, this);
            //var tactic = new TacticItemRender(gem);
            NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + gem.equipData.quality + ".png", tactic);
            tactic.index = i;
            tactic.data = gem
            tactic.setAnchorPoint(cc.p(0.5, 0.5));
            tactic.setPosition((i%4) * 90 + 67, all_itemH - 60 - (this._itemH + this._gap) * Math.floor(i/4));
            tactic.setScale(0.8)
            this._scrollView.addChild(tactic);

            NumUnit.initLabelBlack(tactic.width - 10, 5, tactic, 22, data[k].list.length, null, null, null, null, 1, 0);

            if(i == 0)
            {
                this.select_img = NumUnit.initImage(67, tactic.y -18,  resPlist.gem_choose, this._scrollView, 1);
                this.refreshLeftBorad(gem)
            }

            i++;
        }
    },

    getDatas : function(){
        var count = 0
        var gemsList = {}
        var data = Tactic.getAllGems()
        for(var i =0;i < data.length;i++){
            var key = data[i].equipId;
            if(gemsList[key] == null){
                gemsList[key] = {}
                gemsList[key].equipId = key
                gemsList[key].list = []
                gemsList[key].list.push(data[i])
                count++;
            }
            else{
                gemsList[key].list.push(data[i])
            }
        }
        var listInfo = []
        listInfo[0] = gemsList;
        listInfo[1] = count;
        return listInfo
    },

    refreshLeftBorad: function(data){
        this._selcetGem = data
        this._leftBorad.removeAllChildren()

        var tactic = NumUnit.initImage(80, this._leftBorad.height -70, "#equip_" + data.equipData.id + ".jpg", this._leftBorad);
        NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + data.equipData.quality + ".png", tactic);
        tactic.scale = 0.8

        NumUnit.initLabel(140, this._leftBorad.height -70, this._leftBorad, 22, data.equipData.name,  cc.color(0, 0, 0, 255), null, 0, 0, 0);
        NumUnit.initLabel(30, this._leftBorad.height -130, this._leftBorad, 22, data.equipData.intro,  cc.color(0, 0, 0, 255), null, 330, 0, 0, 1);

        var upgrde = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onUpdateGrade, this);
        upgrde.setPosition(80, 60);
        this._leftBorad.addChild(upgrde, 0);
        NumUnit.initLabelBlack(upgrde.width/2, upgrde.height/2, upgrde, 22, LANSTR.SchoolView_hecheng);

        var equip = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onEquipGem, this);
        equip.setPosition(280, 60);
        this._leftBorad.addChild(equip, 0);
        NumUnit.initLabelBlack(equip.width/2, equip.height/2, equip, 22, LANSTR.GemEquip);
    },

    addScroll: function() {
        this.addArmatureHero(this._hero);   // 忍者动画
    },

    onSelectTactic: function(target){
        this.select_img.setPosition((target.index%4) * 90 + 67, target.y -18)
        this.refreshLeftBorad(target.data)
    },

    
    // 更新魂魄
    updateSoul: function() {
        this._hero.beasts = this._hero.link.beasts;
        this._max_tails = Object.keys(this._hero.beasts).length;
        var soul = gamePlayer.findSoulNum(this._hero.id);
        var percent = 0;
        if (this._max_tails < 9)
        {
            var soulMax = this.unLock_soul[this._max_tails];
            this._txt_unLock.setString(soul + "/" + soulMax);
            if (soul >= soulMax)
                percent = 100;
            else
                percent = soul / soulMax * 100;
        } else
        {
            this._txt_unLock.setString(LANSTR.PartnerMain_openall);
            percent = 100;
        }
        this._expTop.setPercentage(percent);
    },

    updateHeroView: function(){
        var hero = this._hero
        if (hero.link)
            hero = this._hero = hero.link.getUnzipObj();
        else
            hero = this._hero = hero.getUnzipObj();

        for (var i = 0; i < this._heros.length; i++)
        {
            if (this._heros[i].id == hero.id)
            {
                this._index = i;
                break;
            }
        }

        this.addArmatureHero(hero);
        this.refreshAttr();
        this.refreshGems()
    },



    onLeft: function() {
        if (this.isQualitying)
            return;

        this._index -= 1;
        if (this._index < 0)
            this._index = this._heros.length - 1;
        this._hero = this._heros[this._index];

        if (this._hero.status != Hero.HERO_HAD)
        {
            this.onLeft();
            return;
        }

        this.updateHeroView()
    },

    onRight: function() {
        if (this.isQualitying)
            return;

        this._index += 1;
        if (this._index >= this._heros.length)
            this._index = 0;
        this._hero = this._heros[this._index];

        if (this._hero.status != Hero.HERO_HAD)
        {
            this.onRight();
            return;
        }
        this.updateHeroView()
    },

    // 更新忍者动画
    addArmatureHero: function(hero) {
        if (this.armatureHero)
        {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }

        var icon_id = Hero.getHeroAwakenIconId(hero);

        var _this = this;
        cc.loader.load(["res/character/skeleton_" + icon_id + ".json", "res/character/texture_" + icon_id + ".json", "res/character/texture_" + icon_id + ".png"], function() {
            if (_this._hero.id != hero.id)
                return;

            _this.armatureHero = DragonBonesNode.create("skeleton_" + icon_id, "texture_" + icon_id, "character_" + icon_id);
            if (!_this.armatureHero)
                return;

            // 已加载过的人物存起来
            var isLoad = false;
            for (var i in _this._herosId)
            {
                if (_this._herosId[i] == icon_id)
                {
                    isLoad = true;
                    break;
                }
            }

            if (!isLoad)
            {
                _this._herosId.push(icon_id);
                _this._herosRes.push("res/character/texture_" + icon_id + ".png")
            }

            _this.armatureHero.setPosition(160, 310);
            _this.armatureHero.scaleX = _this.armatureHero.scaleY = 1.2;
            _this.bg.addChild(_this.armatureHero, 1);
            _this.armatureHero.gotoAndPlay("wait");

            // 忍者动作还原
            var animationEnd = function(event) {
                if (event.getMovementID() != 'wait')
                {
                    _this.armatureHero.gotoAndPlay("wait");
                }
            };

            juggler.add(_this.armatureHero);

            if (cc.sys.isNative)
            {
                var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
                _this.armatureHero.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, _this.armatureHero);
            } else
            {
                _this.armatureHero.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
            }

            var onTouch = cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true, // true 只会触发一个
                onTouchBegan: function(touch, event) {
                    var target = event.getCurrentTarget();

                    var locationInNode = target.convertToNodeSpace(touch.getLocation());
                    var rect = cc.rect(_this.armatureHero.x - 50, _this.armatureHero.y, 100, 170);  // w:100 h:170

                    if (cc.rectContainsPoint(rect, locationInNode))
                    {
                        return true;
                    }
                    return false;
                },
                onTouchEnded: function(touch, event) {
                    var inx = Math.floor(Math.random() * 6);
                    _this.armatureHero.gotoAndPlay(Hero.ACTION_NAME[inx]);
                }
            });

            cc.eventManager.addListener(onTouch, _this.bg);
        });
    },


    
    onUpdateGrade: function()
    {
        if(this._selcetGem.equipData.forge_id == 0)
        {
            NumUnit.prompts(LANSTR.Max_quality)
            return
        }

        var layer = new PartnerGemCompound(this._selcetGem)
        this.addChild(layer, 10)

    },

    onEquipGem: function()
    {
        EventDispatcher.shared().addListener(SVRCMD.WearSecret, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.WearSecret);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }

            this.refreshScollView()
            this.refreshGems()
            this.refreshAttr()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.WearSecret, [this._hero.config.id, Number(this._selcetGem.equipData.skill_pos)+Tactic.gemPosStart, this._selcetGem.id]);

    },

    onUnEquipGen: function(btn){
        // J170: bấm vào ô đá còn khoá ⇒ nhắc điều kiện, không gửi lệnh lên server.
        if(btn && btn.locked){
            NumUnit.prompts("Đạt cấp đội " + Number(ConfigGlobalVar.GEM_SLOT456_OPEN_LV || 90) + " để khảm đá ô này");
            return;
        }
        if(!btn.gem) return;
        EventDispatcher.shared().addListener(SVRCMD.UnWearSecret, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UnWearSecret);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }
            this.refreshScollView()
            this.refreshGems()
            this.refreshAttr()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UnWearSecret, [btn.gem.id]);

    },

    onClose: function() {
        this._super();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero, this._hero);
    },

    onExit: function() {

        if (this.armatureHero)
        {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }

        this._herosId = null;
        this._herosRes = null;

        this._super();
    }
});
