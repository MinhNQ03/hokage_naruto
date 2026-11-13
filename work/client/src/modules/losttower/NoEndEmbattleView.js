/**
 * Created by chen36 on 2015/5/6.
 *
 * "失落之塔布阵界面"
 */
var NoEndEmbattleView = BaseLayer.extend({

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

    ctor: function( chapterId, difficult, layer) {
        this._super();
        this.size = cc.director.getWinSize();
        this._chapterId = chapterId
        this._difficult = difficult
        this._layer = layer

        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName01);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName02);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName03);
        this.tabName.push(LANSTR.ExpeditionEmbattleView_tabName04);

        this.army_index = 0;
        this.army_arr = [];
        this._allHeroes = [];

        var heroLimit = Config.chapter[this._chapterId].hero_limit || 0
        var heroLimitList = heroLimit != 0 ? Hero["heroLimit" + heroLimit] : null

        for (i in gamePlayer.getHeros)
        {     // 玩家己获得的英雄
            var hero = gamePlayer.getHeros[i]

            if(heroLimitList && !arrayInclude(heroLimitList, hero.id))
            {
            }
            else
            {
                if(this._difficult != Chapter.DIFFICULT_NOENDTOWER_10)
                {
                    if(hero.has_awake == 1)
                        this._allHeroes.push(new FightHeroConfig(hero));
                }
                else{
                    this._allHeroes.push(new FightHeroConfig(hero));
                }
            }
        }

        // 初始化准备战斗队伍
        if (gameArmy.common_str)
        {
            this.army_arr = []
            var arr = gameArmy.common_str.split(",");
            for (i in arr)
            {
                var id = Number(arr[i]);
                if(heroLimitList && !arrayInclude(heroLimitList, id))
                {
                    continue
                }

                for (var j in this._allHeroes)
                {
                    if (id == this._allHeroes[j].id)
                    {
                        this._allHeroes[j].isChosen = true;
                        this.army_arr.push(this._allHeroes[j]);
                    }
                }
            }
        }

        //如果数据有误设空
        if (this.army_arr.length > 5)
        {
            this.army_arr = [];
        }

        this.army_index = this.army_arr.length;

        this.init_bg();
        this.initNinja();     // 按类型显示忍者
        this.updateArmy();    // 显示准备战斗队伍

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data) {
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

        for (i in this._allHeroes)
        {     // 玩家自己的英雄
            if ((this._select == Hero.TROOP_ALL) || (this._select == this._allHeroes[i].hero.type))
            {
                this.arr_getHero.push(this._allHeroes[i]);
            }
        }


        // for (var i in gamePlayer.bu_getTowerHeros)     // 玩家自己的英雄
        // {
        //     if ((this._select == Hero.TROOP_ALL || this._select == gamePlayer.bu_getTowerHeros[i].hero.config.type))
        //     {
        //         this.arr_getHero.push(gamePlayer.bu_getTowerHeros[i]);
        //     }
        // }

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
            var item = new FightEmbattleHeroItem(this.arr_getHero[j]);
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

        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select + 1);
        this.sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

        // 更新战斗队伍
    // updateArmy: function() {
    //     this.armyScrollView.removeAllChildren();
    //     for (var i = 0; i < this.army_arr.length; i++)
    //     {
    //         var frame = this.getChildByTag(1000 + i);
    //         var item = new EmbattleHeroItemRender();
    //         item.setData(this.army_arr[i]);
    //         item.setAnchorPoint(cc.p(0, 0.5));
    //         item.x = 8 + (4 - i) * 137;
    //         item.y = this.armyScrollView.height / 2
    //         this.armyScrollView.addChild(item);
    //     }
    // },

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
            if (this.army_arr[i].id == data.hero.id)    // 选择相同忍者
            {
                // 从战斗队伍飞到选择区域
                this.flyBackEffect(data);
                return;
            }
        }

        if (this.army_index >= 5)   // 战斗队伍已满
            return;

        data.isChosen = true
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
            if (data.id == this.hero_arr[i]._data.id)
            {
                obj = this.hero_arr[i];
            }
        }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data.origin);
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
            //            EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
        }, this)));
    },

    // 从战斗队伍飞到选择区域
    flyBackEffect: function(data) {
        // 起始点
        var index = null;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].id == data.id)
            {
                index = i;
            }
        }
        var star_pos = { x: this.army_bg.x - 275 + (4 - parseInt(index)) * 137, y: 93 };
        var icon_id = Hero.getHeroAwakenIconId(data.origin);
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
     * 申请战斗
     */
    requestBattle: function() {

        // 判断体力
        // if (gamePlayer.sp < this._chapterData.cost_sp)
        // {
        //     Loading.remove();
        //     NumUnit.prompts(LANSTR.FightEmbattleView_tilibuzu);
        //     return;
        // }

        SoundManager.playEffect(res.battleStartBgm);

        var heroids = [];
        this.atkGroup = []
        var uid = 0;
        // 我方阵容
        for (var i = 0; i < this.army_arr.length; i++)
        {
            var bu = new BattleUnit(this.army_arr[i].origin, this.army_arr[i].origin.maxhp, 0);
            bu.id = ++uid;
            this.atkGroup.push(bu);
            heroids.push(this.army_arr[i].hero.id);
        }


        // 敌方阵容
        this.allmonsters = [];
        this.bossmonster = null;
        this.wave = []
        this.bmlist = []
        for (var index in Config.chapter_npc[this._chapterId][this._difficult])
        {
            this.wave.push(Config.chapter_npc[this._chapterId][this._difficult][index]);
        }
        var len = this.wave.length;  // 关卡层数
        for (var j = 0; j < len; j++)
        {
            var bm = new BattleModle();
            var atkg = new Array();
            for (var jj = 0; jj < this.atkGroup.length; jj++)
            {
                atkg.push(this.atkGroup[jj].clone());
            }
            bm.attackGroup = atkg;
            bm.attackGroupBackup = bm.attackGroup.slice(0);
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



        Netty.shared().sendPackage(SVRCMD.BeforeNoEndTowerFight, [heroids.join(","), this._difficult]);
        EventDispatcher.shared().addListener(SVRCMD.BeforeNoEndTowerFight, function(cmd, response) {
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

                this.seed = response.data["seed"]
                this.fightMs = Number(response.data.fight_ms) || 0;   // chỉ Tháp mở rộng (11-14)

                var str = "";
                for (var i in this.army_arr)
                {
                    if (i == (this.army_arr.length - 1))
                        str += this.army_arr[i].hero.id;
                    else
                        str += this.army_arr[i].hero.id + ",";
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateCommonArmy, [str]);

                if(this._difficult == Chapter.DIFFICULT_NOENDTOWER_10)
                    MAINSCENE.currentViewStatus = MAINSCENE.NOENDTOWER_VIEW;
                else
                    MAINSCENE.currentViewStatus = MAINSCENE.NOENDTOWER_EX;

                //MAINSCENE.currentViewStatus = MAINSCENE.NOENDTOWER_VIEW;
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
            fs.fightLastTime = _this.fightMs || 0;
            fs.setBattleData(bglist, bmlist, _this.signCode, false, true, false, _this.seed);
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

        this._super();
    }
});
