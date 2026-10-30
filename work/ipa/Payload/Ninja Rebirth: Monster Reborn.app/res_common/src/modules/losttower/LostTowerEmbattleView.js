/**
 * Created by chen36 on 2015/5/6.
 *
 * "失落之塔布阵界面"
 */
var LostTowerEmbattleView = BaseLayer.extend({

    size: null,
    bg: null,
    _select: 0,            // 当前选中页签
    sprite_select: null,   // 页签选中时，加一层图在上面
    sprite_select_txt: null,
    scrollView: null,      // 所有忍者列表
    armyScrollView: null,  // 准备战斗队伍列表
    gap: 30,               // 滚动条各元素间距

    arr_getHero: null,

    army_bg: null,
    army_arr: null,        // 准备战斗队伍
    hero_arr: null,        // 所获得的hero(根据页签变化)

    army_index: 0,         // 已进战斗队伍的个数

    tabName: [],

    bm: null,
    atkGroup: [],
    bmlist: [],
    allmonsters: [],
    bossmonster: null,
    _defArr: [],

    ctor: function(defData, heroData) {
        this._super();
        this.size = cc.director.getWinSize();

        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName01);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName02);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName03);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName04);

        this.army_index = 0;
        this.army_arr = [];
        this._defArr = JSON.parse(defData);

        gamePlayer.bu_getTowerHeros = [];
        gamePlayer.init_bu_getHeros();

        if (heroData != "")
        {
            gameHegemony.tower_hero_info = heroData;
        } else
        {
            gameHegemony.tower_hero_info = "";
        }
        gameHegemony.rander();
        gamePlayer.updateBuTowerHeros();

        // 自己英雄按品质、等级排序
        gamePlayer.bu_getTowerHeros.sort(function(a, b) {
            if (a.hero.quality.quality < b.hero.quality.quality)
                return 1;
            else if (a.hero.quality.quality > b.hero.quality.quality)
                return -1;
            else
            {
                if (a.hero.level < b.hero.level)
                    return 1;
                else
                    return -1;
            }
        });

        // 初始化准备战斗队伍
        if (!gameArmy.losttower_str)
        {
            this.army_arr = [];
            for (var i in gamePlayer.bu_getTowerHeros)
            {
                gamePlayer.bu_getTowerHeros[i].hero.ischoosed = false;
            }
        } else
        {
            var arr = gameArmy.losttower_str.split(",");
            for (var i in arr)
            {
                var id = Number(arr[i]);
                if (id <= Hero.Hire_ID_BASE)
                {
                    for (var j in gamePlayer.bu_getTowerHeros)
                    {
                        if (id == gamePlayer.bu_getTowerHeros[j].hero.id && gamePlayer.bu_getTowerHeros[j].getHp() > 0)
                        {
                            gamePlayer.bu_getTowerHeros[j].hero.ischoosed = true;
                            this.army_arr.push(gamePlayer.bu_getTowerHeros[j]);
                        }
                    }
                }
                // 下面先注释的原因是 在队伍中排除佣兵
                //else        // 当初始队伍中有佣兵时
                //{
                //    for(var j in gamePlayer.bu_getHires)
                //    {
                //        var hire_hero = JSON.parse(this._data.ninjaFight["hire_info"]);
                //        gamePlayer.bu_getHires[j].setHp(hire_hero[id].hp);
                //        gamePlayer.bu_getHires[j].setPower(hire_hero[id].power);
                //        if(id == gamePlayer.bu_getHires[j].hero.id && hire_hero[id].hp > 0) {
                //            gamePlayer.bu_getHires[j].hero.ischoosed = true;
                //            this.army_arr.push(gamePlayer.bu_getHires[j]);
                //        }
                //    }
                //}
            }
        }

        this.army_index = this.army_arr.length;

        this.init_bg();
        this.initNinja();     // 按类型显示忍者
        this.updateArmy();    // 显示准备战斗队伍

        EventDispatcher.shared().addListener(EventConst.lostTowerChooseHero, function(cmd, data) {
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg: function() {
        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = this.size.width / 2 - 50;
        this.bg.y = this.size.height / 2 + 80;
        this.addChild(this.bg);

        NumUnit.initBtnBack(50, this.size.height - 50, this, this.onClose);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(this.size.width / 2 - 80, 40, MapRes.board_choosed, this);
        for (var j = 0; j < 5; j++)
        {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j * 137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // 开始战斗按钮
        var _this = this;
        var start_btn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, function() {
            var len = this.army_arr.length;
            if (len <= 0)
            {
                NumUnit.prompts(LANSTR.ExpeditionEmbattleView_choosehero);
                return;
            }
            if (len < 5 && len > 0)
            {
                NumUnit.confirm(LANSTR.ExpeditionEmbattleView_goon, function() {
                    Loading.add();
                    _this.requestBattle();
                });
            } else
            {
                Loading.add();
                this.requestBattle();
            }

        }, this);
        var menu_start = cc.Menu.create(start_btn);
        menu_start.x = this.size.width - 130;
        menu_start.y = 100;
        this.addChild(menu_start);

        // 页签
        var table_select = cc.Menu.create();
        for (var i = 0; i < MAPCONST.PK_EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width / 2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height / 2 - 85 * (i + 1);
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, 28, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0, 0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select % 1000 + 1);
        // 页签上的文字
        this.sprite_select_txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, 28, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
    },

    // 按类型显示忍者
    initNinja: function() {
        // 忍者
        this.hero_arr = [];
        this.arr_getHero = [];
        for (var i in gamePlayer.bu_getTowerHeros)     // 玩家自己的英雄
        {
            if ((this._select == Hero.TROOP_ALL || this._select == gamePlayer.bu_getTowerHeros[i].hero.config.type))
            {
                this.arr_getHero.push(gamePlayer.bu_getTowerHeros[i]);
            }
        }

        this.onSortHero(this.arr_getHero);

        // 切换页签时先删除之前的
        if (this.scrollView)
        {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 370));
        this.scrollView.x = this.bg.x - this.scrollView.width / 2;
        this.scrollView.y = this.scrollView.height / 2 + 30;
        this.addChild(this.scrollView);

        var innerWidth = this.scrollView.width;
        var innerHeight = (parseInt(this.arr_getHero.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for (var j = 0; j < this.arr_getHero.length; j++)
        {
            var item = new LostTowerEmbattleHeroItem(this.arr_getHero[j]);
            item.x = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
            item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2;
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);
        }
    },

    // 英雄按先品质、后等级、最后id排列
    onSortHero: function(arr) {
        arr.sort(function(a, b) {
            if (a.hero.quality.quality < b.hero.quality.quality)
                return 1;
            else if (a.hero.quality.quality > b.hero.quality.quality)
                return -1;
            else
            {
                if (a.hero.level < b.hero.level)
                    return 1;
                else if (a.hero.level > b.hero.level)
                    return -1;
                else
                {
                    if (a.hero.config.id < b.hero.config.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        return arr;
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;

        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select + 1);
        this.sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    // 更新战斗队伍
    updateArmy: function() {
        if (this.armyScrollView)
        {
            this.armyScrollView.removeFromParent();
            this.armyScrollView = null;
        }

        this.armyScrollView = ccui.ScrollView.create();
        this.armyScrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this.armyScrollView.setTouchEnabled(true);
        this.armyScrollView.setAnchorPoint(cc.p(0, 0));
        this.armyScrollView.setSize(cc.size(750, 180));
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width / 2 + 30, this.army_bg.y - 35);
        this.addChild(this.armyScrollView);

        var innerWidth = this.armyScrollView.width;
        var innerHeight = this.armyScrollView.height;
        this.armyScrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for (var i = 0; i < this.army_arr.length; i++)
        {
            var frame = this.getChildByTag(1000 + i);
            var item = new LostTowerArmyHeroItem(this.army_arr[i]);
            item.setAnchorPoint(cc.p(0, 0.5));
            item.x = 8 + (4 - i) * 137;
            item.y = this.armyScrollView.height / 2
            this.armyScrollView.addChild(item);
        }
    },

    // 选择忍者
    onChooseHero: function(data) {
        for (var i in this.army_arr)
        {
            if (data.hero.id <= Hero.Hire_ID_BASE)   // 选择自己英雄
            {
                if (this.army_arr[i].hero.config.id == data.hero.config.id && this.army_arr[i].hero.id <= Hero.Hire_ID_BASE)    // 选择相同忍者
                {
                    cc.log("选择相同忍者");
                    // 从战斗队伍飞到选择区域
                    this.flyBackEffect(data);
                    return;
                }
            }
        }

        if (this.army_index >= 5)   // 战斗队伍已满
            return;

        data.hero.ischoosed = true;
        this.army_arr.push(data);
        this.onArmySort();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);

        this.army_index++;

        // 忍者飞到战斗队伍效果
        this.enterArmyEffect(data);
    },

    // 忍者飞到战斗队伍效果
    enterArmyEffect: function(data) {
        // 计算出起始点
        var obj = null;
        for (var i in this.hero_arr)
        {
            if (data.hero.id == this.hero_arr[i]._hero.hero.id)
            {
                obj = this.hero_arr[i];
            }
        }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data.hero);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.hero.quality.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.hero.level);
        icon_lv.scale = 0.8;

        var index = null;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].hero.id == data.hero.id)
            {
                index = i;
            }
        }

        // 计算出终点
        var _this = this;
        var end_pos = { x: this.army_bg.x - 275 + (4 - index) * 137, y: 93 };
        var action = cc.MoveTo.create(0.15, cc.p(end_pos.x, end_pos.y));
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function() {
            img.removeFromParent();
            img = null;

            _this.updateArmy();
        }, this)));
    },

    // 从战斗队伍飞到选择区域
    flyBackEffect: function(data) {
        // 起始点
        var index = null;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].hero.id == data.hero.id)
            {
                index = i;
            }
        }
        var star_pos = { x: this.army_bg.x - 275 + (4 - index) * 137, y: 93 };
        var icon_id = Hero.getHeroAwakenIconId(data.hero);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.hero.quality.quality + ".png", this, 10);
        img.setCascadeOpacityEnabled(true);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        icon_lv.setCascadeOpacityEnabled(true);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.hero.level);
        icon_lv.scale = 0.8;

        // 获取完起始点后更新作战队伍
        this.army_index--;
        data.hero.ischoosed = false;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].hero.id == data.hero.id)
            {
                this.army_arr.splice(i, 1);
            }
        }
        this.onArmySort();
        this.updateArmy();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);

        // 终点
        var obj = null;
        var end_pos = null;
        for (var i in this.hero_arr)
        {
            if (this.hero_arr[i]._hero.hero.id == data.hero.id)
            {
                obj = this.hero_arr[i];
            }
        }
        if (obj)
            end_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        else
            end_pos = { x: WINSIZE.width / 2, y: WINSIZE.height / 2 };

        var action = cc.MoveTo.create(0.3, cc.p(end_pos.x, end_pos.y));
        var action1 = cc.FadeOut.create(0.15);
        img.runAction(action1);
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function() {
            img.removeFromParent();
            img = null;
        }, this)));
    },

    // 战斗队伍忍者排序
    onArmySort: function() {
        this.army_arr.sort(function(a, b) {
            if (Config.skill[a.hero.config.id].getValByKey("target_point") > Config.skill[b.hero.config.id].getValByKey("target_point"))
            {
                return 1;
            } else if (Config.skill[a.hero.config.id].getValByKey("target_point") < Config.skill[b.hero.config.id].getValByKey("target_point"))
            {
                return -1;
            } else
            {
                return a.hero.config.id - b.hero.config.id;
            }
        });
    },

    /**
     * 申请战斗
     */
    requestBattle: function() {

        SoundManager.playEffect(res.battleStartBgm);

        this.atkGroup = [];
        this.bmlist = [];

        var uid = 0;
        var hero_army = []; // 英雄战斗队伍（战斗队伍中除佣兵外的）
        // 我方阵容
        for (var i = 0; i < gamePlayer.bu_getTowerHeros.length; i++)
        {
            for (var j = 0; j < this.army_arr.length; j++)
            {
                if (this.army_arr[j].hero.id == gamePlayer.bu_getTowerHeros[i].hero.config.id)
                {
                    gamePlayer.bu_getTowerHeros[i].id = ++uid;
                    this.atkGroup.push(gamePlayer.bu_getTowerHeros[i].clone());
                    hero_army.push(this.army_arr[j]);
                }
            }
        }


        // 敌方阵容
        this.bm = new BattleModle();
        this.bm.attackGroup = this.atkGroup;

        var def_arr = [];
        for (var i in this._defArr)
        {
            var hero = new Hero(Config.hero[this._defArr[i].hero_id]);
            hero.has_awake = this._defArr[i].has_awake;
            hero.initUpdate(this._defArr[i]);
            //hero.update(this._defArr[i]);
            hero.status = Hero.HERO_HAD;
            def_arr.push(hero);
        }

        for (var i in def_arr)
        {
            var buf = new BattleUnit(def_arr[i], def_arr[i].maxhp, 0);
            buf.id = ++uid;
            this.bm.defenceGroup.push(buf);
        }

        collectBattleModel(this.bm)
        this.bmlist.push(this.bm);

        Netty.shared().sendPackage(SVRCMD.BeforeTowerFight, [this.army_arr.map(function(unit) { return unit.hero.config.id; }).join(",")]);
        EventDispatcher.shared().addListener(SVRCMD.BeforeTowerFight, function(cmd, response) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(response);
            if (errorcode)
            {
                return;
            }

            if (response.data && response.data.sign)
            {
                var signCode = response.data.sign;
                for (var i = 0; i < this.bmlist.length; i++)
                {
                    this.bmlist[i].signCode = signCode;
                    this.signCode = signCode;
                }

                var str = "";
                for (var i in this.army_arr)
                {
                    if (i == (this.army_arr.length - 1))
                        str += this.army_arr[i].hero.id;
                    else
                        str += this.army_arr[i].hero.id + ",";
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateLostTowerArmy, [str]);

                MAINSCENE.currentViewStatus = MAINSCENE.LOSTTOWER_VIEW;
                this.toStart();
            } else
            {
                cc.log("申请战斗失败");
            }

        }, this);
    },

    toStart: function() {
        cc.log("开始战斗");

        var bglist = [];
        bglist.push("res/background/bg_1029.jpg");

        var resources = NumUnit.prepareLoadingRes(this.bmlist);
        resources = resources.concat(res_fight);
        resources = resources.concat(bglist);

        var _this = this;   // MAYBE LEAK
        var bmlist = [];
        bmlist = this.bmlist;
        Loading.loadRes(resources, function() {
            if (!checkBattleModel(bmlist))
            {
                return
            }

            var fs = new FightScene();
            fs.setBattleData(bglist, bmlist, _this.signCode, false, 3);
            cc.director.runScene(fs);
        });
    },

    onExit: function() {
        for (var i in gamePlayer.bu_getTowerHeros)
        {
            gamePlayer.bu_getTowerHeros[i].hero.ischoosed = false;
        }

        EventDispatcher.shared().removeListener(EventConst.chooseHero);

        this.atkGroup = [];
        this.bmlist = [];
        this.allmonsters = [];
        this._defArr = [];

        this._super();
    }
});
