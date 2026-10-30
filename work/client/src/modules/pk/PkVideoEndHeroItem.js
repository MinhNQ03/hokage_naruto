/**
 * Created by Administrator on 2014/8/20.
 */
ccui.Layout.extend = cc.Class.extend;

var PkVideoEndHeroItem = ccui.Layout.extend({

    ctor : function(obj) {
        this._super();

        var headImg = NumUnit.initImageTwo(0, 0, "#head_" + obj.hero.config.icon + ".jpg", "#head_quality_" + obj.hero.quality.quality + ".png", this);
        headImg.setScale(0.6);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, headImg, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, obj.hero.level);
        icon_lv.scale = 0.8;

    }
});