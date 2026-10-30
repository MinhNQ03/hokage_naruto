/**
 * Created by Administrator on 2014/8/1.
 */
ccui.Layout.extend = cc.Class.extend;

var ShowArrayHeroItem = ccui.Layout.extend({

    ctor : function(obj) {
        this._super();
        if (!obj) return;

        var h = obj.hero ? obj.hero : obj;
        var hid = (h.config && h.config.id) ? h.config.id : (h.hero_id || h.id || 10010);
        var hero = (h instanceof Hero) ? h : ((Config.hero && Config.hero[hid]) ? new Hero(Config.hero[hid]) : null);
        if (hero && h && !(h instanceof Hero)) {
            hero.initUpdate(h);
        }

        var icon_id = hero ? Hero.getHeroAwakenIconId(hero) : hid;
        var qLevel = 1;
        if (hero && hero.quality) {
            qLevel = typeof hero.quality === "object" ? (hero.quality.quality || 1) : hero.quality;
        } else if (h.quality) {
            qLevel = typeof h.quality === "object" ? (h.quality.quality || 1) : h.quality;
        }

        var hLevel = (hero && hero.level) ? hero.level : (h.level || h.lv || 1);

        var headImg = NumUnit.initImageTwo(0, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + qLevel + ".png", this);
        if (headImg) {
            headImg.setScale(0.6);
            var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, headImg, 1);
            if (icon_lv) {
                NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, hLevel);
                icon_lv.scale = 0.8;
            }
        }
    }
});