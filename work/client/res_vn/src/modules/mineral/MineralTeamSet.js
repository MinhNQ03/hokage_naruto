/**
 * Created by Administrator on 2014/10/9.
 */

var MineralTeamSet = BaseLayer.extend({

    bg: null,
    _type: 0,              // 选择类型
    _hold: 0,              // 占领类型
    _page: 0,              // 当前页
    _parcent: null,        // 父级

    _select: 0,            // 当前选中页签
    sprite_select: null,   // 页签选中时，加一层图在上面
    container: null,
    scrollView: null,      // 所有忍者列表
    armyScrollView: null,  // 准备战斗队伍列表
    gap: 30,               // 滚动条各元素间距
    iconHero: null,
    army_index: 0,         // 已进战斗队伍的个数

    army_bg: null,
    army_arr: null,        // 准备战斗队伍
    hero_arr: null,        // 所获得的hero(根据页签变化)

    _data: null,
    _groupHires: null,
    atkGroup: null,          // 攻击阵容
    allmonsters: null,
    bmlist: null,

    tabName: null,
    seed: 0,

    ctor: function(type, hold, page, parcent, army_arr, data) {
        this._super();

        //tabName:["全部", "前排", "中排", "后排"],
        this.tabName = [LANSTR.PkTeamSet_tabName01, LANSTR.PkTeamSet_tabName02, LANSTR.PkTeamSet_tabName03, LANSTR.PkTeamSet_tabName04];
        this._type = type;
        this._hold = hold;
        this._page = page;
        this._data = data;
        this._parcent = parcent;
        this.army_index = 0;
        this.army_arr = [];

        if (type == MineralData.TYPE_PLUNDER)    // 抢夺增加佣兵列
        {
            this._groupHires = army_arr;
            this.tabName.push(LANSTR.FightEmbattleView_tabName05);

            var arr = gameArmy.mineral_str.split(",");
            for (var i in arr)
            {
                var id = Number(arr[i]);
                for (var j in gamePlayer.getHeros)
                {
                    if (id == gamePlayer.getHeros[j].id)
                        this.army_arr.push(gamePlayer.getHeros[j]);
                }
            }

            this.army_index = this.army_arr.length;
        }
        else if (army_arr)
        {
            for (var i in army_arr)
            {
                var id = army_arr[i].id;
                for (var j in gamePlayer.getHeros)
                {
                    if (id == gamePlayer.getHeros[j].id)
                        this.army_arr.push(gamePlayer.getHeros[j]);
                }
            }

            this.army_index = this.army_arr.length;
        }

        this.init_bg();

        this.initNinja();       // 按类型显示忍者
        this.onArmySort();      // 排序
        this.updateArmy();      // 显示准备战斗队伍

        // 选中英雄
        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data) {
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg: function() {

        this.bg = NumUnit.initImage(WINSIZE.width / 2 - 50, WINSIZE.height / 2 + 80, MapRes.board_fight_choose, this);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 2);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(WINSIZE.width / 2 - 80, 40, MapRes.board_choosed, this);
        for (var j = 0; j < 5; j++)
        {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j * 137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // 开始战斗按钮
        var _this = this;
        var start_btn = null;
        if (this._type == MineralData.TYPE_HOLD)     // 占领
        {
            start_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSetDefTeam, this);
            var txt = NumUnit.initLabelYellow(start_btn.width / 2, start_btn.height / 2, start_btn, 24, LANSTR.PkTeamSet_sure);
        }
        else if (this._type == MineralData.TYPE_PLUNDER)     // 掠夺
        {
            start_btn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, function() {
                var len = this.army_arr.length;
                if (len <= 0)
                {
                    NumUnit.prompts(LANSTR.FightEmbattleView_chooseHero);
                    return;
                }
                if (gamePlayer.getHeros.length >= 5)
                {
                    if (len < 5 && len > 0)
                    {
                        NumUnit.confirm(LANSTR.FightEmbattleView_isgoon, function() {
                            _this.requestBattle();
                        });
                    } else
                    {
                        this.requestBattle();
                    }
                } else
                {
                    this.requestBattle();
                }
            }, this);
        }
        else            // 攻城
        {
            start_btn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, function() {

            }, this);
        }

        var menu_start = cc.Menu.create(start_btn);
        menu_start.x = WINSIZE.width - 130;
        menu_start.y = 100;
        this.addChild(menu_start);

        // 页签
        var table_select = cc.Menu.create();
        for (var i = 0; i < this.tabName.length; i++)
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
        this.sprite_select.txt = NumUnit.initLabelBlue(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.FightEmbattleView_labelSize, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
    },

    // 按类型显示忍者
    initNinja: function() {

        // 忍者
        this.hero_arr = [];
        var arr_getHero = [];
        for (var i in gamePlayer.getHeros)
        {
            if ((this._select == Hero.TROOP_ALL) || (this._select == gamePlayer.getHeros[i].config.type))
            {
                arr_getHero.push(gamePlayer.getHeros[i]);
            }
        }
        for (var i in gamePlayer.getHires)
        {     // 佣兵
            if (this._select == Hero.TROOP_HIRE)
            {
                arr_getHero.push(gamePlayer.getHires[i]);
            }
        }

        // 避免受其他战斗模块选英雄后改变英雄选中状态影响
        for (var i in arr_getHero)
        {
            arr_getHero[i].ischoosed = false;
            for (var j in this.army_arr)
            {
                if (arr_getHero[i].id == this.army_arr[j].id)
                {
                    arr_getHero[i].ischoosed = true;
                }
            }
        }

        // 英雄按先品质、后等级、最后id排列
        arr_getHero.sort(function(a, b) {
            if (a.quality.quality < b.quality.quality)
                return 1;
            else if (a.quality.quality > b.quality.quality)
                return -1;
            else
            {
                if (a.level < b.level)
                    return 1;
                else if (a.level > b.level)
                    return -1;
                else
                {
                    if (a.config.id < b.config.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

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
            var innerHeight = (parseInt(arr_getHero.length / 5) + 1) * (100 + this.gap);
            this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

            for (var j = 0; j < arr_getHero.length; j++)
            {
                var item = new MineralTeamItem(arr_getHero[j], this.army_arr, this._type);
                item.x = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
                item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 5) - this.gap / 2;
                this.hero_arr.push(item);
                this.scrollView.addChild(this.hero_arr[j]);
            }
        }
        else    // 佣兵页签时
        {
            var innerHeight = (parseInt(arr_getHero.length / 3) + 1) * (240 + this.gap);
            this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

            for (var j = 0; j < arr_getHero.length; j++)
            {
                var item = new MineralMercenaryItemRender(arr_getHero[j], this.army_arr, this._groupHires);
                item.x = innerWidth / 2 - (item.width + this.gap) * (1 - j % 3);
                item.y = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * parseInt(j / 3) - this.gap / 2;
                this.hero_arr.push(item);
                this.scrollView.addChild(this.hero_arr[j]);
            }
        }

    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;

        if (this._select == Hero.TROOP_HIRE && this._groupHires == null)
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

                this.initNinja();
                this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select) - 60;
                this.sprite_select.txt.setString(this.tabName[this._select]);
                cc.log("切页" + btn.tag);
            }, this);

            Loading.add(LANSTR.Loading_txt3, 0.1);
            Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);

            return;
        }

        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select) - 60;
        this.sprite_select.txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    // 更新战斗队伍
    updateArmy: function() {

        if (this.armyScrollView)
            this.armyScrollView.removeFromParent();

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
            var item = new FightArmyHeroItem(this.army_arr, i);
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
            if (data.id <= Hero.Hire_ID_BASE)   // 选择自己英雄
            {
                if (this.army_arr[i].id == data.id && this.army_arr[i].id <= Hero.Hire_ID_BASE)    // 选择相同忍者
                {
                    // 从战斗队伍飞到选择区域
                    this.flyBackEffect(data);
                    return;
                }
                else if (this.army_arr[i].config.id == data.config.id && this.army_arr[i].id > Hero.Hire_ID_BASE)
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
                if (this.army_arr[i].config.id == data.config.id && this.army_arr[i].id <= Hero.Hire_ID_BASE)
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

        if (this.army_index >= 5)   // 战斗队伍已满
            return;

        data.ischoosed = true;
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
            if (data.id == this.hero_arr[i]._hero.id)
            {
                obj = this.hero_arr[i];
            }
        }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;
        if (data.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(icon_lv.x, img.height - 10, UiRes.icon_hire, img, 1);
        }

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
        var end_pos = { x: this.army_bg.x - 275 + (4 - index) * 137, y: 93 };
        var action = cc.moveTo(0.15, cc.p(end_pos.x, end_pos.y));
        img.runAction(cc.sequence(action, cc.callFunc(function() {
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
            if (this.army_arr[i].config.id == data.config.id)
            {
                index = i;
            }
        }
        var star_pos = { x: this.army_bg.x - 275 + (4 - index) * 137, y: 93 };
        var icon_id = Hero.getHeroAwakenIconId(data);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png", this, 10);
        img.setCascadeOpacityEnabled(true);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        icon_lv.setCascadeOpacityEnabled(true);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;
        if (data.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(icon_lv.x, img.height - 10, UiRes.icon_hire, img, 1);
        }

        // 获取完起始点后更新作战队伍
        this.army_index--;
        data.ischoosed = false;
        for (var i in this.army_arr)
        {
            if (this.army_arr[i].id == data.id)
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
            if (this.hero_arr[i]._hero.config.id == data.id)
            {
                obj = this.hero_arr[i];
            }
        }
        if (obj)
            end_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        else
            end_pos = { x: WINSIZE.width / 2, y: WINSIZE.height / 2 };

        var action = cc.moveTo(0.3, cc.p(end_pos.x, end_pos.y));
        var action1 = cc.fadeOut(0.15);
        img.runAction(action1);
        img.runAction(cc.sequence(action, cc.callFunc(function() {
            img.removeFromParent();
            img = null;
        }, this)));
    },

    // 战斗队伍忍者排序
    onArmySort: function() {
        this.army_arr.sort(function(a, b) {
            if (Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point"))
            {
                return 1;
            } else if (Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point"))
            {
                return -1;
            } else
            {
                return a.config.id - b.config.id;
            }
        });
    },


    // 设置防守阵容（占领）
    onSetDefTeam: function() {
        if (this.army_arr.length <= 0)
        {
            NumUnit.prompts(LANSTR.PkTeamSet_choosehero);
            return;
        }

        // 调整队伍时不刷新页面
        if (this._page != null)      // 占领
        {
            // 设置占领队伍
            EventDispatcher.shared().addListener(SVRCMD.DugTreasure, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DugTreasure);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                var vo = new PlunderVo(data.data["treasure"]);
                //vo.type = MineralData.TYPE_HOLD;

                EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this._page, vo]);

                var txt_0 = null;
                var txt_1 = null;
                var txt_2 = null;
                var icon_1 = null;
                var icon_2 = null;

                var node = cc.Node.create();
                node.anchorX = node.anchorY = 0.5;

                if (vo.types == MineralData.HOLD_CUN)
                {
                    txt_0 = NumUnit.initLabel(0, 60, node, 30, LANSTR.Mineral_holdcun);
                    txt_1 = NumUnit.initLabel(0, 20, node, 30, LANSTR.Mineral_everyhourget, null, null, 0, 0, 0);
                    icon_1 = NumUnit.initImage(txt_1.x + txt_1.getContentSize().width + 30, txt_1.y, UiRes.icon_gold, node);
                    icon_1.scale = 0.65;
                    txt_2 = NumUnit.initLabel(icon_1.x + 30, icon_1.y, node, 30, MineralData.getCunRes(vo.player_lv), null, null, 0, 0, 0);
                }
                else if (vo.types == MineralData.HOLD_GANG)
                {
                    txt_0 = NumUnit.initLabel(0, 60, node, 30, LANSTR.Mineral_holdgang);
                    txt_1 = NumUnit.initLabel(0, 20, node, 30, LANSTR.Mineral_everyhourget, null, null, 0, 0, 0);
                    icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 30, txt_1.y, "#item_1002.jpg", "#item_frame_2.png", node);
                    icon_1.scale = 0.4;
                    txt_2 = NumUnit.initLabel(icon_1.x + 30, icon_1.y, node, 30, MineralData.getGangRes(vo.player_lv), null, null, 0, 0, 0);
                }
                else if (vo.types == MineralData.HOLD_LIN)
                {
                    txt_0 = NumUnit.initLabel(0, 60, node, 30, LANSTR.Mineral_holdlin);
                    txt_1 = NumUnit.initLabel(0, 20, node, 30, LANSTR.Mineral_everyhourget, null, null, 0, 0, 0);
                    icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 30, txt_1.y, "#item_6001.jpg", "#item_frame_2.png", node);
                    icon_1.scale = 0.4;
                    txt_2 = NumUnit.initLabel(icon_1.x + 30, icon_1.y, node, 30, MineralData.getLinRes(vo.player_lv), null, null, 0, 0, 0);
                }

                icon_2 = NumUnit.initImage(txt_2.x + txt_2.getContentSize().width + 40, icon_1.y, UiRes.icon_money, node);
                icon_2.scale = 0.65;
                var txt_3 = NumUnit.initLabel(icon_2.x + 25, icon_2.y, node, 30, MineralData.getStone(), null, null, 0, 0, 0);


                var icon_3 = NumUnit.initImage(txt_3.x + txt_3.getContentSize().width + 40, icon_1.y, "#icon_money2.png", node);
                icon_3.scale = 0.65;
                NumUnit.initLabel(icon_3.x + 25, icon_3.y, node, 30, 1, null, null, 0, 0, 0);

                node.setContentSize(txt_1.getContentSize().width + txt_2.getContentSize().width + txt_3.getContentSize().width + 160 + 35, 80);
                txt_0.x = node.width / 2;
                NumUnit.promptsNode(node);

                this._parcent.removeFromParent();
                this.onClose();
            }, this);

            var str = "";
            for (var i in this.army_arr)
            {
                if (i == (this.army_arr.length - 1))
                    str += this.army_arr[i].id;
                else
                    str += this.army_arr[i].id + ",";
            }

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.DugTreasure, [this._hold, str]);
        }
        else        // 更改队伍
        {
            // 更改占领队伍
            EventDispatcher.shared().addListener(SVRCMD.ResetTreasureLinneup, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ResetTreasureLinneup);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    Loading.remove();
                    return;
                }

                Netty.shared().sendPackage(SVRCMD.PlayerTreasure, []);
            }, this);

            // 更新 所有防守的英雄
            EventDispatcher.shared().addListener(SVRCMD.PlayerTreasure, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerTreasure);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }
                MineralData.heros = [];
                var treasures = data.data["treasures"];
                for (var i in treasures)
                {
                    var vo = new PlunderVo(treasures[i]);
                    MineralData.heros = MineralData.heros.concat(vo.hero_ids);
                }

                this._parcent.removeFromParent();
                this.onClose();
            }, this);

            var str = "";
            for (var i in this.army_arr)
            {
                if (i == (this.army_arr.length - 1))
                    str += this.army_arr[i].id;
                else
                    str += this.army_arr[i].id + ",";
            }

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ResetTreasureLinneup, [this._data.id, str]);
        }
    },

    /**
     * 申请战斗
     */
    requestBattle: function() {
        SoundManager.playEffect(res.battleStartBgm);

        this.atkGroup = [];
        var heroids = [];
        var uid = 0;
        var hire_key = "";  // 佣兵
        // 我方阵容
        // sortByHeroId(this.army_arr)
        for (var i = 0; i < this.army_arr.length; i++)
        {
            var bu = new BattleUnit(this.army_arr[i], this.army_arr[i].maxhp, 0);
            bu.id = ++uid;
            this.atkGroup.push(bu);
            if (this.army_arr[i].id > Hero.Hire_ID_BASE)
            {  // 判断是否有佣兵
                hire_key = Math.floor(this.army_arr[i].id / Hero.Hire_ID_BASE) + "_" + this.army_arr[i].config.id;
                continue;
            }
            heroids.push(this.army_arr[i].config.id);
        }

        // 敌方阵容
        var defHeros = this._data.heros;
        this.allmonsters = [];
        this.bmlist = [];

        var bm = new BattleModle();
        bm.attackGroup = this.atkGroup;
        bm.attackGroupBackup = this.atkGroup.slice(0);
        for (var k = 0; k < defHeros.length; k++)
        {
            var mu = new BattleUnit(defHeros[k], defHeros[k].maxhp, 0);
            mu.id = ++uid;
            mu.isMonster = true;
            mu.isboss = false;
            bm.defenceGroup.push(mu);
            this.allmonsters.push(mu);
        }

        collectBattleModel(bm)
        this.bmlist.push(bm);

        EventDispatcher.shared().addListener(SVRCMD.BeforePlunderTreasure, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this.signCode = data.data["sign"];
            this.seed = data.data["seed"]
            this.bmlist[0].signCode = this.signCode;

            var str = "";
            for (var i in this.army_arr)
            {
                if (i == (this.army_arr.length - 1))
                    str += this.army_arr[i].id;
                else
                    str += this.army_arr[i].id + ",";
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateMineralArmy, [str]);

            this.onStart();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BeforePlunderTreasure, [this._data.player_id, this._data.id, heroids.join(","), hire_key]);
    },

    // 开始战斗
    onStart: function() {
        MineralData.PlunderData = this._data;
        MineralData.PlunderData.plunder_time = parseInt(Cache.getServerTime() / 1000);
        var bglist = Cache.mineBg;
        var resources = NumUnit.prepareLoadingRes(this.bmlist);
        resources = resources.concat(res_fight);
        resources = resources.concat(bglist);

        var _this = this;   // MAYBE LEAK
        Loading.loadRes(resources, function() {
            if (!checkBattleModel(_this.bmlist))
            {
                return
            }

            var fs = new FightScene();
            fs.setBattleData([bglist], _this.bmlist, _this.signCode, false, true, true, _this.seed);
            cc.director.runScene(fs);
        });
    },

    onExit: function() {
        for (var i = 0; i < this.hero_arr.length; i++)
        {
            this.hero_arr[i]._hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

