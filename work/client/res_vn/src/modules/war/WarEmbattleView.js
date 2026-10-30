/**
 * Created by Administrator on 2014/10/18.
 *
 * "公会战布阵"界面
 */
var WarEmbattleView = BaseLayer.extend({

    _personData: null,     // 个人自己战斗信息
    _opponent_player_id: null, // 对手玩家player_id
    _battleInfo: null,     // 双方战斗信息
    _defend_arr: null,

    tabName: [],
    bg: null,
    army_bg: null,
    army_arr: null,        // 准备战斗队伍
    sprite_select: null,
    _select: 0,            // 当前选中页签
    scrollView: null,      // 所有忍者列表
    armyScrollView: null,  // 准备战斗队伍列表
    gap: 30,               // 滚动条各元素间距
    remind_H: 50,          // 滚动条上提醒字的高度

    hero_arr: null,        // 所获得的hero(根据页签变化)
    arr_getHero: null,

    army_index: 0,         // 已进战斗队伍的个数

    bm: null,
    atkGroup: [],
    bmlist: [],
    allmonsters: [],
    bossmonster: null,
    _groupHires: null,
    _hired_arr: [],        // 佣兵被雇佣列表

    ctor: function(personData, opponent_player_id, battleInfo, defend_arr) {
        this._super();

        this._personData = personData;
        this._opponent_player_id = opponent_player_id;
        this._battleInfo = battleInfo;

        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName01);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName02);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName03);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName04);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName05);

        this.army_index = 0;
        this.army_arr = [];
        this._defend_arr = defend_arr;

        // 读取英雄当前血和能
        if (this._personData.hero_info != "" || this._personData.hire_info != "")
        {
            if (this._personData.hire_info != "")
            {  // 判断是否有佣兵
                var hero_json = JSON.parse(this._personData.hero_info);
                var hire_json = JSON.parse(this._personData.hire_info);
                for (var i in hire_json)
                {
                    hero_json[hire_json[i].id] = {
                        id: hire_json[i].id,
                        hp: hire_json[i].hp,
                        power: hire_json[i].power
                    }
                }
                gameHegemony.war_hero_info = JSON.stringify(hero_json);
            } else
            {
                gameHegemony.war_hero_info = this._personData.hero_info;
            }
        } else
        {
            gameHegemony.war_hero_info = "";
        }

        gameHegemony.rander();

        gamePlayer.bu_getWarHeros = [];
        //gamePlayer.bu_getWarHires = [];
        gamePlayer.init_bu_getHeros();
        gamePlayer.updateBuWarHeros();
        //gamePlayer.init_bu_getHires();
        gamePlayer.updateBuWarHires();

        // 自己英雄按品质、等级排序
        gamePlayer.bu_getWarHeros.sort(function(a, b) {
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
        // 佣兵按品质、等级排序
        gamePlayer.bu_getWarHires.sort(function(a, b) {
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
        if (!gameArmy.war_attack_str)
        {
            this.army_arr = [];
            for (var i in gamePlayer.bu_getWarHeros)
            {
                gamePlayer.bu_getWarHeros[i].hero.ischoosed = false;
            }
        } else
        {
            var arr = gameArmy.war_attack_str.split(",");
            for (var i in arr)
            {
                var id = Number(arr[i]);
                if (id <= Hero.Hire_ID_BASE)
                {
                    for (var j in gamePlayer.bu_getWarHeros)
                    {
                        if (id == gamePlayer.bu_getWarHeros[j].id && gamePlayer.bu_getWarHeros[j].getHp() > 0)
                        {
                            gamePlayer.bu_getWarHeros[j].hero.ischoosed = true;
                            this.army_arr.push(gamePlayer.bu_getWarHeros[j]);
                        }
                    }
                }
                else if (id > Hero.Hire_ID_BASE && this._personData.hire_info !== "")
                {        // 当初始队伍中有佣兵时
                    for (var j in gamePlayer.bu_getWarHires)
                    {
                        if (id == gamePlayer.bu_getWarHires[j].id && gamePlayer.bu_getWarHires[j].getHp() > 0)
                        {
                            gamePlayer.bu_getWarHires[j].hero.ischoosed = true;
                            var hire_hero = JSON.parse(this._personData.hire_info);
                            gamePlayer.bu_getWarHires[j].setHp(hire_hero[id].hp);
                            gamePlayer.bu_getWarHires[j].setPower(hire_hero[id].power);
                            this.army_arr.push(gamePlayer.bu_getWarHires[j]);
                        }
                    }
                }
            }
        }

        this.army_index = this.army_arr.length;

        this.init_bg();
        this.initNinja();     // 按类型显示忍者
        this.updateArmy();    // 显示准备战斗队伍

        EventDispatcher.shared().addListener(EventConst.warChooseHero, function(cmd, data) {
            this.onChooseHero(data[0]);
        }, this);

        // 监听公会佣兵被雇佣事件
        //        EventDispatcher.shared().addListener(SVRCMD.HireStatus, function(cmd, data) {
        //            var errorcode = pkgReader.getPkgError(data);
        //            if(errorcode) {
        //                return;
        //            }
        //            this._hired_arr = [];
        //            for(var id in data.data.hireStatus) {
        //                this._hired_arr.push(id);
        //            }
        //        }, this);
    },

    init_bg: function() {
        this.bg = cc.Sprite.create(WarRes.war_board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = WINSIZE.width / 2 - 50;
        this.bg.y = WINSIZE.height / 2 + 80;
        this.addChild(this.bg);

        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(WINSIZE.width / 2 - 80, 40, WarRes.war_board_choosed, this);
        for (var j = 0; j < 5; j++)
        {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j * 137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, WarRes.war_board_choosed_frame, this);
        }

        // 开始战斗按钮
        var _this = this;
        var start_btn = new cc.MenuItemImage(WarRes.war_icon_fight_up, WarRes.war_icon_fight_down, function() {
            var len = this.army_arr.length;
            if (len <= 0)
            {
                NumUnit.prompts(LANSTR.ExpeditionEmbattleView_choosehero);
                return;
            }
            if (len < 5 && len > 0)
            {
                NumUnit.confirm(LANSTR.ExpeditionEmbattleView_goon, function() {
                    Loading.add(LANSTR.Loading_txt2, 0);
                    _this.scheduleOnce(_this.requestBattle, 0.2);
                });
            } else
            {
                Loading.add(LANSTR.Loading_txt2, 0);
                _this.scheduleOnce(_this.requestBattle, 0.2); // 防卡
            }

        }, this);
        var menu_start = cc.Menu.create(start_btn);
        menu_start.x = WINSIZE.width - 130;
        menu_start.y = 100;
        this.addChild(menu_start);

        // 页签
        var table_select = cc.Menu.create();
        for (var i = 0; i < MAPCONST.EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(WarRes.war_tap_up, WarRes.war_tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width / 2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height / 2 - 85 * i - 60;
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, Cache.languageConfig.ExpeditionEmbattleView_labelSize, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0, 0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(WarRes.war_tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select % 1000) - 60;
        // 页签上的文字
        this.sprite_select.txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.ExpeditionEmbattleView_labelSize, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
    },

    // 按类型显示忍者
    initNinja: function() {
        // 忍者
        this.hero_arr = [];
        this.arr_getHero = [];
        for (var i in gamePlayer.bu_getWarHeros)     // 玩家自己的英雄
        {
            if (this._select == Hero.TROOP_ALL || this._select == gamePlayer.bu_getWarHeros[i].hero.config.type)
            {
                this.arr_getHero.push(gamePlayer.bu_getWarHeros[i]);
            }
        }
        for (var i in gamePlayer.bu_getWarHires)     // 佣兵
        {
            if (this._select == Hero.TROOP_HIRE)
            {
                this.arr_getHero.push(gamePlayer.bu_getWarHires[i]);
            }
        }

        if (this._select != Hero.TROOP_HIRE)
        {
            this.onSortHero(this.arr_getHero);
        } else
        {
            var topLvArr = [];
            var underLvArr = [];
            for (var i = 0; i < this.arr_getHero.length; i++)
            {
                if ((gamePlayer.team_lv + 10) < this.arr_getHero[i].hero.level)
                {
                    topLvArr.push(this.arr_getHero[i]);
                } else
                {
                    underLvArr.push(this.arr_getHero[i]);
                }
            }
            this.onSortHero(topLvArr);
            this.onSortHero(underLvArr);
            this.arr_getHero = underLvArr;
            for (var i = 0; i < topLvArr.length; i++)
            {
                this.arr_getHero.push(topLvArr[i]);
            }
        }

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

        if (this._select != Hero.TROOP_HIRE)
        {
            var innerHeight = (parseInt(this.arr_getHero.length / 5) + 1) * (100 + this.gap);
            this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
            // 提醒字
            //            NumUnit.initLabel(innerWidth/2, this.scrollView.getInnerContainerSize().height - 30, this.scrollView, 26, LANSTR.ExpeditionEmbattleView_tixing, gameColor.gold);

            for (var j = 0; j < this.arr_getHero.length; j++)
            {
                var item = new WarEmbattleHeroItem(this.arr_getHero[j]);
                item.x = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
                item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2;
                this.hero_arr.push(item);
                this.scrollView.addChild(this.hero_arr[j]);
            }
        }
        else     // 佣兵页签时
        {
            var innerHeight = (parseInt(this.arr_getHero.length / 3) + 1) * (240 + this.gap) + this.remind_H;
            this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
            // 提醒字
            NumUnit.initLabelWithStrParser(innerWidth / 2, this.scrollView.getInnerContainerSize().height - 30, this.scrollView, LANSTR.WarEmbattleView_intro, null, gameColor.gold);

            for (var j = 0; j < this.arr_getHero.length; j++)
            {
                var item = new WarEmbattleHireItem(this.arr_getHero[j], this._groupHires, this._battleInfo.hireStatus, this._hired_arr, this._personData.hire_key);
                item.x = innerWidth / 2 - (item.width + this.gap) * (1 - j % 3);
                item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 3) - this.gap / 2 - this.remind_H;
                this.hero_arr.push(item);
                this.scrollView.addChild(this.hero_arr[j]);
            }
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

        if (this._select == Hero.TROOP_HIRE && this._groupHires == null)
        {
            if (this._personData.hire_key == "")
            {

                EventDispatcher.shared().addListener(SVRCMD.HireStatusInfo, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.HireStatusInfo);
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode)
                    {
                        Loading.remove();
                        return;
                    }
                    for (var id in data.data.hireStatus)
                    {
                        this._hired_arr.push(id);
                    }
                    Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.HireStatusInfo, []);

                EventDispatcher.shared().addListener(SVRCMD.GetGroupHires, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupHires);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode)
                    {
                        return;
                    }

                    for (var i = 0; i < data.data.hires.length; i++)
                    {
                        data.data.hires[i].heroObj = JSON.parse(data.data.hires[i].hero);
                        data.data.hires[i].maxhp = data.data.hires[i].heroObj.hp;
                    }

                    gamePlayer.init_getHires(data.data.hires);
                    this._groupHires = data.data.hires;

                    // 佣兵
                    gamePlayer.bu_getWarHires = [];
                    gamePlayer.init_bu_getHires();

                    this.initNinja();
                    this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * this._select - 60;
                    this.sprite_select.txt.setString(this.tabName[this._select]);
                    cc.log("切页" + btn.tag);
                }, this);

                return;
            } else
            {   // 本次公会战有用过佣兵时，不可再用其他佣兵，也排除被其他玩家用过的佣兵（每场公会战后即清空hire_key和hire_info）
                this._groupHires = [];
                gamePlayer.bu_getWarHires = [];
                var hire_hero = JSON.parse(this._personData.hire_hero);
                this._groupHires.push(hire_hero);

                var heroObj = JSON.parse(hire_hero.hero);
                hire_hero.maxhp = heroObj.hp;

                var hire_arr = [];
                hire_arr.push(hire_hero);
                hire_hero.heroObj = JSON.parse(hire_hero.hero);
                gamePlayer.init_getHires(hire_arr);
                gamePlayer.init_bu_getHires();
                gamePlayer.updateBuWarHires();
            }

        }

        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * this._select - 60;
        this.sprite_select.txt.setString(this.tabName[this._select]);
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
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width / 2 + 30, this.army_bg.y - 5);
        this.addChild(this.armyScrollView);

        var innerWidth = this.armyScrollView.width;
        var innerHeight = this.armyScrollView.height;
        this.armyScrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for (var i = 0; i < this.army_arr.length; i++)
        {
            var frame = this.getChildByTag(1000 + i);
            var item = new WarArmyHeroItem(this.army_arr[i]);
            item.setAnchorPoint(cc.p(0, 0.5));
            item.x = 8 + (4 - i) * 137;
            item.y = frame.y + 10;
            this.armyScrollView.addChild(item);
        }
    },

    // 选择忍者
    onChooseHero: function(data) {
        for (var i in this.army_arr)
        {
            if (data.hero.id <= Hero.Hire_ID_BASE)   // 选择自己英雄
            {
                if (this.army_arr[i].id == data.hero.id && this.army_arr[i].id <= Hero.Hire_ID_BASE)    // 选择相同忍者
                {
                    // 从战斗队伍飞到选择区域
                    this.flyBackEffect(data);
                    return;
                }
                else if (this.army_arr[i].hero.config.id == data.hero.config.id && this.army_arr[i].id > Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                    return;
                }
            }
            else        // 选择佣兵
            {
                if (this.army_arr[i].id != data.hero.id && this.army_arr[i].id > Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_zhinengonly);
                    return;
                }
                if (this.army_arr[i].hero.config.id == data.hero.config.id && this.army_arr[i].id <= Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                    return;
                }
                else if (this.army_arr[i].id == data.hero.id && this.army_arr[i].id > Hero.Hire_ID_BASE)    // 选择相同忍者
                {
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
        //        this.updateArmy();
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
        if (data.hero.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(icon_lv.x + 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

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
            //            EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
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
        if (data.hero.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(icon_lv.x + 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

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

        var str = "";
        for (var i in this.army_arr)
        {
            if (i == (this.army_arr.length - 1))
                str += this.army_arr[i].id;
            else
                str += this.army_arr[i].id + ",";
        }
        EventDispatcher.shared().dispatchEvent(EventConst.updateWarAttackArmy, [str]);

        MAINSCENE.currentViewStatus = MAINSCENE.WAR_VIEW;


        this.atkGroup = [];
        this.bmlist = [];

        var heroIds = "";
        for (var u in this.army_arr)
        {
            if (this.army_arr[u].hero.id < Hero.Hire_ID_BASE)
            {
                if (u == (this.army_arr.length - 1))
                    heroIds += this.army_arr[u].hero.id;
                else
                    heroIds += this.army_arr[u].hero.id + ",";
            }
        }

        //var uid = 0;
        var hire_key = "";  // 佣兵
        //var hero_army = []; // 英雄战斗队伍（战斗队伍中除佣兵外的）
        //// 我方阵容
        //for(var j = 0; j < this.army_arr.length; j++) {
        //    for(var i = 0; i < gamePlayer.bu_getWarHeros.length; i++) {
        //        if(this.army_arr[j].hero.id == gamePlayer.bu_getWarHeros[i].hero.config.id) {
        //            gamePlayer.bu_getWarHeros[i].id = ++uid;
        //            this.atkGroup.push(gamePlayer.bu_getWarHeros[i].clone());
        //            hero_army.push(this.army_arr[j]);
        //        }
        //    }
        //}
        for (var i = 0; i < gamePlayer.bu_getWarHires.length; i++)
        {
            for (var j = 0; j < this.army_arr.length; j++)
            {
                if (this.army_arr[j].hero.id == gamePlayer.bu_getWarHires[i].hero.id)
                {
                    //gamePlayer.bu_getWarHires[i].id = ++uid;
                    //this.atkGroup.push(gamePlayer.bu_getWarHires[i].clone());
                    hire_key = Math.floor(this.army_arr[j].hero.id / Hero.Hire_ID_BASE) + "_" + this.army_arr[j].hero.config.id;
                }
            }
        }

        //// 敌方阵容
        //this.bm = new BattleModle();
        //this.bm.attackGroup = this.atkGroup;
        //
        //var def_arr = [];
        //for(var i in this._defend_arr)
        //{
        //    var hero = new Hero(Config.hero[this._defend_arr[i].hero_id]);
        //    hero.initUpdate(this._defend_arr[i]);
        //    //hero.update(this._defend_arr[i]);
        //    hero.status = Hero.HERO_HAD;
        //    def_arr.push(hero);
        //}
        //
        //for(var i in def_arr) {
        //    var buf = new BattleUnit(def_arr[i], def_arr[i].maxhp, 0);
        //    buf.id = ++uid;
        //    this.bm.defenceGroup.push(buf);
        //}
        //this.bmlist.push(this.bm);


        //var cloneag = this.bm.cloneAttackGroup();
        //var clonedg = this.bm.cloneDefenceGroup();
        //
        ////本地计算战斗结果
        //BattleManager.shared().init();
        //BattleManager.shared().beginWithModle(this.bm,true);
        //BattleManager.shared().runOutBattle();


        //var starNum = 0;
        //for(var i = 0; i < this.bm.attackGroupBackup.length; i++) {
        //    if(this.bm.attackGroupBackup[i].getHp() > 0) {
        //        starNum++;
        //    }
        //}
        //var hero_obj = {};  // 自己英雄数据
        //var hire_obj = {};  // 佣兵数据
        //for(var i in this.bm.attackGroupBackup) {
        //    if(this.bm.attackGroupBackup[i].hero.id <= Hero.Hire_ID_BASE) {
        //        hero_obj[this.bm.attackGroupBackup[i].hero.id] = {
        //            id : this.bm.attackGroupBackup[i].hero.id,
        //            hp : this.bm.attackGroupBackup[i].getHp(),
        //            power : this.bm.attackGroupBackup[i].getPower()
        //        }
        //    } else {        // 当为佣兵时
        //        hire_obj[this.bm.attackGroupBackup[i].hero.id] = {
        //            id : this.bm.attackGroupBackup[i].hero.id,
        //            hp : this.bm.attackGroupBackup[i].getHp(),
        //            power : this.bm.attackGroupBackup[i].getPower()
        //        }
        //    }
        //}
        //
        //for(var i=0;i<this.bm.attackGroup.length;i++){
        //    for(var j=0;j<cloneag.length;j++){
        //        if(this.bm.attackGroup[i].id == cloneag[j].id){
        //            cloneag[j].randomsRec = this.bm.attackGroup[i].randomsRec;
        //        }
        //    }
        //}
        //
        //for(var i=0;i<this.bm.defenceGroup.length;i++){
        //    for(var j=0;j<clonedg.length;j++){
        //        if(this.bm.defenceGroup[i].id == clonedg[j].id){
        //            clonedg[j].randomsRec = this.bm.defenceGroup[i].randomsRec;
        //        }
        //    }
        //}

        //this.bm.attackGroup = cloneag;
        //this.bm.defenceGroup = clonedg;
        //
        //var datastr = this.bm.replaydata.getStringFromData();//BattleModle.getDataString(bm);
        //var datastrziped = datastr;//zip.zip_deflate(datastr);
        //if(!cc.sys.isNative) {
        //    datastrziped = zip.zip_deflate(datastr);
        //}

        //var bresult = this.bm.result;
        Netty.shared().sendPackage(SVRCMD.AfterGroupFight, [heroIds, hire_key, this._opponent_player_id]);
        EventDispatcher.shared().addListener(SVRCMD.AfterGroupFight, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.AfterGroupFight);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            //跳转至战斗场景并播放录像
            cc.log("开始播放录像（首次）");
            datasource = getBattleRecData(data.data.useZip, data.data.fightData)
            if (!datasource)
            {
                NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                return;
            }

            var bm = BattleModle.getModleFromString(datasource.bm.split(","));

            var rpd = new ReplayData(bm);
            rpd.data = datasource;
            bm.replaydata = rpd;
            bm.result = rpd.data.result;
            bm.resetForReplay();

            var bg = Cache.pkBg;
            var resources = NumUnit.prepareLoadingRes([bm]);
            resources = resources.concat(res_fight);
            resources = resources.concat([bg]);
            Loading.loadRes(resources, function() {
                var rs = new ReplayScene();
                rs.setReplayData(bg, bm, true);
                cc.director.runScene(rs);
            });

        }, this);
    },

    onExit: function() {
        for (var i in this.arr_getHero)
        {
            this.arr_getHero[i].hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListener(EventConst.chooseHero);
        EventDispatcher.shared().removeListenerByDelgate(this);

        this.atkGroup = [];
        this.bmlist = [];
        this.allmonsters = [];
        this._groupHires = [];
        this._hired_arr = [];

        this._super();
    }
});
