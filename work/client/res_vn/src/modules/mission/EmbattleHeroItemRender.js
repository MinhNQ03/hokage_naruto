/**
 * Created by YanNX on 2015/1/29.
 */

ccui.Layout.extend = cc.Class.extend;

var EmbattleHeroItemRender = ccui.Layout.extend({

    _data: null,
    _levelTxt: null,

    ctor: function() {
        this._super();
        this.anchorX = this.anchorY = 0.5;
        this.setSize(cc.size(100, 100));
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        this._levelTxt = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26);
        icon_lv.scale = 0.8;

    },

    setData: function(data) {
        this._data = data;
        if (!this._data) return;

        var icon_id = Hero.getIconByHeroIdNQuality(this._data.hero.id, this._data.quality);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._data]);
        }, this);
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._data.quality + ".png", this);
        this._levelTxt.string = this._data.level;

        var hero = this._data
        if(hero.bagate_level && hero.bagate_level> 0){
            NumUnit.initImage(kuangImg.width-15, kuangImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), kuangImg);
        }
        else{
            NumUnit.initLabelYellow(kuangImg.width-5, kuangImg.height-5, kuangImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
        }
        

        // 当为佣兵时，添加象征佣兵图标
        if (this._data.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(itemBg.x - itemBg.width / 2 + 20, itemBg.y + itemBg.height / 2 - 20, UiRes.icon_hire, this, 1);
        }
    }

});
