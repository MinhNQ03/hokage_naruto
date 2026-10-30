/**
 * Created by Administrator on 2014/7/19.
 */

var BoxShowHero = BaseLayer.extend({
    armatureHero:null,
    effect_up:null,
    effect_down:null,

    _hero:null,
    _backFun:null,
    _imgs:null,     // 四个技能图标
    popup:null,     // 技能说明底图

    ctor:function(hero, backFun) {
        this._super();

//        if(GameGuideStep == 2 || GameGuideStep == 3) {
//            EventDispatcher.shared().dispatchEvent(EventConst.deleteMaskLayer, []);
//        }

        this._hero = hero;
        this._backFun = backFun;

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.new_ninja_bg, this, -1);
        var scale = 1;
        if(WINSIZE.height > bg.height){
            scale = WINSIZE.height / bg.height;
            bg.scale = scale;
        }
        if(WINSIZE.width > bg.width){
            scale = WINSIZE.width / bg.width;
            bg.scale *= scale;
        }

        this.effect_down = DragonBonesNode.create("skeleton_hero_new_down", "texture_hero_new_down", "effect_hero_new_down");
        this.effect_down.setPosition(WINSIZE.width/2, 480);
        this.addChild(this.effect_down, 0);
        this.effect_down.gotoAndPlay("effect");
        juggler.add(this.effect_down);

        this.effect_up = DragonBonesNode.create("skeleton_hero_new_up", "texture_hero_new_up", "effect_hero_new_up");
        this.effect_up.setPosition(WINSIZE.width/2, 480);
        this.addChild(this.effect_up, 2);
        this.effect_up.gotoAndPlay("effect");
        juggler.add(this.effect_up);

        var _this = this;
        cc.loader.load(["res/character/skeleton_"+ hero.config.icon +".json", "res/character/texture_"+ hero.config.icon +".json", "res/character/texture_"+ hero.config.icon + ".png"], function(){

            _this.armatureHero = DragonBonesNode.create("skeleton_"+ hero.config.icon, "texture_"+ hero.config.icon, "character_"+ hero.config.icon);
            if(!_this.armatureHero)
                return ;

            _this.armatureHero.setPosition(WINSIZE.width/2, 400);
            _this.addChild(_this.armatureHero, 1);
            _this.armatureHero.gotoAndPlay("run");
            juggler.add(_this.armatureHero);
        });

        NumUnit.initImage(WINSIZE.width/2, WINSIZE.height - 40, resPlist.new_ninja_txt, this);
        var txt_name = NumUnit.initLabel(WINSIZE.width/2, 359, this, Cache.languageConfig.BoxShowHero_nameSize, hero.config.name, gameColor.ninja_yellow);
        txt_name.setLocalZOrder(3);
        var intro = NumUnit.initLabel(WINSIZE.width/2-240, 335, this, Cache.languageConfig.BoxShowHero_introSize, hero.config.intro + "\n" + hero.config.intro2, gameColor.ninja_yellow, null, 480, 115, 0, 1);

        var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        btn.setPosition(WINSIZE.width/2, 50);
        this.addChild(btn);
        NumUnit.initLabelYellow(btn.x, btn.y, this, 30, LANSTR.BoxShowHero_sure);

        var skills = hero.getSkills();
        this._imgs = [];
        for(var i = 1; i <= 4; i++) {
            this._imgs[i] = NumUnit.initImageTwo(WINSIZE.width/2 - 350 + 140*i, 170, "#skill_" + skills[i].config.img_id + ".jpg", "#item_frame_" + skills[i].config.quality + ".png", this);
        }

        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true, // 只会触发一个
            onTouchBegan: function (touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());

                for(var i in _this._imgs) {
                    var rect = cc.rect(_this._imgs[i].x - _this._imgs[i].width / 2, _this._imgs[i].y - _this._imgs[i].height / 2, _this._imgs[i].width, _this._imgs[i].height);

                    if (cc.rectContainsPoint(rect, locationInNode)) {
                        // 随文字大小而变
                        var name = NumUnit.initLabel(150, 0, null, Cache.languageConfig.BoxShowHero_popNameSize, skills[i].config.name, gameColor.orange, null, 0, 0, 0.5, 1);
                        var hei = name.getContentSize().height;
                        var intro = NumUnit.initLabel(20, 0, null, Cache.languageConfig.BoxShowHero_popIntroSize, skills[i].config.intro, cc.color.WHITE, null, 260, 0, 0, 1);
                        var hei1 = intro.getContentSize().height;
                        var intro2 = NumUnit.initLabel(20, 0, null, Cache.languageConfig.BoxShowHero_popIntroSize, skills[i].getSkillIntro(), gameColor.gold, null, 260, 0, 0, 1);
                        var hei2 = intro2.getContentSize().height;

                        _this.popup = NumUnit.initScale9Sprite(WINSIZE.width/2, 240, 300, hei + hei1 + hei2 + 40, _this, 2, 5, 0.5, 0);

                        name.y = _this.popup.height - 20;
                        intro.y = _this.popup.height - hei - 20;
                        intro2.y = _this.popup.height - hei - hei1 - 20;
                        _this.popup.addChild(name);
                        _this.popup.addChild(intro);
                        _this.popup.addChild(intro2);

                        return true;
                    }
                }
                return false;
            },

            onTouchEnded: function (touch, event) {
                if (_this.popup)
                    _this.popup.removeFromParent();
            }
        });
        cc.eventManager.addListener(onTouch, this);
    },

    // 添加转为魂魄字
    toSoul:function() {
        var num = Math.round(this._hero.config.sum_soul * 0.6);
        NumUnit.initLabelWithStrParser(WINSIZE.width/2, 100, this,LANSTR.BoxShowHero_exchangeSoul,[num]);
    },

    onClose:function() {
        if(this._backFun)
            this._backFun.call();
        this._super();
    },

    onExit:function() {
        cc.eventManager.removeListeners(this);
        juggler.remove(this.armatureHero);
        juggler.remove(this.effect_down);
        juggler.remove(this.effect_up);
        this._super();
    }
});