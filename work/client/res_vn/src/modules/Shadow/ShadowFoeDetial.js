/**
 * Created by Administrator on 2014/12/9.
 *
 * "英雄榜每个item弹窗界面"
 */
var ShadowFoeDetial = BaseLayer.extend({

    _bg : null,

    ctor : function(obj, data){
        this._super();
        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 560, 500, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        var img_head = NumUnit.initImageTwo(110, bg.height - 60,gamePlayer.getIcon(data.icon), gamePlayer.getFrame(data.icon), bg);
        img_head.scaleX = img_head.scaleY = 0.6;
        var level_floor = NumUnit.initImage(img_head.x + 80, img_head.y, UiRes.team_level, bg);
        NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, data.player_lv);
        level_floor.scaleX = level_floor.scaleY = 0.9;
        var name = data.player_name;
        if(name.length <= 0)
            name = LANSTR.nonameteam;
        NumUnit.initLabel(img_head.x + 120, img_head.y, bg, 24, name, null,null,0,0,0);

        var txt_rank = NumUnit.initLabel(70, bg.height - 130, bg, 24, LANSTR.ShadowFoeDetial_shangcijiesuanrank, gameColor.orange, null, 0,0,0);
        var txt_win_count = NumUnit.initLabel(txt_rank.x, txt_rank.y - 35, bg, 24, LANSTR.PkFoeDetial_win, gameColor.orange, null, 0,0,0);

        var num_rank = NumUnit.initLabel(260, txt_rank.y, bg, 30, data.rank, null, null, 0,0,0);
        var num_win_count = NumUnit.initLabel(num_rank.x, txt_win_count.y, bg, 24, obj.win_count, null, null, 0,0,0);

        var def_heros_1 = null;
        var def_heros_2 = null;
        var def_heros_3 = null;
        if(obj.def_heros_1.length > 0) {
            def_heros_1 = JSON.parse(obj.def_heros_1);
        }
        if(obj.def_heros_2.length > 0) {
            def_heros_2 = JSON.parse(obj.def_heros_2);
        }
        if(obj.def_heros_3.length > 0) {
            def_heros_3 = JSON.parse(obj.def_heros_3);
        }

        NumUnit.initImage(50, bg.y - 60, ShadowRes.tean_1, bg);
        NumUnit.initImage(50, bg.y - 150, ShadowRes.tean_2, bg);
        NumUnit.initImage(50, bg.y - 240, ShadowRes.tean_3, bg);

        // 第一名都不显示，前50名2、3队都不显示，50-500不显示3队，500名以后都显示
        if(data.rank == 1)
        {
            for(var i = 0; i < 3; i++) {
                for(var j = 0; j < 5; j++) {
                    NumUnit.initImage(130 + 90*j, bg.y - 65 - i*90, ShadowRes.unknown, bg);
                }
            }
        }
        else if(data.rank > 1 && data.rank <= 50)
        {
            if(def_heros_1) {
                for (var i = 0; i < def_heros_1.length; i++) {
                    this.onShowheadItem(def_heros_1, i, 65);
                }
            }
            for(var i = 0; i < 2; i++) {
                for(var j = 0; j < 5; j++) {
                    NumUnit.initImage(130 + 90*j, bg.y - 155 - i*90, ShadowRes.unknown, bg);
                }
            }
        }
        else if(data.rank > 50 && data.rank <= 500)
        {
            if(def_heros_1) {
                for(var i = 0; i < def_heros_1.length; i++) {
                    this.onShowheadItem(def_heros_1, i, 65);
                }
            }
            if(def_heros_2) {
                for(var i = 0; i < def_heros_2.length; i++) {
                    this.onShowheadItem(def_heros_2, i, 155);
                }
            }
            for(var j = 0; j < 5; j++) {
                NumUnit.initImage(130 + 90*j, bg.y - 245, ShadowRes.unknown, bg);
            }
        }
        else
        {
            if(def_heros_1) {
                for(var i = 0; i < def_heros_1.length; i++) {
                    this.onShowheadItem(def_heros_1, i, 65);
                }
            }
            if(def_heros_2) {
                for(var i = 0; i < def_heros_2.length; i++) {
                    this.onShowheadItem(def_heros_2, i, 155);
                }
            }
            if(def_heros_3) {
                for(var i = 0; i < def_heros_3.length; i++) {
                    this.onShowheadItem(def_heros_3, i, 245);
                }
            }
        }

    },

    onShowheadItem : function (def_heros, i, yy) {
        var icon_id = Hero.getIconByHeroIdNQuality(def_heros[i].hero_id, def_heros[i].quality);
        var headImg = NumUnit.initImageTwo(130 + 90*i, this._bg.y - yy, "#head_" + icon_id + ".jpg", "#head_quality_" + def_heros[i].quality + ".png", this._bg, 0,0.5,0.5);
        headImg.setScale(0.75);
        var floor = NumUnit.initImage(20, 20, UiRes.team_level, headImg);
        NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, def_heros[i].lv);
        //NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[def_heros[i].beast], null, null,0,0,1,1);
        var hero = def_heros[i]
        if(hero.bagate_level && hero.bagate_level> 0){
            NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
        }
        else{
            NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
        }
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});