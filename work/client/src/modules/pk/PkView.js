/**
 * Created by Administrator on 2014/7/3.
 */

var PkView = BaseLayer.extend({

    _bg:null,
    _targe:null,
    _myPkData:null,
    _good:null,     // 购买次数对应的钻石数
    _foeItem:null,
    _foeData:null,      // 敌方信息 data
    _def_team:null,     // 防守阵容 img
    _def_menu:null,     // 防守阵容 btn_menu

    _txt_rank_my:null,  // 我的排名
    _txt_power:null,    // 战斗力文本
    isCooling:false,    // 冷却中

    _txt_remain:null,       // 剩余次数文字
    _txt_times:null,        // 挑战次数文本
    _txt_time_cold:null,    // 冷却时间文本
    _txt_pk_again:null,     // 可再次挑战
    _img_stone_clear:null,  // 宝石图－重置
    _txt_stone_clear:null,  // 宝石花费－重置
    _btn_clear:null,        // 重置按钮

    _txt_buy:null,          // 花费文字
    _img_stone_buy:null,    // 宝石图－购买
    _txt_stone_cost:null,   // 宝石花费－购买
    _txt_times_buy:null,    // 购买次数
    _btn_buy:null,          // 购买按钮

    ctor:function(targe) {
        this.onEase = false;
        this._super();

        this._targe = targe;
        this._foeItem = [];
        this._foeData = [];
        this._def_team = [];
        MAINSCENE.currentViewStatus = MAINSCENE.PK_VIEW;
    },

    addRes:function() {
        // The view uses intro_bg from fight_map_main; load it explicitly rather
        // than relying on whichever screen happened to register this atlas.
        this._super(res_pk.concat([res.Fight_map_main_plist, res.Fight_map_main_png]));
    },

    initLayer:function() {
        this._super();
        var _this = this;

        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 20, MapRes.Map_fightgo_bg, this);
        NumUnit.initImage(bg.width/2, bg.height - 170, MapRes.intro_bg, bg, 1);
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose, 3);

        // 获取竞技场个人信息
        EventDispatcher.shared().addListener(SVRCMD.ArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PkView, SVRCMD.ArenaInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            _this._myPkData = new PkVo(data.data["rank"]);
            _this._myPkData.lastFightTime = data.data["lastFightTime"];
            _this._myPkData.fightCount = data.data["fightCount"];

            // 第一次进PK, 没有防守阵容
            if(_this._myPkData.def_heros.length <= 0 && gameArmy.common_str) {   // T307: trình duyệt mới không có đội hình ⇒ không gửi đội rỗng
                EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [gameArmy.common_str]);
                gameArmy.pk_def_str = gameArmy.common_str;

                var arr = gameArmy.common_str.split(",");
                for(var i in arr)
                {
                    var id = Number(arr[i]);
                    for(var j in gamePlayer.getHeros)
                    {
                        if(id == gamePlayer.getHeros[j].id)
                            _this._myPkData.def_heros.push(gamePlayer.getHeros[j]);
                    }
                }
                EventDispatcher.shared().dispatchEvent(EventConst.redMarkHonor);    // 更新PK排名成就
            }

            Netty.shared().sendPackage(SVRCMD.MatchFighters, []);
        }, Delgate.delgate_PkView);

        // 获取对手
        EventDispatcher.shared().addListener(SVRCMD.MatchFighters, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PkView, SVRCMD.MatchFighters);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            _this._foeData = [];

            for(var i in data.data) {
                if(!data.data[i])
                    continue;
                var pkVo = new PkVo(data.data[i]);
                pkVo.rank = parseInt(i);
                _this._foeData.push(pkVo);
            }

            // 排序
            _this._foeData.sort(function(foe_1,foe_2) {
                if(foe_1.rank < foe_2.rank) {
                    return -1;
                } else {
                    return 1;
                }
            });

            _this.initBg();
            _this.updateDefTeam();
            _this.updateFoeData();

            _this.isCooling = false;
            if(_this._myPkData.fightCount < PkView.DAILY_FIGHTS && _this._myPkData.lastFightTime > 0) {
                var allTime = (Cache.getServerTime() - _this._myPkData.lastFightTime * 1000) / 1000;
                if(PkView.TIME_COLD > 0 && allTime < PkView.TIME_COLD) {
                    _this.isCooling = true;
                    _this.schedule(_this.timeRunning, 1.0);
                }
            } else {
                _this._txt_times[0].setString(PkView.DAILY_FIGHTS - _this._myPkData.fightCount);
                _this._txt_time_cold.visible = false;
                _this._txt_pk_again.visible = false;
                _this._img_stone_clear.visible = false;
                _this._txt_stone_clear.visible = false;
                _this._btn_clear.visible = false;

                //_this._txt_remain.setString("今日次数已用完");
            }

            // 获取购买次数
            _this.updateBuyTimes();

            // 更新防守队伍
            EventDispatcher.shared().addListener(EventConst.updateDefTeam, function() {
                _this.updateDefTeam();
            }, Delgate.delgate_PkView);

            // 跳过战斗播放
            EventDispatcher.shared().addListener(EventConst.skipReplyClose, function() {
                // 重新打开界面
                _this.onClose();

                if (_this._targe) {
                    _this._targe.goPkArea();
                }

            }, Delgate.delgate_PkView);

        }, Delgate.delgate_PkView);


        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ArenaInfo, []);
    },

    // 获取购买次数
    updateBuyTimes:function() {
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(data.data.key != "PLAYER_GOODS2_COUNT_ID_3001") return;
            EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PkView, SVRCMD.DailyGet);

            var count = data.data["value"];

            _this._good = Config.goods2[ConfigGoods2.ID_PK_BUY][count + 1];
            if (!_this._good)
                _this._good = Config.goods2[ConfigGoods2.ID_PK_BUY][count];

            _this._txt_stone_cost.setString(_this._good.price);

            // 购买次数用完，不显示
            if(gamePlayer.vip_lv + 1 <= count) {
                _this._txt_buy.visible = false;
                _this._img_stone_buy.visible = false;
                _this._txt_stone_cost.visible = false;
                _this._txt_times_buy.visible = false;
                _this._btn_buy.visible = false;
            } else if(_this._myPkData.fightCount >= PkView.DAILY_FIGHTS){
                _this._txt_buy.visible = true;
                _this._img_stone_buy.visible = true;
                _this._txt_stone_cost.visible = true;
                _this._txt_times_buy.visible = true;
                _this._btn_buy.visible = true;
            }
        }, Delgate.delgate_PkView);

        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_3001"]);
    },

    initBg:function() {

        var txt_def_team = NumUnit.initImage(25, this._bg.height - 70, resPlist.txt_def_team, this._bg, 2, 0);                  // 防守阵容
        var txt_rank_my = NumUnit.initImage(txt_def_team.x, this._bg.height - 170, resPlist.txt_rank_my, this._bg, 2, 0);       // 我的排名

        this._txt_rank_my = NumUnit.initLabelBMF(txt_rank_my.x + 100, txt_rank_my.y+15, this._bg, 24, this._myPkData.rank, font.font_rank_fnt, 0);
        this._txt_rank_my.setLocalZOrder(2);
        if(this._myPkData.rank < 1000)
            this._txt_rank_my.x = txt_rank_my.x + 120;

        var txt_power = NumUnit.initImage(this._bg.width - 180, this._bg.height - 40, resPlist.txt_fight_count, this._bg, 2,0);   // 战斗力
        this._txt_power = NumUnit.initLabel(txt_power.x + txt_power.width + 3, txt_power.y-1, this._bg, 28, "0", null,null,0,0,0);

        this._txt_remain = NumUnit.initImage(120, 290, resPlist.txt_last_time, this._bg);        // 今日剩余次数
        this._txt_times = NumUnit.initLabelTwoColor(this._txt_remain.x - 15, this._txt_remain.y - 60, this._bg, 26, (PkView.DAILY_FIGHTS - this._myPkData.fightCount), cc.color.WHITE, "/" + PkView.DAILY_FIGHTS, cc.color.WHITE);
        this._txt_time_cold = NumUnit.initLabel(this._txt_remain.x, this._txt_remain.y - 70, this._bg, 22, LANSTR.PkView_10after, cc.color.RED);
        this._txt_pk_again = NumUnit.initLabel(this._txt_remain.x, this._txt_remain.y - 100, this._bg, 22, LANSTR.PkView_pkagain, cc.color.WHITE);
        this._img_stone_clear = NumUnit.initImage(70, 140, UiRes.icon_money, this._bg);
        this._img_stone_clear.scaleX = this._img_stone_clear.scaleY = 0.6;
        this._txt_stone_clear = NumUnit.initLabel(95, 140, this._bg, 22, ConfigGlobalVar.ARENA_CD_COST_STONE, null, null, 0,0,0);
        this._btn_clear = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onClear, this);
        this._btn_clear.setPosition(170, 140);
        NumUnit.initLabelYellow(this._btn_clear.width/2, this._btn_clear.height/2, this._btn_clear, 26, LANSTR.PkView_chongzhi);
        this._btn_clear.scaleX = this._btn_clear.scaleY = 0.7;

        this._txt_time_cold.visible = false;
        this._txt_pk_again.visible = false;
        this._img_stone_clear.visible = false;
        this._txt_stone_clear.visible = false;
        this._btn_clear.visible = false;

        this._txt_buy = NumUnit.initLabel(80, 210, this._bg, 22, LANSTR.PkView_cost);
        this._img_stone_buy = NumUnit.initImage(125, this._txt_buy.y, UiRes.icon_money, this._bg);
        this._img_stone_buy.scaleX = this._img_stone_buy.scaleY = 0.5;
        this._txt_stone_cost = NumUnit.initLabel(150, this._txt_buy.y, this._bg, 22, "", null, null, 0,0,0);
        this._txt_times_buy = NumUnit.initLabel(this._txt_remain.x, this._txt_buy.y - 30, this._bg, 22, LANSTR.PkView_5timesbuy);
        this._btn_buy = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onBuy, this);
        this._btn_buy.setPosition(this._txt_remain.x, this._txt_buy.y - 70);
        NumUnit.initLabelYellow(this._btn_buy.width/2, this._btn_buy.height/2, this._btn_buy, 26, LANSTR.PkView_buy);
        this._btn_buy.scaleX = this._btn_buy.scaleY = 0.7;

        this._txt_buy.visible = false;
        this._img_stone_buy.visible = false;
        this._txt_stone_cost.visible = false;
        this._txt_times_buy.visible = false;
        this._btn_buy.visible = false;

        var btn_change = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, this.onChange, this);
        btn_change.setPosition(120, 75);
        NumUnit.initLabelYellow(btn_change.width/2, btn_change.height/2, btn_change, 24, LANSTR.PkView_change);
        if(this._myPkData.rank <= 4) {
            btn_change.setEnabled(false);
        }

        var btn_team_change = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onTeamChange, this);
        btn_team_change.setPosition(this._bg.width - 100, this._bg.height - 100);
        NumUnit.initLabelYellow(btn_team_change.width/2, btn_team_change.height/2, btn_team_change, 24, LANSTR.PkView_tiaozheng);

        var btn_explain = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        btn_explain.setPosition(405, txt_rank_my.y);
        NumUnit.initLabelWithStrParser(btn_explain.width/2, btn_explain.height/2, btn_explain,LANSTR.PkView_explain,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_rank = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onPkRank, this);
        btn_rank.setPosition(btn_explain.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_rank.width/2, btn_rank.height/2, btn_rank,LANSTR.PkView_rank,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_fight_notes = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onFightNotes, this);
        btn_fight_notes.setPosition(btn_rank.x + 130, btn_explain.y);
        NumUnit.initLabelWithStrParser(btn_fight_notes.width/2, btn_fight_notes.height/2, btn_fight_notes,LANSTR.PkView_notes,null,null, null,null, null,null,null, gameColor.btn_yellow,3);

        var btn_exchange = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSHop, this);
        btn_exchange.setPosition(btn_fight_notes.x + 160, btn_explain.y);
        NumUnit.initLabelYellow(btn_exchange.width/2, btn_exchange.height/2, btn_exchange, 24, LANSTR.PkView_exchange);

        var menu = cc.Menu.create(btn_change, btn_team_change, btn_explain, btn_rank, btn_fight_notes, btn_exchange, this._btn_clear, this._btn_buy);
        menu.setPosition(0,0);
        this._bg.addChild(menu, 3);

        if(gamePlayer.team_name == null || gamePlayer.team_name == "") {
            var layer = new CreateRoleView();
            this.addChild(layer, 100);
        }
    },

    // 获取玩家信息
    getPlayerInfo:function() {
        EventDispatcher.shared().addListener(SVRCMD.ArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this._myPkData = new PkVo(data.data["rank"]);
            this._myPkData.lastFightTime = data.data["lastFightTime"];
            this._myPkData.fightCount = data.data["fightCount"];

            this.unschedule(this.timeRunning);

            //this._txt_remain.setString("今日剩余次数：");
            this._txt_times[0].setString(PkView.DAILY_FIGHTS - this._myPkData.fightCount);
            this._txt_rank_my.setString(this._myPkData.rank);

            this._txt_times[0].visible = true;
            this._txt_times[1].visible = true;

            this._txt_time_cold.visible = false;
            this._txt_pk_again.visible = false;
            this._img_stone_clear.visible = false;
            this._txt_stone_clear.visible = false;
            this._btn_clear.visible = false;

            this._txt_buy.visible = false;
            this._img_stone_buy.visible = false;
            this._txt_stone_cost.visible = false;
            this._txt_times_buy.visible = false;
            this._btn_buy.visible = false;


            this.isCooling = false;
            if(this._myPkData.fightCount < PkView.DAILY_FIGHTS && this._myPkData.lastFightTime > 0) {
                var allTime = (Cache.getServerTime() - this._myPkData.lastFightTime * 1000) / 1000;
                if(PkView.TIME_COLD > 0 && allTime < PkView.TIME_COLD) {
                    this.isCooling = true;
                    this.schedule(this.timeRunning, 1.0);
                }
            } else {
                this._txt_times[0].setString(PkView.DAILY_FIGHTS - this._myPkData.fightCount);
                this._txt_time_cold.visible = false;
                this._txt_pk_again.visible = false;
                this._img_stone_clear.visible = false;
                this._txt_stone_clear.visible = false;
                this._btn_clear.visible = false;

                //this._txt_remain.setString("今日次数已用完");
                this.updateBuyTimes();
            }

            if(this._myPkData.def_heros.length <= 0 && gameArmy.common_str) {   // T307
                EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [gameArmy.common_str]);
                var arr = gameArmy.common_str.split(",");
                for(var i in arr)
                {
                    var id = Number(arr[i]);
                    for(var j in gamePlayer.getHeros)
                    {
                        if(id == gamePlayer.getHeros[j].id)
                            this._myPkData.def_heros.push(gamePlayer.getHeros[i]);
                    }
                }
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ArenaInfo, []);
    },

    // 更新防守阵容
    updateDefTeam:function() {
        var myTeam = this._myPkData.def_heros;


        // 排序
        //myTeam.sort(function(hero_1,hero_2) {
        //    if(hero_1.quality.quality > hero_2.quality.quality) {
        //        return -1;
        //    } else if(hero_1.quality.quality == hero_2.quality.quality) {
        //        return hero_1.level < hero_2.level ? 1 : -1;
        //    } else {
        //        return 1;
        //    }
        //});
        myTeam.sort(function(a, b){
            if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                return -1;
            }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                return 1;
            }else{
                return b.config.id - a.config.id;
            }
        });

        for(var j in this._def_team) {
            if (this._def_team[j]) this._def_team[j].removeFromParent();
        }

        this._def_team = [];

        if(this._def_menu) {
            this._def_menu.removeFromParent();
            this._def_menu = null;
        }

        this._def_menu = cc.Menu.create();
        this._def_menu.setPosition(0,0);

        for(var i = 0; i < 5; i++) {
            if (!myTeam[i]) {
                this._def_team[i] = null;   // T307 (người dùng 19/11): ô thủ trống không vẽ khung gạch kuang_ninja
                continue;
            }
            var icon_id = Hero.getHeroAwakenIconId(myTeam[i]);
            this._def_team[i] = NumUnit.initImage(200 + i*122, this._bg.height - 75, "#head_" + icon_id + ".jpg", this._bg);
            var frame = new cc.MenuItemImage("#head_quality_" + myTeam[i].quality.quality + ".png", "#head_quality_" + myTeam[i].quality.quality + ".png", this.onTeamChange, this);
            frame.setPosition(this._def_team[i].x, this._def_team[i].y);
            this._def_menu.addChild(frame);
        }
        this._bg.addChild(this._def_menu, 1);

        this._txt_power.setString(this.getPower(myTeam));
    },

    // 更新 敌方数据
    updateFoeData:function() {
        for(var i = 0; i < 3; i++) {
            if(this._foeItem[i]) {
                this._foeItem[i].removeFromParent();
                this._foeItem[i] = null;
            }
            if(this._foeData[i]) {
                this._foeItem[i] = new PkFoeItemRender(this, this._targe, this._foeData[i], this._myPkData);
                this._foeItem[i].setPosition(340 + i*235, 180);
                this._bg.addChild(this._foeItem[i]);
            }
        }
    },

    // 换一批
    onChange:function() {
        EventDispatcher.shared().addListener(SVRCMD.MatchFighters, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.MatchFighters);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._foeData = [];
            for(var i in data.data) {
                if(!data.data[i])
                    continue;
                var pkVo = new PkVo(data.data[i]);
                pkVo.rank = parseInt(i);
                this._foeData.push(pkVo);
            }

            // 排序
            this._foeData.sort(function(foe_1,foe_2) {
                if(foe_1.rank < foe_2.rank) {
                    return -1;
                } else {
                    return 1;
                }
            });

            this.updateFoeData();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.MatchFighters, []);
    },

    // 说明
    onExplain:function() {
        var explain = new PkExplain(this._myPkData.rank);
        this._targe.addChild(explain, 20);
    },

    // 兑换奖励
    onSHop:function() {
        var shop = new ShopNinja(ShopType.SHOP_PK, ConfigGoods2.ID_SHOP_PK);
        this._targe.addChild(shop, 20);
    },

    // 防守队 调整
    onTeamChange:function() {
        var teamSet = new PkTeamSet(this._myPkData, PkVo.TEAM_DEF);
        this._targe.addChild(teamSet, 20);
    },

    // 排行榜
    onPkRank:function() {
        var rank = new PkRankView(this._targe);
        this._targe.addChild(rank, 20);
    },

    // 对战记录
    onFightNotes:function() {
        var note = new PkFightNotes();
        this._targe.addChild(note, 20);
    },

    // 获得战力
    getPower:function(myTeam) {
        var power = 0;
        for(var i in myTeam) {
            var hero = myTeam[i];
            power += hero.getPower();
        }

        return power;
    },

    // 重置
    onClear:function() {
        if(gamePlayer.stone < ConfigGlobalVar.ARENA_CD_COST_STONE) {
            NumUnit.prompts(LANSTR.PkView_zuanshibuzu);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.ClearArenaFightCD, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ClearArenaFightCD);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.getPlayerInfo(); // 刷新
            NumUnit.prompts(LANSTR.PkView_chongzhichenggong);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ClearArenaFightCD, []);
    },

    // 购买
    onBuy:function() {
        if(gamePlayer.getPrice(this._good.price_type) < this._good.price) {
            NumUnit.prompts(ConfigGoods2.getPriceName(this._good.price_type) + LANSTR.PkView_buzu);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyGoods2);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.getPlayerInfo(); // 刷新
            NumUnit.prompts(LANSTR.PkView_buyok);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyGoods2, [ConfigGoods2.ID_PK_BUY]);
    },

    // 每秒运行
    timeRunning:function() {
        var allTime = Math.round((Cache.getServerTime() - this._myPkData.lastFightTime * 1000) / 1000);

        this._txt_time_cold.setString(NumUnit.getTimeString(PkView.TIME_COLD - allTime) + LANSTR.PkView_hou);
        if(!this._txt_time_cold.visible) {
            this._txt_time_cold.visible = true;
            this._txt_pk_again.visible = true;
            this._img_stone_clear.visible = true;
            this._txt_stone_clear.visible = true;
            this._btn_clear.visible = true;
        }

        if(allTime >= PkView.TIME_COLD) {
            this.unschedule(this.timeRunning);
            this._txt_time_cold.visible = false;
            this._txt_pk_again.visible = false;
            this._img_stone_clear.visible = false;
            this._txt_stone_clear.visible = false;
            this._btn_clear.visible = false;

            this.isCooling = false;
        }
    },

    onExit:function() {
        var str = "";
        if(this._myPkData) {
            for(var i in this._myPkData.def_heros)
            {
                if(i == (this._myPkData.def_heros.length-1))
                    str += this._myPkData.def_heros[i].id;
                else
                    str += this._myPkData.def_heros[i].id + ",";
            }
            if (str) EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [str]);   // T307: không gửi đội thủ rỗng
        }

        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PkView);

        this._foeItem = null;
        this._foeData = null;
        this._def_team = null;
        // MainScene owns this atlas too. Keep its cached frames/textures alive.
        this._resPlist = (this._resPlist || []).filter(function(file) { return file !== res.Fight_map_main_plist; });
        this._resPngs = (this._resPngs || []).filter(function(file) { return file !== res.Fight_map_main_png; });
        this._super();
    }
});

PkView.DAILY_FIGHTS = 5;
PkView.TIME_COLD = 600; // PK 冷却时间
