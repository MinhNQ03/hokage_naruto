// 忍者道具

var PartnerNinjaTool = BaseLayer.extend({
    bg: null,
    menu: null,
    _herosId: null,    // 显示过的忍者ID
    _herosRes: null,   // 显示过的忍者res

    ctor: function(heros, index) {
        this._super();
        this._gap = 8;
        this._itemH = 68;

        this._heros = heros;
        this._hero = heros[index];
        this._herosId = [];
        this._herosRes = [];
        if (!this._hero.link)
        {
            this._hero = this._hero.getUnzipObj();
        }
        else{
            this._hero = this._hero.link.getUnzipObj();
        }

        this._index = index;

    },

    addRes: function() {
        this._super(res_ninja_tool);
    },

    initLayer: function(){
        this.initBg();  
    },

    initBg: function() {
        var rightbg = this.bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.tool_aboard, this, 2);
        var leftbg = this.leftbg = NumUnit.initImage(WINSIZE.width / 2 - 255, WINSIZE.height / 2, resPlist.ninjia_baseboard_skill, this, 1);

        leftbg.setVisible(false);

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

        // 属性面板
        this.initAttr()
        //宝石装备

        var x = 484
        var y = 470
        this.gemList = []
        for(var i = 0; i <3; i++)
        {
            for (var j = 0; j < 2; j++)
            {            
                var index = j+1 + i*2
                var gemEquipBtn = NumUnit.initButtonUI(resPlist.tool_item_bg, resPlist.tool_item_bg, this.onUnEquipGen, this);
                gemEquipBtn.setPosition(x+j*247, y - i *79)
                //gemEquipBtn.setScale(0.5)
                rightbg.addChild(gemEquipBtn, 5);

                this.gemList[index] = gemEquipBtn;


                gemEquipBtn.setOpacity(0)
            }
        }


        // // 忍者动画
         this.addScroll();

         // 刷新宝石
         this.refreshGems()

        this.initLeftbg()

        EventDispatcher.shared().addListener(EventConst.updateNinjaTool, function(cmd, data) {
            this.refreshScollView()
        }, this);


    },

    initAttr: function()
    {
        for(var j = 0; j < 6;j++){
            this["attrText" + (j+1)] = NumUnit.initLabel(450, 240-j*38, this.bg, 24, "0", null, null, 0, 0, 0);
        }

        this.refreshAttr()
    },

    refreshAttr: function()
    {
        for(var i = 0; i < 6; i++)
        {
            this["attrText" + (i+1)].setVisible(false)
        }
        var ninjatools = this._hero.getNinjaTool()

        var showCount = 0;
        for(var i = 0; i < 6; i++)
        {
            if(ninjatools[i+1])
            {
                showCount++;
                this["attrText" + showCount].setVisible(true)
                this["attrText" + showCount].setString(ninjatools[i+1].equipData.intro2);
            }
        }
    },

    refreshGems: function()
    {
        var ninjatools = this._hero.getNinjaTool()

        for(var i in this.gemList)
        {
            var btn = this.gemList[i]
            btn.removeAllChildren()
            btn.gem = null
            var index = Number(i);
            if(ninjatools[index])
            {
                var gem = ninjatools[index];
                var icon_id = gem.equipData.img_id
                //icon_id = 40102
                var tactic = NumUnit.initImage(btn.width/2, btn.height/2, "#equip_" + icon_id + ".jpg", btn);
                tactic.scale = 0.65
                NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + gem.equipData.quality + ".png", tactic);
                //NumUnit.initLabel(tactic.width/2+3, 12, btn, 18, gem.equipData.name, gameColor.black);
                btn.gem = gem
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
        this._scrollView.setPosition(195, 135);
        this.bg.addChild(this._scrollView, 2);

        //this._leftBorad =  NumUnit.initImage(this.leftbg.width / 2, 150, resPlist.gem_board, this.leftbg);
        this.ninjaInfoLayer = cc.Layer.create();
        this.ninjaInfoLayer.setContentSize(this.bg.getContentSize());
        this.ninjaInfoLayer.setAnchorPoint(cc.p(0, 0));
        this.bg.addChild(this.ninjaInfoLayer);

        this.refreshScollView()
    },

    // Danh sách còn số lượng (>0): ô hết số lượng không được hiện (T263).
    _toolList: function()
    {
        var all = gamePlayer.getNinjiaTools(), out = [];
        for(var i = 0; i < all.length; i++)
        {
            if(all[i] && all[i].amount > 0 && all[i].equipData) out.push(all[i]);
        }
        return out;
    },

    refreshScollView: function()
    {
        var data = this._toolList();
        var count = data.length; 
        // Giữ lựa chọn cũ nếu tool đó còn số lượng; hết thì chọn lại tool đầu danh sách.
        var selIdx = 0;
        if(this._selcetGem)
        {
            for(var k = 0; k < count; k++)
            {
                if(data[k].id == this._selcetGem.id) { selIdx = k; break; }
            }
        }
        this._scrollView.removeAllChildren();
        this.select_img = null;
        var clum = 5
        var all_itemH = (this._itemH + this._gap) * Math.ceil(count/clum) + 20;
        if(all_itemH < this._scroll_H)
            all_itemH = this._scroll_H;
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_itemH));

        for(var i = 0; i < count; i++){
            var gem = data[i]
            var icon_id = gem.equipData.img_id
            //icon_id = 40102
            var tactic = NumUnit.initButtonUI("#equip_" + icon_id + ".jpg", "#equip_" + icon_id + ".jpg", this.onSelectTactic, this);
            NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + gem.equipData.quality + ".png", tactic);
            tactic.index = i;
            tactic.data = gem
            tactic.setAnchorPoint(cc.p(0.5, 0.5));
            tactic.setPosition((i%clum) * 72 + 55, all_itemH - 60 - (this._itemH + this._gap) * Math.floor(i/clum));
            tactic.setScale(0.64)
            this._scrollView.addChild(tactic);

            NumUnit.initLabelBlack(tactic.width - 10, 5, tactic, 22, gem.amount, null, null, null, null, 1, 0);

            if(i == selIdx)
            {
                this.select_img = NumUnit.initImage((i%clum) * 72 + 55, tactic.y -16,  resPlist.gem_choose, this._scrollView, 1);
                this.select_img.scale = 0.8
                this.refreshLeftBorad(gem)
            }
        }

        if(count == 0)
        {
            this.ninjaInfoLayer.removeAllChildren()
            this._selcetGem = null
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
        var icon_id = data.equipData.img_id
        this.ninjaInfoLayer.removeAllChildren()
        var tactic = NumUnit.initImage(80, 480, "#equip_" + icon_id + ".jpg", this.ninjaInfoLayer);
        NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + data.equipData.quality + ".png", tactic);
        tactic.scale = 0.6

        NumUnit.initLabel(140, 480, this.ninjaInfoLayer, 26, data.equipData.name,  cc.color(255, 255, 255, 255), null, 0, 0, 0);
        // intro/intro2 = "0" (Tinh hoa không có mô tả) thì để trống, không hiện "0 0".
        var introStr = (String(data.equipData.intro) == "0") ? "" : data.equipData.intro;
        var intro2Str = (String(data.equipData.intro2) == "0") ? "" : data.equipData.intro2;
        var txt_intro = NumUnit.initLabel(30, 435, this.ninjaInfoLayer, 22, introStr,  gameColor.gold, null, 330, 0, 0, 1);

        var txt_intro2 = NumUnit.initLabel(30, txt_intro.y - txt_intro.getContentSize().height, this.ninjaInfoLayer, 24, intro2Str, cc.color(255, 255, 255, 255), null, 315, 0, 0, 1);

        var upgrde = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onUpdateGrade, this);
        upgrde.setPosition(280, 300);
        this.ninjaInfoLayer.addChild(upgrde, 0);
        NumUnit.initLabelBlack(upgrde.width/2, upgrde.height/2, upgrde, 22, LANSTR.UpgradeView_up);

        var equip = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onEquipGem, this);
        equip.setPosition(100, 300);
        this.ninjaInfoLayer.addChild(equip, 0);
        NumUnit.initLabelBlack(equip.width/2, equip.height/2, equip, 22, LANSTR.ninja_tool_equip);
    },

    addScroll: function() {
        this.addArmatureHero(this._hero);   // 忍者动画
    },

    onSelectTactic: function(target){
        this.select_img.setPosition((target.index%5) * 72 + 55, target.y -16)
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

            _this.armatureHero.setPosition(610, 280);
            _this.armatureHero.scaleX = _this.armatureHero.scaleY = 1;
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

        var layer = new PartnerNinjaToolUpgrade(this._selcetGem)
        this.addChild(layer, 10)

    },

    onEquipGem: function()
    {
        EventDispatcher.shared().addListener(SVRCMD.WearNinjaTool, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.WearNinjaTool);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }
            // Reply kèm số lượng mới (mới + cái được tháo về túi): áp chắc chắn, không phụ thuộc thứ tự gói.
            if (data.data && data.data.ninja_tool) {
                var nt = data.data.ninja_tool;
                if (nt.length === undefined) nt = [nt];
                for (var n = 0; n < nt.length; n++) gamePlayer.updateNinjaTool(nt[n]);
            }
            for (var i = 0; i < gamePlayer.getHeros.length; i++) {
                if (gamePlayer.getHeros[i].id == this._hero.config.id) {
                    this._hero = gamePlayer.getHeros[i].getUnzipObj();
                    break;
                }
            }
            if (this._hero.link)
                this._hero = this._hero.link.getUnzipObj();
            this.refreshScollView()
            this.refreshGems()
            this.refreshAttr()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.WearNinjaTool, [this._hero.config.id, Number(this._selcetGem.equipData.type), this._selcetGem.id]);

    },

    onUnEquipGen: function(btn){
        if(!btn.gem) return;
        EventDispatcher.shared().addListener(SVRCMD.UnWearNinjaTool, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UnWearNinjaTool);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }

            if (data.data && data.data.ninja_tool) gamePlayer.updateNinjaTool(data.data.ninja_tool);
            // Resolve the current owned hero instead of retaining an old unzipped snapshot.
            for (var i = 0; i < gamePlayer.getHeros.length; i++) {
                if (gamePlayer.getHeros[i].id == this._hero.config.id) {
                    this._hero = gamePlayer.getHeros[i].getUnzipObj();
                    break;
                }
            }
            if (this._hero.link)
                this._hero = this._hero.link.getUnzipObj();

            this.refreshScollView()
            this.refreshGems()
            this.refreshAttr()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UnWearNinjaTool, [this._hero.config.id, btn.gem.equipData.type]);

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
