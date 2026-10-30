/**
 * Created by Administrator on 2014/10/18.
 */
ccui.Layout.extend = cc.Class.extend;

var WarEmbattleHireItem = ccui.Layout.extend({

    _hero : null,
    _groupHires : null,
    _hired_arr : null,      // 公会佣兵中被其他玩家雇佣掉的佣兵列表
    _hire_key : null,       // 公会战是否有用过佣兵
    _choosedImg : null,
    _grey : null,
    _die_txt : null,
    _hired_txt : null,
    _hpBg : null,
    _powerBg : null,
    _hpImg : null,
    _powerImg : null,
    _notTxt : null,
    _hiredStatus : false,

    ctor : function(hero, groupHires, hireStatus, hired_arr, hire_key) {
        this._super();

        this._hero = hero;
        this._groupHires = groupHires;
        this._hired_arr = hired_arr;
        this._hire_key = hire_key;

        var nameTxt = "";
        var costTxt = "";
        for(var i = 0; i < this._groupHires.length; i++) {
            var id = this._groupHires[i].player_id * Hero.Hire_ID_BASE + this._groupHires[i].hero_id;
            if(id == this._hero.id) {
                nameTxt = this._groupHires[i].player_name;
                costTxt = this._groupHires[i].cost_gold;
            }
        }

        this.anchorX = this.anchorY = 0.5;

        var itemBg = NumUnit.initButtonUI(UnionRes.hire_panel, UnionRes.hire_panel, function() {
            if(hero.getHp() <= 0 || this._hiredStatus)
                return;
            if(gamePlayer.gold < costTxt && this._hire_key == ""){
                NumUnit.prompts(LANSTR.SkillItem_goldbuzu);
                return;
            }
            this.onClickFrame();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        var icon_id = Hero.getHeroAwakenIconId(this._hero.hero);

        var head = NumUnit.initImageTwo(itemBg.x, itemBg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + this._hero.hero.quality.quality + ".png", this);
        var icon_lv = NumUnit.initImage(head.x - head.width/2 + 20, head.y - head.height/2 + 20, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.hero.level);
        icon_lv.scale = 0.8;

        var name = NumUnit.initLabel(itemBg.x, itemBg.y + itemBg.height/2 - 30, this, 24, nameTxt, cc.color.WHITE);
        var goldImg = NumUnit.initImage(itemBg.x - 40, itemBg.y - itemBg.height/2 + 30, UiRes.icon_gold, this);
        goldImg.setScale(0.8);
        var cost = NumUnit.initLabel(goldImg.x + 60, goldImg.y, this, 24, costTxt, cc.color.YELLOW);

        // 血条
        this._hpBg = NumUnit.initImage(this.width/2, itemBg.y + head.height/2 - 20, WarRes.war_bar_panel_80x10, this);
        this._hpImg = cc.ProgressTimer.create(cc.Sprite.create(WarRes.war_bar_green_80x10));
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
        this._powerBg = NumUnit.initImage(this.width/2, itemBg.y + head.height/2 - 30, WarRes.war_bar_panel_80x10, this);
        this._powerImg = cc.ProgressTimer.create(cc.Sprite.create(WarRes.war_bar_yellow_80x10));
        this._powerImg.setType(cc.ProgressTimer.TYPE_BAR);
        this._powerImg.x = this._powerBg.x;
        this._powerImg.y = this._powerBg.y;
        this._powerImg.midPoint = cc.p(0, 0.5);
        this._powerImg.barChangeRate = cc.p(1, 0);
        this._powerImg.setPercentage(0);
        this.addNode(this._powerImg);
        var power_percent = this._hero.getPower() / this._hero.getMaxPower() * 100;
        this._powerImg.setPercentage(power_percent);

        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this._grey.setPosition(itemBg.x, itemBg.y);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._choosedImg = NumUnit.initImage(this._grey.x + this._grey.width/2 - 27, this.height/2 - 20, WarRes.war_icon_choosed, this);
        this._choosedImg.setVisible(false);

        this._die_txt = NumUnit.initLabel(this.width/2, itemBg.y + head.height/2 - 20, null, 26, LANSTR.ExpeditionEmbattleHeroItem_die, cc.color.RED);
        this._die_txt.setVisible(false);
        this.addChild(this._die_txt, 3);

        this._hired_txt = NumUnit.initLabel(this.width/2, itemBg.y + head.height/2 - 20, null, 26, LANSTR.WarEmbattleHireItem_beiguyong, cc.color.RED);
        this._hired_txt.setVisible(false);
        this.addChild(this._hired_txt, 3);

        this._notTxt = NumUnit.initLabel(head.x, head.y + head.height/2 - 25, null, 26, LANSTR.FightEmbattleHireItem_wufaguyong, cc.color.RED);
        this.addChild( this._notTxt, 3);
        this._notTxt.setVisible(false);

        // 象征佣兵图标
        NumUnit.initImage(head.x - head.width/2 + 25, head.y + head.height/2 - 25, UiRes.icon_hire, this, 2);

        // 判断是否被其他玩家雇佣
        for(var i = 0; i < this._hired_arr.length; i++) {
            var tmparr = this._hired_arr[i].split("_");
            var playerId = parseInt(tmparr[0]);
            var heroId = parseInt(tmparr[1]);
            var id = playerId*Hero.Hire_ID_BASE + heroId;
            if(id == this._hero.id) {
                this._hired_txt.setVisible(true);
                this._hiredStatus = true;
            }
        }

        // 等级不够时
        if((gamePlayer.team_lv + 10) < hero.hero.level) {
            this._grey.setVisible(true);
            this._notTxt.setVisible(true);
            itemBg.setTouchEnabled(false);
        }

        // 切换页签时判断
        if(hero.hero.ischoosed) {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }

        // 判断是否阵亡
        if(this._hero.getHp() <= 0) {
            this._grey.setVisible(true);
            this._die_txt.setVisible(true);
            this._choosedImg.setVisible(false);
            this._hero.hero.ischoosed = false;
        }

//        // 判断是否被其他玩家雇佣
//        if(!hireStatus) {
//            var aaa = JSON.stringify(hireStatus);
//        }

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus();
        }, this);

    },

    onClickFrame : function() {
        EventDispatcher.shared().dispatchEvent(EventConst.warChooseHero, [this._hero]);
    },

    updateItemStatus : function () {
        if(this._hero.hero.ischoosed) {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        } else {
            this._grey.setVisible(false);
            this._choosedImg.setVisible(false);
        }

        // 判断是否阵亡
        if(this._hero.getHp() <= 0) {
            this._grey.setVisible(true);
            this._die_txt.setVisible(true);
        }
        // 等级不够时
        if((gamePlayer.team_lv + 10) < this._hero.hero.level) {
            this._grey.setVisible(true);
            this._notTxt.setVisible(true);
        }
    },

    onExit : function () {
        EventDispatcher.shared().removeListener(EventConst.updateHeroChoosedStatus);
        this._super();
    }

});