/**
 * Created by Administrator on 2014/12/8.
 *
 * "防守阵容调整界面"
 */
var ShadowSetView = BaseLayer.extend({

    _def_id_arr : null,     // 三组防守阵容Id
    size : null,
    bg : null,
    army_bg : null,
    _select : 0,            // 当前选中页签
    sprite_select : null,   // 页签选中时，加一层图在上面

    hero_arr : null,        // 所获得的hero(根据页签变化)
    scrollView : null,      // 所有忍者列表
    armyScrollView : null,  // 准备战斗队伍列表
    gap : 30,               // 滚动条各元素间距

    army_arr_one : [],      // 准备战斗队伍一队
    army_arr_two : [],      // 准备战斗队伍二队
    army_arr_three : [],    // 准备战斗队伍三队

    army_index_one : 0,     // 已进一队战斗队伍的个数
    army_index_two : 0,     // 已进二队战斗队伍的个数
    army_index_three : 0,   // 已进三队战斗队伍的个数

    // 按钮文字
    _team_one : null,       // 1队
    _team_two : null,       // 2队
    _team_three : null,     // 3队
    _team_floor_one : null,
    _team_floor_two : null,
    _team_floor_three : null,
    _select_team : 0,       // 当前选中队伍

    _next_btn : null,       // 下一步按钮
    _next_btn_txt : null,   // 下一步按钮上文字

    _allPower : null,       // 总战斗力

    tabName:[],

    ctor : function(def_id_arr) {
        this._super();
        this.size = cc.director.getWinSize();

        this.tabName.push(LANSTR.FightEmbattleView_tabName01);
        this.tabName.push(LANSTR.FightEmbattleView_tabName02);
        this.tabName.push(LANSTR.FightEmbattleView_tabName03);
        this.tabName.push(LANSTR.FightEmbattleView_tabName04);

        this._def_id_arr = def_id_arr;

        this.army_arr_one = [];
        this.army_arr_two = [];
        this.army_arr_three = [];

        // 初始化防守队伍
        if(!this._def_id_arr[0]) {
            var arr = gameArmy.pk_def_str.split(",");
            for(var i in arr) {
                var id = Number(arr[i]);
                for(var j in gamePlayer.getHeros) {
                    if(id == gamePlayer.getHeros[j].id)
                        this.army_arr_one.push(gamePlayer.getHeros[j]);
                }
            }
        } else {
            for(var i in this._def_id_arr[0]) {
                for(var j in gamePlayer.getHeros) {
                    if(this._def_id_arr[0][i] == gamePlayer.getHeros[j].id)
                        this.army_arr_one.push(gamePlayer.getHeros[j]);
                }
            }
        }

        if(!this._def_id_arr[1]) {
            this.army_arr_two = [];
        } else {
            for(var i in this._def_id_arr[1]) {
                for(var j in gamePlayer.getHeros) {
                    if(this._def_id_arr[1][i] == gamePlayer.getHeros[j].id)
                        this.army_arr_two.push(gamePlayer.getHeros[j]);
                }
            }
        }

        if(!this._def_id_arr[2]) {
            this.army_arr_three = [];
        } else {
            for(var i in this._def_id_arr[2]) {
                for(var j in gamePlayer.getHeros) {
                    if(this._def_id_arr[2][i] == gamePlayer.getHeros[j].id)
                        this.army_arr_three.push(gamePlayer.getHeros[j]);
                }
            }
        }

        if(this.army_arr_one.length > 5)
            this.army_arr_one = [];
        if(this.army_arr_two.length > 5)
            this.army_arr_two = [];
        if(this.army_arr_three.length > 5)
            this.army_arr_three = [];

        this.army_index_one = this.army_arr_one.length;
        this.army_index_two = this.army_arr_two.length;
        this.army_index_three = this.army_arr_three.length;

        this.init_bg();
        gamePlayer.updateHerosSort();

        this.initNinja();   // 按类型显示忍者
        this.onArmySort();
        this.updateArmy();  // 战斗队伍

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data){
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg : function() {
        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = WINSIZE.width/2 - 30;
        this.bg.y = WINSIZE.height/2 + 80;
        this.addChild(this.bg);

        // 回退按钮
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(this.size.width/2 - 80, 40, MapRes.board_choosed, this);
        for(var j = 0; j < 5; j++) {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j*137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // 页签
        var table_select = cc.Menu.create();
        for(var i = 0; i < MAPCONST.PK_EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width/2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height/2 - 85 * i - 90;
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, 28, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0,0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select % 1000) - 90;
        // 页签上的文字
        this.sprite_select.txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, 28, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);

        // 左侧队伍页签按钮
        var team_btn_one = new cc.MenuItemImage(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
        team_btn_one.setPosition(this.bg.x - this.bg.width/2 - 50, this.bg.y + 100);
        team_btn_one.tag = MAPCONST.TEAM_TAB_ONE;
        this._team_floor_one = NumUnit.initImage(team_btn_one.width/2, team_btn_one.height/2, ShadowRes.team_floor_1, team_btn_one);
        //this._team_floor_one.setVisible(false);
        var teamOneString = cc.formatStr(LANSTR.ShadowSetView_team1, this.army_index_one);
        this._team_one = NumUnit.initLabelBlack(team_btn_one.width/2, team_btn_one.height/2, team_btn_one, 22, teamOneString);

        var team_btn_two = new cc.MenuItemImage(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
        team_btn_two.setPosition(team_btn_one.x, team_btn_one.y - 140);
        team_btn_two.tag = MAPCONST.TEAM_TAB_TWO;
        this._team_floor_two = NumUnit.initImage(team_btn_two.width/2, team_btn_two.height/2, ShadowRes.team_floor_2, team_btn_two);
        this._team_floor_two.setVisible(false);
        var teamTwoString = cc.formatStr(LANSTR.ShadowSetView_team2, this.army_index_two);
        this._team_two = NumUnit.initLabelBlack(team_btn_two.width/2, team_btn_two.height/2, team_btn_two, 22, teamTwoString);

        var team_btn_three = new cc.MenuItemImage(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
        team_btn_three.setPosition(team_btn_one.x, team_btn_one.y - 280);
        team_btn_three.tag = MAPCONST.TEAM_TAB_THREE;
        this._team_floor_three = NumUnit.initImage(team_btn_three.width/2, team_btn_three.height/2, ShadowRes.team_floor_3, team_btn_three);
        this._team_floor_three.setVisible(false);
        var teamThreeString = cc.formatStr(LANSTR.ShadowSetView_team3, this.army_index_three);
        this._team_three = NumUnit.initLabelBlack(team_btn_three.width/2, team_btn_three.height/2, team_btn_three, 22, teamThreeString);

        var menu_team = cc.Menu.create(team_btn_one, team_btn_two, team_btn_three);
        menu_team.setPosition(0, 0);
        this.addChild(menu_team);

        NumUnit.initImage(team_btn_one.x, team_btn_one.y - (team_btn_one.y - team_btn_two.y)/2, ShadowRes.next_arrows, this);
        NumUnit.initImage(team_btn_one.x, team_btn_two.y - (team_btn_two.y - team_btn_three.y)/2, ShadowRes.next_arrows, this);

        // 下一步按钮
        this._next_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onNextStep, this);
        this._next_btn.setPosition(this.size.width - 130, 80);
        this._next_btn_txt = NumUnit.initLabelYellow(this._next_btn.width/2, this._next_btn.height/2, this._next_btn, Cache.languageConfig.ShadowNext_labelSize, LANSTR.ShadowSetView_next);
        var menu_next = cc.Menu.create(this._next_btn);
        menu_next.setPosition(0, 0);
        this.addChild(menu_next);

        // 总战斗力
        this._allPower = NumUnit.initLabel(this._next_btn.x, 150, this, Cache.languageConfig.PkTeamSet_powerSize, LANSTR.PkFoeDetial_power + "\n0");
        this._allPower.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
    },

    chooseTeam : function (btn) {
        if(this._select_team == btn.tag)
            return;

        this._team_floor_one.setVisible(false);
        this._team_floor_two.setVisible(false);
        this._team_floor_three.setVisible(false);

        this._select_team = btn.tag;
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
        {
            this._team_floor_one.setVisible(true);
            this._next_btn_txt.setString(LANSTR.ShadowSetView_next);
        }
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
        {
            this._team_floor_two.setVisible(true);
            this._next_btn_txt.setString(LANSTR.ShadowSetView_next);
        }
        else
        {
            this._team_floor_three.setVisible(true);
            this._next_btn_txt.setString(LANSTR.ShadowSetView_sure);
        }

        this.initNinja();
        // 更新战斗队伍
        this.onArmySort();
        this.updateArmy();
    },

    onNextStep : function () {
        this._team_floor_one.setVisible(false);
        this._team_floor_two.setVisible(false);
        this._team_floor_three.setVisible(false);

        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
        {
            this._team_floor_two.setVisible(true);
            this._select_team = MAPCONST.TEAM_TAB_TWO;
            this.initNinja();
            // 更新战斗队伍
            this.onArmySort();
            this.updateArmy();
        }
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
        {
            this._team_floor_three.setVisible(true);
            this._select_team = MAPCONST.TEAM_TAB_THREE;
            this._next_btn_txt.setString(LANSTR.ShadowSetView_sure);
            this.initNinja();
            // 更新战斗队伍
            this.onArmySort();
            this.updateArmy();
        }
        else
        {
            this._team_floor_three.setVisible(true);

            if(this.army_arr_one.length > 5) {
                NumUnit.prompts(LANSTR.ShadowSetView_1duichaowuren);
                return;
            }
            if(this.army_arr_two.length > 5) {
                NumUnit.prompts(LANSTR.ShadowSetView_2duichaowuren);
                return;
            }
            if(this.army_arr_three.length > 5) {
                NumUnit.prompts(LANSTR.ShadowSetView_3duichaowuren);
                return;
            }
            if(this.army_arr_one.length <= 0) {
                NumUnit.prompts(LANSTR.ShadowSetView_1duimeiren);
                return;
            }
            if(this.army_arr_two.length <= 0) {
                NumUnit.prompts(LANSTR.ShadowSetView_2duimeiren);
                return;
            }
            if(this.army_arr_three.length <= 0) {
                NumUnit.prompts(LANSTR.ShadowSetView_3duimeiren);
                return;
            }

            // 回到影之竞技场主界面
            var heroIds1 = "";
            var heroIds2 = "";
            var heroIds3 = "";
            for(var i in this.army_arr_one)
            {
                if(i == (this.army_arr_one.length-1))
                    heroIds1 += this.army_arr_one[i].config.id;
                else
                    heroIds1 += this.army_arr_one[i].config.id + ",";
            }
            for(var i in this.army_arr_two)
            {
                if(i == (this.army_arr_two.length-1))
                    heroIds2 += this.army_arr_two[i].config.id;
                else
                    heroIds2 += this.army_arr_two[i].config.id + ",";
            }
            for(var i in this.army_arr_three)
            {
                if(i == (this.army_arr_three.length-1))
                    heroIds3 += this.army_arr_three[i].config.id;
                else
                    heroIds3 += this.army_arr_three[i].config.id + ",";
            }

            EventDispatcher.shared().addListener(SVRCMD.SetDarkArenaLineup, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetDarkArenaLineup);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return;
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateShadowDef, [heroIds1, heroIds2, heroIds3]);
                this.onClose();
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SetDarkArenaLineup, [2, heroIds1, heroIds2, heroIds3]);
        }
    },

    initNinja : function () {
        // 忍者
        this.hero_arr = [];
        var arr_getHero = [];
        for(var i in gamePlayer.getHeros) {     // 玩家自己的英雄
            if((this._select == Hero.TROOP_ALL) || (this._select == gamePlayer.getHeros[i].config.type)) {
                arr_getHero.push(gamePlayer.getHeros[i]);
            }
        }

        // 避免受其他战斗模块选英雄后改变英雄选中状态影响
        for(var i in arr_getHero) {
            arr_getHero[i].ischoosed = false;
            if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
                for(var j in this.army_arr_one) {
                    if(arr_getHero[i].id == this.army_arr_one[j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
                }
            } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
                for(var j in this.army_arr_two) {
                    if(arr_getHero[i].id == this.army_arr_two[j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
                }
            } else {
                for(var j in this.army_arr_three) {
                    if(arr_getHero[i].id == this.army_arr_three[j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
                }
            }
        }
        this.onSortHero(arr_getHero);

        // 切换页签时先删除之前的
        if(this.scrollView) {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 370));
        this.scrollView.x = this.bg.x - this.scrollView.width/2;
        this.scrollView.y = this.scrollView.height/2 + 30;
        this.addChild(this.scrollView);

        var innerWidth = this.scrollView.width;
        var innerHeight = (parseInt(arr_getHero.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for(var j = 0; j < arr_getHero.length; j++)
        {
            var item = new ShadowSetHeroItem(arr_getHero[j], this.army_arr_one, this.army_arr_two, this.army_arr_three, this._select_team);
            item.x = innerWidth/2 - (item.width + this.gap) * (2 - j%5);
            item.y = this.scrollView.getInnerContainerSize().height - item.height/2 - (item.height + this.gap) * parseInt(j/5) - this.gap/2;
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);
        }
    },

    // 英雄按先品质、后等级、最后id排列
    onSortHero : function(arr) {
        arr.sort(function(a, b){
            if(a.quality.quality < b.quality.quality)
                return 1;
            else if(a.quality.quality > b.quality.quality)
                return -1;
            else {
                if(a.level < b.level)
                    return 1;
                else if(a.level > b.level)
                    return -1;
                else {
                    if(a.config.id < b.config.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        return arr;
    },

    // 选择页签
    onTableSelect:function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select) - 90;
        this.sprite_select.txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    // 更新战斗队伍
    updateArmy : function () {
        if(this.armyScrollView)
            this.armyScrollView.removeFromParent();

        this.armyScrollView = ccui.ScrollView.create();
        this.armyScrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this.armyScrollView.setTouchEnabled(true);
        this.armyScrollView.setAnchorPoint(cc.p(0, 0));
        this.armyScrollView.setSize(cc.size(750, 180));
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width/2 + 30, this.army_bg.y - 35);
        this.addChild(this.armyScrollView);

        var innerWidth = this.armyScrollView.width;
        var innerHeight = this.armyScrollView.height;
        this.armyScrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        var army_arr = [];
        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            army_arr = this.army_arr_one;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
        } else {
            army_arr = this.army_arr_three;
        }

        var power = 0;
        for(var i = 0; i < army_arr.length; i++)
        {
            var frame = this.getChildByTag(1000 + i);
            var item = new FightArmyHeroItem(army_arr, i);
            item.setAnchorPoint(cc.p(0,0.5));
            item.x = 8 + (4-i) * 137;
            item.y = this.armyScrollView.height / 2
            this.armyScrollView.addChild(item);
            power += army_arr[i].getPower();
        }

        this._allPower.setString(LANSTR.PkFoeDetial_power + "\n" + power);
    },

    // 选择忍者
    onChooseHero : function (data) {
        var army_arr = [];          // 当前队伍
        var army_other_arr = [];    // 其余队伍
        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            army_arr = this.army_arr_one;
            army_other_arr = this.army_arr_two.slice(0);
            for(var i in this.army_arr_three) {
                army_other_arr.push(this.army_arr_three[i]);
            }
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
            army_other_arr = this.army_arr_one.slice(0);
            for(var i in this.army_arr_three) {
                army_other_arr.push(this.army_arr_three[i]);
            }
        } else {
            army_arr = this.army_arr_three;
            army_other_arr = this.army_arr_one.slice(0);
            for(var i in this.army_arr_two) {
                army_other_arr.push(this.army_arr_two[i]);
            }
        }

        for(var i in army_arr) {
            if(army_arr[i].id == data.id) {    // 选择相同忍者
                // 从战斗队伍飞到选择区域
                this.flyBackEffect(data);
                return;
            } else if(army_arr[i].config.id == data.config.id) {
                NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                return;
            }
        }

        for(var i in army_other_arr) {
            if(army_other_arr[i].config.id == data.config.id) {
                NumUnit.prompts(LANSTR.ShadowSetView_notchooseotherarmy);
                return;
            }
        }

        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            if(this.army_index_one >= 5) {    //队伍已满
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
                return;
            }
            this.army_index_one++;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            if(this.army_index_two >= 5) {   //队伍已满
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
                return;
            }
            this.army_index_two++;
        } else {
            if(this.army_index_three >= 5) {   //队伍已满
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
                return;
            }
            this.army_index_three++;
        }

        var teamOneString = cc.formatStr(LANSTR.ShadowSetView_team1, this.army_index_one);
        var teamTwoString = cc.formatStr(LANSTR.ShadowSetView_team2, this.army_index_two);
        var teamThreeString = cc.formatStr(LANSTR.ShadowSetView_team3, this.army_index_three);
        this._team_one.setString(teamOneString);
        this._team_two.setString(teamTwoString);
        this._team_three.setString(teamThreeString);

        data.ischoosed = true;

        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            this.army_arr_one.push(data);
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            this.army_arr_two.push(data);
        } else {
            this.army_arr_three.push(data);
        }

        //this.army_arr.push(data);
        this.onArmySort();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [this._select_team, data]);

        // 忍者飞到战斗队伍效果
        this.enterArmyEffect(data);
    },

    // 忍者飞到战斗队伍效果
    enterArmyEffect : function(data) {
        // 计算出起始点
        var obj = null;
        for(var i in this.hero_arr) {
            if(data.id == this.hero_arr[i]._hero.id){
                obj = this.hero_arr[i];
            }
        }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;
        if(data.id > Hero.Hire_ID_BASE) {
            NumUnit.initImage(icon_lv.x + 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

        var army_arr = [];
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            army_arr = this.army_arr_one;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
        } else {
            army_arr = this.army_arr_three;
        }
        var index = null;
        for(var i in army_arr) {
            if(army_arr[i].id == data.id) {
                index = i;
            }
        }

        // 计算出终点
        var _this = this;
        var end_pos = {x:this.army_bg.x - 275 + (4 - index)*137, y:93};
        var action = cc.MoveTo.create(0.15, cc.p(end_pos.x, end_pos.y));
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function(){
            img.removeFromParent();
            img = null;

            _this.updateArmy();
        }, this)));
    },

    // 从战斗队伍飞到选择区域
    flyBackEffect : function(data) {
        var army_arr = [];
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            army_arr = this.army_arr_one;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
        } else {
            army_arr = this.army_arr_three;
        }
        // 起始点
        var index = null;
        for(var i in army_arr) {
            if(army_arr[i].id == data.id) {
                index = i;
            }
        }
        var star_pos = {x:this.army_bg.x - 275 + (4 - index)*137, y:93};
        var icon_id = Hero.getHeroAwakenIconId(data);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png", this, 10);
        img.setCascadeOpacityEnabled(true);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        icon_lv.setCascadeOpacityEnabled(true);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;
        if(data.id > Hero.Hire_ID_BASE) {
            NumUnit.initImage(icon_lv.x + 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

        // 获取完起始点后更新作战队伍
        data.ischoosed = false;
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            for(var i in this.army_arr_one) {
                if (this.army_arr_one[i].id == data.id) {
                    this.army_arr_one.splice(i, 1);
                    this.army_index_one--;
                }
            }
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            for(var i in this.army_arr_two) {
                if (this.army_arr_two[i].id == data.id) {
                    this.army_arr_two.splice(i, 1);
                    this.army_index_two--;
                }
            }
        } else {
            for(var i in this.army_arr_three) {
                if (this.army_arr_three[i].id == data.id) {
                    this.army_arr_three.splice(i, 1);
                    this.army_index_three--;
                }
            }
        }

        var teamOneString = cc.formatStr(LANSTR.ShadowSetView_team1, this.army_index_one);
        var teamTwoString = cc.formatStr(LANSTR.ShadowSetView_team2, this.army_index_two);
        var teamThreeString = cc.formatStr(LANSTR.ShadowSetView_team3, this.army_index_three);
        this._team_one.setString(teamOneString);
        this._team_two.setString(teamTwoString);
        this._team_three.setString(teamThreeString);

        this.onArmySort();
        this.updateArmy();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [this._select_team, data]);

        // 终点
        var obj = null;
        var end_pos = null;
        for(var i in this.hero_arr) {
            if(this.hero_arr[i]._hero.id == data.id) {
                obj = this.hero_arr[i];
            }
        }
        if(obj)
            end_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        else
            end_pos = {x:WINSIZE.width/2, y:WINSIZE.height/2};

        var action = cc.MoveTo.create(0.3, cc.p(end_pos.x, end_pos.y));
        var action1 = cc.FadeOut.create(0.15);
        img.runAction(action1);
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function(){
            img.removeFromParent();
            img = null;

        }, this)));
    },

    // 战斗队伍忍者排序
    onArmySort : function () {
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            this.army_arr_one.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
            });
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            this.army_arr_two.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
            });
        } else {
            this.army_arr_three.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
            });
        }
    },

    onExit : function () {
        for(var i = 0; i < this.hero_arr.length; i++)
        {
            this.hero_arr[i]._hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListener(EventConst.chooseHero);
        this.army_arr_one = [];
        this.army_arr_two = [];
        this.army_arr_three = [];
        this._super();
    }
});