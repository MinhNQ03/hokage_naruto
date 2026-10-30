/**
 * Created by Administrator on 2014/7/2.
 *
 * 地图关卡图标上星星
 */
ccui.Layout.extend = cc.Class.extend;

var MapChapterStar = ccui.Layout.extend({

    ctor : function (num) {
        this._super();

        var bg = NumUnit.initImage(0, 0, MapRes.map_starpanel, this);

        if(num == 1) {
            var starImg = NumUnit.initImage(0, -5, UiRes.icon_star_light, this);
            starImg.setScale(0.5);
        }
        else if(num == 2) {
            for(var i = 0; i < num; i++) {
                var starImg = NumUnit.initImage(-18 + i * 36, 0, UiRes.icon_star_light, this);
                starImg.setScale(0.5);
            }
        }
        else {
            var starImg1 = NumUnit.initImage(-28, 0, UiRes.icon_star_light, this);
            var starImg2 = NumUnit.initImage(0, -5, UiRes.icon_star_light, this);
            var starImg3 = NumUnit.initImage(28, 0, UiRes.icon_star_light, this);
            starImg1.setScale(0.5);
            starImg2.setScale(0.5);
            starImg3.setScale(0.5);
        }
    }
});