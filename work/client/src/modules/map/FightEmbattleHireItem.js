/**
 * Created by Administrator on 2014/10/8.
 */
ccui.Layout.extend = cc.Class.extend;

var FightEmbattleHireItem = ccui.Layout.extend({

    _data : null,
    _grey : null,
    _notTxt : null,
    _chosenImg : null,
    _levelTxt:null,
    _nameTxt:null,
    _costTxt:null,
    _levelIcon:null,
    _bgButton:null,

    ctor : function(hero) {
        this._super();
        this._data = hero;
        this.anchorX = this.anchorY = 0.5;

        var itemBg = NumUnit.initButtonUI(UiFightRes.embattle_hire_panel, UiFightRes.embattle_hire_panel, this.onClickFrame, this);
        this._bgButton = itemBg;
        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        this._levelIcon = NumUnit.initImage(64, 83, UiRes.team_level, this, 1);
        this._levelTxt = NumUnit.initLabel(this._levelIcon.width/2, this._levelIcon.height/2, this._levelIcon, 21, "");

        this._nameTxt = NumUnit.initLabel(itemBg.x, itemBg.y + itemBg.height/2 - 30, this, 24, "", cc.color.WHITE);
        var goldImg = NumUnit.initImage(itemBg.x - 40, itemBg.y - itemBg.height/2 + 30, UiRes.icon_gold, this);
        goldImg.setScale(0.8);
        this._costTxt = NumUnit.initLabel(goldImg.x + 60, goldImg.y, this, 24, "", cc.color.YELLOW);

        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this._grey.setPosition(itemBg.x, itemBg.y);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._chosenImg = NumUnit.initImage(this._grey.x + this._grey.width/2 - 27, this.height/2 - 20, MapRes.icon_choosed, this, 1);
        this._chosenImg.setVisible(false);

        this._notTxt = NumUnit.initLabel(this.width/2, this.height/2, null, 26, LANSTR.FightEmbattleHireItem_wufaguyong, cc.color.RED);
        this.addChild( this._notTxt, 3);
        this._notTxt.setVisible(false);

        // 象征佣兵图标
        NumUnit.initImage(68, 152, UiRes.icon_hire, this, 2);
        this.commitData();

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, this.updateItemStatus, this);
    },

    commitData: function () {
        if(!this._data)
            return;

        var icon_id = Hero.getHeroAwakenIconId(this._data.origin);

        var head = NumUnit.initImageTwo(this.width/2, this.height/2, "#head_" + icon_id + ".jpg", "#head_quality_" + this._data.quality + ".png", this);
        this._levelIcon.setPosition(cc.p(head.x - head.width/2 + 20, head.y - head.height/2 + 20));
        this._levelTxt.string = this._data.level;
        this._nameTxt.string = this._data.playerName;
        this._costTxt.string = this._data.costGold;
        if(this._data.hirePower)   // T182: lực chiến lính
            NumUnit.initLabel(this.width/2, this.height - 52, this, 18, "LC " + this._data.hirePower, cc.color.YELLOW);
        this.updateItemStatus();
    },

    onClickFrame : function() {
        if(gamePlayer.gold < this._data.costGold){
            NumUnit.prompts(LANSTR.SkillItem_goldbuzu);
            return;
        }
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._data]);
    },

    updateItemStatus : function () {
        if(this._data.isChosen){
            this._grey.setVisible(true);
            this._chosenImg.setVisible(true);
        }else{
            this._grey.setVisible(false);
            this._chosenImg.setVisible(false);
        }
        // 等级不够时
        if((gamePlayer.team_lv + 10) < this._data.level) {
            this._grey.setVisible(true);
            this._notTxt.setVisible(true);
            this._bgButton.setTouchEnabled(false);
        }
    },

    onExit : function () {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});