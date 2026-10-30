/**
 * Created by Administrator on 2014/10/8.
 */
ccui.Layout.extend = cc.Class.extend;

var MineralMercenaryItemRender = ccui.Layout.extend({

    _hero : null,
    _choosedImg : null,
    _grey : null,
    _groupHires : null,
    _notTxt : null,
    _costGold : null,

    ctor : function(hero, army, groupHires) {
        this._super();

        this._hero = hero;
        this._groupHires = groupHires;

        var nameTxt = "";
        var costTxt = "";
        for(var i = 0; i < this._groupHires.length; i++) {
            var id = this._groupHires[i].player_id * Hero.Hire_ID_BASE + this._groupHires[i].hero_id;
            if(id == this._hero.id) {
                nameTxt = this._groupHires[i].player_name;
                costTxt = this._costGold = this._groupHires[i].cost_gold;
                break;
            }
        }

        this.anchorX = this.anchorY = 0.5;

        var itemBg = NumUnit.initButtonUI(UiFightRes.embattle_hire_panel, UiFightRes.embattle_hire_panel, function() {
            this.onClickFrame();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        var head = NumUnit.initImageTwo(itemBg.x, itemBg.y, "#head_" + hero.config.icon + ".jpg", "#head_quality_" + hero.quality.quality + ".png", this);
        var icon_lv = NumUnit.initImage(head.x - head.width/2 + 20, head.y - head.height/2 + 20, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, hero.level);
        icon_lv.scale = 0.8;

        var name = NumUnit.initLabel(itemBg.x, itemBg.y + itemBg.height/2 - 30, this, 24, nameTxt, cc.color.WHITE);
        var goldImg = NumUnit.initImage(itemBg.x - 40, itemBg.y - itemBg.height/2 + 30, UiRes.icon_gold, this);
        goldImg.setScale(0.8);
        var cost = NumUnit.initLabel(goldImg.x + 60, goldImg.y, this, 24, costTxt, cc.color.YELLOW);

        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this._grey.setPosition(itemBg.x, itemBg.y);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._choosedImg = NumUnit.initImage(this._grey.x + this._grey.width/2 - 27, this.height/2 - 20, MapRes.icon_choosed, this);
        this._choosedImg.setVisible(false);

        this._notTxt = NumUnit.initLabel(head.x, head.y + head.height/2 - 25, null, 26, LANSTR.FightEmbattleHireItem_wufaguyong, cc.color.RED);
        this.addChild( this._notTxt, 3);
        this._notTxt.setVisible(false);

        // 象征佣兵图标
        NumUnit.initImage(head.x - head.width/2 + 25, head.y + head.height/2 - 25, UiRes.icon_hire, this, 2);

        // 等级不够时
        if((gamePlayer.team_lv + 10) < hero.level) {
            this._grey.setVisible(true);
            this._notTxt.setVisible(true);
            itemBg.setTouchEnabled(false);
        }

        // 读取本地信息时判断
        if(army)
        {
            for(var i in army)
            {
                if(army[i].id == hero.id && army[i].id > Hero.Hire_ID_BASE)
                {
                    hero.ischoosed = true;
                    this._grey.setVisible(true);
                    this._choosedImg.setVisible(true);
                }
            }
        }

        // 切换页签时判断
        if(hero.ischoosed)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus();
        }, this);
    },

    onClickFrame : function() {
        if(gamePlayer.gold < this._costGold){
            NumUnit.prompts(LANSTR.SkillItem_goldbuzu);
            return;
        }
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._hero]);
    },

    updateItemStatus : function () {
        if(this._hero.ischoosed) {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        } else {
            this._grey.setVisible(false);
            this._choosedImg.setVisible(false);
        }

        // 等级不够时
        if((gamePlayer.team_lv + 10) < this._hero.level) {
            this._grey.setVisible(true);
            this._notTxt.setVisible(true);
        }
    },

    onExit : function () {
        EventDispatcher.shared().removeListener(EventConst.updateHeroChoosedStatus);
        this._super();
    }
});