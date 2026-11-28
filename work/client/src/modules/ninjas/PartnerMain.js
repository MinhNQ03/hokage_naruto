/**
 * Created by Administrator on 2014/5/19.
 *
 * "伙伴"主界面
 */

var PartnerMain = BaseLayer.extend({
    bg: null,
    menu: null,
    popup1: null,
    popup2: null,
    _light_hero: null,     // 进阶人物闪光
    _light_btn: null,      // 进阶按钮提示光
    _light_equip: null,      // 装备闪光
    _hasEquip: false,      // 有装备装备
    _developBtn: null,     // 进阶按钮
    _awakenLightBtn: null, // 觉醒高光按钮

    isMoving: false,   // 弹窗移动中
    select: null,      // 当前所选中的左侧弹窗
    icon_type: null,   // 忍者五行图标
    txt_name: null,    // 当前忍者名字
    armatureHero: null,// 当前忍者动画
    _effect_hun: null,   // 魂魄动画
    _txt_level: null,  // 当前忍者等级
    _txt_exp: null,    // 当前忍者经验

    _herosId: null,    // 显示过的忍者ID
    _herosRes: null,   // 显示过的忍者res
    _hero: null,       // 当前显示忍者
    _heros: null,      // 所有已得忍者
    _index: 0,         // 当前显示忍者序号
    _max_tails: 0,     // 最大尾兽 0 未解锁一个
    _txt_unLock: null,   // 解锁所需魂魄文本

    _expTop: null,
    _expBottom: null,

    equipBtns: null,   // 当前装备
    equipImgs: null,   // 进阶时飞行的装备图
    upgradeObj: null,  // 进阶前属性储存
    isQualitying: false, // 进阶中

    btn_equip_guide: null,
    _mannerBtn: null,
    _attributeBtn: null,
    _tail_ball: null,
    bamenImage:null,

    ctor: function(heros, index) {
        this._super();

        this._hasEquip = false;
        this.select = PARTNER.NONE;
        this._heros = heros;
        this._hero = heros[index];
        if (!this._hero.link)
        {
            this._hero = this._hero.getUnzipObj();
        }
        else{
            this._hero = this._hero.link.getUnzipObj();
        }
        this._index = index;
        this._herosId = [];
        this._herosRes = [];
        this.equipBtns = [];
        this.equipImgs = [];
        NinjaMainLayer.lastHeroId = this._hero.id;
        MAINSCENE.currentViewStatus = MAINSCENE.NINJA_VIEW;

        this.unLock_soul = ConfigGlobalVar.BEAST_UNLOCK_NEED_SOUL.split(",");

        this.initBg();

        // 新手引导
        if (GameGuideStep == 7)
        {
            gameGuide.continueStep(11, this.btn_equip_guide);
        } else if (GameGuideStep == 11)
        {
            gameGuide.continueStep(17, this._mannerBtn);
        }
    },

    initBg: function() {
        this.bg = NumUnit.initImage(WINSIZE.width / 2 + 188, WINSIZE.height / 2, resPlist.ninjia_baseboard, this, 7);
        // 初始显示 详细信息
        this.popup1 = new PartnerPopup(PARTNER.ATTRIBUTE, this._hero);
        this.popup1.setPosition(-255, 0);
        this.addChild(this.popup1, 6);
        this.select = PARTNER.ATTRIBUTE;

        // 经验条
        this._expBottom = NumUnit.initImage(215, 110, resPlist.bar_hun_floor, this.bg);
        this._effect_hun = NumUnit.onEffectforever(this.bg, this._expBottom.x - 135, this._expBottom.y + 18, "skeleton_ninja_hun", "texture_ninja_hun", "effect_ninja_hun");
        this._effect_hun.setLocalZOrder(2);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.bar_hun));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = this._expBottom.x;
        this._expTop.y = this._expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this.bg.addChild(this._expTop, 1);

        this._txt_unLock = NumUnit.initLabel(this._expBottom.x, this._expBottom.y, this.bg, Cache.languageConfig.Partner_unlock, "-/-");
        this._txt_unLock.setLocalZOrder(2);
        this.updateSoul();

        var soulBtn = new cc.MenuItemImage(resPlist.icon_add, resPlist.icon_add, this.onSoulComing, this);
        soulBtn.setPosition(355, this._txt_unLock.y);

        // 详细属性 按钮
        var attributeBtn = this._attributeBtn = new cc.MenuItemImage(UiRes.button_middle_choose, UiRes.button_middle_down, function() { this.sidePopup(PARTNER.ATTRIBUTE); }, this);
        attributeBtn.setPosition(120, 50);
        var txt_attribtte = NumUnit.initLabelWithStrParser(attributeBtn.width / 2, attributeBtn.height / 2, attributeBtn, LANSTR.PartnerMain_attribtte, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        txt_attribtte.setLocalZOrder(2);

        // 技能升级 按钮
        var mannerBtn = this._mannerBtn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() { this.sidePopup(PARTNER.MANNER); }, this);
        mannerBtn.setPosition(290, 50);
        var txt_manner = NumUnit.initLabelWithStrParser(mannerBtn.width / 2, mannerBtn.height / 2, mannerBtn, LANSTR.PartnerMain_manner, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        txt_manner.setLocalZOrder(2);


        // 进阶
        this._developBtn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.upgradeQuality, this);
        this._developBtn.setPosition(440, 232);
        NumUnit.initLabelWithStrParser(this._developBtn.width / 2, this._developBtn.height / 2, this._developBtn, LANSTR.PartnerMain_develop, null, null, null, null, null, null, null, gameColor.btn_blue, 3);

        // 进阶 提示
        var developTipBtn = new cc.MenuItemImage(resPlist.btn_quality, resPlist.btn_quality, this.upgradeTip, this);
        developTipBtn.setPosition(360, 245);
        this._developTipBtn = developTipBtn

        // 觉醒高光
        this._awakenLightBtn = new cc.MenuItemImage(resPlist.awaken_light, resPlist.awaken_light, this.toAwaken, this);
        this._awakenLightBtn.setPosition(this._developBtn.x, this._developBtn.y);
        this._awakenLightBtn.setVisible(false);

        // 升级
        var upgradeBtn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.upgradeLevel, this);
        upgradeBtn.setPosition(440, 170);
        NumUnit.initLabelWithStrParser(upgradeBtn.width / 2, upgradeBtn.height / 2, upgradeBtn, LANSTR.PartnerMain_upgrade, null, null, null, null, null, null, null, gameColor.btn_blue, 3);

        // 尾兽
        var tailBtn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTail, this);
        tailBtn.setPosition(440, 108);
        NumUnit.initLabelWithStrParser(tailBtn.width / 2, tailBtn.height / 2, tailBtn, LANSTR.PartnerMain_tail, null, null, null, null, null, null, null, gameColor.btn_blue, 3);

        // 友情
        var friendBtn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onFriend, this);
        friendBtn.setPosition(440, 46);
        NumUnit.initLabelWithStrParser(friendBtn.width / 2, friendBtn.height / 2, friendBtn, LANSTR.PartnerMain_8_gate, null, null, null, null, null, null, null, gameColor.btn_blue, 3);
        this._friendBtn  = friendBtn

        if(this._hero.bagate_level > 0)
            this.bamenImage = NumUnit.initImage(this._friendBtn.width/2, 10, NumUnit.getBamenSprite(this._hero.bagate_level), this._friendBtn);

        // 宝石
        if(gamePlayer.team_lv >= (ConfigGlobalVar.GEM_OPEN_LV || 0))
        {
            var gemBtn = NumUnit.initButtonUI(resPlist.gem_page, resPlist.gem_page, this.goGemLayer, this);
            gemBtn.setPosition(10, this.bg.height/2);
            this.bg.addChild(gemBtn, 5);
        }


        this.refreshNinjaToolButton();

        this.menu = cc.Menu.create(soulBtn, attributeBtn, mannerBtn, this._developBtn, this._awakenLightBtn, upgradeBtn, tailBtn, friendBtn, developTipBtn);
        this.menu.setPosition(0, 0);
        this.bg.addChild(this.menu, 3);

        // 6个装备按钮
        this.high_quality_txt = NumUnit.initLabel(385, 380, this.bg, 26, LANSTR.Max_quality || "", gameColor.gold, null, 0, 0, 0.5);
        var equips = this._hero.getEquip()
        if(equips)
        {
            for (var i = 1; i <= 6; i++)
            {
                this.equipBtns[i] = this.addEquipBtn(i, this._hero.getEquip()[i]);

                if (i == 1)
                {
                    this.btn_equip_guide = this.equipBtns[1];
                }
            }

            this.high_quality_txt.setVisible(false)
        }
        else
        {
            this.high_quality_txt.setVisible(true)
        }
        this.upgradeQualityPrompt();

        // 姓名、属性类型
        var name_floor = NumUnit.initImage(170, 265, resPlist.ninja_name, this.bg);
        this.txt_name = NumUnit.initLabel(name_floor.width / 2, name_floor.height / 2, name_floor, Cache.languageConfig.Partner_name, this._hero.config.name);
        this.icon_type = NumUnit.initImage(name_floor.x - 90, name_floor.y, "#hero_type_" + this._hero.config.hero_type + ".png", this.bg, 1);

        // 各项属性
        this.initProperty();

        // 尾兽小圆圈
        this.updateTails();

        // 关闭按钮
        NumUnit.initBtnClose(this.bg.width, this.bg.height - 10, this.bg, this.onClose, 4, this);

        // 左按钮
        var btn_left = NumUnit.initButtonUI(UiRes.button_arrow_left, UiRes.button_arrow_left, this.onLeft, this);
        btn_left.setPosition(50, WINSIZE.height / 2);
        this.addChild(btn_left, 8);
        // 右按钮
        var btn_right = NumUnit.initButtonUI(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onRight, this);
        btn_right.setPosition(WINSIZE.width - 50, WINSIZE.height / 2);
        this.addChild(btn_right, 8);


        // 通过跳转的装备界面
        if (NinjaMainLayer.lastEquip && NinjaMainLayer.lastEquipIndex > 0)
        {
            var equipView = new EquipView(this._hero, NinjaMainLayer.lastEquip, NinjaMainLayer.lastEquipIndex, this.equipEquip, this);
            this.addChild(equipView, 10);
        }

        // 通过跳转的上个战斗地图
        if (mapMainIsAgain)
        {
            mapMainIsAgain = false;
            var targe = cc.director.getRunningScene();
            var difficult = parseInt(mapMainChapterId / 1000) % 10 + 1;
            var fightGo = new FightGoView(mapMainChapterId, targe, difficult);
            targe.addChild(fightGo, 25);
        }

        // 装备更新 （扫荡、尾兽用）
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateEquip, function() {
            _this.updateEquip();
            _this.updateSoul();
            _this.updateTails();
        }, Delgate.delgate_PartnerMain);

        // 忍者变更
        EventDispatcher.shared().addListener(EventConst.updateHeroView, function(cmd, data) {
            var hero = data;
            if (hero.link)
                hero = _this._hero = hero.link.getUnzipObj();
            else
                hero = _this._hero = hero.getUnzipObj();

            for (var i = 0; i < _this._heros.length; i++)
            {
                if (_this._heros[i].id == hero.id)
                {
                    _this._index = i;
                    break;
                }
            }
            NinjaMainLayer.lastHeroId = _this._hero.id;
            _this.icon_type.removeFromParent();
            _this.icon_type = NumUnit.initImage(80, 265, "#hero_type_" + hero.config.hero_type + ".png", _this.bg, 1);
            _this.txt_name.setString(hero.config.name);
            _this.addArmatureHero(hero);

            _this.updateEquip();
            _this.updateSoul();
            _this.updateTails();
        }, Delgate.delgate_PartnerMain);

        // 忍者动画
        this.addScroll();

        // 监听觉醒事件
        EventDispatcher.shared().addListener(EventConst.updateAwakenSkill, function(cmd, data) {
            // 创建待飞行的装备图
            _this.equipImgs = [];

            var equips = _this._hero.getEquip()
            if(equips)
            {
                for (var j = 1; j <= 6; j++)
                {
                    var equip = equips[j];
                    _this.equipImgs[j] = NumUnit.initImageTwo(_this.equipBtns[j].x, _this.equipBtns[j].y, "#equip_" + equip.config.img_id + ".jpg", "#item_frame_" + equip.config.quality + ".png", _this.bg, 4);
                    _this.equipImgs[j].tag = j;
                }
            }

            _this.upgradeObj = {};
            _this.upgradeObj.maxhp = _this._hero.maxhp;
            _this.upgradeObj.physicDmg = _this._hero.physicDmg;
            _this.upgradeObj.magicDmg = _this._hero.magicDmg;
            _this.upgradeObj.physicDef = _this._hero.physicDef;
            _this.upgradeObj.magicDef = _this._hero.magicDef;
            _this.upgradeObj.physicCirt = _this._hero.physicCirt;
            _this.upgradeObj.magicCirt = _this._hero.magicCirt;
            _this.upgradeObj.power = _this._hero.getPower();

            for (var i in gamePlayer.getHeros)
            {
                if (_this._hero.config.id == gamePlayer.getHeros[i].config.id)
                {
                    gamePlayer.getHeros[i].has_awake = 1;
                }
            }

            _this._hasEquip = true;
            _this.isQualitying = true;  // 进阶中
            _this._hero.quality.quality = Hero.QUALITY_JUEXING;
            _this.updateEquip();    // 更新装备

            // 飞装备
            _this.flyEquip();
            NinjaMainLayer.needUpdate = true;

            _this.addArmatureHero(_this._hero);   // 忍者动画

        }, Delgate.delgate_PartnerMain);
    },

    addScroll: function() {
        this.addArmatureHero(this._hero);   // 忍者动画
    },

    // 装备更新
    refreshNinjaToolButton: function() {
        if(this._ninjaToolBtn) this._ninjaToolBtn.removeFromParent(true);
        var hasIcon = !!cc.spriteFrameCache.getSpriteFrame("tool_page.png");
        var texture = hasIcon ? resPlist.tool_page : UiRes.button_small_blue_up;
        var button = this._ninjaToolBtn = NumUnit.initButtonUI(texture, texture, this.goNinjaToolLayer, this);
        button.setPosition(10, this.bg.height/2 - 80);
        button.setScale(0.9);
        if(!hasIcon) NumUnit.initLabelYellow(button.width/2, button.height/2, button, 22, LANSTR.ninja_tool_equip || "Equip");
        this.bg.addChild(button, 7);
        // J277: nút "Hoán đổi" Gem/Equip — cùng cột tab bên trái, NGAY TRÊN tab Gem (dưới cùng là nút Thuộc tính, không đè).
        if (this._swapGearBtn) this._swapGearBtn.removeFromParent(true);
        var swapBtn = this._swapGearBtn = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.goSwapGearLayer, this);
        swapBtn.setPosition(10, this.bg.height/2 + 80);
        swapBtn.setScale(0.9);
        NumUnit.initLabelYellow(swapBtn.width/2, swapBtn.height/2, swapBtn, 22, "Hoán đổi");
        this.bg.addChild(swapBtn, 7);
        if (!this._skinBtn) {
            this._skinBtn = this._btn_skin = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onSkin, this);
            this._skinBtn.setPosition(10, this.bg.height/2 - 160);
            this._skinBtn.setScale(0.9);
            NumUnit.initLabelYellow(this._skinBtn.width/2, this._skinBtn.height/2, this._skinBtn, 22, "Skin");
            this.bg.addChild(this._skinBtn, 7);
        }
        this.refreshSkinInfo();
    },
    refreshSkinInfo: function() {
        this._skinBtn.setVisible(false);
        this._skinInfo = null;
        EventDispatcher.shared().removeListenerByDelgate(this, "SkinInfo");
        EventDispatcher.shared().addListener("SkinInfo", function(cmd, pkg) {
            if (!pkg.data || String(pkg.data.hero_id) !== String(this._hero.id)) return;
            EventDispatcher.shared().removeListenerByDelgate(this, "SkinInfo");
            if (pkgReader.getPkgError(pkg)) return;
            this._skinInfo = pkg.data;
            this._skinBtn.setVisible(pkg.data.enabled === true);
        }, this);
        Netty.shared().sendPackage("SkinInfo", {hero_id:this._hero.id});
    },
    onSkin: function() {
        if (!this._skinInfo || this._skinInfo.enabled !== true || String(this._skinInfo.hero_id) !== String(this._hero.id)) return;
        var self = this;
        this.addChild(new SkinView(this._hero, this._skinInfo, function(info) {
            if (String(info.hero_id) !== String(self._hero.id)) return;
            var changed = Number(self._hero.skinWear || 0) !== Number(info.wear || 0) || self._armSkin !== Number(info.wear || 0);
            self._skinInfo = info;
            self._skinBtn.setVisible(info.enabled === true);
            if (changed) { self._hero.skinWear = Number(info.wear) || 0; self._armSkin = self._hero.skinWear; self.addArmatureHero(self._hero); }   // J386
        }), 20);
    },
    updateEquip: function() {
        this.refreshNinjaToolButton();
        this._hero._equips = this._hero.link._equips;

        var equips = this._hero.getEquip()

        if(equips)
        {
            for (var i = 1; i <= 6; i++)
            {
                if(this.equipBtns[i] != null) {
                    this.equipBtns[i].removeFromParent(true);
                    this.equipBtns[i] = null;
                } 
                this.equipBtns[i] = this.addEquipBtn(i, equips[i]);
            }

            this.high_quality_txt.setVisible(false)
        }
        else
        {
            for (var i = 1; i <= 6; i++)
            {
                if(this.equipBtns[i] != null) {
                    this.equipBtns[i].removeFromParent(true);
                    this.equipBtns[i] = null;
                } 
            }

            this.high_quality_txt.setString(LANSTR.Max_quality || "");
            this.high_quality_txt.setVisible(true);
        }

        this.upgradeQualityPrompt();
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

    // 尾兽小圆圈
    updateTails: function() {
        if (this._tail_ball)
        {
            this._tail_ball.removeFromParent();
            this._tail_ball = null;
        }
        this._tail_ball = cc.Node.create();
        this._tail_ball.setPosition(45, this.bg.height - 290);
        this.bg.addChild(this._tail_ball);

        this._hero.beasts = this._hero.link.beasts;

        for (var i = 0; i < 9; i++)
        {
            var texture = resPlist.tails_icon_dark;
            if (this._hero.beasts[Tails.TAILS_ID_ONE + i])
                texture = resPlist.tails_icon;
            var ball = NumUnit.initImage(0, 28 * i, texture, this._tail_ball);
            ball.scale = 0.3;
        }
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
        
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroView, this._hero);
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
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

        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroView, this._hero);
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
    },

    // 更新忍者动画
    addArmatureHero: function(hero) {
        if (this.armatureHero)
        {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }

        var icon_id = Hero.getModelId(hero);   // J386: có tính skin đang mặc (trước dùng getHeroAwakenIconId ⇒ luôn mặc định)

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

    // 6个装备按钮
    addEquipBtn: function(index, equip) {
        if (!equip)
            return;

        var _this = this;
        var btn = null;

        // 查看装备
        var showEquip = function() {
            var equipView = new EquipView(_this._hero, equip, index, _this.equipEquip, _this);
            this.addChild(equipView, 10);
        };

        // 未装备时
        if (equip.status == Equip.EQUIP_NONE)
        {
            if (this._hero.quality.quality <= Hero.QUALITY_MAX_QUALITY - 1)
                btn = new cc.MenuItemImage(resPlist.equip_floor, resPlist.equip_floor, showEquip, this);
            else
                btn = new cc.MenuItemImage(resPlist.equip_floor, resPlist.equip_floor, function() { }, this);
            btn.tag = index;
            if (gamePlayer.findEquipNum(equip.id) && this._hero.quality.quality <= Hero.QUALITY_MAX_QUALITY - 1)
            {
                if (equip.config.level > this._hero.level || equip.config.quality > this._hero.quality.quality)
                {
                    NumUnit.initImage(btn.width / 2 + 15, btn.height / 2 + 15, resPlist.add_blue_big, btn);
                    NumUnit.initImage(btn.width / 2, btn.height / 2 - 25, resPlist.text_weizhuangbei, btn);   // 未装备
                } else
                {
                    NumUnit.initImage(btn.width / 2 + 15, btn.height / 2 + 15, resPlist.add_green_big, btn);
                    NumUnit.initImage(btn.width / 2, btn.height / 2 - 25, resPlist.text_kezhuangbei, btn);    // 可装备
                }
            } else if (gamePlayer.findForgeResult(equip) && this._hero.quality.quality <= Hero.QUALITY_MAX_QUALITY - 1)
            {
                if (equip.config.level > this._hero.level || equip.config.quality > this._hero.quality.quality)
                {
                    NumUnit.initImage(btn.width / 2 + 15, btn.height / 2 + 15, resPlist.add_blue_big, btn);
                    NumUnit.initImage(btn.width / 2, btn.height / 2 - 25, resPlist.text_weizhuangbei, btn);   // 未装备
                } else
                {
                    NumUnit.initImage(btn.width / 2 + 15, btn.height / 2 + 15, resPlist.add_green_big, btn);
                    NumUnit.initImage(btn.width / 2, btn.height / 2 - 25, resPlist.text_kehecheng, btn);      // 可合成
                }
            } else
            {
                NumUnit.initImage(btn.width / 2, btn.height / 2 - 25, resPlist.text_wuzhuangbei, btn);        // 无装备
            }
        } else
        {
            // 有装备时
            var str_name = "#equip_" + equip.config.img_id + ".jpg";
            btn = new cc.MenuItemImage(str_name, str_name, showEquip, this);
            btn.tag = index;

            NumUnit.initImage(btn.width / 2, btn.height / 2, "#item_frame_" + equip.config.quality + ".png", btn); // 品质边框
        }

        btn.x = 334 + 102 * ((index - 1) % 2);
        btn.y = this.bg.height - 102 * (Math.floor((index - 1) / 2) + 1) + 35;
        this.menu.addChild(btn);

        return btn;
    },

    // 穿上装备
    equipEquip: function(index, equip) {
        this._hasEquip = true;

        this.onEffectEquip(this.equipBtns[index].x, this.equipBtns[index].y);

        // 飘字
        var strArr = EquipView.fightIntro(equip.config);
        for (var i in strArr)
        {
            var txt = NumUnit.initLabelBlack(160, 480, this.bg, 24, strArr[i], cc.color.GREEN);
            txt.setOpacity(0);
            txt.setLocalZOrder(3);
            var delay = cc.DelayTime.create(i * 0.6);
            var moveUp = cc.MoveBy.create(0.7, cc.p(0, 60));
            var fade = cc.FadeTo.create(0.7, 100);
            var seq = cc.Sequence.create(delay, cc.CallFunc.create(function() {
                this.setOpacity(255);
            }, txt), cc.Spawn.create(moveUp, fade), cc.CallFunc.create(function() {
                this.removeFromParent();
            }, txt));
            txt.runAction(seq);
        }

        this.updateEquip();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
    },

    // 各项属性
    initProperty: function() {
        var name_level = NumUnit.initImage(45, 215, resPlist.text_level, this.bg, 0, 0); // 等级
        this._txt_level = NumUnit.initLabel(name_level.x + name_level.width - 15, name_level.y - 3, this.bg, 30, this._hero.level, null, null, 0, 0, 0);

        var name_power = NumUnit.initImage(180, name_level.y, resPlist.text_fight, this.bg, 0, 0); // 战斗力
        var txt_power = NumUnit.initLabel(name_power.x + name_power.width + 5, name_power.y - 3, this.bg, 30, this._hero.getPower(), null, null, 0, 0, 0);

        var name_exp = NumUnit.initImage(name_level.x, 165, resPlist.text_exp, this.bg, 0, 0); // 经验
        this._txt_exp = NumUnit.initLabel(name_exp.x + name_exp.width - 15, name_exp.y - 3, this.bg, 30, this._hero.exp + "/" + this._hero.maxExp, null, null, 0, 0, 0);

        var quality_floor = NumUnit.initImage(160, this.bg.height - 45, resPlist.ninja_level_frame, this.bg);
        var quality_name = NumUnit.initImage(quality_floor.x, quality_floor.y, "#ninja_level_" + this._hero.quality.quality + ".png", this.bg, 1);

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateHero, function() {
            // J426: màn Ninja cũ (đã bị engine giải phóng mà listener chưa gỡ) ⇒ bỏ qua, không đụng node chết.
            if (!NumUnit.nodeAlive(_this.bg)) return;
            if (_this._hero.link)
                 _this._hero = _this._hero.link.getUnzipObj();
            else
                _this._hero = _this._hero.getUnzipObj();
            //_this._hero = _this._hero.link.getUnzipObj();
            NumUnit.safeRemove(quality_name);
            quality_name = NumUnit.initImage(quality_floor.x, quality_floor.y, "#ninja_level_" + _this._hero.quality.quality + ".png", _this.bg, 1);
            txt_power.setString(_this._hero.getPower());
            _this.updateExp();

        // J426: icon Bát Môn cũ có thể đã bị native giải phóng (iOS/Android "Invalid Native Object" ở đây) ⇒
        // xoá an toàn + luôn gán null, không bao giờ xoá lại object đã chết.
        NumUnit.safeRemove(_this.bamenImage); _this.bamenImage = null;
        if(_this._hero.bagate_level > 0 && NumUnit.nodeAlive(_this._friendBtn))
            _this.bamenImage = NumUnit.initImage(_this._friendBtn.width/2, 10, NumUnit.getBamenSprite(_this._hero.bagate_level), _this._friendBtn);
        }, Delgate.delgate_PartnerMain);
    },

    // 更新经验条
    updateExp: function() {
        this._txt_level.setString(this._hero.level);
        this._txt_exp.setString(this._hero.exp + "/" + this._hero.maxExp);
        //        if(this._hero.exp == this._hero.maxExp) {
        //            this._expBottom.setSpriteFrame("ninja_exp_max.png");
        //        } else {
        //            this._expBottom.setSpriteFrame("ninja_exp_floor.png");
        //        }
    },

    // 升级界面（吃经验）
    upgradeLevel: function() {
        var upgradeView = new UpgradeView(this._hero);
        this.addChild(upgradeView, 10);
    },

    // 进阶提示
    upgradeQualityPrompt: function() {
        // 到达最高品阶
        this._awakenLightBtn.setVisible(false);

        if (this._hero.quality.quality == Hero.QUALITY_LIUDAO)
        {
            if (this._light_btn)
            {
                this._light_btn.visible = false;
            }

            this._developBtn.visible = false;

            if (this._hero.config.can_awake == AWAKE_YES)
            {
                for (var i = 1; i <= 6; i++)
                {
                    if (this._hero.getEquip()[i].status == Equip.EQUIP_NONE)
                    {
                        if (this._light_btn)
                        {
                            this._light_btn.visible = false;
                        }
                        return;
                    }
                }

                this._awakenLightBtn.setVisible(true);
            }
            else
            {
                this._developTipBtn.visible = false
            }

            return;
        } else if (this._hero.quality.quality == Hero.QUALITY_AWAKENONE)
        {
            //has awaken
            this._developBtn.visible = true;

        } else if (this._hero.quality.quality == Hero.QUALITY_AWAKENTWO) //觉醒+2
        {
            this._developBtn.visible = true;

        }
        else if (this._hero.quality.quality == Hero.QUALITY_SUPER_AWAKENONE) //超觉醒+1
        {
            this._developBtn.visible = true;

        }
        else if (this._hero.quality.quality == Hero.QUALITY_SUPER_AWAKETWO) //超觉醒+2
        {
            this._developBtn.visible = true;

        }

        else if (this._hero.quality.quality == Hero.QUALITY_SUPER_AWAKETHERR) // 超觉醒+3
        {
            this._developBtn.visible = false;
            if (this._light_btn)
            {
                this._light_btn.visible = false;
            }

            this._developTipBtn.visible = false
            return;
        }

        this._developBtn.visible = true;
        this._developTipBtn.visible = true

        for (var i = 1; i <= 6; i++)
        {
            if (this._hero.getEquip()[i].status == Equip.EQUIP_NONE)
            {
                if (this._light_btn)
                {
                    this._light_btn.visible = false;
                }
                return;
            }
        }

        // 进阶为六道 尾兽要求满 魂魄数>=100
        if (this._hero.quality.quality == Hero.QUALITY_LIUDAO - 1)
        {
            this._hero.beasts = this._hero.link.beasts;
            if (Object.keys(this._hero.beasts).length < 9 || this._hero.beasts[Tails.TAILS_ID_ONE + 8].level < Tails.MAX_LEVEL)
            {
                return;
            }

            if (gamePlayer.findSoulNum(this._hero.id) < 100)
                return;
        }

        if (this._light_btn)
        {
            this._light_btn.visible = true;
            this._light_btn.gotoAndPlay("effect");
            return;
        }

        this._light_btn = DragonBonesNode.create("skeleton_develop_btn", "texture_develop_btn", "effect_develop_btn");
        if (this._light_btn)
        {
            this._light_btn.setPosition(this._developBtn.x, this._developBtn.y);
            this.bg.addChild(this._light_btn, 5);
            this._light_btn.gotoAndPlay("effect");
            juggler.add(this._light_btn);
        }
    },

    // 进阶
    upgradeQuality: function() {
        for (var i = 1; i <= 6; i++)
        {
            if (this._hero.getEquip()[i].status == Equip.EQUIP_NONE)
            {
                NumUnit.prompts(LANSTR.PartnerMain_urgradequality);
                return;
            }
        }

        var qualityData = Config.hero_quality_up[this._hero.quality.quality]

        // if (this._hero.quality.quality == Hero.QUALITY_LIUDAO - 1)
        // {
        //     // 六道
        //     this._hero.beasts = this._hero.link.beasts;
        //     if (Object.keys(this._hero.beasts).length < 9 || this._hero.beasts[Tails.TAILS_ID_ONE + 8].level < Tails.MAX_LEVEL)
        //     {
        //         NumUnit.prompts(LANSTR.PartnerMain_urgradequality_tails);
        //         return;
        //     }

        //     if (gamePlayer.findSoulNum(this._hero.id) < 100)
        //     {
        //         NumUnit.prompts(LANSTR.PartnerMain_urgradequality_hun);
        //         return;
        //     }
        // }

        // 升级 觉醒+1 特殊处理
        if (qualityData.type == 2)
        {
            // 觉醒+1
            if (gamePlayer.findSoulNum(this._hero.id) < 300)
            {
                NumUnit.prompts(LANSTR.PartnerMain_awaken_one_hun);
                return;
            }

            var equip_arr = this._hero.config.awake2_equip_ids.split(",");

            if (equip_arr != "")
            {
                for (var i = 0; i < equip_arr.length; ++i)
                {
                    var flag = false
                    var equip_id = equip_arr[i]
                    for (var j = 0; j < gamePlayer.equips.length; j++)
                    {
                        if (equip_id == gamePlayer.equips[j].config.id)
                        {
                            flag = true
                            break;
                        }
                    }

                    if (!flag)
                    {
                        // 道具不足
                        if (Config.equip[equip_id])
                            NumUnit.prompts(cc.formatStr(LANSTR.PartnerMain_awaken3_equip, Config.equip[equip_id]["name"]));
                        else
                            NumUnit.prompts(LANSTR.PartnerMain_awaken3_equip_ex)
                        return;
                    }
                }
            }
        }


        this._hero.beasts = this._hero.link.beasts;
        var tailNum = qualityData.need_fruit

        if (tailNum > 0 && (Object.keys(this._hero.beasts).length < tailNum || this._hero.beasts[Tails.TAILS_ID_ONE + (tailNum - 1)].level < qualityData.fruit_level))
        {
            NumUnit.prompts(LANSTR.PartnerMain_urgradequality_tails);
            return;
        }

        if (qualityData.need_soul > 0 && gamePlayer.findSoulNum(this._hero.id) < qualityData.need_soul)
        {
            NumUnit.prompts(cc.formatStr(LANSTR.PartnerMain_super_awaken_one, qualityData.need_soul));
            return;
        }

        var equip_arr = qualityData.need_item.split(",");
        if (equip_arr != "" && equip_arr != "0")
        {
            var itemList = {}
            for (var j = 0; j < equip_arr.length; j++)
            {
                var key = equip_arr[j]
                if(!itemList[key])
                {
                    itemList[key] = 1
                }
                else
                {
                    itemList[key]++
                }
            }


            for (k in itemList)
            {
                var flag = false
                var equip_id = k

                if (itemList[k] <= gamePlayer.findEquipNum(equip_id))
                {
                    flag = true
                }


                if (!flag)
                {
                    // 道具不足
                    if (Config.equip[equip_id])
                        NumUnit.prompts(cc.formatStr(LANSTR.PartnerMain_awaken4_equip,  itemList[k], Config.equip[equip_id]["name"]));
                    else
                        NumUnit.prompts(LANSTR.PartnerMain_awaken3_equip_ex)
                    return;
                }
            }
        }
  

        // if (this._hero.quality.quality == Hero.QUALITY_AWAKENTWO - 1)
        // {
        //     // 觉醒+2
        //     if (gamePlayer.findSoulNum(this._hero.id) < 400)
        //     {
        //         NumUnit.prompts(LANSTR.PartnerMain_awaken_two_hun);
        //         return;
        //     }

        //     var equip_arr = this._hero.config.awake3_equip_ids.split(",");

        //     if (equip_arr != "")
        //     {
        //         for (var i = 0; i < equip_arr.length; ++i)
        //         {
        //             var flag = false
        //             var equip_id = equip_arr[i]
        //             for (var j = 0; j < gamePlayer.equips.length; j++)
        //             {
        //                 if (equip_id == gamePlayer.equips[j].config.id)
        //                 {
        //                     flag = true
        //                     break;
        //                 }
        //             }

        //             if (!flag)
        //             {
        //                 // 道具不足
        //                 if (Config.equip[equip_id])
        //                     NumUnit.prompts(cc.formatStr(LANSTR.PartnerMain_awaken3_equip, Config.equip[equip_id]["name"]));
        //                 else
        //                     NumUnit.prompts(LANSTR.PartnerMain_awaken3_equip_ex)
        //                 return;
        //             }
        //         }
        //     }

        // }

        // if (this._hero.quality.quality == Hero.QUALITY_SUPER_AWAKENONE - 1)
        // {
        //     // 超凡觉醒
        //     if (gamePlayer.findSoulNum(this._hero.id) < 500)
        //     {
        //         NumUnit.prompts(cc.formatStr(LANSTR.PartnerMain_super_awaken_one, 500));
        //         return;
        //     }

        //     var equip_arr = this._hero.config.awake4_equip_ids.split(",");
        //     if (equip_arr != "")
        //     {
        //         var itemList = {}
        //         for (var j = 0; j < equip_arr.length; j++)
        //         {
        //             var key = equip_arr[j]
        //             if(!itemList[key])
        //             {
        //                 itemList[key] = 1
        //             }
        //             else
        //             {
        //                 itemList[key]++
        //             }
        //         }


        //         for (k in itemList)
        //         {
        //             var flag = false
        //             var equip_id = k

        //             if (itemList[k] <= gamePlayer.findEquipNum(equip_id))
        //             {
        //                 flag = true
        //             }


        //             if (!flag)
        //             {
        //                 // 道具不足
        //                 if (Config.equip[equip_id])
        //                     NumUnit.prompts(cc.formatStr(LANSTR.PartnerMain_awaken4_equip,  itemList[k], Config.equip[equip_id]["name"]));
        //                 else
        //                     NumUnit.prompts(LANSTR.PartnerMain_awaken3_equip_ex)
        //                 return;
        //             }
        //         }
        //     }
        //     else
        //     {
        //         return
        //     }

        // }

        // 创建待飞行的装备图
        this.equipImgs = [];
        for (var j = 1; j <= 6; j++)
        {
            var equip = this._hero.getEquip()[j];
            this.equipImgs[j] = NumUnit.initImageTwo(this.equipBtns[j].x, this.equipBtns[j].y, "#equip_" + equip.config.img_id + ".jpg", "#item_frame_" + equip.config.quality + ".png", this.bg, 4);
            this.equipImgs[j].tag = j;
        }

        this.upgradeObj = {};
        this.upgradeObj.maxhp = this._hero.maxhp;
        this.upgradeObj.physicDmg = this._hero.physicDmg;
        this.upgradeObj.magicDmg = this._hero.magicDmg;
        this.upgradeObj.physicDef = this._hero.physicDef;
        this.upgradeObj.magicDef = this._hero.magicDef;
        this.upgradeObj.physicCirt = this._hero.physicCirt;
        this.upgradeObj.magicCirt = this._hero.magicCirt;
        this.upgradeObj.power = this._hero.getPower();

        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.UpgradeQuality, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PartnerMain, SVRCMD.UpgradeQuality);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                for (var j = 1; j <= 6; j++)
                {
                    _this.equipImgs[j].removeFromParent();
                }
                return;
            }
            if (_this._hero.link)
                _this._hero = _this._hero.link.getUnzipObj();
            else
                _this._hero = _this._hero.getUnzipObj();

            _this._hasEquip = true;
            _this.isQualitying = true;  // 进阶中
            _this.updateEquip();    // 更新装备

            // 飞装备
            _this.flyEquip();
            NinjaMainLayer.needUpdate = true;
        }, Delgate.delgate_PartnerMain);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeQuality, [this._hero.id]);
    },

    // 飞装备
    flyEquip: function() {
        var _this = this;
        for (var i = 1; i <= 6; i++)
        {
            //this.equipBtns[i].setEnabled(false);
            var delay = cc.DelayTime.create(i * 0.2);
            var moveto = cc.MoveTo.create(0.4, cc.p(160, 380));
            var easein = cc.EaseIn.create(moveto.clone(), 4);
            var seq = cc.Sequence.create(delay.clone(), easein.clone(), cc.CallFunc.create(function() {
                this.removeFromParent();
                if (this.tag == 6)
                {
                    EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
                    EventDispatcher.shared().dispatchEvent(EventConst.redMarkHonor);
                    if (_this.armatureHero)
                    {
                        _this.armatureHero.gotoAndPlay("win");
                    }
                    _this.onEffectQualiay();
                    //NumUnit.prompts(LANSTR.PartnerMain_jinjiechenggong);
                    // 飞数字
                    _this.showUpQuality();
                }
            }, this.equipImgs[i]));
            this.equipImgs[i].runAction(seq);
        }
    },

    // 进阶飞数字
    showUpQuality: function() {
        var strArr = [];
        if (this._hero.maxhp - this.upgradeObj.maxhp > 0)
            strArr.push(LANSTR.PartnerMain_hp + (this._hero.maxhp - this.upgradeObj.maxhp));
        if (this._hero.physicDmg - this.upgradeObj.physicDmg > 0)
            strArr.push(LANSTR.PartnerMain_physicDmg + (this._hero.physicDmg - this.upgradeObj.physicDmg));
        if (this._hero.magicDmg - this.upgradeObj.magicDmg > 0)
            strArr.push(LANSTR.PartnerMain_magicDmg + (this._hero.magicDmg - this.upgradeObj.magicDmg));
        if (this._hero.physicDef - this.upgradeObj.physicDef > 0)
            strArr.push(LANSTR.PartnerMain_phsicDef + (this._hero.physicDef - this.upgradeObj.physicDef));
        if (this._hero.magicDef - this.upgradeObj.magicDef > 0)
            strArr.push(LANSTR.PartnerMain_magicDef + (this._hero.magicDef - this.upgradeObj.magicDef));
        if (this._hero.physicCirt - this.upgradeObj.physicCirt > 0)
            strArr.push(LANSTR.PartnerMain_physicCirt + Math.round((this._hero.physicCirt - this.upgradeObj.physicCirt) * 100) + "%");
        if (this._hero.magicCirt - this.upgradeObj.magicCirt > 0)
            strArr.push(LANSTR.PartnerMain_magicCirt + Math.round((this._hero.magicCirt - this.upgradeObj.magicCirt) * 100) + "%");

        for (var i in strArr)
        {
            var txt = NumUnit.initLabelBlack(160, 480, this.bg, 24, strArr[i], cc.color.GREEN);
            txt.setOpacity(0);
            txt.setLocalZOrder(3);
            var delay = cc.DelayTime.create(i * 0.25 + 0.25);
            var moveUp = cc.MoveBy.create(0.25, cc.p(0, 60));
            var fade = cc.FadeTo.create(0.25, 100);
            var seq = cc.Sequence.create(delay, cc.CallFunc.create(function() {
                this.setOpacity(255);
            }, txt), cc.Spawn.create(moveUp, fade), cc.CallFunc.create(function() {
                this.removeFromParent();
            }, txt));
            txt.runAction(seq);
        }

        // 弹进阶窗
        var delay2 = cc.delayTime(strArr.length * 0.25 + 0.25);
        var func = cc.callFunc(function() {
            var popup = new UpQualityPopup(this._hero, this.upgradeObj);
            cc.director.getRunningScene().addChild(popup, 2);
            this.isQualitying = false;
        }, this);
        this.runAction(cc.sequence(delay2, func));
    },

    // 进阶效果
    onEffectQualiay: function() {
        if (this._light_hero)
        {
            this._light_hero.visible = true;
            this._light_hero.gotoAndPlay("effect");
        } else
        {
            this._light_hero = NumUnit.onEffectOnce(this.bg, 160, 310, "skeleton_hero_develop", "texture_hero_develop", "effect_hero_develop");
            this._light_hero.setLocalZOrder(5);
        }
    },

    // 装备效果
    onEffectEquip: function(xx, yy) {
        if (this._light_equip)
        {
            this._light_equip.setPosition(xx, yy);
            this._light_equip.visible = true;
            this._light_equip.gotoAndPlay("effect");
        } else
        {
            this._light_equip = NumUnit.onEffectOnce(this.bg, xx, yy, "skeleton_wear_equip", "texture_wear_equip", "effect_wear_equip");
            this._light_equip.setLocalZOrder(5);
        }
    },

    // 觉醒
    toAwaken: function() {
        cc.log("弹出觉醒界面");
        var target = cc.director.getRunningScene();
        var layer = new AwakenView(this._hero);
        target.addChild(layer, 2);
    },

    // 尾兽
    onTail: function() {
        if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.PartnerMain_leveldadao + ConfigGlobalVar.BEAST_OPEN_LV + LANSTR.PartnerMain_jikaifang);
            return;
        }
        this.initLayer = function() {
            var tails = new TailsUpgrade(this._hero);
            cc.director.getRunningScene().addChild(tails, 2);
        };
        this.addRes(res_tails);
    },

    // 友情
    onFriend: function() { 
        if(this._hero.has_awake == 0){
            NumUnit.prompts(LANSTR.BaMen_Open_Tips); 
            return;
        }
        var gemLayer = new HeroBaMenView(this._hero);
        this.addChild(gemLayer, 10);

        //NumUnit.prompts(LANSTR.BeastItemRender_weikaifang);    
        // if (gamePlayer.team_lv < ConfigGlobalVar.FRIEND_OPEN_LV)
        // {
        //     NumUnit.prompts(LANSTR.PartnerMain_leveldadao + ConfigGlobalVar.FRIEND_OPEN_LV + LANSTR.PartnerMain_jikaifang);
        //     return;
        // }

        // if (FriendshipView.openNinja)
        // {
        //     this.onClose();
        // } else
        // {
        //     NinjaMainLayer.openFriend = true;
        //     var targe = cc.director.getRunningScene();
        //     var layer = new FriendshipView(targe);
        //     targe.addChild(layer, 2);
        // }
    },

    // 魂魄来源
    onSoulComing: function() {
        var coming = new SoulComingView(this._hero);
        this.addChild(coming, 10);
    },

    // 左侧弹窗
    sidePopup: function(btnType) {

        if (this.isMoving)   // 移动中，则按钮无效
            return;

        this.isMoving = true;

        if (btnType == PARTNER.ATTRIBUTE)        // 详细属性
        {
            this._mannerBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            if (this.select != PARTNER.ATTRIBUTE)
            {
                this._attributeBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_choose));
            } else
            {
                this._attributeBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            }
        }
        else if (btnType == PARTNER.MANNER)      // 技能升级
        {
            this._attributeBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            if (this.select != PARTNER.MANNER)
            {
                this._mannerBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_choose));
            } else
            {
                this._mannerBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            }
        }

        if (this.select != PARTNER.NONE) // 当左侧有弹窗时
        {
            this.popup1.setLocalZOrder(1);  // 重新设置层级

            if (this.select == btnType)  // 当选中当前按钮时
            {
                var action3 = cc.MoveTo.create(0.3, cc.p(this.bg.x - 188, this.bg.y));
                this.bg.runAction(cc.Sequence.create(action3));

                var action4 = cc.MoveTo.create(0.3, cc.p(this.popup1.x + 255, this.popup1.y));
                this.popup1.runAction(cc.Sequence.create(action4, cc.CallFunc.create(function() {
                    this.removeChild(this.popup1);
                    this.select = PARTNER.NONE;
                    this.isMoving = false;
                }, this)));

                return;
            }

            // 新建一弹窗popup2 与 popup1 切换
            var action_1 = cc.MoveTo.create(0.1, cc.p(this.popup1.x + 350, this.popup1.y));
            this.popup1.runAction(cc.Sequence.create(action_1, cc.CallFunc.create(function() {
                this.removeChild(this.popup1);
            }, this)));

            this.popup2 = new PartnerPopup(btnType, this._hero);
            this.addChild(this.popup2, 0);

            var action_2 = cc.MoveTo.create(0.3, cc.p(this.popup2.x - 255, this.popup2.y));
            this.popup2.runAction(cc.Sequence.create(action_2, cc.CallFunc.create(function() {
                this.popup1 = this.popup2;
                this.popup1.setLocalZOrder(6);   // 完成动作后 设至上层
                this.select = btnType;
                this.isMoving = false;
            }, this)));

        }
        else    // 左侧没有弹窗时
        {
            var action1 = cc.MoveTo.create(0.3, cc.p(this.bg.x + 188, this.bg.y));
            this.bg.runAction(cc.Sequence.create(action1));

            this.popup1 = new PartnerPopup(btnType, this._hero);
            this.addChild(this.popup1, 1);

            var action2 = cc.MoveTo.create(0.3, cc.p(this.popup1.x - 255, this.popup1.y));
            this.popup1.runAction(cc.Sequence.create(action2, cc.CallFunc.create(function() {
                this.popup1.setLocalZOrder(6);   // 完成动作后 设至上层
                this.select = btnType;
                this.isMoving = false;
            }, this)));

        }
    },

    upgradeTip: function(){
        var coming = new UpgradeNeedView(this._hero);
        this.addChild(coming, 10);
    },

    goGemLayer: function(){
        var gemLayer = new PartnerGem(this._heros, this._index);
        this.addChild(gemLayer, 10);
    },

    goSwapGearLayer: function(){
        var swapLayer = new SwapGearView(this._heros, this._index);
        this.addChild(swapLayer, 10);
    },

    goNinjaToolLayer: function(){
        var gemLayer = new PartnerNinjaTool(this._heros, this._index);
        this.addChild(gemLayer, 10);
    },

    onClose: function() {
        if (this.isQualitying)
            return;

        NinjaMainLayer.lastHeroId = 0;
        EventDispatcher.shared().dispatchEvent(EventConst.updateNinjaMainView, [this._hero]);
        if (FriendshipView.openNinja)
        {
            FriendshipView.openNinja = false;
            MAINSCENE.currentViewStatus = MAINSCENE.FRIEND_VIEW;
            EventDispatcher.shared().dispatchEvent(EventConst.delFriendView2);
        }
        this._super();
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PartnerMain);

        if (NinjaMainLayer.needUpdate)
        {
            EventDispatcher.shared().dispatchEvent(EventConst.updateNinjaView); // 刷新伙伴界面
        } else if (this._hasEquip)
        {
            EventDispatcher.shared().dispatchEvent(EventConst.updateEquip);
            EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
        }

        NinjaMainLayer.needUpdate = false;
        //        Loading.removeRes(this._herosRes);
        if (this._light_hero)
        {
            juggler.remove(this._light_hero);
        }
        if (this._light_btn)
        {
            juggler.remove(this._light_btn);
        }
        if (this._light_equip)
        {
            juggler.remove(this._light_equip);
        }
        if (this._effect_hun)
        {
            juggler.remove(this._effect_hun);
        }
        if (this.armatureHero)
        {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }
        if (cc.sys.isNative)
        {
            //dgb.Cocos2dxFactory.destroyInstance();
        }

        if (this.bg)
            cc.eventManager.removeListeners(this.bg);

        this._herosId = null;
        this._herosRes = null;
        this.equipBtns = null;
        this.equipImgs = null;
        this.unLock_soul = null;
        this._super();
    }
});



