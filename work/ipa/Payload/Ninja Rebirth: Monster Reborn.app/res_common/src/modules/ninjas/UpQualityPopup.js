/**
 * Created by Administrator on 2014/10/20.
 */

var UpQualityPopup = BaseLayer.extend({

    _effect_light:null,
    _bg:null,

    ctor:function(hero, hero_old) {
        this._super();
        this.bgTouch = true;

        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width/2, WINSIZE.height/2, UiRes.levelup_panel, this);
        this._effect_light = NumUnit.onEffectforever(bg, bg.width/2, bg.height, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose, 3);

        var seeSkill = false;
        var index = 0;
        var yy = 70;
        for(var i in Hero.RANK_LEVEL) {
            if(Hero.RANK_LEVEL[i] == hero.quality.quality) {
                seeSkill = true;
                index = parseInt(i) + 1;
                yy = 0;
                break ;
            }
        }

        var title = NumUnit.initImage(bg.width/2, bg.height, UiRes.levelup_quality, bg, 1);
        var point_big = NumUnit.initImage(bg.width/2, bg.height - 120 - yy, UiRes.levelup_up_big, bg, 1);

        var head_old = NumUnit.initImageTwo(bg.width/2 - 150, point_big.y, "#head_" + hero.config.icon + ".jpg", "#head_quality_" + (hero.quality.quality-1) + ".png", bg, 1);
        var icon_id = Hero.getHeroAwakenIconId(hero);
        var head = NumUnit.initImageTwo(bg.width/2 + 150, point_big.y, "#head_" + icon_id + ".jpg", "#head_quality_" + hero.quality.quality + ".png", bg, 1);

        var txt_hp_floor = NumUnit.initImage(bg.width/2, 240 - yy, UiRes.levelup_textpanel, bg, 1);
        var point_hp = NumUnit.initImage(bg.width/2, 240 - yy, UiRes.levelup_up_red, bg, 2);
        var txt_hp = NumUnit.initLabel(150, point_hp.y, bg, 30, LANSTR.hp_num, gameColor.gold);
        var hp_num_old = NumUnit.initLabel(txt_hp.x + 90, txt_hp.y, bg, 28, hero_old.maxhp);
        var hp_num = NumUnit.initLabel(txt_hp.x + 223, txt_hp.y, bg, 28, hero.maxhp);
        txt_hp.setLocalZOrder(2);
        hp_num_old.setLocalZOrder(2);
        hp_num.setLocalZOrder(2);

        var point_power = NumUnit.initImage(bg.width/2, 190 - yy, UiRes.levelup_up_red, bg, 2);
        var txt_power = NumUnit.initLabel(txt_hp.x, point_power.y, bg, 30, LANSTR.power_num, gameColor.gold);
        var pow_num_old = NumUnit.initLabel(txt_power.x + 90, txt_power.y, bg, 28, hero_old.power);
        var pow_num = NumUnit.initLabel(txt_power.x + 223, txt_power.y, bg, 28, hero.getPower());
        txt_power.setLocalZOrder(2);
        pow_num_old.setLocalZOrder(2);
        pow_num.setLocalZOrder(2);


        if(!seeSkill)
            return ;

        var skill_floor = NumUnit.initImage(bg.width/2, 15, UiRes.levelup_textpanel, bg, 0,0.5,0);
        skill_floor.scaleX = 1.2;
        skill_floor.scaleY = 3.4;

        var skills = hero.getSkills();
        var skill = null;
        for(var j in skills) {
            if(skills[j].config.quality == index) {
                skill = skills[j];
                break ;
            }
        }
        if(!skill)
            return ;

        var skill_icon = NumUnit.initImageTwo(110, 80, "#skill_" + skill.config.img_id + ".jpg", "#item_frame_3.png", bg);
        var skill_new = NumUnit.initLabel(195, 135, bg, Cache.languageConfig.UpQualityPopup_nameSize, LANSTR.new_skill + skill.config.name, cc.color.YELLOW, null,0,0,0);
        var skill_intro = NumUnit.initLabel(skill_new.x, 115, bg, Cache.languageConfig.UpQualityPopup_introSize, skill.config.intro, null,null,380,0,0,1);
    },

    onExit:function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        if(this._effect_light)
            juggler.remove(this._effect_light);
        this._super();
    }
});