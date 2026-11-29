/**
 * Created by Administrator on 2014/12/9.
 */

ccui.Layout.extend = cc.Class.extend;

var CrossPKSetHeroItem = ccui.Layout.extend({

    _hero: null,
    _choosedImg: null,
    _grey: null,

    _team_img_1: null,
    _team_img_2: null,
    _team_img_3: null,
    _team_img_4: null,
    _team_img_5: null,
    _team_img_6: null,
    _team_img_7: null,

    _army_1: [],
    _army_2: [],
    _army_3: [],
    _army_4: [],
    _army_5: [],
    _army_6: [],
    _army_7: [],
    _resTeam :["tean_one", "tean_ban1", "tean_ban2", "tean_four", "tean_five", "tean_six", "tean_seven"],

    ctor: function(hero, army_1, army_2, army_3, army_4, army_5, army_6, army_7,select_team, totalTeam) {
        this._super();

        this._hero = hero;
        this._army_1 = army_1;
        this._army_2 = army_2;
        this._army_3 = army_3;
        this._army_4 = army_4;
        this._army_5 = army_5;
        this._army_6 = army_6;
        this._army_7 = army_7;
        this._totalNum = totalTeam

        this.anchorX = this.anchorY = 0.5;

        var icon_id = Hero.getHeroAwakenIconId(this._hero);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            cc.log(this._hero.config.name);
            this.onClickFrame();
        }, this);

        // J435 (web): đầu skin tải ảnh bất đồng bộ ⇒ lần đầu nút cỡ 0 ⇒ ô lệch nửa ô. Cỡ ô cố định 100.
        var cw = itemBg.width >= 1 ? itemBg.width : 100, ch = itemBg.height >= 1 ? itemBg.height : 100;
        this.setSize(cc.size(cw, ch));
        itemBg.setPosition(cw / 2, ch / 2);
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

        for(var i = 0; i < totalTeam; i++)
        {
            var index =i + 1
            this["_team_img_" + index] = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes[this._resTeam[i]], this);
            this["_team_img_" + index].setVisible(false);
        }

        // this._team_img_1 = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes.tean_one, this);
        // this._team_img_1.setVisible(false);
        // this._team_img_2 = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes.tean_two, this);
        // this._team_img_2.setVisible(false);
        // this._team_img_3 = NumUnit.initImage(this.width / 2, this.height - 15, ShadowRes.tean_three, this);
        // this._team_img_3.setVisible(false);

        this._choosedImg = NumUnit.initImage(this.width - 20, this.height / 2 - 20, MapRes.icon_choosed, this);
        this._choosedImg.setVisible(false);

        // 判断是否被三个中当前队伍选中
        var army = this["_army_" + (select_team + 1)]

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

        for(var n = 0; n < totalTeam; n++)
        {
            var armytemp = this["_army_" + (n + 1)]
            for (var i in armytemp)
            {
                if (this._hero.id == armytemp[i].id)
                {
                    this["_team_img_" + (n+1)].setVisible(true);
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

        if(this._hero.isLimited){
            var limitTxt = NumUnit.initLabel(itemBg.width/2, itemBg.height-20, null, Cache.languageConfig.MissionHero_limit, LANSTR.MissionEmbattleView_limittxt, cc.color.RED);
            this.addChild(limitTxt, 3);    
        }


        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus(data);
        }, this);
    },

    onClickFrame: function() {
        if(this._hero.isLimited)
        {
            // J304b: ninja bị ĐỐI THỦ cấm (CrossPKEmbattleView.js:396-404 nạp `def_heros_2` vào
            // `_limitTeam_1`) thì không chọn được — trước đây bấm không phản hồi nên người chơi tưởng
            // game treo. Nói rõ lý do (server cũng chặn ở CrossArenaFight).
            NumUnit.prompts("Ninja này đã bị đối thủ cấm — không dùng được trong trận này");
            return;
        }
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._hero]);
    },

    updateItemStatus: function(data) {
        var index = data[0];
        var obj = data[1];
        if(obj.id != this._hero.id) return
        //this._hero = obj;

        var army_arr = [];
        for(var n = 0; n < this._totalNum;  n++)
        {
            var id = n + 1
            if (index == n)
            {
                this["_team_img_"+ id].setVisible(false);

                for (var i in this["_army_" + id])
                {
                    army_arr.push(this["_army_" + id][i]);
                }
            } 
        }

        if (obj.ischoosed)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);

            this["_team_img_" + (index+1)].setVisible(true);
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
