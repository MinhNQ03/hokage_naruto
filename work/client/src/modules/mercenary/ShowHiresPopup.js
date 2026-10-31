/**
 * Created by Administrator on 2014/10/8.
 */

var ShowHiresPopup = BaseLayer.extend({
    bg : null,
    menu : null,
    popup1 : null,
    popup2 : null,

    isMoving : false,   // 弹窗移动中
    select : null,      // 当前所选中的左侧弹窗
    icon_type : null,   // 忍者五行图标
    txt_name : null,    // 当前忍者名字
    armatureHero : null,// 当前忍者动画
    _txt_level : null,  // 当前忍者等级
    _txt_exp : null,    // 当前忍者经验

    _mannerBtn : null,
    _attributeBtn : null,
    _tail_ball : null,

    _obj:null,
    _hero:null,

    ctor : function (obj, hero) {
        this._super();

        var herocopy = new Hero(Config.hero[hero.hero_id]);
        herocopy.initUpdate(hero);
        herocopy.status = Hero.HERO_HAD;

        this._hero = herocopy.getUnzipObj();
        this._hero.beast = hero.beast;
        this._obj = obj;

        this.select = PARTNER.NONE;

        this.initBg();
    },

    initBg : function () {
        this.bg = NumUnit.initImage(WINSIZE.width/2+188, WINSIZE.height/2, resPlist.ninjia_baseboard, this, 2);

        // 初始显示 详细信息
        this.popup1 = new PartnerPopup(PARTNER.ATTRIBUTE, this._hero);
        this.popup1.setPosition(-255, 0);
        this.addChild(this.popup1, 6);
        this.select = PARTNER.ATTRIBUTE;

        // 详细属性 按钮
        var attributeBtn = this._attributeBtn = new cc.MenuItemImage(UiRes.button_middle_choose, UiRes.button_middle_down, function(){ this.sidePopup(PARTNER.ATTRIBUTE); }, this);
        attributeBtn.setPosition(120, 50);
        var txt_attribtte = NumUnit.initLabelWithStrParser(attributeBtn.width / 2, attributeBtn.height / 2, attributeBtn,LANSTR.PartnerMain_attribtte,null,null,null,null, null,null, null, gameColor.btn_yellow, 3);
        txt_attribtte.setLocalZOrder(2);

        // 技能升级 按钮
        var mannerBtn = this._mannerBtn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function () { this.sidePopup(PARTNER.MANNERCOPY); }, this);
        mannerBtn.setPosition(290, 50);
        var txt_manner = NumUnit.initLabelWithStrParser(mannerBtn.width / 2, mannerBtn.height / 2, mannerBtn,LANSTR.PartnerMain_manner,null,null, null,null,null, null, null,gameColor.btn_yellow,3);
        txt_manner.setLocalZOrder(2);

        this.menu = cc.Menu.create(attributeBtn, mannerBtn);
        this.menu.setPosition(0,0);
        this.bg.addChild(this.menu, 3);

        // 6个装备按钮
        var equips = this._hero.getEquip()
        if(equips)
        {
            for(var i = 1; i <= 6; i++)
            {
                this.addEquipBtn(i, equips[i]);
            }
        }


        // 姓名、属性类型
        var name_floor = NumUnit.initImage(170, 265, resPlist.ninja_name, this.bg);
        this.txt_name = NumUnit.initLabel(name_floor.width / 2, name_floor.height / 2, name_floor, 24, this._hero.config.name);
        this.icon_type = NumUnit.initImage(name_floor.x - 90, name_floor.y, "#hero_type_" + this._hero.config.hero_type + ".png", this.bg, 1);

        // 各项属性
        this.initProperty();

        // 尾兽小圆圈
        this.updateTails();

        // 关闭按钮
        NumUnit.initBtnClose(this.bg.width, this.bg.height - 10, this.bg, this.onClose, 4, this);

        // 忍者动画
        this.addArmatureHero(this._hero);
    },

    // 尾兽小圆圈
    updateTails:function() {
        if(this._tail_ball) {
            this._tail_ball.removeFromParent();
            this._tail_ball = null;
        }
        this._tail_ball = cc.Node.create();
        this._tail_ball.setPosition(45, this.bg.height - 290);
        this.bg.addChild(this._tail_ball);

        for(var i = 0; i < 9; i++) {
            var texture = resPlist.tails_icon_dark;
            if(this._hero.beast > i)
                texture = resPlist.tails_icon;
            var ball = NumUnit.initImage(0, 28*i, texture, this._tail_ball);
            ball.scale = 0.3;
        }
    },

    // 更新忍者动画
    addArmatureHero:function(hero) {
        var icon_id = Hero.getHeroAwakenIconId(hero);
        var _this = this;
        cc.loader.load(["res/character/skeleton_"+ icon_id +".json", "res/character/texture_"+ icon_id +".json", "res/character/texture_"+ icon_id + ".png"], function(){

            _this.armatureHero = DragonBonesNode.create("skeleton_"+ icon_id, "texture_"+ icon_id, "character_"+ icon_id);
            if(!_this.armatureHero)
                return ;

            _this.armatureHero.setPosition(160, 310);
            _this.armatureHero.scaleX = _this.armatureHero.scaleY = 1.2;
            _this.bg.addChild(_this.armatureHero, 1);
            _this.armatureHero.gotoAndPlay("wait");

            // 忍者动作还原
            var animationEnd = function (event) {
                if(event.getMovementID() != 'wait') {
                    _this.armatureHero.gotoAndPlay("wait");
                }
            };

            juggler.add(_this.armatureHero);

            if(DragonBonesNode.hasNativeArmature()) {
                var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
                _this.armatureHero.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, _this.armatureHero);
            }else{
                _this.armatureHero.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
            }

            var onTouch = cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true, // true 只会触发一个
                onTouchBegan: function (touch, event) {
                    var target = event.getCurrentTarget();

                    var locationInNode = target.convertToNodeSpace(touch.getLocation());
                    var rect = cc.rect(_this.armatureHero.x-50, _this.armatureHero.y, 100, 170);  // w:100 h:170

                    if (cc.rectContainsPoint(rect, locationInNode)) {
                        return true;
                    }
                    return false;
                },
                onTouchEnded: function (touch, event) {
                    var inx = Math.floor(Math.random()*6);
                    _this.armatureHero.gotoAndPlay(Hero.ACTION_NAME[inx]);
                }
            });

            cc.eventManager.addListener(onTouch, _this.bg);
        });
    },

    // 6个装备按钮
    addEquipBtn:function(index, equip) {
        if(!equip)
            return ;

        var img = null;

        if(equip.status == Equip.EQUIP_NONE) {
            img = cc.Sprite.create(resPlist.equip_floor);
            NumUnit.initImage(img.width/2, img.height/2-25, resPlist.text_wuzhuangbei, img);
        } else {
            img = cc.Sprite.create("#equip_" + equip.config.img_id + ".jpg");
            NumUnit.initImage(img.width/2, img.height/2, "#item_frame_" + equip.config.quality + ".png", img); // 品质边框
        }

        img.x = 334 + 102 * ((index-1) % 2);
        img.y = this.bg.height - 102 * (Math.floor((index-1)/2) + 1) + 35;
        this.bg.addChild(img);

        return img;
    },

    // 各项属性
    initProperty:function() {
        var name_level = NumUnit.initImage(45, 215, resPlist.text_level, this.bg, 0,0); // 等级
        this._txt_level = NumUnit.initLabel(name_level.x + name_level.width - 15, name_level.y-3, this.bg, 30, this._hero.level, null, null, 0,0,0);

        var name_power = NumUnit.initImage(180, name_level.y, resPlist.text_fight, this.bg, 0,0); // 战斗力
        var txt_power = NumUnit.initLabel(name_power.x + name_power.width + 5, name_power.y-3, this.bg, 30, this._hero.getPower(), null, null, 0,0,0);

        var name_exp = NumUnit.initImage(name_level.x, 165, resPlist.text_exp, this.bg, 0,0); // 经验
        this._txt_exp = NumUnit.initLabel(name_exp.x + name_exp.width - 15, name_exp.y-3, this.bg, 30, this._hero.exp + "/" + this._hero.maxExp, null,null,0,0,0);

        var quality_floor = NumUnit.initImage(160, this.bg.height-45, resPlist.ninja_level_frame, this.bg);
        var quality_name = NumUnit.initImage(quality_floor.x, quality_floor.y, "#ninja_level_" + this._hero.quality.quality + ".png", this.bg, 1);

        var name_from = NumUnit.initLabel(name_level.x, 115, this.bg, 28, LANSTR.comefrom, null, null,0,0,0);
        var icon = this._obj["player_icon"] ? this._obj["player_icon"] : 10010;
        var head = NumUnit.initImageTwo(name_from.x + 100, name_from.y, gamePlayer.getIcon(icon), gamePlayer.getFrame(icon), this.bg);
        head.scale = 0.4;
        var level_floor = NumUnit.initImage(name_from.x + 150, name_from.y, UiRes.team_level, this.bg);
        NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 22, this._obj.player_lv);
        var name_floor = NumUnit.initImage(name_from.x + 270, name_from.y, resPlist.name_frame, this.bg);
        NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, this._obj.player_name);
    },

    // 左侧弹窗
    sidePopup:function(btnType) {

        if(this.isMoving)   // 移动中，则按钮无效
            return ;

        this.isMoving = true;

        if(btnType == PARTNER.ATTRIBUTE)        // 详细属性
        {
            this._mannerBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            if(this.select != PARTNER.ATTRIBUTE) {
                this._attributeBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_choose));
            } else {
                this._attributeBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            }
        }
        else if(btnType == PARTNER.MANNERCOPY)      // 技能升级
        {
            this._attributeBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            if(this.select != PARTNER.MANNERCOPY) {
                this._mannerBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_choose));
            } else {
                this._mannerBtn.setNormalImage(cc.Sprite.create(UiRes.button_middle_up));
            }
        }

        if(this.select != PARTNER.NONE) // 当左侧有弹窗时
        {
            this.popup1.setLocalZOrder(1);  // 重新设置层级

            if(this.select == btnType)  // 当选中当前按钮时
            {
                var action3 = cc.MoveTo.create(0.3, cc.p(this.bg.x - 188, this.bg.y));
                this.bg.runAction(cc.Sequence.create(action3));

                var action4 = cc.MoveTo.create(0.3, cc.p(this.popup1.x + 255, this.popup1.y));
                this.popup1.runAction(cc.Sequence.create( action4,  cc.CallFunc.create(function() {
                    this.removeChild(this.popup1);
                    this.select = PARTNER.NONE;
                    this.isMoving = false;
                }, this)));

                return;
            }

            // 新建一弹窗popup2 与 popup1 切换
            var action_1 = cc.MoveTo.create(0.1, cc.p(this.popup1.x + 350, this.popup1.y));
            this.popup1.runAction(cc.Sequence.create( action_1, cc.CallFunc.create(function() {
                this.removeChild(this.popup1);
            }, this)));

            this.popup2 = new PartnerPopup(btnType, this._hero);
            this.addChild(this.popup2, 0);

            var action_2 = cc.MoveTo.create(0.3, cc.p(this.popup2.x - 255, this.popup2.y));
            this.popup2.runAction(cc.Sequence.create( action_2, cc.CallFunc.create(function() {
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
            this.popup1.runAction(cc.Sequence.create( action2, cc.CallFunc.create(function(){
                this.popup1.setLocalZOrder(6);   // 完成动作后 设至上层
                this.select = btnType;
                this.isMoving = false;
            }, this)));

        }
    },

    onExit:function() {
        if(this.armatureHero) {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }

        this._super();
    }
});