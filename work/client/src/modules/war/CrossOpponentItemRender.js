/**
 * Created by Administrator on 2014/10/17.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossOpponentItemRender = ccui.Layout.extend({

    _group_id : null,
    _obj : null,
    _battleInfo : null,         // 双方战斗信息
    _personData : null,         // 自己个人战斗信息
    _role : null,               // 自己的角色

    data : null,
    _star : null,
    _status : null,
    _last_atk_time : null,
    _fightingImg : null,
    _sprite : null,
    _headImg : null,

    ctor : function(group_id, obj, battleInfo, personData, role, serverId) {
        this._super();
        this._group_id = group_id;
        this._obj = obj;
        this._battleInfo = battleInfo;
        this._personData = personData;
        this._role = role;
        this._server_id = serverId;

        var icon = gamePlayer.getIcon(obj.icon);
        var itemBg = NumUnit.initButtonUI(icon, icon, this.onClickFrame, this);
        itemBg.setScale(0.75);
        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        var headImg = this._headImg = NumUnit.initImage(itemBg.x, itemBg.y, gamePlayer.getFrame(obj.icon), this);
        headImg.setScale(0.75);
        var level_floor = NumUnit.initImage(headImg.x - 35, headImg.y - 30, UiRes.team_level, this);
        var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, obj.lv);

        if(obj.role == UnionConst.GROUP_ROLE_BOSS) {
            NumUnit.initImage(itemBg.x, itemBg.y + 30, WarRes.war_map_huizhang, this);
        } else if(obj.role == UnionConst.GROUP_ROLE_ELDERS) {
            NumUnit.initImage(itemBg.x, itemBg.y + 20, WarRes.war_map_zhanglao, this);
        }

        NumUnit.initImage(itemBg.x, headImg.y - 70, WarRes.war_map_name_floor, this);
        var name = NumUnit.initLabel(itemBg.x, headImg.y - 70, this, 20, obj.name);

//        this._fightingImg = NumUnit.initImage(itemBg.x, itemBg.y, UnionRes.guild_fight, this);
//        this._fightingImg.setVisible(false);

        this._fightingImg = NumUnit.onEffectforever(this, itemBg.x, itemBg.y + 50, "skeleton_union_fighting", "texture_union_fighting", "effect_union_fighting");
        this._fightingImg.setScale(0.75);
        this._fightingImg.setVisible(false);
        if(this._fightingImg) {
            juggler.remove(this._fightingImg);
        }

        var liveData = null;
//        for(var i = 0; i < battleInfo.targetLineupStatus.length; i++) {
        for(var i in battleInfo.targetLineupStatus) {
            if(obj.player_id == battleInfo.targetLineupStatus[i].player_id) {
                liveData = battleInfo.targetLineupStatus[i];
            }
        }

        if(this._sprite) {
            this._sprite.removeFromParent();
            this._sprite = null;
        }

        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        // 星星
        for(var i = 0; i < 5; i++) {
            var dark_star = NumUnit.initImage(headImg.x - 30 + 15*i, headImg.y - 50, UiRes.icon_star_dark, this._sprite);
            dark_star.setScale(0.3);
        }
        for(var i = 0; i < liveData.star; i++) {
            var light_star = NumUnit.initImage(headImg.x - 30 + 15*i, headImg.y - 50, UiRes.icon_star_light, this._sprite);
            light_star.setScale(0.3);
        }

        if(liveData.status == 1) {
            this._fightingImg.setVisible(true);
            if(this._fightingImg) {
                juggler.add(this._fightingImg);
            }
        }

        this._star = liveData.star;
        this._status = liveData.status;
        this._last_atk_time = liveData.last_atk_time;

        this.data = {
            player_id : liveData.player_id,
            star : liveData.star,
            last_atk_time : liveData.last_atk_time
        };

        this.onCountdown();
        this.schedule(this.onCountdown,.5);
    },

    onClickFrame : function() {
        if(this._status == 1) {
            NumUnit.prompts(LANSTR.OpponentItemRender_figthing);
            return;
        }
        cc.log("点击查看对手玩家防守队伍");
//        var target = cc.director.getRunningScene();
        EventDispatcher.shared().addListener(SVRCMD.CsGetHeroLineup, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGetHeroLineup);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            var target = cc.director.getRunningScene();
            var popup = new CrossOpponentPlayerPopup(data.data.lineup, this._personData, this._obj.player_id, this._battleInfo, this._role, this._server_id);
            target.addChild(popup);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CsGetHeroLineup, [this._server_id, this._group_id, this._obj.player_id]);
    },

    setStar: function (value) {
        if(this._star >= value)
            return;

        this._star = value;
        if(this._sprite) {
            this._sprite.removeFromParent();
            this._sprite = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        for(var i = 0; i < 5; i++) {
            var dark_star = NumUnit.initImage(this._headImg.x - 30 + 15*i, this._headImg.y - this._headImg.height/2, UiRes.icon_star_dark, this._sprite);
            dark_star.setScale(0.3);
        }
        for(var i = 0; i < this._star; i++) {
            var light_star = NumUnit.initImage(this._headImg.x - 30 + 15*i, this._headImg.y - this._headImg.height/2, UiRes.icon_star_light, this._sprite);
            light_star.setScale(0.3);
        }
    },

    getStar: function () {
        return this._star;
    },

    setLastAtkTime : function(value) {
        this._last_atk_time = value;

        var startTime = NumUnit.toDate(value); // parse an toàn mọi nền tảng (xem NumUnit.toDate)
        var nowTime = new Date(Cache.getServerTime());
        var continueTime = (nowTime.getMinutes() - startTime.getMinutes())*60 + (nowTime.getSeconds() - startTime.getSeconds());
        var cdTime = 2 * 60;

        if(cdTime - continueTime > 0) {
            this._status = 1;   // 在战斗中
            this._fightingImg.setVisible(true);
            if(this._fightingImg) {
                juggler.add(this._fightingImg);
            }
            this.onCountdown();
            this.schedule(this.onCountdown,.5);
        } else {
            this._status = 0;
            this._fightingImg.setVisible(false);
            if(this._fightingImg) {
                juggler.remove(this._fightingImg);
            }
        }

    },

    getLastAtkTime : function() {
        return this._status;
    },

    onCountdown : function() {
        if(this._last_atk_time <= 0)
            return;

        var continueTime = (Cache.getServerTime()/1000 - this._last_atk_time);
        var cdTime = 2 * 60;
        if(cdTime - continueTime > 0) {
            this._status = 1;   // 在战斗中
            this._fightingImg.setVisible(true);
            if(this._fightingImg) {
                juggler.add(this._fightingImg);
            }
        } else {
            this._status = 0;
            this._fightingImg.setVisible(false);
            if(this._fightingImg) {
                juggler.remove(this._fightingImg);
            }
            this.unschedule(this.onCountdown);
        }
    },

    onExit: function () {
        if(this._fightingImg) {
            juggler.remove(this._fightingImg);
        }
        this.unschedule(this.onCountdown);
        this._super();
    }
});



var _pro = CrossOpponentItemRender.prototype;
cc.defineGetterSetter(_pro, "star",_pro.getStar, _pro.setStar);
cc.defineGetterSetter(_pro, "last_atk_time",_pro.getLastAtkTime, _pro.setLastAtkTime);