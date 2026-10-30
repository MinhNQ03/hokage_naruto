/**
 * Created by chen36 on 2015/8/31.
 *
 * "获得觉醒界面"
 */
var AwakenGetView = BaseLayer.extend({

    _hero : null,
    effect_down : null,
    effect_up : null,
    armatureHero : null,

    ctor : function (hero) {
        this._super();

        this._hero = hero;

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.new_ninja_bg, this);
        var scale = 1;
        if(WINSIZE.height > bg.height) {
            scale = WINSIZE.height / bg.height;
            bg.scale = scale;
        }
        if(WINSIZE.width > bg.width) {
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

        var icon_id = Hero.getHeroAwakenIconId(hero);

        var _this = this;
        cc.loader.load(["res/character/skeleton_"+ icon_id +".json", "res/character/texture_"+ icon_id +".json", "res/character/texture_"+ icon_id + ".png"], function(){

            _this.armatureHero = DragonBonesNode.create("skeleton_"+ icon_id, "texture_"+ icon_id, "character_"+ icon_id);
            if(!_this.armatureHero)
                return ;

            _this.armatureHero.setPosition(WINSIZE.width/2, 400);
            _this.addChild(_this.armatureHero, 1);
            _this.armatureHero.gotoAndPlay("run");
            juggler.add(_this.armatureHero);
        });

        // 伙伴觉醒
        NumUnit.initImage(WINSIZE.width/2, WINSIZE.height - 40, resPlist.awake_friendAwakenTxt, this);
        // 名字
        var txt_name = NumUnit.initLabel(WINSIZE.width/2, 359, this, Cache.languageConfig.BoxShowHero_nameSize, hero.config.name, gameColor.ninja_yellow);
        txt_name.setLocalZOrder(3);

        // 确定按钮
        var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.updateSkill, this);
        btn.setPosition(WINSIZE.width/2, 50);
        this.addChild(btn);
        NumUnit.initLabelYellow(btn.x, btn.y, this, 30, LANSTR.BoxShowHero_sure);

        var skill_new = Config.skill[this._hero.config.skill_id_5];
        if(!skill_new)
            return;

        // 新技能
        var skill_new_title = NumUnit.initLabel(WINSIZE.width/2, btn.y + 265, this, 32, LANSTR.AwakenGetView_getnewskill + skill_new.name, gameColor.ninja_yellow, null, null, null);
        NumUnit.initImageTwo(WINSIZE.width/2, btn.y + 180, "#skill_" + Config.skill[this._hero.config.skill_id_5].img_id + ".jpg", "#item_frame_3.png", this);
        NumUnit.initLabel(WINSIZE.width/2, btn.y + 80, this, 24, skill_new.intro, null, null, 480, 100);

    },

    updateSkill : function () {
        // 更新伙伴界面(技能界面、觉醒按钮、装备图标)
        EventDispatcher.shared().dispatchEvent(EventConst.updateAwakenSkill, [this._hero]);
        this.onClose();
    },

    onExit:function() {
        juggler.remove(this.armatureHero);
        juggler.remove(this.effect_down);
        juggler.remove(this.effect_up);
        this._super();
    }
});