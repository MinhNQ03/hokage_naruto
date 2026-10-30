/**
 * Created by Administrator on 2014/10/13.
 *
 * "公会战"主界面
 */
var UnionWarView = BaseLayer.extend({

    _data : null,               // 我方公会基本信息
    _warTimeStatus : null,      // 公会战所属时期状态
    _changeStatusTime : null,   // 每次改变状态的时间
    _groupStatus : null,        // 公会状态
    _resource : null,           // 公会物资

    _bg : null,
    _materialsTxt : null,       // 公会物资
    _startime_m : null,
    _startime_s : null,
    _endtime_countdown : null,  // 公会战结束倒计时

    _myData : null,             // 自己公会信息
    _opponentData : null,       // 对方公会信息

    _start_btn : null,          // 宣战按钮
    _startImg : null,           // 已宣战图片
    _join_btn : null,           // 参战按钮

    _myPkData : null,
    _def_team : null,

    _sprite : null,

    ctor : function(data, result, groupStatus, resource) {
        this._super();

        this._data = data;
        this._warTimeStatus = result.status;
        this._changeStatusTime = result.change_time;
        this._groupStatus = groupStatus;
        this._resource = resource;

        this.init_bg();
    },

    init_bg : function() {
        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, UnionRes.war_floor, this);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 + 20, 650, 50, this, 7);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 + 20, this, 30, LANSTR.UnionWarView_gonghuizhantitle, cc.color.YELLOW);

        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);
        NumUnit.initImage(bg.x, bg.y + 50, UnionRes.war_bg, this);

        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        NumUnit.initScale9Sprite(this._bg.x, 85, 750, 100, this, 10);
        NumUnit.initLabelWithStrParser(this._bg.x - this._bg.width/2 + 100, 85, this,LANSTR.UnionWarView_fangshouzhenrong);

        // 调整防守按钮
        var btn_team_change = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onTeamChange, this);
        btn_team_change.setPosition(this._bg.x + this._bg.width/2 - 100, 85);
        NumUnit.initLabelYellow(btn_team_change.width/2, btn_team_change.height/2, btn_team_change, 24, LANSTR.PkView_tiaozheng);
        var menu_team_change = cc.Menu.create(btn_team_change);
        menu_team_change.setPosition(0,0);
        this.addChild(menu_team_change);

        // 我的阵容
        EventDispatcher.shared().addListener(SVRCMD.GetGroupLinuUp, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupLinuUp);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            this._myPkData = {};
            this._myPkData.def_heros = [];
            if(!data.data)
                return;
            var def_arr = JSON.parse(data.data.lineup.heros);
            for(var i = 0; i < def_arr.length; i++)
            {
                var id = Number(def_arr[i].hero_id);
                for(var j in gamePlayer.getHeros)
                {
                    if(id == gamePlayer.getHeros[j].id)
                        this._myPkData.def_heros.push(gamePlayer.getHeros[j]);
                }
            }

            this.updateDefTeam();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetGroupLinuUp, []);

        // 监听更新防守阵容
        EventDispatcher.shared().addListener(EventConst.updateUnionWarArmy, function() {
            this.updateDefTeam();
        }, this);

        // 监听公会战的状态
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.GroupFightStatus, function(cmd, data) {
            _this.unschedule(_this.onPrepareCountdown);
            _this.unschedule(_this.onOpenCountdown);

            _this._warTimeStatus = data.data.status;
            _this._changeStatusTime = data.data.change_time;
            if(_this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_OVER || _this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_FREE) {
                NumUnit.confirm(LANSTR.JoinWarView_wartimeyidao, function() {
                    _this._groupStatus = WarConst.STATUS_WAR_NONE;
                    _this.onChangeWarStatus();
                }, false);

            } else {
                _this.onChangeWarStatus();
            }

        }, this);

        this.onChangeWarStatus();
    },

    onChangeWarStatus : function() {
        if(this._sprite) {
            if(this._startImg) {
                juggler.remove(this._startImg);
            }
            if(this._join_btn) {
                juggler.remove(this._join_btn);
            }
            this._sprite.removeFromParent();
            this._sprite = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        if(this._groupStatus == WarConst.STATUS_WAR_NONE)
        {
            this.init_without();
        }
        else if(this._groupStatus == WarConst.STATUS_WAR_YET)
        {
            // 判断当前公会战所属时期
            if(this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_FREE
                || this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_OVER)         // 和平时期，可以宣战
            {
                this.init_without();
            }
            else if(this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_PREPARE)     // 准备时期，设置阵容
            {
                // 获取对方公会信息
                EventDispatcher.shared().addListener(SVRCMD.OpponentInfo, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.OpponentInfo);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if(errorcode) {
                        return;
                    }
                    if(!data.data) {    // 当报名公会为奇数时，未匹配到的公会
                        NumUnit.initLabel(this._bg.x, this._bg.y, this._sprite, 24, LANSTR.UnionWarView_meiyoupipeidao);
                        return;
                    }
                    this.init_prepare(data.data);
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.OpponentInfo, []);
            }
            else if(this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_FIGHT)       // 战争时期
            {
                // 获取对方公会信息
                EventDispatcher.shared().addListener(SVRCMD.OpponentInfo, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.OpponentInfo);
                    var errorcode = pkgReader.getPkgError(data);
                    Loading.remove();
                    if(errorcode) {
                        return;
                    }
                    if(!data.data) {    // 当报名公会为奇数时，未匹配到的公会
                        Loading.remove();
                        NumUnit.initLabel(this._bg.x, this._bg.y, this._sprite, 24, LANSTR.UnionWarView_meiyoupipeidao);
                        return;
                    }
                    this._opponentData = data.data;
                    this.init_warOpen();
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.OpponentInfo, []);
            }
        }
    },

    // 更新防守阵容
    updateDefTeam:function() {
        var myTeam = this._myPkData.def_heros;
        if(myTeam.length <= 0)
            return ;

        // 排序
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
            this._def_team[j].removeFromParent();
        }

        this._def_team = [];

        if(this._def_menu) {
            this._def_menu.removeFromParent();
            this._def_menu = null;
        }

        this._def_menu = cc.Menu.create();
        this._def_menu.setPosition(0,0);

        for(var i in myTeam) {
            var icon_id = Hero.getHeroAwakenIconId(myTeam[i]);
            this._def_team[i] = NumUnit.initImage(this._bg.x - 200 + i*100, 85, "#head_" + icon_id + ".jpg", this);
            var frame = new cc.MenuItemImage("#head_quality_" + myTeam[i].quality.quality + ".png", "#head_quality_" + myTeam[i].quality.quality + ".png", this.onTeamChange, this);
            frame.setPosition(this._def_team[i].x, this._def_team[i].y);
            this._def_team[i].scale = frame.scale = 0.8;
            this._def_menu.addChild(frame);
        }
        this.addChild(this._def_menu);
    },

    // 防守队 调整
    onTeamChange:function() {
        // 准备时期，设置阵容
        if(this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_PREPARE && this._groupStatus == WarConst.STATUS_WAR_YET) {
            var teamSet = new PkTeamSet(this._myPkData, PkVo.UNION_WAR);
            this.addChild(teamSet, 5);
        } else {
            NumUnit.prompts(LANSTR.UnionWarView_onlyzhangsetteam);
        }
    },

//////////////////////////////////////////////////// 未宣战界面 ////////////////////////////////////////////////////////////////////
    init_without : function(){
        if(this._sprite) {
            if(this._startImg) {
                juggler.remove(this._startImg);
            }
            if(this._join_btn) {
                juggler.remove(this._join_btn);
            }
            this._sprite.removeFromParent();
            this._sprite = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        var _this = this;

        // 宣战规则按钮
        var rule_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRuleView, this);
        rule_btn.setPosition(this._bg.x - this._bg.width/2 + 130, this._bg.y - 80);
        NumUnit.initLabelWithStrParser(rule_btn.width/2,rule_btn.height/2, rule_btn,LANSTR.UnionWarView_rule,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu_rule = cc.Menu.create(rule_btn);
        menu_rule.setPosition(0, 0);
        this._sprite.addChild(menu_rule);

        // 排行榜按钮
        var rank_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRankView, this);
        rank_btn.setPosition(this._bg.x + this._bg.width/2 - 130, this._bg.y - 80);
        NumUnit.initLabelWithStrParser(rank_btn.width / 2, rank_btn.height / 2, rank_btn,LANSTR.UnionWarView_rank,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu_rank = cc.Menu.create(rank_btn);
        menu_rank.setPosition(0, 0);
        this._sprite.addChild(menu_rank);

        // 宣战按钮
        this._start_btn = new cc.MenuItemImage(UnionRes.war_button_up, UnionRes.war_button_down, this.toStart, this);
        this._start_btn.setPosition(this._bg.x, rule_btn.y + 20);
        NumUnit.initImage(this._start_btn.width/2, this._start_btn.height/2 - 30, UnionRes.declare_war, this._start_btn);
        var menu_start = cc.Menu.create(this._start_btn);
        menu_start.setPosition(0, 0);
        this._sprite.addChild(menu_start);
        this._start_btn.setVisible(false);

        this._startImg = NumUnit.onEffectforever(this._sprite, this._start_btn.x, this._start_btn.y, "skeleton_union_proclaim", "texture_union_proclaim", "effect_union_proclaim");
        NumUnit.initImage(this._startImg.width/2, this._startImg.height/2 - 30, UnionRes.declare_war_yet, this._startImg);
        this._startImg.setVisible(false);

        if(this._groupStatus == WarConst.STATUS_WAR_NONE || this._warTimeStatus == WarConst.GROUP_FIGHT_STATUS_OVER) {   // 未宣战
            this._start_btn.setVisible(true);
            this._startImg.setVisible(false);
        } else {    // 已宣战
            this._start_btn.setVisible(false);
            this._startImg.setVisible(true);
        }

        var materialsString = cc.formatStr(LANSTR.UnionWarView_wuzi, this._resource);
        this._materialsTxt = NumUnit.initLabel(this._bg.x, this._start_btn.y - 85, this._sprite, 22, materialsString, cc.color.WHITE);

        EventDispatcher.shared().addListener(SVRCMD.GetGroupResource, function(cmd, data) {
            _this._resource = data.data.resource;
            var materialsString = cc.formatStr(LANSTR.UnionWarView_wuzi, _this._resource);
            _this._materialsTxt.setString(materialsString);
        }, this);

        if(this._data.group.last_opponent != "")    // 如果之前有参加公会战，则显示上一场结果
        {
            EventDispatcher.shared().addListener(SVRCMD.GetGroupInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupInfo);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return ;
                }
                this.warResultContent(data.data.group);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.GetGroupInfo, [this._data.playerGroup.group_id]);
        }
    },

    warResultContent : function(obj) {
        NumUnit.initScale9Sprite(this._bg.x, this._bg.y + 140, 600, 250, this._sprite, 9);
        NumUnit.initImage(this._bg.x, this._bg.y + this._bg.height / 2 - 70, UnionRes.war_title, this._sprite);
        var war_result_txt = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height / 2 - 60, this._sprite, 22, LANSTR.UnionWarView_shangyicijieguo, cc.color.WHITE);

//        NumUnit.initLabel(this._bg.x, this._bg.y - 10, this._sprite, 22, LANSTR.UnionWarView_yifasong);

        var vs_txt = NumUnit.initImage(war_result_txt.x, war_result_txt.y - 50, UnionRes.war_vs, this._sprite);

        // 我方公会
        var myIconImg = NumUnit.initImageTwo(vs_txt.x - 80, vs_txt.y, "#equip_" + obj.icon + ".jpg", "#item_frame_3.png", this._sprite);
        myIconImg.setScale(0.5);
        NumUnit.initImage(myIconImg.x, myIconImg.y - 50, UnionRes.war_union_name_bg, this._sprite);
        NumUnit.initLabel(myIconImg.x, myIconImg.y - 50, this._sprite, 22, obj.name);
        NumUnit.initLabelWithStrParser(myIconImg.x, myIconImg.y - 80, this._sprite,LANSTR.UnionWarView_jifen,[obj.last_point]);
        var myResult = "";
        var oppositeResult = null;
        if(obj.last_is_win == 1) {
            myResult = UnionRes.war_icon_win;
            oppositeResult = UnionRes.war_icon_lose;
        } else {
            myResult = UnionRes.war_icon_lose;
            oppositeResult = UnionRes.war_icon_win;
        }
        NumUnit.initImage(myIconImg.x, myIconImg.y - 125, myResult, this._sprite);

        // 对方公会
        var icon = 20001;
        if(obj.last_opponent_icon != 0)
            icon = obj.last_opponent_icon;
        var oppositeIconImg = NumUnit.initImageTwo(vs_txt.x + 80, vs_txt.y, "#equip_" + icon + ".jpg", "#item_frame_3.png", this._sprite);
        oppositeIconImg.setScale(0.5);
        NumUnit.initImage(oppositeIconImg.x, oppositeIconImg.y - 50, UnionRes.war_union_name_bg, this._sprite);
        NumUnit.initLabel(oppositeIconImg.x, oppositeIconImg.y - 50, this._sprite, 22, obj.last_opponent);
        NumUnit.initLabelWithStrParser(oppositeIconImg.x, oppositeIconImg.y - 80, this._sprite,LANSTR.UnionWarView_jifen,[obj.last_opponent_point]);
        NumUnit.initImage(oppositeIconImg.x, oppositeIconImg.y - 125, oppositeResult, this._sprite);
    },

    toRuleView : function() {
        var rule = new DeclareWarRuleView();
        this.addChild(rule);
    },

    toStart : function() {
        if(this._groupStatus == WarConst.STATUS_WAR_NONE && this._warTimeStatus != WarConst.GROUP_FIGHT_STATUS_FREE) {
            NumUnit.prompts(LANSTR.UnionWarView_cuoguokaizhanshijian);
            return;
        }
        // 只有会长和长老可以开启宣战
        if(this._data.playerGroup.role != UnionConst.GROUP_ROLE_BOSS && this._data.playerGroup.role != UnionConst.GROUP_ROLE_ELDERS) {
            NumUnit.prompts(LANSTR.UnionWarView_onlyzhanglaohuizhang);
            return;
        }
        // Resource and member counts may change while this view is open.
        // Registration validates the current guild values on the server.
        cc.log("开始宣战");
        EventDispatcher.shared().addListener(SVRCMD.Registration, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Registration);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this._start_btn.setVisible(false);
            this._startImg.setVisible(true);
            this._groupStatus = WarConst.STATUS_WAR_YET;
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.Registration, []);
    },

//////////////////////////////////////////////////// 准备期间界面 ////////////////////////////////////////////////////////////////////

    init_prepare : function(data) {
        if(this._sprite) {
            if(this._startImg) {
                juggler.remove(this._startImg);
            }
            if(this._join_btn) {
                juggler.remove(this._join_btn);
            }
            this._sprite.removeFromParent();
            this._sprite = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        NumUnit.initScale9Sprite(this._bg.x, this._bg.y + 100, 600, 250, this._sprite, 9);
        NumUnit.initLabelTwoColor(this._bg.x - 150, this._bg.y + 150, this._sprite, 24, LANSTR.UnionWarView_duishou, gameColor.gold, data.group.name, cc.color.WHITE);

        // 排行榜按钮
        var rank_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRankView, this);
        rank_btn.setPosition(this._bg.x + this._bg.width/2 - 130, this._bg.y - 80);
        NumUnit.initLabelWithStrParser(rank_btn.width / 2, rank_btn.height / 2, rank_btn,LANSTR.UnionWarView_rank,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu_rank = cc.Menu.create(rank_btn);
        menu_rank.setPosition(0, 0);
        this._sprite.addChild(menu_rank);

        var node = new cc.Node();
        this._sprite.addChild(node);

        var still_1 = NumUnit.initLabel(0, 0, node, 24, LANSTR.UnionWarView_startcountdown, gameColor.gold, null, 0,0,0,0);
        var still_2 = NumUnit.initLabel(0, 0, node, 24, LANSTR.UnionWarView_fen, gameColor.gold, null, 0,0,0,0);
        var still_3 = NumUnit.initLabel(0, 0, node, 24, LANSTR.UnionWarView_miao, gameColor.gold, null, 0,0,0,0);
        this._startime_m = NumUnit.initLabel(0, 0, node, 24, " 00 ", cc.color.RED, null, 0,0,0.5,0);
        this._startime_s = NumUnit.initLabel(0, 0, node, 24, " 00 ", cc.color.RED, null, 0,0,0.5,0);

        var ww = still_1.getContentSize().width + still_2.getContentSize().width + still_3.getContentSize().width + this._startime_m.getContentSize().width + this._startime_s.getContentSize().width;
        var hh = still_1.getContentSize().height;
        node.setContentSize(cc.size(ww, hh));
        node.setAnchorPoint(cc.p(0.5, 0.5));
        node.setPosition(this._bg.x, this._bg.y + 90);

        this._startime_m.x = still_1.getContentSize().width + this._startime_m.getContentSize().width / 2;
        still_2.x = this._startime_m.x + this._startime_m.getContentSize().width / 2;
        this._startime_s.x = still_2.x + still_2.getContentSize().width + this._startime_s.getContentSize().width / 2;
        still_3.x = this._startime_s.x + this._startime_s.getContentSize().width / 2;

        NumUnit.initLabel(this._bg.x, this._bg.y + 30, this._sprite, 24, LANSTR.UnionWarView_querenfangshouzhenrong, gameColor.gold, null, 400, 50);

        var time = Math.max(0, Math.ceil(this._changeStatusTime - Cache.getServerTime()/1000));
        var m = parseInt(time / 60);
        var s = parseInt(time % 60);
        m = m <= 9 ? "0" + m : m;
        s = s <= 9 ? "0" + s : s;
        this._startime_m.setString(m);
        this._startime_s.setString(s);
        this.onPrepareCountdown();
        this.schedule(this.onPrepareCountdown, 0.5);

        var date = new Date((this._changeStatusTime + 7*3600)*1000);
        var h = date.getUTCHours();
        var fen = date.getUTCMinutes();
        h = h <= 9 ? "0" + h : h;
        fen = fen <= 9 ? "0" + fen : fen;

        var node2 = new cc.Node();
        this._sprite.addChild(node2);

        var start_1 = NumUnit.initLabel(0, 0, node2, 24, LANSTR.UnionWarView_jiangyu, gameColor.gold, null, 0,0,0,0);
        var start_2 = NumUnit.initLabel(0, 0, node2, 24, " " + h + ":" + fen + " ", cc.color.RED, null, 0,0,0,0);
        var start_3 = NumUnit.initLabel(0, 0, node2, 24, LANSTR.UnionWarView_kaishi, gameColor.gold, null, 0,0,0,0);

        var ww2 = start_1.getContentSize().width + start_2.getContentSize().width + start_3.getContentSize().width;
        var hh2 = start_1.getContentSize().height;
        node2.setContentSize(cc.size(ww2, hh2));
        node2.setAnchorPoint(cc.p(0.5, 0.5));
        node2.setPosition(this._bg.x, this._bg.y + 125);

        start_2.x = start_1.getContentSize().width;
        start_3.x = start_2.x + start_2.getContentSize().width;
    },

    onPrepareCountdown : function() {
        var time = Math.max(0, Math.ceil(this._changeStatusTime - Cache.getServerTime()/1000));
        var m = parseInt(time / 60);
        var s = parseInt(time % 60);
        m = m <= 9 ? "0" + m : m;
        s = s <= 9 ? "0" + s : s;
        this._startime_m.setString(m);
        this._startime_s.setString(s);

        if(time <= 0) {
            this.unschedule(this.onPrepareCountdown);
        }
    },

//////////////////////////////////////////////////// 开战期间界面 ////////////////////////////////////////////////////////////////////

    init_warOpen : function() {
        if(this._sprite) {
            if(this._startImg) {
                juggler.remove(this._startImg);
            }
            if(this._join_btn) {
                juggler.remove(this._join_btn);
            }
            this._sprite.removeFromParent();
            this._sprite = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        // 排行榜按钮
        var rank_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRankView, this);
        rank_btn.setPosition(this._bg.x + this._bg.width/2 - 130, this._bg.y - 80);
        NumUnit.initLabelWithStrParser(rank_btn.width / 2, rank_btn.height / 2, rank_btn,LANSTR.UnionWarView_rank,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu_rank = cc.Menu.create(rank_btn);
        menu_rank.setPosition(0, 0);
        this._sprite.addChild(menu_rank);

        // 参战按钮
        this._join_btn = NumUnit.onEffectforever(this._sprite, this._bg.x, this._bg.y + 30, "skeleton_union_proclaim", "texture_union_proclaim", "effect_union_proclaim");
        NumUnit.initImage(this._join_btn.width/2, this._join_btn.height/2 - 30, UnionRes.join_battle, this._join_btn);

        var _this = this;
        var isMoving = false;
        var posNow = null;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan : function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = posNow = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(_this._join_btn.x - 88, _this._join_btn.y - 85, 176, 170);

                if (cc.rectContainsPoint(rect, locationInNode)) {
                    return true;
                }
                return false;
            },
            onTouchMoved : function(touch, event) {
                var target = event.getCurrentTarget();
                var location = target.convertToNodeSpace(touch.getLocation());
                if(Math.abs(location.x - posNow.x) > 10) {
                    isMoving = true;
                }
            },
            onTouchEnded : function() {
                if(isMoving){
                    isMoving = false;
                    return;
                }
                _this.toJoinWar();
            }

        });
        cc.eventManager.addListener(onTouch, this);

        NumUnit.initLabel(this._join_btn.x, this._join_btn.y + 120, this._sprite, 24, LANSTR.UnionWarView_yikaishi, cc.color.WHITE);

        this._endtime_countdown = NumUnit.initLabel(this._join_btn.x, this._join_btn.y - 120, this._sprite, 24, "");

        var time = Math.max(0, Math.ceil(this._changeStatusTime - Cache.getServerTime()/1000));
        var h = parseInt(time / 3600);
        var m = parseInt((time - h*3600) / 60);
        var endTimeString = cc.formatStr(LANSTR.UnionWarView_zhandoujiangyu, h, m);
        this._endtime_countdown.setString(endTimeString);
        this.onOpenCountdown();
        this.schedule(this.onOpenCountdown, 55);
    },

    onOpenCountdown : function() {
        var time = Math.max(0, Math.ceil(this._changeStatusTime - Cache.getServerTime()/1000));
        var h = parseInt(time / 3600);
        var m = parseInt((time - h*3600) / 60);
        var endTimeString = cc.formatStr(LANSTR.UnionWarView_zhandoujiangyu, h, m);
        this._endtime_countdown.setString(endTimeString);

        if(time <= 0) {
            this.unschedule(this.onOpenCountdown);
        }
    },

    toJoinWar : function() {
        cc.log("参加战斗");
        Loading.loadRes(res_war, function () {
            var warScene = new UnionWarScene();
            cc.director.runScene(warScene);
        });
    },

    toRankView : function() {
        cc.log("查看公会战绩排行");
        EventDispatcher.shared().addListener(SVRCMD.GroupRank, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            var target = cc.director.getRunningScene();
            var rank = new WarRankView(data.data.groups);
            target.addChild(rank);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GroupRank, []);
    },

    onExit:function() {
        if(this._startImg) {
            juggler.remove(this._startImg);
        }
        if(this._join_btn) {
            juggler.remove(this._join_btn);
        }
        this.unschedule(this.onPrepareCountdown);
        this.unschedule(this.onOpenCountdown);

        EventDispatcher.shared().removeListenerByDelgate(this);
        var str = "";
        if(this._myPkData) {
            for(var i in this._myPkData.def_heros)
            {
                if(i == (this._myPkData.def_heros.length-1))
                    str += this._myPkData.def_heros[i].id;
                else
                    str += this._myPkData.def_heros[i].id + ",";
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateUnionWarArmy, [str]);
        }

        this._super();
    }
});