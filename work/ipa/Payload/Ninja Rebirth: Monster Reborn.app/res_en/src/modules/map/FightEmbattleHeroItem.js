/**
 * Created by Administrator on 2014/6/23.
 */

ccui.Layout.extend = cc.Class.extend;

var FightEmbattleHeroItem = ccui.Layout.extend({

    _data: null,
    _grey: null,
    _levelTxt: null,
    _chosenImg: null,

    ctor: function(hero) {
        this._super();
        this._data = hero;
        this.anchorX = this.anchorY = 0.5;
        this.setSize(cc.size(100, 100));

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        this._levelTxt = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, "");
        icon_lv.scale = 0.8;

        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0, 0));
        this._grey.setPosition(-8, -8);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._chosenImg = NumUnit.initImage(this.width - 20, this.height / 2 - 20, MapRes.icon_choosed, this, 2);
        this._chosenImg.setVisible(false);

        this.commitData();
        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, this.updateItemStatus, this);
    },

    onClickFrame: function() {
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._data]);
    },

    commitData: function() {
        if (!this._data) return;

        var icon_id = Hero.getHeroAwakenIconId(this._data.origin);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", this.onClickFrame, this);
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);
        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._data.quality + ".png", this);

        var hero = this._data
        if(hero.bagate_level && hero.bagate_level> 0){
            NumUnit.initImage(kuangImg.width-15, kuangImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), kuangImg);
        }
        else{
            NumUnit.initLabelYellow(kuangImg.width-5, kuangImg.height-5, kuangImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
        }

        // 切换页签时判断
        this.updateItemStatus();
        this._levelTxt.string = this._data.level;
    },


    updateItemStatus: function() {
        if (this._data.isChosen)
        {
            this._grey.setVisible(true);
            this._chosenImg.setVisible(true);
        }
        else
        {
            this._grey.setVisible(false);
            this._chosenImg.setVisible(false);
        }
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
