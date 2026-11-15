/**
 * Created by Administrator on 2014/7/9.
 *
 * "忍界争霸-布阵"界面
 */

var ExpeditionEmbattleView = BaseLayer.extend({

    size: null,
    bg: null,
    _select: 0,            // 当前选中页签
    sprite_select: null,   // 页签选中时，加一层图在上面
    sprite_select_txt: null,
    scrollView: null,      // 所有忍者列表
    armyScrollView: null,  // 准备战斗队伍列表
    gap: 30,               // 滚动条各元素间距
    remind_H: 50,          // 滚动条上提醒字的高度

    arr_getHero: null,

    army_bg: null,
    army_arr: null,        // 准备战斗队伍
    hero_arr: null,        // 所获得的hero(根据页签变化)

    army_index: 0,         // 已进战斗队伍的个数

    //    tabName:["全部", "前排", "中排", "后排"],
    tabName: [],

    bm: null,
    atkGroup: [],
    bmlist: [],
    allmonsters: [],
    bossmonster: null,
    _obj: null,
    _chapter: null,
    _npc_arr: [],
    _groupHires: [],

    ctor: function(obj, chapter_id, groupHires, data) {
        this._super();
        this.size = cc.director.getWinSize();

        this.tabName = [];
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName01);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName02);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName03);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName04);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName05);

        this.army_index = 0;
        this.army_arr = [];
        this._obj = obj;
        this._chapter_id = chapter_id;
        this._groupHires = groupHires;
        this._data = data;
        this._npc_arr = obj["npc"].split(",");

        gamePlayer.updateBattleUnitHeros();
        gamePlayer.updateBattleUnitHire();

        // 自己英雄按品质、等级排序
        gamePlayer.bu_getHeros.sort(function(a, b) {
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
        gamePlayer.bu_getHires.sort(function(a, b) {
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
        if (!gameArmy.hegemony_str)
        {
            this.army_arr = [];
            for (var i in gamePlayer.bu_getHeros)
            {
                gamePlayer.bu_getHeros[i].hero.ischoosed = false;
            }
        } else
        {
            var arr = gameArmy.hegemony_str.split(",");
            for (var i in arr)
            {
                var id = Number(arr[i]);
                if (id <= Hero.Hire_ID_BASE)
                {
                    for (var j in gamePlayer.bu_getHeros)
                    {
                        if (id == gamePlayer.bu_getHeros[j].hero.id && gamePlayer.bu_getHeros[j].getHp() > 0)
                        {
                            gamePlayer.bu_getHeros[j].hero.ischoosed = true;
                            this.army_arr.push(gamePlayer.bu_getHeros[j]);
                        }
                    }
                }
                // 下面先注释的原因是 在队伍中排除佣兵
                else        // 当初始队伍中有佣兵时
                {
                    var hire_hero = {};
                    try { hire_hero = JSON.parse(this._data.ninjaFight["hire_info"] || "{}"); } catch (err) {}
                    if (!hire_hero || typeof hire_hero !== "object") hire_hero = {};
                    for (var j in gamePlayer.bu_getHires)
                    {
                        if (id != gamePlayer.bu_getHires[j].hero.id) continue;
                        if (hire_hero[id]) {
                            gamePlayer.bu_getHires[j].setHp(hire_hero[id].hp);
                            gamePlayer.bu_getHires[j].setPower(hire_hero[id].power);
                        }
                        if (gamePlayer.bu_getHires[j].getHp() > 0)
                        {
                            gamePlayer.bu_getHires[j].hero.ischoosed = true;
                            this.army_arr.push(gamePlayer.bu_getHires[j]);
                        }
                    }
                }
            }
        }

        this.normalizeArmy();

        this.init_bg();
        this.initNinja();     // 按类型显示忍者
        this.updateArmy();    // 显示准备战斗队伍

        EventDispatcher.shared().addListener(EventConst.expeditionChooseHero, function(cmd, data) {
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
        for (var i = 0; i < MAPCONST.EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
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
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select % 1000) - 60;
        // 页签上的文字
        this.sprite_select_txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.ExpeditionEmbattleView_labelSize, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
    },

    // 按类型显示忍者
    initNinja: function() {
        // 忍者
        this.hero_arr = [];
        this.arr_getHero = [];
        for (var i in gamePlayer.bu_getHeros)     // 玩家自己的英雄
        {
            if ((this._select == Hero.TROOP_ALL || this._select == gamePlayer.bu_getHeros[i].hero.config.type) && gamePlayer.bu_getHeros[i].hero.level >= 20)
            {
                this.arr_getHero.push(gamePlayer.bu_getHeros[i]);
            }
        }
        for (var i in gamePlayer.bu_getHires)     // 佣兵
        {
            if (this._select == Hero.TROOP_HIRE)
            {
                this.arr_getHero.push(gamePlayer.bu_getHires[i]);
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
            var innerHeight = (parseInt(this.arr_getHero.length / 5) + 1) * (100 + this.gap) + this.remind_H;
            this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
            // 提醒字
            NumUnit.initLabel(innerWidth / 2, this.scrollView.getInnerContainerSize().height - 30, this.scrollView, 26, LANSTR.ExpeditionEmbattleView_tixing, gameColor.gold);

            for (var j = 0; j < this.arr_getHero.length; j++)
            {
                var item = new ExpeditionEmbattleHeroItem(this.arr_getHero[j]);
                item.x = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
                item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2 - this.remind_H;
                this.hero_arr.push(item);
                this.scrollView.addChild(this.hero_arr[j]);
            }
        }
        else     // 佣兵页签时
        {
            var innerHeight = (parseInt(this.arr_getHero.length / 3) + 1) * (240 + this.gap) + this.remind_H;
            this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
            // 提醒字
            NumUnit.initLabel(innerWidth / 2, this.scrollView.getInnerContainerSize().height - 30, this.scrollView, 26, LANSTR.ExpeditionEmbattleView_onlyhire, gameColor.gold);

            for (var j = 0; j < this.arr_getHero.length; j++)
            {
                var item = new ExpeditionEmbattleHireItem(this.arr_getHero[j], this._groupHires);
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
            if (this._data.ninjaFight["hire_key"] == "")
            {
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
                    gamePlayer.bu_getHires = [];
                    gamePlayer.init_bu_getHires();

                    this.initNinja();
                    this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * this._select - 60;
                    this.sprite_select_txt.setString(this.tabName[this._select]);
                    cc.log("切页" + btn.tag);
                }, this);

                Loading.add(LANSTR.Loading_txt3, 0.1);
                Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);

                return;
            } else
            {   // 本次争霸有用过佣兵时，不可再用其他佣兵（重置后即清空hire_key和hire_info）
                this._groupHires = [];
                gamePlayer.bu_getHires = [];
                var hire_hero = JSON.parse(this._data.ninjaFight["hire_hero"]);
                this._groupHires.push(hire_hero);

                var heroObj = JSON.parse(hire_hero.hero);
                hire_hero.maxhp = heroObj.hp;

                var hire_arr = [];
                hire_arr.push(hire_hero);
                hire_hero.heroObj = JSON.parse(hire_hero.hero);
                gamePlayer.init_getHires(hire_arr);
                gamePlayer.init_bu_getHires();
                gamePlayer.updateBattleUnitHire();
            }
        }

        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * this._select - 60;
        this.sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    // 更新战斗队伍
    normalizeArmy: function() {
        var seen = {}, types = {}, hired = false, clean = [];
        for (var i = 0; i < this.army_arr.length; i++) {
            var unit = this.army_arr[i], id = Number(unit.hero.id), type = unit.hero.config.id;
            var isHire = id > Hero.Hire_ID_BASE;
            if (!isFinite(id) || id <= 0 || seen[id] || types[type] || (isHire && hired) || clean.length >= 5) {
                unit.hero.ischoosed = false;
                continue;
            }
            seen[id] = true;
            types[type] = true;
            hired = hired || isHire;
            clean.push(unit);
        }
        this.army_arr = clean;
        this.army_index = clean.length;
        for (var j = 0; j < clean.length; j++) clean[j].hero.ischoosed = true;
    },

    updateArmy: function() {
        this.normalizeArmy();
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
            var item = new ExpeditionArmyHeroItem(this.army_arr[i]);
            item.setAnchorPoint(cc.p(0, 0.5));
            item.x = 8 + (4 - i) * 137;
            item.y = this.armyScrollView.height / 2
            this.armyScrollView.addChild(item);
        }
    },

    // 选择忍者
    onChooseHero: function(data) {
        this.normalizeArmy();
        if (!data || !data.hero || !isFinite(Number(data.hero.id)) || Number(data.hero.id) <= 0) return;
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
                else if (this.army_arr[i].hero.config.id == data.hero.config.id && this.army_arr[i].hero.id > Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                    return;
                }
            }
            else        // 选择佣兵
            {
                if (this.army_arr[i].hero.config.id != data.hero.config.id && this.army_arr[i].hero.id > Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_zhinengonly);
                    return;
                }
                if (this.army_arr[i].hero.config.id == data.hero.config.id && this.army_arr[i].hero.id <= Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                    return;
                }
                else if (this.army_arr[i].hero.config.id == data.hero.config.id && this.army_arr[i].hero.id > Hero.Hire_ID_BASE)    // 选择相同忍者
                {
                    // 从战斗队伍飞到选择区域
                    this.flyBackEffect(data);
                    return;
                }
            }
        }

        if (this.army_arr.length >= 5)   // 战斗队伍已满
        {
            data.hero.ischoosed = false;
            NumUnit.prompts(LANSTR.ExpeditionEmbattleView_full || "Đội hình đã đủ 5 tướng. Hãy bỏ 1 tướng để thêm lính thuê.");
            EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
            return;
        }

        data.hero.ischoosed = true;
        this.army_arr.push(data);
        this.onArmySort();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);

        this.army_index = this.army_arr.length;
        this.updateArmy();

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
        if (!obj) return;
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data.hero);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.hero.quality.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.hero.level);
        icon_lv.scale = 0.8;
        if (data.hero.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(icon_lv.x - 20, img.height - 20, UiRes.icon_hire, img, 1);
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
            NumUnit.initImage(icon_lv.x - 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

        // 获取完起始点后更新作战队伍
        data.hero.ischoosed = false;
        for (var i = this.army_arr.length - 1; i >= 0; i--)
        {
            if (this.army_arr[i].hero.id == data.hero.id)
            {
                this.army_arr.splice(i, 1);
            }
        }
        this.army_index = this.army_arr.length;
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
        function position(unit) {
            var skill = Config.skill[unit.hero.config.id];
            return skill && typeof skill.getValByKey === "function" ? Number(skill.getValByKey("target_point")) || 0 : Number(unit.hero.config.type) || 0;
        }
        this.army_arr.sort(function(a, b) {
            if (position(a) > position(b))
            {
                return 1;
            } else if (position(a) < position(b))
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
        this.normalizeArmy();

        SoundManager.playEffect(res.battleStartBgm);

        this.atkGroup = [];
        this.bmlist = [];

        var uid = 0;
        var hire_key = "";  // 佣兵
        var hero_army = []; // 英雄战斗队伍（战斗队伍中除佣兵外的）
        // 我方阵容
        for (var i = 0; i < gamePlayer.bu_getHeros.length; i++)
        {
            for (var j = 0; j < this.army_arr.length; j++)
            {
                if (this.army_arr[j].hero.id == gamePlayer.bu_getHeros[i].hero.config.id)
                {
                    gamePlayer.bu_getHeros[i].id = ++uid;
                    this.atkGroup.push(gamePlayer.bu_getHeros[i].clone());
                    hero_army.push(this.army_arr[j]);
                }
            }
        }
        for (var i = 0; i < gamePlayer.bu_getHires.length; i++)
        {
            for (var j = 0; j < this.army_arr.length; j++)
            {
                if (this.army_arr[j].hero.id == gamePlayer.bu_getHires[i].hero.id)
                {
                    gamePlayer.bu_getHires[i].id = ++uid;
                    this.atkGroup.push(gamePlayer.bu_getHires[i].clone());
                    hire_key = Math.floor(this.army_arr[j].hero.id / Hero.Hire_ID_BASE) + "_" + this.army_arr[j].hero.config.id;
                }
            }
        }

        // 敌方阵容
        this.bm = new BattleModle();
        this.bm.attackGroup = this.atkGroup;
        for (var i in this._npc_arr)
        {
            var mu = MonsterUnitGenerater.gen(this._npc_arr[i], this._obj.npc_quality, this._obj.npc_lv, 0);
            MonsterUnitGenerater.applyMul(mu, this._obj.npc_mul);
            mu.id = ++uid;
            if (gameHegemony.npc_info != "") // 有打过此关卡 且没有打赢
            {
                if (gameHegemony.npc_data[this._npc_arr[i]])
                {
                    mu.setHp(gameHegemony.npc_data[this._npc_arr[i]].hp);
                    mu.setPower(gameHegemony.npc_data[this._npc_arr[i]].power);
                }
            }
            this.bm.defenceGroup.push(mu);
        }

        collectBattleModel(this.bm)
        this.bmlist.push(this.bm);

        var obj = {}
        for (var i in hero_army)
        {
            obj[hero_army[i].id] = {
                id: hero_army[i].id,
                hp: hero_army[i].getHp(),
                power: hero_army[i].getPower()
            }
        }


        Netty.shared().sendPackage(SVRCMD.BeforeNinjaFight, [obj, hire_key]);
        EventDispatcher.shared().addListener(SVRCMD.BeforeNinjaFight, function(cmd, response) {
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
                    this.bmlist[i].chapterid = this._obj.wave + 60000;
                }

                var str = "";
                for (var i in this.army_arr)
                {
                    if (i == (this.army_arr.length - 1))
                        str += this.army_arr[i].hero.id;
                    else
                        str += this.army_arr[i].hero.id + ",";
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateHegemonyArmy, [str]);

                MAINSCENE.currentViewStatus = MAINSCENE.WORLD_VIEW;
                this.toStart();
            } else
            {
                cc.log("申请战斗失败");
            }

        }, this);
    },

    toStart: function() {
        cc.log("开始战斗");

        var chapterInfo = Config.chapter[this._chapter_id];
        var sceneArr = chapterInfo.scene_id.split("/");
        var bglist = [];
        for (var i = 0; i < sceneArr.length; i++)
        {
            bglist.push("res/background/bg_" + sceneArr[i] + ".jpg");
        }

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
            fs.setBattleData(bglist, bmlist, _this.signCode, false, gameMap.findChapter(_this._chapter_id).star == 3);
            cc.director.runScene(fs);
        });
    },

    onExit: function() {
        for (var i in gamePlayer.bu_getHeros)
        {
            gamePlayer.bu_getHeros[i].hero.ischoosed = false;
        }
        for (var i in gamePlayer.bu_getHires)
        {
            gamePlayer.bu_getHires[i].hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListenerByDelgate(this, EventConst.expeditionChooseHero);

        this.atkGroup = [];
        this.bmlist = [];
        this.allmonsters = [];
        this._npc_arr = [];
        this._groupHires = [];

        this._super();
    }
});
