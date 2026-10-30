/**
 * Created by chen36 on 2015/5/6.
 */

ccui.Layout.extend = cc.Class.extend;

var LostTowerArmyHeroItem = ccui.Layout.extend({

    _hero : null,
    _hpBg : null,
    _powerBg : null,
    _hpImg : null,
    _powerImg : null,

    ctor : function (hero) {
        this._super();

        this._hero = hero;
        this.anchorX = this.anchorY = 0.5;

        var icon_id = Hero.getHeroAwakenIconId(this._hero.hero);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            cc.log(this._hero.hero.config.name);
            this.onClickFrame();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.hero.level);
        icon_lv.scale = 0.8;

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._hero.hero.quality.quality + ".png", this);

        // 血条
        this._hpBg = NumUnit.initImage(this.width/2, this.height - 10, LostTowerRes.losttower_bar_panel_80x10, this);
        this._hpImg = cc.ProgressTimer.create(cc.Sprite.create(LostTowerRes.losttower_bar_green_80x10));
        this._hpImg.setType(cc.ProgressTimer.TYPE_BAR);
        this._hpImg.x = this._hpBg.x;
        this._hpImg.y = this._hpBg.y;
        this._hpImg.midPoint = cc.p(0, 0.5);
        this._hpImg.barChangeRate = cc.p(1, 0);
        this._hpImg.setPercentage(0);
        this.addNode(this._hpImg);
        var hp_percent = this._hero.getHp() / this._hero.getMaxHp() * 100;
        this._hpImg.setPercentage(hp_percent);
        // 能量条
        this._powerBg = NumUnit.initImage(this.width/2, this.height - 20, LostTowerRes.losttower_bar_panel_80x10, this);
        this._powerImg = cc.ProgressTimer.create(cc.Sprite.create(LostTowerRes.losttower_bar_yellow_80x10));
        this._powerImg.setType(cc.ProgressTimer.TYPE_BAR);
        this._powerImg.x = this._powerBg.x;
        this._powerImg.y = this._powerBg.y;
        this._powerImg.midPoint = cc.p(0, 0.5);
        this._powerImg.barChangeRate = cc.p(1, 0);
        this._powerImg.setPercentage(0);
        this.addNode(this._powerImg);
        var power_percent = this._hero.getPower() / this._hero.getMaxPower() * 100;
        this._powerImg.setPercentage(power_percent);

        // 当为佣兵时，添加象征佣兵图标
        if(this._hero.hero.id > Hero.Hire_ID_BASE) {
            NumUnit.initImage(itemBg.x - itemBg.width/2 + 20, itemBg.y + itemBg.height/2 - 20, UiRes.icon_hire, this, 1);
        }
    },

    onClickFrame : function () {
        EventDispatcher.shared().dispatchEvent(EventConst.lostTowerChooseHero, [this._hero]);
    }
});