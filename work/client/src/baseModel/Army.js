/**
 * Created by Administrator on 2014/6/27.
 *
 * 战斗队伍
 */
var Army = cc.Class.extend({

    common_str : null,      // 常规队伍
    waterfall_str : null,   // 真实瀑布队伍
    palace_str : null,      // 蛤蟆神殿队伍
    woman_str : null,       // 女忍者之道队伍
    pk_def_str : null,      // PK防守队伍
    hegemony_str : null,    // 忍界争霸队伍
    union_war_str : null,   // 公会战防守队伍
    war_attack_str : null,  // 公会战攻击队伍
    mineral_str : null,     // 忍者据点队伍
    losttower_str : null,   // 失落之塔队伍
    crossWar_str: null,     // 跨服工会队伍

    private_chat_create_time : null,    // 接受最后私聊时间


    ctor : function () {

    },

    rander : function () {

        if(cc.sys.localStorage.getItem(gamePlayer.id + "common_army")) {
            this.common_str = cc.sys.localStorage.getItem(gamePlayer.id + "common_army");
        } else {
            this.common_str = "";
        }

        if(cc.sys.localStorage.getItem(gamePlayer.id + "waterfall_army")) {
            this.waterfall_str = cc.sys.localStorage.getItem(gamePlayer.id + "waterfall_army");
        } else {
            this.waterfall_str = "";
        }

        if(cc.sys.localStorage.getItem(gamePlayer.id + "palace_army")) {
            this.palace_str = cc.sys.localStorage.getItem(gamePlayer.id + "palace_army");
        } else {
            this.palace_str = "";
        }

        if(cc.sys.localStorage.getItem(gamePlayer.id + "woman_army")) {
            this.woman_str = cc.sys.localStorage.getItem(gamePlayer.id + "woman_army");
        } else {
            this.woman_str = "";
        }

        if(cc.sys.localStorage.getItem(gamePlayer.id + "mineral_army_01")) {
            this.mineral_str = cc.sys.localStorage.getItem(gamePlayer.id + "mineral_army_01");
        } else {
            this.mineral_str = "";
        }

        if(cc.sys.localStorage.getItem(gamePlayer.id + "pk_def_army")) {
            this.pk_def_str = cc.sys.localStorage.getItem(gamePlayer.id + "pk_def_army");
        } else {
            this.pk_def_str = this.common_str;
        }

        if(cc.sys.localStorage.getItem(gamePlayer.id + "union_war_army")) {
            this.union_war_str = cc.sys.localStorage.getItem(gamePlayer.id + "union_war_army");
        } else {
            this.union_war_str = this.pk_def_str;
        }


        if(cc.sys.localStorage.getItem(gamePlayer.id + "cross_war_army")) {
            this.crossWar_str = cc.sys.localStorage.getItem(gamePlayer.id + "cross_war_army");
        } else {
            this.crossWar_str = "";
        }
        

        this.war_attack_str = "";
        this.hegemony_str = "";
        this.losttower_str = "";


        if(cc.sys.localStorage.getItem(gamePlayer.id + "private_chat_create_time")) {
            this.private_chat_create_time = cc.sys.localStorage.getItem(gamePlayer.id + "private_chat_create_time");
        } else {
            this.private_chat_create_time = 0;
        }
        // J434b: mốc create_time của tin Liên SV mới nhất ĐÃ XEM (lưu theo nhân vật, như private_chat_create_time)
        // ⇒ đăng nhập lại mà có tin Liên SV mới hơn mốc này thì vẫn chấm đỏ.
        this.lsv_read_time = Number(cc.sys.localStorage.getItem(gamePlayer.id + "lsv_read_time")) || 0;



        EventDispatcher.shared().addListener(EventConst.updateCommonArmy, function(cmd, data){
            this.updateCommon(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateWaterfallArmy, function(cmd, data){
            this.updateWaterfall(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updatePalaceArmy, function(cmd, data){
            this.updatePalace(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateWomanArmy, function(cmd, data) {
            this.updateWoman(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateDefTeam, function(cmd, data){
            this.updatePkDef(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateHegemonyArmy, function(cmd, data){
            this.updateHegemony(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateLostTowerArmy, function (cmd, data) {
            this.updateLostTower(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateUnionWarArmy, function(cmd, data){
            this.updateUnionWar(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateWarAttackArmy, function(cmd, data){
            this.updateWarAttack(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateMineralArmy, function(cmd, data){
            this.updateMineral(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.privateCreateTiem, function(cmd, data){
            this.updatePrivateCreateTime(data[0]);
        }, this);


        EventDispatcher.shared().addListener(EventConst.updateCrossWarArmy, function(cmd, data){
            this.updateCrossWar(data[0]);
        }, this);
        
    },

    // 更新常规队伍
    updateCommon : function (str) {
        this.common_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "common_army", str);
    },

    // 更新真实瀑布队伍
    updateWaterfall : function (str) {
        this.waterfall_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "waterfall_army", str);
    },

    // 更新蛤蟆神殿队伍
    updatePalace : function (str) {
        this.palace_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "palace_army", str);
    },

    // 更新女忍者之道队伍
    updateWoman : function (str) {
        this.woman_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "woman_army", str);
    },

    // 更新忍者据点队伍
    updateMineral : function (str) {
        this.mineral_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "mineral_army_01", str);
    },

    // 更新PK防守队伍
    updatePkDef : function (str) {
        this.pk_def_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "pk_def_army", str);
        Netty.shared().sendPackage(SVRCMD.SetArenaLineup, [PkVo.TEAM_DEF, str]);
    },

    // 更新公会防守战队伍
    updateUnionWar : function(str) {
        this.union_war_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "union_war_army", str);
        Netty.shared().sendPackage(SVRCMD.SetGroupFightLineupEx, [str]);
    },

    // 更新公会战攻击队伍
    updateWarAttack : function(str) {
        this.war_attack_str = str;
    },

    // 更新忍界争霸队伍
    updateHegemony : function (str) {
        this.hegemony_str = str;
    },

    // 更新失落之塔队伍
    updateLostTower : function (str) {
        this.losttower_str = str;
    },

    // 更新跨服工会队伍
    updateCrossWar : function (str) {
        this.crossWar_str = str;
        cc.sys.localStorage.setItem(gamePlayer.id + "cross_war_army", str);
    },


    // 更新最后接受私聊时间
    updatePrivateCreateTime : function(create_time) {
        this.private_chat_create_time = create_time;
        cc.sys.localStorage.setItem(gamePlayer.id + "private_chat_create_time", create_time);
    },

    // J434b: đã xem tab Liên SV tới tin có create_time này (chỉ tăng, không lùi).
    updateLsvReadTime : function(create_time) {
        var t = Number(create_time) || 0;
        if (t <= (Number(this.lsv_read_time) || 0)) return;
        this.lsv_read_time = t;
        cc.sys.localStorage.setItem(gamePlayer.id + "lsv_read_time", t);
    }
});

Army.create = function () {
    var army = new Army();
    return army;
};

var gameArmy = Army.create();