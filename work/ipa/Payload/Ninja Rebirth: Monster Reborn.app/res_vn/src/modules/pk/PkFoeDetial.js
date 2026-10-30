/**
 * Created by Administrator on 2014/7/4.
 */

var PkFoeDetial = BaseLayer.extend({

    ctor:function(data) {
        this._super();

        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 520, 400, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        var img_head = NumUnit.initImageTwo(90, bg.height - 60, gamePlayer.getIcon(data.icon), gamePlayer.getFrame(data.icon), bg);
        img_head.scaleX = img_head.scaleY = 0.6;
        var level_floor = NumUnit.initImage(img_head.x + 80, img_head.y, UiRes.team_level, bg);
        NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, data.player_lv);
        level_floor.scaleX = level_floor.scaleY = 0.9;
        var name = data.player_name;
        if(name.length <= 0)
            name = LANSTR.nonameteam;
        NumUnit.initLabel(img_head.x + 120, img_head.y, bg, 24, name, null,null,0,0,0);

        var txt_rank = NumUnit.initLabel(50, bg.height - 130, bg, 24, LANSTR.PkFoeDetial_rank, gameColor.orange, null, 0,0,0);
        var txt_win_count = NumUnit.initLabel(txt_rank.x, txt_rank.y - 35, bg, 24, LANSTR.PkFoeDetial_win, gameColor.orange, null, 0,0,0);
        var txt_power = NumUnit.initLabel(txt_win_count.x, txt_win_count.y - 35, bg, 24, LANSTR.PkFoeDetial_power, gameColor.orange, null, 0,0,0);

        var num_rank = NumUnit.initLabel(210, txt_rank.y, bg, 30, data.rank, null, null, 0,0,0);
        var num_win_count = NumUnit.initLabel(num_rank.x, txt_win_count.y, bg, 24, data.win_count, null, null, 0,0,0);
        var num_power = NumUnit.initLabel(num_rank.x, txt_power.y, bg, 24, data.fight_value, null, null, 0,0,0);

        data.def_heros.sort(function(a, b){
            if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                return -1;
            }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                return 1;
            }else{
                return b.config.id - a.config.id;
            }
        });

        for(var i in data.def_heros) {
            var hero = data.def_heros[i];
            var icon_id = Hero.getHeroAwakenIconId(hero);
            var img = NumUnit.initImageTwo(70 + 95*i, 120, "#head_" + icon_id + ".jpg", "#head_quality_" + hero.quality.quality + ".png", bg);
            var floor = NumUnit.initImage(20, 20, UiRes.team_level, img);
            NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, hero.level);
            if(hero.bagate_level && hero.bagate_level> 0){
                NumUnit.initImage(img.width-15, img.height-15, NumUnit.getBamenSprite(hero.bagate_level), img);
            }
            else{
                NumUnit.initLabelYellow(img.width-5, img.height-5, img, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
            }

            img.scaleX = img.scaleY = 0.8;
        }
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});