/**
 * Created by Administrator on 2014/7/4.
 */

var PkTeamSet = BaseLayer.extend({

    size : null,
    bg : null,
    _data : null,
    _type : 0,

    _select : 0,            // 当前选中页签
    sprite_select : null,   // 页签选中时，加一层图在上面
    container : null,
    scrollView : null,      // 所有忍者列表
    armyScrollView : null,  // 准备战斗队伍列表
    gap : 30,               // 滚动条各元素间距
    iconHero : null,
    army_index : 0,         // 已进战斗队伍的个数

    army_bg : null,
    army_arr : null,        // 准备战斗队伍
    hero_arr : null,        // 所获得的hero(根据页签变化)

    _foeData:null,          // 敌方队伍
    _allPower:null,         // 总战斗力

//    tabName:["全部", "前排", "中排", "后排"],
    tabName:[],

    ctor : function (data, type, foeData) {
        this._super();
        this.size = cc.director.getWinSize();
        this._data = data;
        this._type = type;
        this._foeData = foeData;

        this.tabName.push(LANSTR.PkTeamSet_tabName01);
        this.tabName.push(LANSTR.PkTeamSet_tabName02);
        this.tabName.push(LANSTR.PkTeamSet_tabName03);
        this.tabName.push(LANSTR.PkTeamSet_tabName04);

        this.init_bg();
        this.initData();
        this.initNinja();   // 按类型显示忍者
        this.updateArmy();    // 显示准备战斗队伍

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data){
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg : function () {
        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = this.size.width/2 - 50;
        this.bg.y = this.size.height/2 + 80;
        this.addChild(this.bg);

        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(this.size.width/2 - 80, 40, MapRes.board_choosed, this);
        for(var j = 0; j < 5; j++) {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j*137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // 开始战斗按钮
        var start_btn = null;
        if(this._type == PkVo.TEAM_ATK) {
            start_btn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, this.onBattleBtnClick, this);
        } else if(this._type == PkVo.UNION_WAR) {
            start_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSetUnionTeam, this);
            NumUnit.initLabelYellow(start_btn.width/2, start_btn.height/2, start_btn, 24, LANSTR.PkTeamSet_sure);
        } else {
            start_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSetDefTeam, this);
            NumUnit.initLabelYellow(start_btn.width/2, start_btn.height/2, start_btn, 24, LANSTR.PkTeamSet_sure);
        }

        var menu_start = cc.Menu.create(start_btn);
        menu_start.x = this.size.width - 130;
        menu_start.y = 80;
        this.addChild(menu_start);

        // 总战斗力
        this._allPower = NumUnit.initLabel(menu_start.x, 150, this, Cache.languageConfig.PkTeamSet_powerSize, LANSTR.PkFoeDetial_power + "\n0");
        this._allPower.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        if(this._type == PkVo.TEAM_ATK)
            this._allPower.y = 160;

        // 页签
        var table_select = cc.Menu.create();
        for(var i = 0; i < MAPCONST.PK_EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width/2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height/2 - 85 * (i + 1);
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, Cache.languageConfig.PkTeamSet_labelSize, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0,0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select % 1000 + 1);
        // 页签上的文字
        this.sprite_select.txt = NumUnit.initLabelBlue(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.PkTeamSet_labelSize, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
        //英雄列表
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 370));
        this.scrollView.x = this.bg.x - this.scrollView.width/2;
        this.scrollView.y = this.scrollView.height/2 + 30;
        this.addChild(this.scrollView);
        //战斗队伍滚动条
        this.armyScrollView = ccui.ScrollView.create();
        this.armyScrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this.armyScrollView.setTouchEnabled(true);
        this.armyScrollView.setAnchorPoint(cc.p(0, 0));
        this.armyScrollView.setSize(cc.size(750, 180));
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width/2 + 30, this.army_bg.y - 35);
        var innerWidth = this.armyScrollView.width;
        var innerHeight = this.armyScrollView.height;
        this.armyScrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
        this.addChild(this.armyScrollView);
    },

    initData: function () {
        this.army_arr = [];
        this.army_index = 0;
        this._allHeroes = [];
        this._curHeroes = [];
        if(!this._data) return;
        var i, j;
        for(i in gamePlayer.getHeros) {     // 玩家己获得的英雄
            this._allHeroes.push(new FightHeroConfig(gamePlayer.getHeros[i]));
        }
        if(this._type == PkVo.TEAM_ATK)
        {
            for(i in this._data.atk_heros) {
                for(j in this._allHeroes) {
                    if(this._data.atk_heros[i].id == this._allHeroes[j].id) {
                        this._allHeroes[j].isChosen = true;
                        this.army_arr.push(this._allHeroes[j]);
                        break ;
                    }
                }
            }
        }
        else
        {
            for(i in this._data.def_heros) {
                for(j in this._allHeroes) {
                    if(this._data.def_heros[i].id == this._allHeroes[j].id) {
                        this._allHeroes[j].isChosen = true;
                        this.army_arr.push(this._allHeroes[j]);
                        break;
                    }
                }
            }
        }

        //如果下发数据有误设空
        if(this.army_arr.length > 5) {
            this.army_arr = [];
        }
        this.onArmySort();
        this.army_index = this.army_arr.length;
    },

    // 按类型显示忍者
    initNinja : function () {
        var i;
        this.hero_arr = [];
        this._curHeroes.length = 0;
        for(i in this._allHeroes) {     // 玩家自己的英雄
            if((this._select == Hero.TROOP_ALL) || (this._select == this._allHeroes[i].hero.type)) {
                this._curHeroes.push(this._allHeroes[i]);
            }
        }

        this.onSortHero(this._curHeroes);
        this.scrollView.removeAllChildren(); // 切换页签时先删除之前的
        var innerWidth = this.scrollView.width;
        var innerHeight = (parseInt(this._curHeroes.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));
        for(var j = 0; j < this._curHeroes.length; j++)
        {
            var item = new FightEmbattleHeroItem(this._curHeroes[j]);
            var posX = innerWidth/2 - (item.width + this.gap) * (2 - j%5);
            var posY = this.scrollView.getInnerContainerSize().height - item.height/2 - (item.height + this.gap) * parseInt(j/5) - this.gap/2;
            item.setPosition(cc.p(posX, posY));
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);
        }
    },

    // 英雄按先品质、后等级、最后id排列
    onSortHero : function(arr) {
        arr.sort(function(a, b){
            if(a.quality < b.quality)
                return 1;
            else if(a.quality > b.quality)
                return -1;
            else
            {
                if(a.level < b.level)
                    return 1;
                else if(a.level > b.level)
                    return -1;
                else
                {
                    if(a.hero.id < b.hero.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        return arr;
    },

    /**
     * 战斗按钮点击
     */
    onBattleBtnClick: function () {
        var _this = this;
        var len = this.army_arr.length;
        if(len == 0){
            NumUnit.prompts(LANSTR.PkTeamSet_choosehero);
        } else if(len < 5 && len > 0) {
            NumUnit.confirm(LANSTR.PkTeamSet_isgoon, function(){
                Loading.add(LANSTR.Loading_txt2, 0.1);
                _this.scheduleOnce(_this.goToPk, 0.2);  // 防卡
            });
        } else {
            Loading.add(LANSTR.Loading_txt2, 0.1);
            _this.scheduleOnce(_this.goToPk, 0.2);      // 防卡
        }
    },

    // 选择页签
    onTableSelect:function(btn) {
        if(this._select == btn.tag)
            return ;
        this._select = btn.tag;
        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select + 1);
        this.sprite_select.txt.setString(this.tabName[this._select]);
    },

    // 更新战斗队伍
    updateArmy : function () {
        this.armyScrollView.removeAllChildren();
        var power = 0;
        for(var i = 0; i < this.army_arr.length; i++)
        {
            var frame = this.getChildByTag(1000 + i);
            var item =  new EmbattleHeroItemRender();
            item.setData(this.army_arr[i]);
            item.setAnchorPoint(cc.p(0,0.5));
            item.x = 8 + (4-i) * 137;
            item.y = this.armyScrollView.height / 2;
            this.armyScrollView.addChild(item);
            power += this.army_arr[i].origin.getPower();
        }
        this._allPower.setString(LANSTR.PkFoeDetial_power + "\n" + power);
    },

    // 选择忍者
    onChooseHero : function (data) {

        for(var i in this.army_arr)
        {
            if(this.army_arr[i].id == data.hero.id)    // 选择相同忍者
            {
                // 从战斗队伍飞到选择区域
                this.flyBackEffect(data);
                return;
            }
        }

        if(this.army_index >= 5)   // 战斗队伍已满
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
    enterArmyEffect : function(data) {
        // 计算出起始点
        var obj = null;
        for(var i in this.hero_arr) {
            if(data.id == this.hero_arr[i]._data.id){
                obj = this.hero_arr[i];
            }
        }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getIconByHeroIdNQuality(data.hero.id, data.quality);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;

        var index = null;
        for(var i in this.army_arr) {
            if(this.army_arr[i].hero.id == data.hero.id) {
                index = i;
            }
        }

        // 计算出终点
        var _this = this;
        var end_pos = {x:this.army_bg.x - 275 + (4 - parseInt(index))*137, y:93};
        var action = cc.MoveTo.create(0.15, cc.p(end_pos.x, end_pos.y));
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function(){
            img.removeFromParent();
            img = null;

            _this.updateArmy();
//            EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
        }, this)));
    },

    // 从战斗队伍飞到选择区域
    flyBackEffect : function(data) {
        // 起始点
        var index = null;
        for(var i in this.army_arr) {
            if(this.army_arr[i].id == data.id) {
                index = i;
            }
        }
        var star_pos = {x:this.army_bg.x - 275 + (4 - parseInt(index))*137, y:93};
        var icon_id = Hero.getIconByHeroIdNQuality(data.hero.id,  data.quality);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality + ".png", this, 10);
        img.setCascadeOpacityEnabled(true);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        icon_lv.setCascadeOpacityEnabled(true);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;

        // 获取完起始点后更新作战队伍
        this.army_index--;
        data.isChosen = false;
        for(var i in this.army_arr) {
            if (this.army_arr[i].hero.id == data.hero.id) {
                this.army_arr.splice(i, 1);
            }
        }
        this.onArmySort();
        this.updateArmy();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);

        // 终点
        var obj = null;
        var end_pos = null;
        for(var i in this.hero_arr) {
            if(this.hero_arr[i]._data.hero.id == data.hero.id) {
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
        this.army_arr.sort(function(a, b){
            if(Config.skill[a.hero.id].getValByKey("target_point") > Config.skill[b.hero.id].getValByKey("target_point")){
                return 1;
            }else if(Config.skill[a.hero.id].getValByKey("target_point") < Config.skill[b.hero.id].getValByKey("target_point")){
                return -1;
            }else{
                return a.hero.id - b.hero.id;
            }
        });
    },


    // 设置防守阵容
    onSetDefTeam:function() {
        if(this.army_arr.length <= 0) {
            NumUnit.prompts(LANSTR.PkTeamSet_setarmy);
            return ;
        }
        var str = "";
        this._data.def_heros = [];
        for(var i in this.army_arr)
        {
            if(i == (this.army_arr.length-1))
                str += this.army_arr[i].id;
            else {
                str += this.army_arr[i].id + ",";
            }
            this._data.def_heros.push(this.army_arr[i].origin);
        }

        EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [str]);
        this.onClose();
    },

    // 设置公会战防守阵容
    onSetUnionTeam:function() {
        Loading.add();
        if(this.army_arr.length <= 0) {
            Loading.remove();
            NumUnit.prompts(LANSTR.PkTeamSet_setarmy);
            return ;
        }
        var str = "";
        this._data.def_heros = [];
        for(var i in this.army_arr)
        {
            if(i == (this.army_arr.length-1))
                str += this.army_arr[i].id;
            else {
                str += this.army_arr[i].id + ",";
            }
            this._data.def_heros.push(this.army_arr[i].origin);
        }

        EventDispatcher.shared().dispatchEvent(EventConst.updateUnionWarArmy, [str]);

        // 设置公会战队伍
        EventDispatcher.shared().addListener(SVRCMD.SetGroupFightLineup, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetGroupFightLineup);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.onClose();
        }, this);

        Netty.shared().sendPackage(SVRCMD.SetGroupFightLineup, [str]);
    },

    // 开始PK
    goToPk:function() {
        var goPk = function(skipReply) {
            if (this._arenaFightPending) return;
            if(this.army_arr.length > 5) {
                Loading.remove();
                NumUnit.prompts(LANSTR.PkView_teammore);
                return ;
            }
            SoundManager.playEffect(res.battleStartBgm);

            var str = "";
            for(var i in this.army_arr)
            {
                if(i == (this.army_arr.length-1))
                    str += this.army_arr[i].id;
                else
                    str += this.army_arr[i].id + ",";
            }
            Netty.shared().sendPackage(SVRCMD.SetArenaLineup, [PkVo.TEAM_ATK, str]);    // 设置默认战斗队伍

            this._arenaFightPending = true;
            var requestId = String(Date.now()) + "_" + Math.random();
            this._arenaFightCancel = null;
            var requestActive = true;
            var timeout = function() {
                if (!requestActive) return;
                requestActive = false;
                this._arenaFightPending = false;
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ArenaFight);
                Loading.remove();
                NumUnit.prompts(LANSTR.Netty_fail);
            }.bind(this);
            this._arenaFightCancel = function() {
                requestActive = false;
                if (this.unschedule) this.unschedule(timeout);
            }.bind(this);
            if (this.scheduleOnce) this.scheduleOnce(timeout, 120);
            EventDispatcher.shared().addListener(SVRCMD.ArenaFight, function(cmd, data) {
                var replyId = (data.data && data.data.arena_request_id) || (data.error && data.error.arena_request_id);
                if (!requestActive || (replyId && replyId !== requestId)) return;
                requestActive = false;
                this._arenaFightPending = false;
                this._arenaFightCancel = null;
                if (this.unschedule) this.unschedule(timeout);
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ArenaFight);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                if (data.data.skipReply) {
                    // 跳过录像，显示战斗结果
                    var self = this
                    var callback = function() {
                        self.onClose()
                        EventDispatcher.shared().dispatchEvent(EventConst.skipReplyClose, []);
                    }

                    var fightEnd = new FightResult(callback);
                    fightEnd.refreshView(data.data.isWin == 1);
                    cc.director.getRunningScene().addChild(fightEnd, 2);
                } else if (data.data.local_fight) {
                    // #117: server không có engine mô phỏng nên KHÔNG sinh được replay. Nó cấp đội thủ
                    // (`def_heros`) + hạt giống; client CHẠY TRẬN THẬT như PvE rồi báo kết quả qua
                    // ArenaFightReport (FightScene.onBattleEnd khi bm.arenaFoeId). Không giả replay:
                    // đội hình lấy của hai bên, kết quả do chính trận đấu quyết định.
                    var parseFoeHeros = function(raw) {
                        var list = raw;
                        if (typeof list === "string" && list.length > 0) {
                            try { list = JSON.parse(list); } catch (e) { list = []; }
                        }
                        if (!Array.isArray(list)) return [];
                        var out = [];
                        for (var i = 0; i < list.length; i++) {
                            var rec = list[i];
                            if (!rec) continue;
                            var hid = rec.hero_id || rec.id;
                            if (!hid || !Config.hero || !Config.hero[hid]) return [];
                            var hero = new Hero(Config.hero[hid]);
                            hero.initUpdate(rec);
                            Hero.applyFoeGems(hero, rec);
                            // HERO_HAD để BattleUnit giải nén chỉ số (hp/atk/def nằm trong `micol` nên
                            // bản ghi đã qua initUpdate là chuỗi nén — chính PvE cũng đi qua đường này).
                            hero.status = Hero.HERO_HAD;
                            out.push(hero);
                        }
                        return out;
                    };
                    var defHeros = parseFoeHeros(data.data.def_heros);
                    var localBm = new BattleModle();
                    var uid = 0;
                    var atkGroup = [];
                    var badUnits = false;
                    for (var i = 0; i < this.army_arr.length; i++) {
                        var hero = this.army_arr[i].origin || this.army_arr[i];
                        if (!hero) { badUnits = true; break; }
                        var bu = new BattleUnit(hero, hero.maxhp, 0);
                        // Đơn vị 0 máu = bản ghi hỏng ⇒ KHÔNG dựng một trận sai (báo như dữ liệu trận hỏng).
                        if (!(bu.getMaxHp() > 0)) { badUnits = true; break; }
                        bu.id = ++uid;
                        atkGroup.push(bu);
                    }
                    localBm.attackGroup = atkGroup;
                    localBm.attackGroupBackup = atkGroup.slice(0);
                    for (var k = 0; k < defHeros.length; k++) {
                        var mu = new BattleUnit(defHeros[k], defHeros[k].maxhp, 0);
                        if (!(mu.getMaxHp() > 0)) { badUnits = true; break; }
                        mu.id = ++uid;
                        mu.isMonster = false;
                        mu.isboss = false;
                        localBm.defenceGroup.push(mu);
                    }
                    if (badUnits || !atkGroup.length || !defHeros.length) {
                        NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                        return;
                    }
                    localBm.atk_name = gamePlayer.team_name;
                    localBm.atk_lv = gamePlayer.team_lv;
                    localBm.def_name = String(data.data.def_name || this._foeData.player_name || "");
                    localBm.def_lv = Number(data.data.def_lv) || this._foeData.player_lv || 1;
                    localBm.isAttackAvatar = true;
                    localBm.arenaFoeId = Number(this._foeData.fighter_id);
                    localBm.arenaSeed = Number(data.data.seed) || 0;
                    localBm.arenaSettled = false;
                    // T45d: server tự chốt kết quả (mô phỏng nền) ⇒ thoát giữa trận KHÔNG mô phỏng nốt/không báo; hết trận tự nhiên vẫn báo như cũ.
                    localBm.serverSettle = Number(data.data.server_settle) === 1;
                    collectBattleModel(localBm);
                    var bmlist = [localBm];
                    var bg = Cache.pkBg || "res/background/bg_1001.jpg";
                    var resources = NumUnit.prepareLoadingRes(bmlist).concat(res_fight).concat([bg]);
                    Loading.loadRes(resources, function () {
                        if (!checkBattleModel(bmlist)) {
                            Loading.remove();
                            return;
                        }
                        var fs = new FightScene();
                        // lock = true: đội tự đánh (PkExplain_pkintro3 điều 1); firstplay = true: trận
                        // THẬT ⇒ onBattleEnd báo ArenaFightReport rồi mở bảng kết quả.
                        fs.setBattleData([bg], bmlist, "", true, true, true, Number(data.data.seed) || 0);
                        cc.director.runScene(fs);
                    });
                } else {
                    var bm;
                    try {
                        var replay = getVideoBattleRecData(data.data.fight_data);
                        if (!replay || typeof replay.bm !== "string" || typeof replay.result !== "boolean" || replay.seed !== data.data.seed || replay.arena_protocol !== 2 || !(replay.maxframetime > 0)) throw new Error("Invalid Arena replay");
                        bm = BattleModle.getModleFromString(replay.bm.split(","));
                        bm.replaydata = new ReplayData(bm);
                        bm.replaydata.data = replay;
                        bm.result = replay.result;
                        bm.atk_name = gamePlayer.team_name;
                        bm.atk_lv = gamePlayer.team_lv;
                        bm.def_name = this._foeData.player_name;
                        bm.def_lv = this._foeData.player_lv;
                        bm.isAttackAvatar = true;
                        bm.arenaFoeId = this._foeData.fighter_id;
                        bm.arenaSeed = replay.seed;
                        bm.arenaSettled = data.data.settled === true;
                        bm.arenaReward = data.data.reward || {};
                        bm.resetForReplay();
                    } catch (e) {
                        NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                        return;
                    }
                    var bg = Cache.pkBg || "res/background/bg_1001.jpg";
                    var resources = NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]);
                    Loading.loadRes(resources, function () {
                        var scene = new ReplayScene();
                        scene.setReplayData(bg, bm, true, []);
                        cc.director.runScene(scene);
                    });
                }
            }, this);
            // J479: trận thoát trước còn chạy nền ⇒ chạy xong + báo Report TRƯỚC (server chốt trận cũ bằng kết quả của nó khi có trận mới).
            try { if (typeof ArenaRunout !== "undefined") ArenaRunout.flush(); } catch (e) { cc.log("ArenaRunout.flush: " + e); }
            Netty.shared().sendPackage(SVRCMD.ArenaFight, [this._foeData.fighter_id, "FIGHT_SCENE", str, 2, requestId]);
        }.bind(this)

        // NumUnit.confirm("Skip battle show?\n(Be added to the battle record)", function() {
        //     goPk(true)
        // }, true, function() {
        //     goPk(false)
        // })

        goPk(false)
    },

    onExit : function () {
        if (this._arenaFightCancel) {
            this._arenaFightCancel();
            this._arenaFightPending = false;
            this._arenaFightCancel = null;
            Loading.remove();
        }
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

