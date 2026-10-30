/**
 * Created by Administrator on 2014/6/23.
 */
ccui.Layout.extend = cc.Class.extend;

var FightArmyHeroItem = ccui.Layout.extend({

    _hero: null,

    ctor: function(heros, index) {
        this._super();

        this._hero = heros[index];
        this.anchorX = this.anchorY = 0.5;

        var icon_id = Hero.getHeroAwakenIconId(this._hero);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            cc.log(this._hero.config.name);
            this.onClickFrame();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, this._hero.level);
        icon_lv.scale = 0.8;

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._hero.quality.quality + ".png", this);

        var beast = 0
        for (id in this._hero.beasts)
        {
            ++beast;
        }

        if(this._hero.bagate_level && this._hero.bagate_level> 0){
            NumUnit.initImage(kuangImg.width-15, kuangImg.height-15, NumUnit.getBamenSprite(this._hero.bagate_level), kuangImg);
        }
        else{
            NumUnit.initLabelYellow(kuangImg.width - 5, kuangImg.height - 5, kuangImg, 26, Tails.TAILS_NUM[beast], null, null, 0, 0, 1, 1);
        }
        

        // 当为佣兵时，添加象征佣兵图标
        if (this._hero.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(itemBg.x - itemBg.width / 2 + 20, itemBg.y + itemBg.height / 2 - 20, UiRes.icon_hire, this, 1);
        }
    },

    onClickFrame: function() {

        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._hero]);
    }
});
