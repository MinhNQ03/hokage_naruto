/**
 * Created by Administrator on 2014/9/30.
 */
ccui.Layout.extend = cc.Class.extend;

var UnionAllHiresItem = ccui.Layout.extend({

    _obj : null,
    _hero : null,

    ctor : function(obj) {
        this._super();

        this._obj = obj;
        this._hero = JSON.parse(this._obj.hero);
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initButtonUI(UnionRes.guild_panel_yongbing, UnionRes.guild_panel_yongbing, function() {
            this.onClickFrame();
        }, this);

        this.setSize(cc.size(bg.width, bg.height));
        bg.setPosition(0, 0);
        this.addChild(bg);

        NumUnit.initImage(bg.x, bg.y + bg.height/2 -30, UnionRes.guild_panel_yongbing_text, this);
        var name = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 30, this, 24, this._obj.player_name);

        var icon_id = Hero.getIconByHeroIdNQuality(this._hero.hero_id, this._hero.quality);

        var iconImg = NumUnit.initImage(bg.x, bg.y - 20, "#head_" + icon_id + ".jpg", this);
        iconImg.setScale(0.8);
        var icon_lv = NumUnit.initImage(iconImg.x - iconImg.width/2 + 15, iconImg.y - iconImg.height/2 + 15, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.lv);
        icon_lv.setScale(0.8);
        var kuangImg = NumUnit.initImage(iconImg.x, iconImg.y, "#head_quality_" + this._hero.quality + ".png", this);
        kuangImg.setScale(0.8);

        // T182: lực chiến + giá thuê (dưới ảnh, chữ nhỏ)
        NumUnit.initLabel(bg.x, bg.y - bg.height/2 + 40, this, 18, "LC " + (this._obj.power || 0), cc.color.YELLOW);
        NumUnit.initLabel(bg.x, bg.y - bg.height/2 + 18, this, 18, "Thuê " + (this._obj.cost_gold || 0), cc.color.WHITE);
    },

    onClickFrame : function() {
        var show = new ShowHiresPopup(this._obj, this._hero);
        cc.director.getRunningScene().addChild(show, 2);
    }
});