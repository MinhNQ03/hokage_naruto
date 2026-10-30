/**
 * Created by Administrator on 2014/12/9.
 */

ccui.Layout.extend = cc.Class.extend;

var ShadowSetHeroItem = ccui.Layout.extend({

    _hero: null,
    _choosedImg: null,
    _grey: null,

    _team_one_img: null,
    _team_two_img: null,
    _team_three_img: null,

    _army_one: [],
    _army_two: [],
    _army_three: [],

    ctor: function(hero, army_one, army_two, army_three, select_team) {
        this._super();

        this._hero = hero;
        this._army_one = army_one;
        this._army_two = army_two;
        this._army_three = army_three;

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


        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0, 0));
        this._grey.setPosition(-8, -8);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._team_one_img = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes.tean_one, this);
        this._team_one_img.setVisible(false);
        this._team_two_img = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes.tean_two, this);
        this._team_two_img.setVisible(false);
        this._team_three_img = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes.tean_three, this);
        this._team_three_img.setVisible(false);

        this._choosedImg = NumUnit.initImage(this.width - 20, this.height / 2 - 20, MapRes.icon_choosed, this);
        this._choosedImg.setVisible(false);

        // 判断是否被三个中当前队伍选中
        var army = [];
        if (select_team == MAPCONST.TEAM_TAB_ONE)
            army = army_one;
        else if (select_team == MAPCONST.TEAM_TAB_TWO)
            army = army_two;
        else
            army = army_three;
        if (army)
        {
            for (var i in army)
            {
                if (this._hero.id == army[i].id)
                {
                    this._hero.ischoosed = true;
                    this._choosedImg.setVisible(true);
                }
            }
        }

        // 判断被哪个队伍选中
        if (army_one)
        {
            for (var i in army_one)
            {
                if (this._hero.id == army_one[i].id)
                {
                    this._team_one_img.setVisible(true);
                    this._grey.setVisible(true);
                }
            }
        }
        if (army_two)
        {
            for (var i in army_two)
            {
                if (this._hero.id == army_two[i].id)
                {
                    this._team_two_img.setVisible(true);
                    this._grey.setVisible(true);
                }
            }
        }
        if (army_three)
        {
            for (var i in army_three)
            {
                if (this._hero.id == army_three[i].id)
                {
                    this._team_three_img.setVisible(true);
                    this._grey.setVisible(true);
                }
            }
        }

        // 切换页签时判断
        for (var i in army)
        {
            if (this._hero.config.id == this._hero.config.id && this._hero.ischoosed)
                this._choosedImg.setVisible(true);
        }
        if (this._hero.ischoosed)
        {
            this._grey.setVisible(true);
            //this._choosedImg.setVisible(true);
        }

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus(data);
        }, this);
    },

    onClickFrame: function() {
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._hero]);
    },

    updateItemStatus: function(data) {
        var index = data[0];
        var obj = data[1];
        //this._hero = obj;

        var army_arr = [];
        if (index == MAPCONST.TEAM_TAB_ONE)
        {
            this._team_one_img.setVisible(false);
            army_arr = this._army_two.slice(0);
            for (var i in this._army_three)
            {
                army_arr.push(this._army_three[i]);
            }
        } else if (index == MAPCONST.TEAM_TAB_TWO)
        {
            this._team_two_img.setVisible(false);
            army_arr = this._army_one.slice(0);
            for (var i in this._army_three)
            {
                army_arr.push(this._army_three[i]);
            }
        } else
        {
            this._team_three_img.setVisible(false);
            army_arr = this._army_one.slice(0);
            for (var i in this._army_two)
            {
                army_arr.push(this._army_two[i]);
            }
        }

        for (var i in army_arr)
        {
            if (this._hero.config.id == army_arr[i].config.id)
                return;
        }

        if (this._hero.ischoosed)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);

            if (index == MAPCONST.TEAM_TAB_ONE)
            {
                this._team_one_img.setVisible(true);
            } else if (index == MAPCONST.TEAM_TAB_TWO)
            {
                this._team_two_img.setVisible(true);
            } else
            {
                this._team_three_img.setVisible(true);
            }
        }
        else
        {
            this._grey.setVisible(false);
            this._choosedImg.setVisible(false);
        }
    },

    onExit: function() {
        EventDispatcher.shared().removeListener(EventConst.updateHeroChoosedStatus);
        this._super();
    }
});
