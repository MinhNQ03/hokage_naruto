/**
 * Created by Administrator on 2015/1/22.
 *
 * "忍者任务-布阵界面"
 */
var MissionEmbattleView = BaseLayer.extend({

    bg: null,
    _select: 0,            // 当前选中页签
    sprite_select: null,   // 页签选中时，加一层图在上面
    scrollView: null,      // 所有忍者列表
    armyScrollView: null,  // 准备战斗队伍列表
    gap: 30,               // 滚动条各元素间距
    iconHero: null,
    army_index: 0,         // 已进战斗队伍的个数

    army_bg: null,
    army_arr: null,        // 准备战斗队伍
    hero_arr: null,        // 所获得的hero(根据页签变化)

    tabName: null,
    _data: null,

    wave: null,
    items: null,
    bmlist: null,
    signCode: null,
    atkGroup: null,
    allmonsters: null,
    bossmonster: null,

    start_btn: null,

    _curHeroes: null,
    _allHeroes: null,
    limit_hero: null,      // 只可出战忍者（除此之外忍者被限制出战）

    ctor: function(taskObj) {
        this._super();

        this.wave = [];
        this.items = [];
        this.bmlist = [];
        this.tabName = [];
        this.atkGroup = [];
        this._curHeroes = [];
        this._allHeroes = [];
        this.allmonsters = [];

        this.army_index = 0;
        this.army_arr = [];

        this.tabName.push(LANSTR.FightEmbattleView_tabName01);
        this.tabName.push(LANSTR.FightEmbattleView_tabName02);
        this.tabName.push(LANSTR.FightEmbattleView_tabName03);
        this.tabName.push(LANSTR.FightEmbattleView_tabName04);

        this.init_bg();

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data) {
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg: function() {
        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = WINSIZE.width / 2 - 50;
        this.bg.y = WINSIZE.height / 2 + 80;
        this.addChild(this.bg);

        // 回退按钮
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(WINSIZE.width / 2 - 80, 40, MapRes.board_choosed, this);
        for (var j = 0; j < 5; j++)
        {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j * 137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // 开始战斗按钮
        this.start_btn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, function() {
            var len = this.army_arr.length;
            if (len <= 0)
            {
                NumUnit.prompts(LANSTR.FightEmbattleView_chooseHero);
                return;
            }
            Loading.add();
            this.requestBattle();
        }, this);
        var menu_start = cc.Menu.create(this.start_btn);
        menu_start.x = WINSIZE.width - 130;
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
        this.sprite_select.txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, 28, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
        // 滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 370));
        this.scrollView.x = this.bg.x - this.scrollView.width / 2;
        this.scrollView.y = this.scrollView.height / 2 + 30;
        this.addChild(this.scrollView);
        // 选中队伍滚动条
        this.armyScrollView = ccui.ScrollView.create();
        this.armyScrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this.armyScrollView.setTouchEnabled(true);
        this.armyScrollView.setAnchorPoint(cc.p(0, 0));
        this.armyScrollView.setSize(cc.size(750, 180));
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width / 2 + 30, this.army_bg.y - 35);
        var innerWidth = this.armyScrollView.width;
        var innerHeight = this.armyScrollView.height;
        this.armyScrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
        this.addChild(this.armyScrollView);

        for (var i in gamePlayer.getHeros)
        {     // 玩家己获得的英雄
            this._allHeroes.push(new MissionHeroConfig(gamePlayer.getHeros[i]));
        }

        this._select = 0; //默认选中第一页签
    },

    setData: function(data) {
        this._data = data;
        this.commitData();
    },

    commitData: function() {
        if (!this._data) return;
        this.limit_hero = [];
        MissionHeroConfig.isHeroLimited = false;
        if (this._data.limit_heros != "0")
        {
            var limit_id = this._data.limit_heros.split(";");
            for (var i in limit_id)
            {
                var id = Number(limit_id[i]);
                var hero = Config.hero[id];
                this.limit_hero.push(hero);
            }
            MissionHeroConfig.isHeroLimited = true;
        }

        // 当有限制出战忍者要求时
        if (this.limit_hero.length)
        {
            var limit_bg = NumUnit.initImage(this.army_bg.x - 40, this.army_bg.y + 130, MissionRes.xiaodi, this);
            var limit_txt = NumUnit.initLabel(limit_bg.x - limit_bg.width / 2 + 15, limit_bg.y, this, 22, "", null, null, 0, 0, 0);
            var hero_name = "";
            for (var i in this.limit_hero)
            {
                if (i == (this.limit_hero.length - 1))
                    hero_name += this.limit_hero[i].name;
                else
                    hero_name += this.limit_hero[i].name + "、";
                for (var j in this._allHeroes)
                {// 限制英雄出战判断
                    if (this._allHeroes[j].hero.id == this.limit_hero[i].id)
                    {
                        this._allHeroes[j].isLimited = true;
                        break;
                    }
                }
            }
            limit_txt.setString(LANSTR.MissionEmbattleView_limit + hero_name);
        }

        // 限制出战锁的图案
        if (this.limit_hero.length > 0 && this.limit_hero.length < 5)
        {
            var lockImgLength = 5 - this.limit_hero.length;
            for (var i = 0; i < lockImgLength; i++)
            {
                NumUnit.initImage(this.army_bg.x - 275 + i * 137, 93, MissionRes.suo, this);
            }
        }

        this.updateNinjaScroll();
    },

    //更新当前忍者显示列表
    updateNinjaScroll: function() {
        this._curHeroes.length = 0;
        // 忍者
        this.hero_arr = [];
        for (var i in this._allHeroes)
        {     // 玩家自己的英雄
            if ((this._select == Hero.TROOP_ALL) || (this._select == this._allHeroes[i].hero.type))
            {
                this._curHeroes.push(this._allHeroes[i]);
            }
        }

        this.onSortHero(this._curHeroes);
        this.scrollView.removeAllChildren();
        var innerWidth = this.scrollView.width;
        var innerHeight = (parseInt(this._curHeroes.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for (var j = 0; j < this._curHeroes.length; j++)
        {
            var item = new MissionHeroItemRender();
            item.setData(this._curHeroes[j]);
            item.x = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
            item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2;
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);
        }
    },

    // 英雄按先品质、后等级、最后id排列
    onSortHero: function(arr) {
        arr.sort(function(a, b) {
            if (a.quality < b.quality)
                return 1;
            else if (a.quality > b.quality)
                return -1;
            else
            {
                if (a.level < b.level)
                    return 1;
                else if (a.level > b.level)
                    return -1;
                else
                {
                    if (a.hero.id < b.hero.id)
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
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select + 1);
        this.sprite_select.txt.setString(this.tabName[this._select]);
        this.updateNinjaScroll();
    },

    // 更新战斗队伍
    updateArmy: function() {
        this.armyScrollView.removeAllChildren();

        for (var i = 0; i < this.army_arr.length; i++)
        {
            var frame = this.getChildByTag(1000 + i);
            var item = new EmbattleHeroItemRender();
            item.setData(this.army_arr[i]);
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
            if (this.army_arr[i].hero.id == data.hero.id)    // 选择相同忍者
            {
                // 从战斗队伍飞到选择区域
                this.flyBackEffect(data);
                return;
            }
        }

        if (this.army_index >= 5)   // 战斗队伍已满
            return;

        data.isChosen = true;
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
            if (data.hero.id == this.hero_arr[i]._data.hero.id)
            {
                obj = this.hero_arr[i];
                break;
            }
        }
        if (!obj) return;

        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getIconByHeroIdNQuality(data.id, data.quality);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;

        var index = null;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].hero.id == data.hero.id)
            {
                index = i;
                break;
            }
        }

        // 计算出终点
        var _this = this;
        var end_pos = { x: this.army_bg.x - 275 + (4 - parseInt(index)) * 137, y: 93 };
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
        var star_pos = { x: this.army_bg.x - 275 + (4 - parseInt(index)) * 137, y: 93 };
        var icon_id = Hero.getIconByHeroIdNQuality(data.id, data.quality);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality + ".png", this, 10);
        img.setCascadeOpacityEnabled(true);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        icon_lv.setCascadeOpacityEnabled(true);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;

        // 获取完起始点后更新作战队伍
        this.army_index--;
        data.isChosen = false;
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
            if (this.hero_arr[i]._data.hero.id == data.hero.id)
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
            if (Config.skill[a.hero.id].getValByKey("target_point") > Config.skill[b.hero.id].getValByKey("target_point"))
            {
                return 1;
            } else if (Config.skill[a.hero.id].getValByKey("target_point") < Config.skill[b.hero.id].getValByKey("target_point"))
            {
                return -1;
            } else
            {
                return a.hero.id - b.hero.id;
            }
        });
    },

    /**
     * 战斗数据重置
     */
    resetBattleData: function() {
        this.wave.length = 0;
        this.signCode = null;
        this.items.length = 0;
        this.bmlist.length = 0;
        this.bossmonster = null;
        this.atkGroup.length = 0;
        this.allmonsters.length = 0;
    },

    /**
     * 申请战斗
     */
    requestBattle: function() {
        this.resetBattleData();
        // 判断体力
        if (gamePlayer.sp < this._data.cost_sp)
        {
            Loading.remove();
            NumUnit.prompts(LANSTR.FightEmbattleView_tilibuzu);
            return;
        }

        SoundManager.playEffect(res.battleStartBgm);

        var uid = 0;
        // 我方阵容
        for (var i = 0; i < this.army_arr.length; i++)
        {
            var hero = gamePlayer.findHeroById(this.army_arr[i].id);
            var bu = new BattleUnit(hero, hero.maxhp, 0);
            bu.id = ++uid;
            this.atkGroup.push(bu);
        }

        // 敌方阵容
        this.bossmonster = null;
        for (var index in Config.chapter_npc[this._data.chapter_id][7])
        {
            this.wave.push(Config.chapter_npc[this._data.chapter_id][7][index]);
        }
        var len = this.wave.length;  // 关卡层数
        for (var j = 0; j < len; j++)
        {
            var bm = new BattleModle();
            bm.attackGroup = this.atkGroup;
            bm.attackGroupBackup = this.atkGroup.slice(0);
            for (var k = 0; k < this.wave[j].length; k++)
            {
                var mu = MonsterUnitGenerater.gen(this.wave[j][k].hero_id, this.wave[j][k].hero_quality, this.wave[j][k].hero_level, this.wave[j][k].isboss == 1);
                mu.id = ++uid;
                bm.defenceGroup.push(mu);
                if (mu.isboss)
                {
                    this.bossmonster = mu;
                } else
                {
                    this.allmonsters.push(mu);
                }
            }

            collectBattleModel(bm)
            this.bmlist.push(bm);
        }

        var str = "";
        for (var i in this.army_arr)
        {
            if (i == (this.army_arr.length - 1))
                str += this.army_arr[i].hero.id;
            else
                str += this.army_arr[i].hero.id + ",";
        }


        Netty.shared().sendPackage(SVRCMD.BeforeTaskFight, [str]);
        EventDispatcher.shared().addListener(SVRCMD.BeforeTaskFight, function(cmd, response) {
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
                    this.bmlist[i].chapterid = this._data.chapter_id;
                }
                var chapter = Config.chapter[this._data.chapter_id];
                //发配金钱、掉落
                var allgold = this._data.gold;
                var alldrop = response.data.items;
                this.bmlist[this.bmlist.length - 1].alldrop = alldrop.slice(0);
                this.bmlist[this.bmlist.length - 1].task_id = this._data.id;
                var pergold = Math.ceil(allgold / (this.allmonsters.length + (this.bossmonster != null ? 2 : 0)));
                var lessgold = 0;
                if (allgold % pergold != 0)
                {
                    lessgold = allgold - (pergold * (this.allmonsters.length + (this.bossmonster != null ? 2 : 0)));
                }
                if (this.bossmonster != null)
                {
                    this.bossmonster.dropItem = new Array();
                    var bossdropnum = Math.ceil(alldrop.length * .6);
                    while (bossdropnum != 0)
                    {
                        this.bossmonster.dropItem.push(alldrop[0]);
                        alldrop.splice(0, 1);
                        bossdropnum--;
                    }
                    this.bossmonster.dropMoney = Math.ceil(pergold * 2) + lessgold;
                    lessgold = 0;
                }
                if (this.allmonsters.length > 0)
                {
                    for (var i = 0; i < this.allmonsters.length; i++)
                    {
                        if (lessgold > 0)
                        {
                            this.allmonsters[i].dropMoney = pergold + lessgold;
                            lessgold = 0;
                        } else
                        {
                            this.allmonsters[i].dropMoney = pergold;
                        }
                    }
                    var j = this.allmonsters.length - 1;
                    while (alldrop.length > 0)
                    {
                        var d = alldrop[0];
                        if (this.allmonsters[j].dropItem == null)
                        {
                            this.allmonsters[j].dropItem = new Array();
                        }
                        this.allmonsters[j].dropItem.push(d);
                        j--;
                        if (j < 0)
                        {
                            j = this.allmonsters.length - 1;
                        }
                        alldrop.splice(0, 1);
                    }
                }

                this.toStart();
            } else
            {
                cc.log("申请战斗失败");
            }

        }, this);
    },

    toStart: function() {
        // 获取最后一次对话id
        gameMap.lastDialogId = 0;
        if (this._chapter_id == gameMap.chapterNow)
        {
            EventDispatcher.shared().addListener(SVRCMD.GetLastDialog, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetLastDialog);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }
                gameMap.lastDialogId = data.data.lastDialogId;
                this.onStart();
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.GetLastDialog, []);
        } else
        {
            this.onStart();
        }
    },

    onStart: function() {
        var chapterInfo = Config.chapter[this._data.chapter_id];
        var sceneArr = chapterInfo.scene_id.split("/");
        var bglist = [];
        var bgResList = [];
        for (var i = 0; i < sceneArr.length; i++)
        {
            var bgName = "res/background/bg_" + sceneArr[i] + ".jpg";
            if (bgResList.indexOf(bgName) < 0)
                bgResList.push(bgName);
            bglist.push(bgName);
        }
        var resources = NumUnit.prepareLoadingRes(this.bmlist);
        resources = resources.concat(res_fight);
        resources = resources.concat(bgResList);

        var _this = this;   // MAYBE LEAK
        Loading.loadRes(resources, function() {
            if (!checkBattleModel(_this.bmlist))
            {
                return
            }

            var fs = new FightScene();
            fs.setBattleData(bglist, _this.bmlist, _this.signCode, false, gameMap.findChapter(_this._data.chapter_id).star == 3);
            cc.director.runScene(fs);
        });
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
