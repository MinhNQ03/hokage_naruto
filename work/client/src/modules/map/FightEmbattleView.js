/**
 * Created by Administrator on 2014/5/27.
 */
var FightEmbattleView = EmbattlePanel.extend({

    start_btn: null,
    btn_guide: null,
    _mercenaryHeroes: null,

    init_bg: function() {
        this.tabName.push(LANSTR.FightEmbattleView_tabName01);
        this.tabName.push(LANSTR.FightEmbattleView_tabName02);
        this.tabName.push(LANSTR.FightEmbattleView_tabName03);
        this.tabName.push(LANSTR.FightEmbattleView_tabName04);
        this.tabName.push(LANSTR.FightEmbattleView_tabName05);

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
        for (var i = 0; i < MAPCONST.EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width / 2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height / 2 - 85 * i - 60;
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, Cache.languageConfig.FightEmbattleView_labelSize, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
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
        this.sprite_select_txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.FightEmbattleView_labelSize, this.tabName[0], gameColor.brown, null, 0, 0, 1);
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
        this._mercenaryHeroes = [];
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
        this.normalizeArmy();

        this._select = 0; //默认选中第一页签
    },

    // 按类型显示忍者
    initNinja: function() {
        var i;
        this.hero_arr = [];
        this._curHeroes.length = 0;
        if (this._select != Hero.TROOP_HIRE)
        {
            for (i in this._allHeroes)
            {     // 玩家自己的英雄
                if ((this._select == Hero.TROOP_ALL) || (this._select == this._allHeroes[i].hero.type))
                {
                    this._curHeroes.push(this._allHeroes[i]);
                }
            }
        } else
        { //雇佣兵
            for (i in this._mercenaryHeroes)
            {
                this._curHeroes.push(this._mercenaryHeroes[i]);
            }
        }

        this.onSortHero(this._curHeroes);
        this.scrollView.removeAllChildren(); // 切换页签时先删除之前的
        var isMercenaryTab = (this._select == Hero.TROOP_HIRE); //是否佣兵页签
        var innerWidth = this.scrollView.width;
        var innerHeight;
        if (!isMercenaryTab)
        {
            innerHeight = (parseInt(this._curHeroes.length / 5) + 1) * (100 + this.gap);
        } else
        { // 佣兵页签时
            innerHeight = (parseInt(this._curHeroes.length / 3) + 1) * (240 + this.gap);
        }
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
        for (var j = 0; j < this._curHeroes.length; j++)
        {
            var item, posX, posY;
            if (isMercenaryTab)
            {
                item = new FightEmbattleHireItem(this._curHeroes[j]);
                posX = innerWidth / 2 - (item.width + this.gap) * (1 - j % 3);
                posY = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 3) - this.gap / 2;
            } else
            {
                item = new FightEmbattleHeroItem(this._curHeroes[j]);
                posX = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
                posY = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2;
            }
            item.setPosition(cc.p(posX, posY));
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);

            if (!isMercenaryTab && j == 0)
            {
                this.btn_guide = item;
            }
        }

        // 新手引导: Chỉ kích hoạt cho ải 50011 và đang ở bước 5
        // Màn đội hình của tutorial chỉ được có MỘT mask: bước 5 → 6 → 7 → 8 đi tiếp theo thẻ vừa chọn.
        // Trước đây mask "thêm ninja vào đội" (toGuide, trả lời `Get` bất đồng bộ nên hiện SAU) tạo thêm
        // mask thứ hai trên cùng màn; hai mask nuốt click của nhau và mask cũ bị bỏ rơi không ai xoá
        // ⇒ tài khoản mới kẹt cứng ở đội hình ải 1-1 (#105).
        var tutorialEmbattle = this._chapterId == 50011 && GameGuideStep == 5 && (!gamePlayer.level || gamePlayer.level <= 1);

        // 当队伍成员大于等于4个时 进入引导
        if (!tutorialEmbattle && gamePlayer.getHeros.length >= 4 && GameGuideStep < 12 && (!gamePlayer.level || gamePlayer.level <= 1))
        {
            this.toGuide();
        }

        // 新手引导: Chỉ kích hoạt cho ải 50011 và đang ở bước 5
        if (tutorialEmbattle)
        {
            gameGuide.continueStep(5, this.btn_guide);
        }
    },

    toGuide: function() {
        if (GameGuideStep >= 12 || (gamePlayer && gamePlayer.level > 1))
            return;

        var _this = this;
        var bmark = false;  // 标记第一个非10020、10070、10250忍者(即新忍者)
        for (var i = 0; i < gamePlayer.getHeros.length; i++)
        {
            if (!bmark && gamePlayer.getHeros[i].id != 10020
                && gamePlayer.getHeros[i].id != 10070
                && gamePlayer.getHeros[i].id != 10250)
            {
                bmark = true;
                var index = i;
                gameGuide.getGuideResult("addEmbattle", function(value) {
                    if (!value && GameGuideStep < 12 && (!gamePlayer.level || gamePlayer.level <= 1))
                        gameGuide.onGuideToEmbattle(index, _this.btn_guide);
                    gameGuide.setGuideResult("addEmbattle", 1);
                });
            }
        }
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag) return;
        this._select = btn.tag;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select) - 60;
        this.sprite_select_txt.setString(this.tabName[this._select]);

        if (this._select == Hero.TROOP_HIRE && !this._mercenaryHeroes.length)
        {
            EventDispatcher.shared().addListener(SVRCMD.GetGroupHires, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupHires);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }
                this.initMercenaryHeroes(data.data.hires);
                this.initNinja();
            }, this);

            Loading.add(LANSTR.Loading_txt3, 0.1);
            Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);
            return;
        }

        this.initNinja();
    },

    /**
     * 初始化雇佣兵数据
     * @param data
     */
    initMercenaryHeroes: function(data) {
        this._mercenaryHeroes = [];
        var seen = {};
        for (var i in data)
        {
            var obj;
            try { obj = JSON.parse(data[i].hero); } catch (err) { continue; }
            if (!obj) continue;
            obj.player_id = Number(data[i].player_id || obj.player_id);
            obj.hero_id = Number(data[i].hero_id || obj.hero_id);
            if (!isFinite(obj.player_id) || obj.player_id <= 0 || obj.player_id % 1 !== 0
                || !isFinite(obj.hero_id) || obj.hero_id <= 0 || obj.hero_id >= Hero.Hire_ID_BASE || obj.hero_id % 1 !== 0) continue;
            var heroData = Hero.createMercenaryHero(obj);
            if (!heroData || seen[heroData.id]) continue;
            seen[heroData.id] = true;
            var configData = new FightHeroConfig(heroData);
            configData.costGold = data[i].cost_gold;
            configData.hirePower = Number(data[i].power) || 0;   // T182
            configData.playerName = data[i].player_name;
            this._mercenaryHeroes.push(configData);
        }
        this._mercenaryHeroes.sort(function(a, b) { return (b.hirePower || 0) - (a.hirePower || 0); });   // T182: lực chiến giảm dần
    },

    // 选择忍者
    normalizeArmy: function() {
        var seen = {}, types = {}, hired = false, clean = [];
        for (var i = 0; i < this.army_arr.length; i++) {
            var unit = this.army_arr[i], id = Number(unit.id), type = unit.hero.id;
            var isHire = id > Hero.Hire_ID_BASE;
            if (!isFinite(id) || id <= 0 || seen[id] || types[type] || (isHire && hired) || clean.length >= 5) {
                unit.isChosen = false;
                continue;
            }
            seen[id] = true;
            types[type] = true;
            hired = hired || isHire;
            clean.push(unit);
        }
        this.army_arr = clean;
        this.army_index = clean.length;
        for (var j = 0; j < clean.length; j++) clean[j].isChosen = true;
    },

    onChooseHero: function(data) {
        this.normalizeArmy();
        if (!data || !isFinite(Number(data.id)) || Number(data.id) <= 0) return;
        for (var i in this.army_arr)
        {
            if (data.id <= Hero.Hire_ID_BASE)   // 选择自己英雄
            {
                if (this.army_arr[i].id == data.id && this.army_arr[i].id <= Hero.Hire_ID_BASE)    // 选择相同忍者
                {
                    // 从战斗队伍飞到选择区域
                    this.flyBackEffect(data);
                    return;
                }
                else if (this.army_arr[i].hero.id == data.hero.id && this.army_arr[i].id > Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                    return;
                }
            }
            else        // 选择佣兵
            {
                if (this.army_arr[i].id != data.id && this.army_arr[i].id > Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_zhinengonly);
                    return;
                }
                if (this.army_arr[i].hero.id == data.hero.id && this.army_arr[i].id <= Hero.Hire_ID_BASE)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                    return;
                }
                else if (this.army_arr[i].id == data.id && this.army_arr[i].id > Hero.Hire_ID_BASE)    // 选择相同忍者
                {
                    // 从战斗队伍飞到选择区域
                    this.flyBackEffect(data);
                    return;
                }
            }
        }

        if (this.army_arr.length >= 5)   // 战斗队伍已满
        {
            data.isChosen = false;
            NumUnit.prompts(LANSTR.FightEmbattleView_full || "Đội hình đã đủ 5 tướng. Hãy bỏ 1 tướng để thêm lính thuê.");
            EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
            return;
        }

        data.isChosen = true;
        this.army_arr.push(data);
        this.onArmySort();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);

        this.army_index = this.army_arr.length;
        this.updateArmy();

        // 新手引导: Chỉ chạy khi ở ải 50011 và đang ở bước 5
        if (this._chapterId == 50011 && GameGuideStep == 5 && (GuideSmallSteps == 6 || GuideSmallSteps == 7))
        {
            gameGuide.continueStep(GuideSmallSteps, this.btn_guide);
        } else if (this._chapterId == 50011 && GameGuideStep == 5 && GuideSmallSteps == 8)
        {
            gameGuide.continueStep(GuideSmallSteps, this.start_btn);
        }

        // 忍者飞到战斗队伍效果
        this.enterArmyEffect(data);
    },

    // Vào trận ngay với đội đã chọn (Ải tiếp / Auto ải): đi ĐÚNG hàm của nút "Chiến" (onBattleBtnClick,
    // EmbattlePanel.js:231 — tự Loading.add + kiểm đội) để một đường duy nhất vào trận.
    // skipConfirm = true: đội đã chọn ở ải trước ⇒ KHÔNG hỏi "đội chưa đủ 5" (J149, LỖI 1).
    autoStart: function() {
        if (this.army_arr.length <= 0)
        {
            NextStage.fail(LANSTR.FightEmbattleView_chooseHero);
            return;
        }
        this.onBattleBtnClick(true);
    },

    onStart: function() {
        // 设置新手引导 ：此时第五步已引导完
        if (this._chapterId == 50011 && GameGuideStep == 5)
        {
            gameGuide.setGuideStep(6);
        }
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
    }

});
