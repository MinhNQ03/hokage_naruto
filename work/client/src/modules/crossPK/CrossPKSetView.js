/**
 * Created by Administrator on 2014/12/8.
 *
 * "防守阵容调整界面"
 */
var CrossPKSetView = BaseLayer.extend({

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

    army_arr_1 : [],      // 准备战斗队伍一队
    army_arr_2 : [],      // 准备战斗队伍二队
    army_arr_3 : [],    // 准备战斗队伍三队
    army_arr_4 : [],    // 准备战斗队伍四队
    army_arr_5 : [],    // 准备战斗队伍五队
    army_arr_6 : [],    // 准备战斗队伍六队
    army_arr_7 : [],    // 准备战斗队伍七队

    army_index_1 : 0,     // 已进一队战斗队伍的个数
    army_index_2 : 0,     // 已进二队战斗队伍的个数
    army_index_3 : 0,   // 已进三队战斗队伍的个数
    army_index_4 : 0,     // 已进一队战斗队伍的个数
    army_index_5 : 0,     // 已进二队战斗队伍的个数
    army_index_6 : 0,   // 已进三队战斗队伍的个数
    army_index_7 : 0,   // 已进三队战斗队伍的个数

    // 按钮文字
    _team_1 : null,       // 1队
    _team_2 : null,       // 2队
    _team_3 : null,     // 3队
    _team_4 : null,       // 1队
    _team_5 : null,       // 2队
    _team_6 : null,     // 3队
    _team_7 : null,     // 3队



    _team_floor_1 : null,
    _team_floor_2 : null,
    _team_floor_3 : null,
    _team_floor_4 : null,
    _team_floor_5 : null,
    _team_floor_6 : null,
    _team_floor_7 : null,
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

        this.army_arr_1 = [];
        this.army_arr_2 = [];
        this.army_arr_3 = [];
        this.army_arr_4 = [];
        this.army_arr_5 = [];
        this.army_arr_6 = [];
        this.army_arr_7 = [];

        this._teamNum = def_id_arr.length

        for(var n = 0; n < this._teamNum; n++)
        {
            var army = def_id_arr[n]
            var index = n + 1

            // 初始化防守队伍
            if(!army) {
                if(n == 0)
                {
                    var arr = gameArmy.pk_def_str.split(",");
                    for(var i in arr) {
                        var id = Number(arr[i]);
                        for(var j in gamePlayer.getHeros) {
                            if(id == gamePlayer.getHeros[j].id)
                                this.army_arr_1.push(gamePlayer.getHeros[j]);
                        }
                    }
                }
                else
                {
                    this["army_arr_" + index] = []
                }

            } else {
                for(var i in army) {
                    for(var j in gamePlayer.getHeros) {
                        if(army[i] == gamePlayer.getHeros[j].id)
                            this["army_arr_" + index].push(gamePlayer.getHeros[j]);
                    }
                }
            }

        }

        // 初始化防守队伍

        for(var i = 0; i < this._teamNum; i++)
        {
            var index = i + 1
            if(this["army_arr_"+index].length > 5)
                this["army_arr_"+index]= [];
            this["army_index_" + index] = this["army_arr_"+index].length;
        }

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
        this.initTeamTab()

        // 回退按钮
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose);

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


    // 队伍标签
    initTeamTab : function()
    {
        var scroll_W = 200
        var itemH = 90
        var scroll_H = 430;
        var allowH = 50
        var tabgap = 1

        var all_itemH = (itemH + tabgap) * this._teamNum + (allowH+tabgap) * (this._teamNum -1)   // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0.5))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        var x = this.bg.x - this.bg.width/2-5;
        scrollView.setPosition(x, this.bg.y + (this._teamNum >= 3 ? -70 : 30));
        this.addChild(scrollView, 0);

        var posy = all_itemH  - itemH / 2
        for(var n = 0; n < this._teamNum; n++)
        {
            var index = n + 1
            var btn = NumUnit.initButtonUI(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
            btn.x = btn.getContentSize().width / 2 + 2
            btn.y = posy
            btn.tag = n

            var image = index          
            this["_team_floor_" + index] = NumUnit.initImage(btn.width/2, btn.height/2, ShadowRes["team_floor_" + image], btn);
            var teamOneString = cc.formatStr(LANSTR["CS_PK_SetView_team" + index], this["army_index_" + index])
            this["_team_" + index] = NumUnit.initLabelBlack(btn.width/2, btn.height/2, btn, 22, teamOneString);
            this["_team_floor_" + index].setVisible(n==0)

            scrollView.addChild(btn);

            //箭头
            posy = posy - tabgap - itemH
            NumUnit.initImage(btn.x, posy + 20, ShadowRes.next_arrows, scrollView);

            posy = posy - tabgap - allowH
        }

        this._scrollView = scrollView
    },

    updateScoll : function()
    {
        if(!this._scrollView) return
        var scroll_W = 200
        var itemH = 90
        var scroll_H = 380;
        var allowH = 50
        var tabgap = 1
        var all_itemH = (itemH + tabgap) * this._teamNum + (allowH+tabgap) * (this._teamNum -1)   // 全部 items 的总高度

        var offy = (itemH + tabgap +allowH) * (this._teamNum - 1 - this._select_team)
        offy = offy > (all_itemH - scroll_H) ? all_itemH - scroll_H : offy

        var onUpdate = function()
        {

            this._scrollView.getInnerContainer().setPosition(0, -offy)
        }

        this.scheduleOnce(onUpdate, 0.02);
    },


    chooseTeam : function (btn) {
        if(this._select_team == btn.tag)
            return;

        for(var n = 0; n < this._teamNum; n++)
        {
            var index = n + 1
            this["_team_floor_" + index].setVisible(false) 
        }

        this._select_team = btn.tag;
        this["_team_floor_" + (this._select_team+1)].setVisible(true)
        var str = (this._select_team + 1) == this._teamNum ? LANSTR.ShadowSetView_sure : LANSTR.ShadowSetView_next
        this._next_btn_txt.setString(str);

        this.initNinja();
        // 更新战斗队伍
        this.onArmySort();
        this.updateArmy();
    },

    onNextStep : function () {
        for(var n = 0; n < this._teamNum; n++)
        {
            var index = n + 1
            this["_team_floor_" + index].setVisible(false) 
        }

        if(this._select_team != this._teamNum - 1)
        {
            this._select_team = this._select_team + 1;
            this.initNinja();
            // 更新战斗队伍
            this.updateArmy();

            //this.updateScoll()

            var index = this._select_team + 1
            this["_team_floor_" + index].setVisible(true);


            if(this._select_team == this._teamNum - 1)
            {
                this._next_btn_txt.setString(LANSTR.ShadowSetView_sure);
            }
        }
        else
        {
            var index = this._select_team + 1
            this["_team_floor_" + index].setVisible(true);

            for(var n = 0; n < 1; n++)
            {
                var index = n + 1
                var army = this["army_arr_" + index]
                if(army.length <= 0)
                {
                    NumUnit.prompts(LANSTR["ShadowSetView_"+ index + "duimeiren"]);
                    return
                }
            }

            // 回到影之竞技场主界面
            var heroIdsList = []

            for(var n = 0; n < this._teamNum; n++)
            {
                heroIdsList[n] = ""
                var army_arr = this["army_arr_" + (n+1)]
                for(var i in army_arr) {
                    if(i == (army_arr.length-1))
                        heroIdsList[n] += army_arr[i].config.id;
                    else
                        heroIdsList[n] += army_arr[i].config.id + ",";
                }
            }


            EventDispatcher.shared().addListener(SVRCMD.CrossSetArenaLineup, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossSetArenaLineup);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return;
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateCrossShadowDef, heroIdsList);
                this.onClose();
            }, this);

            Loading.add();
            // J304: 1v1 chỉ 1 đội ⇒ đội 2 gửi rỗng (server bỏ qua, không lưu thành đội thứ 2).
            Netty.shared().sendPackage(SVRCMD.CrossSetArenaLineup, [2, heroIdsList[0], heroIdsList[1] || "", ""]);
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
            arr_getHero[i].isLimited = false;
            var index = this._select_team + 1
            for(var j in this["army_arr" +index])
            {
                if(arr_getHero[i].id == this["army_arr" +index][j].id) {
                    arr_getHero[i].ischoosed = true;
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
            var item = new CrossPKSetHeroItem(arr_getHero[j], this.army_arr_1, this.army_arr_2, this.army_arr_3, this.army_arr_4, this.army_arr_5, this.army_arr_6, this.army_arr_7, this._select_team, this._teamNum);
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

        var army_arr = this["army_arr_" + (this._select_team+1)]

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

        var index = this._select_team + 1
        army_arr = this["army_arr_" + index];
        //army_other_arr = this.army_arr_2.slice(0);

        if(index != 1 && !data.ischoosed){
            if(data.quality.quality <= Hero.QUALITY_LIUDAO){
                NumUnit.prompts(LANSTR.CS_PK_forbidden_tips);
                return
            }
        }

        for(var i = 0; i < this._teamNum; i++)
        {
            if(i != this._select_team)
            {
                var army = this["army_arr_"+(i+1)]
                for(var n in army) {
                    army_other_arr.push(army[n]);
                }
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

        if(this["army_index_" + index] >= 5)
        {
            if(index == 1)
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
            else
                NumUnit.prompts(LANSTR.CS_PK_SetView_onlyfive);
            return;
        }

        this["army_index_" + index]++;

       
        for(var i = 0; i < this._teamNum; i++)
        {
            var index = i + 1
            var teamOneString = cc.formatStr(LANSTR["CS_PK_SetView_team" + index], this["army_index_" + index]);
            this["_team_"+index].setString(teamOneString)
        }

        data.ischoosed = true;
        army_arr.push(data)

      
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

        var army_arr = this["army_arr_" + (this._select_team + 1)]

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
        var army_arr = this["army_arr_" + (this._select_team + 1)]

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
    
        for(var i in army_arr) {
            if (army_arr[i].id == data.id) {
                army_arr.splice(i, 1);
                this["army_index_"+(this._select_team + 1)]--;
            }
        }

        for(var i = 0; i < this._teamNum; i++)
        {
            var index1 = i + 1
            var teamOneString = cc.formatStr(LANSTR["CS_PK_SetView_team" + index1], this["army_index_" + index1]);
            this["_team_"+index1].setString(teamOneString)
        }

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
        var army_arr = this["army_arr_" + (this._select_team + 1)]
        army_arr.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
        });
    },

    onExit : function () {
        for(var i = 0; i < this.hero_arr.length; i++)
        {
            this.hero_arr[i]._hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListener(EventConst.chooseHero);
        this.army_arr_1 = [];
        this.army_arr_2 = [];
        this.army_arr_3 = [];
        this._super();
    }
});