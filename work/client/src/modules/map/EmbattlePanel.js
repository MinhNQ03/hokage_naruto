/**
 * Created by YanNX on 2015/2/26.
 */

var EmbattlePanel = BaseLayer.extend({
    wave: null,
    items: null,
    bmlist: null,
    tabName: null,
    atkGroup: null,
    signCode: null,
    _curHeroes: null,
    _allHeroes: null,
    allmonsters: null,
    bossmonster: null,
    bg: null,
    _select: 0,            // 当前选中页签
    sprite_select: null,   // 页签选中时，加一层图在上面
    scrollView: null,      // 所有忍者列表
    armyScrollView: null,  // 准备战斗队伍列表
    gap: 30,               // 滚动条各元素间距
    army_index: 0,         // 已进战斗队伍的个数
    army_bg: null,
    army_arr: null,        // 准备战斗队伍
    hero_arr: null,        // 所获得的hero(根据页签变化)
    _chapterId: null,
    _difficult: null,
    _chapterData: null,
    _index: null,          // 忍者学院第几个课程（1-5个）
    sprite_select_txt: null,

    ctor: function(chapterId, difficult, index) {
        this._super();
        this.tabName = [];
        this.size = cc.director.getWinSize();
        this._chapterId = chapterId;
        this._difficult = difficult;
        this._index = index;

        this.init_bg();
        this.initData();
        this.initNinja();   // 按类型显示忍者
        this.updateArmy();    // 显示准备战斗队伍

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data) {
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg: function() {
        this.tabName.push(LANSTR.PkTeamSet_tabName01);
        this.tabName.push(LANSTR.PkTeamSet_tabName02);
        this.tabName.push(LANSTR.PkTeamSet_tabName03);
        this.tabName.push(LANSTR.PkTeamSet_tabName04);

        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = this.size.width / 2 - 50;
        this.bg.y = this.size.height / 2 + 80;
        this.addChild(this.bg);
        // 回退按钮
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
        this.start_btn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, this.onBattleBtnClick, this);
        var menu_start = cc.Menu.create(this.start_btn);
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
        this.sprite_select_txt = NumUnit.initLabelBlue(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, 28, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
        //英雄列表
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 370));
        this.scrollView.x = this.bg.x - this.scrollView.width / 2;
        this.scrollView.y = this.scrollView.height / 2 + 30;
        this.addChild(this.scrollView);
        //战斗队伍滚动条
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
    },

    initData: function() {
        this.army_arr = [];
        this.army_index = 0;
        this._allHeroes = [];
        this._curHeroes = [];
        this.resetBattleData();
        this._chapterData = Config.chapter[this._chapterId];
        if (!this._chapterData) return;
        var i;
        for (i in gamePlayer.getHeros)
        {     // 玩家己获得的英雄
            this._allHeroes.push(new FightHeroConfig(gamePlayer.getHeros[i]));
        }
        // 初始化准备战斗队伍
        if (gameArmy.common_str)
        {
            var arr = gameArmy.common_str.split(",");
            for (i in arr)
            {
                var id = Number(arr[i]);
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

        this._select = 0; //默认选中第一页签
    },

    // 按类型显示忍者
    initNinja: function() {
        var i;
        this.hero_arr = [];
        this._curHeroes.length = 0;
        for (i in this._allHeroes)
        {     // 玩家自己的英雄
            if ((this._select == Hero.TROOP_ALL) || (this._select == this._allHeroes[i].hero.type))
            {
                this._curHeroes.push(this._allHeroes[i]);
            }
        }

        this.onSortHero(this._curHeroes);
        this.scrollView.removeAllChildren(); // 切换页签时先删除之前的
        var innerWidth = this.scrollView.width;
        var innerHeight = (parseInt(this._curHeroes.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
        for (var j = 0; j < this._curHeroes.length; j++)
        {
            var item = new FightEmbattleHeroItem(this._curHeroes[j]);
            var posX = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
            var posY = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2;
            item.setPosition(cc.p(posX, posY));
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

    //重置战斗数据
    resetBattleData: function() {
        this.wave = [];
        this.items = [];
        this.bmlist = [];
        this.atkGroup = [];
        this.signCode = null;
        this.allmonsters = [];
        this.bossmonster = null;
    },

    /**
     * 战斗按钮点击
     * skipConfirm: true khi đi từ "Ải tiếp"/"Auto ải" — đội là đội người chơi ĐÃ CHỌN ở ải trước
     * (đúng thiết kế e699ae86: không hỏi lại). Bấm tay nút Chiến vẫn hỏi như cũ.
     */
    onBattleBtnClick: function(skipConfirm) {
        var _this = this;
        var len = this.army_arr.length;
        if (len <= 0)
        {
            NumUnit.prompts(LANSTR.FightEmbattleView_chooseHero);
            return;
        }
        if (gamePlayer.getHeros.length >= 5)
        {
            if (len < 5 && len > 0 && skipConfirm !== true)
            {
                NumUnit.confirm(LANSTR.FightEmbattleView_isgoon, function() {
                    Loading.add();
                    _this.requestBattle();
                });
            } else
            {
                Loading.add();
                this.requestBattle();
            }
        } else
        {
            Loading.add();
            this.requestBattle();
        }
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select + 1);
        this.sprite_select_txt.setString(this.tabName[this._select]);
    },

    // 更新战斗队伍
    updateArmy: function() {
        if (typeof this.normalizeArmy === "function") this.normalizeArmy();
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
            if (this.army_arr[i].id == data.hero.id)    // 选择相同忍者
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
            if (data.id == this.hero_arr[i]._data.id)
            {
                obj = this.hero_arr[i];
            }
        }
        if (!obj) { this.updateArmy(); return; }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data.origin);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;

        var index = null;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].id == data.id)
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
        data.isChosen = false;
        for (var i = this.army_arr.length - 1; i >= 0; i--)
        {
            if (this.army_arr[i].id == data.id)
            {
                this.army_arr[i].isChosen = false;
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
            if (this.hero_arr[i]._data.id == data.id)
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
            var skill = Config.skill[unit.hero.id];
            return skill && typeof skill.getValByKey === "function" ? Number(skill.getValByKey("target_point")) || 0 : Number(unit.hero.type) || 0;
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
                return a.hero.id - b.hero.id;
            }
        });
    },

    /**
     * 申请战斗
     */
    requestBattle: function() {
        try {
            this.prepareBattleRequest();
        } catch (error) {
            Loading.remove();
            cc.log("[PVE PREPARE ERROR] " + (error.stack || error.message || error));
            NextStage.fail();
            NumUnit.prompts("Không thể chuẩn bị trận đấu. Vui lòng thử lại.");
        }
    },

    prepareBattleRequest: function() {
        if (typeof this.normalizeArmy === "function") this.normalizeArmy();
        if (!this._chapterData)
        {
            Loading.remove();
            return;
        }
        this.resetBattleData();
        // 判断体力
        if (gamePlayer.sp < this._chapterData.cost_sp)
        {
            Loading.remove();
            NextStage.fail();
            NumUnit.prompts(LANSTR.FightEmbattleView_tilibuzu);
            return;
        }

        SoundManager.playEffect(res.battleStartBgm);

        var heroids = [];
        var uid = 0;
        var hire_key = "";  // 佣兵
        // 我方阵容
        for (var i = 0; i < this.army_arr.length; i++)
        {
            var bu = new BattleUnit(this.army_arr[i].origin, this.army_arr[i].origin.maxhp, 0);
            bu.id = ++uid;
            this.atkGroup.push(bu);
            if (this.army_arr[i].id > Hero.Hire_ID_BASE)
            {  // 判断是否有佣兵
                hire_key = Math.floor(this.army_arr[i].id / Hero.Hire_ID_BASE) + "_" + this.army_arr[i].hero.id;
                continue;
            }
            heroids.push(this.army_arr[i].hero.id);
        }

        // 敌方阵容
        this.allmonsters = [];
        this.bossmonster = null;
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

        if (this._chapterData.difficult == Chapter.DIFFICULT_SCHOOL)
        {       // 忍者学院关卡
            Netty.shared().sendPackage(SVRCMD.BeforeSchoolFight, [this._index, heroids.join(","), hire_key]);
            EventDispatcher.shared().addListener(SVRCMD.BeforeSchoolFight, function(cmd, response) {
                EventDispatcher.shared().removeListenerByDelgate(this, cmd);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(response);
                if (errorcode)
                {
                    return;
                }

                this.fightBeforeData(response);
            }, this);

            return;
        }

        var svrcmd_str = "";
        if (this._chapterData.difficult == Chapter.DIFFICULT_NORMAL || this._chapterData.difficult == Chapter.DIFFICULT_ELITE
            || this._chapterData.difficult == Chapter.DIFFICULT_HERO || this._chapterData.difficult == Chapter.DIFFICULT_FRIGHT)
        {
            svrcmd_str = SVRCMD.BeforeFight;
        } else
        {
            svrcmd_str = SVRCMD.BeforeSpecialFight;
        }

        Netty.shared().sendPackage(svrcmd_str, [this._chapterId, this._difficult, heroids.join(","), hire_key]);
        EventDispatcher.shared().addListener(svrcmd_str, function(cmd, response) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(response);
            if (errorcode)
            {
                NextStage.fail();
                return;
            }

            this.fightBeforeData(response);
        }, this);

    },

    fightBeforeData: function(response) {
        if (response.data && response.data.sign)
        {
            var signCode = response.data.sign;
            for (var i = 0; i < this.bmlist.length; i++)
            {
                this.bmlist[i].signCode = signCode;
                this.signCode = signCode;
                this.bmlist[i].chapterid = this._chapterId;
            }
            var chapter = Config.chapter[this._chapterId];
            //发配金钱、掉落
            var allgold = chapter.coin;
            var alldrop = response.data.items;
            this.bmlist[this.bmlist.length - 1].alldrop = alldrop.slice(0);
            if (this._chapterData.difficult == Chapter.DIFFICULT_SCHOOL)
            {
                this.bmlist[this.bmlist.length - 1].index = this._index;
            }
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
            this.recordLocalTeam();
            this.toStart();
        } else
        {
            cc.log("申请战斗失败");
        }
    },

    /**
     * 记录本地战斗队伍
     */
    recordLocalTeam: function() {
        var str = "";
        for (var i in this.army_arr)
        {
            if (i == (this.army_arr.length - 1))
                str += this.army_arr[i].id;
            else
                str += this.army_arr[i].id + ",";
        }
        EventDispatcher.shared().dispatchEvent(EventConst.updateCommonArmy, [str]);
    },

    toStart: function() {
        // 获取最后一次对话id
        gameMap.lastDialogId = 0;
        if (this._chapterId == gameMap.chapterNow)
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
        var sceneArr = this._chapterData.scene_id.split("/");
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
        //        SoundManager.playEffect(res.battleStartBgm);
        Loading.loadRes(resources, function() {
            if (!checkBattleModel(_this.bmlist))
            {
                return
            }

            var fs = new FightScene();
            fs.setBattleData(bglist, _this.bmlist, _this.signCode, false, gameMap.findChapter(_this._chapterId).star == 3);
            cc.director.runScene(fs);
        });
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }

});
