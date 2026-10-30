/**
 * Created by Administrator on 2014/10/11.
 */

var PlunderVo = cc.Class.extend({

    id: 0,
    status: 1,           // 是否被掠夺  1 未被掠夺  2 被掠夺
    types: 0,            // 占领的类型  村庄 港口 林场
    can_pick: 0,         // 能领奖 0 不能 1 能
    has_pick: 0,         // 已领（无用）
    hero_ids: null,      // 英雄列表
    player_id: 0,
    player_lv: 0,
    player_name: "",
    player_icon: 0,
    fight_value: 0,      // 战斗力
    create_time: 0,      // 开始时间
    plunder_time: 0,     // 结束时间

    type: 0,             // 据点类型    未选择 占领 掠夺 攻城 领奖励

    ctor: function(data) {
        if (!data)
            return;

        this.id = data["id"] ? data["id"] : 0;
        this.status = data["status"] ? data["status"] : 1;
        this.types = data["types"] ? data["types"] : 0;
        this.can_pick = data["can_pick"] ? data["can_pick"] : 0;
        this.has_pick = data["has_pick"] ? data["has_pick"] : 0;
        this.player_id = data["player_id"] ? data["player_id"] : 0;
        this.player_lv = data["player_lv"] ? data["player_lv"] : 0;
        this.player_icon = data["player_icon"] ? data["player_icon"] : 0;
        this.player_name = data["player_name"] ? data["player_name"] : LANSTR.nonameteam;
        this.fight_value = data["fight_value"] ? data["fight_value"] : 0;
        this.create_time = data["create_time"] ? data["create_time"] : 0;
        this.plunder_time = data["plunder_time"] ? data["plunder_time"] : 0;

        this.hero_ids = [];
        if (data["hero_ids"] && data["hero_ids"].length > 0)
        {
            var ids = data["hero_ids"].split(",");
            for (var i in ids)
            {
                this.hero_ids[i] = {};
                this.hero_ids[i].hero_id = parseInt(ids[i]);
                this.hero_ids[i].treasure_id = this.id;
            }
        }

        if (this.can_pick == 1)
            this.type = MineralData.TYPE_REWARD;       // 领奖励状态
        else if (this.player_id == gamePlayer.id)
            this.type = MineralData.TYPE_HOLD;         // 自己占领
        else if (this.player_id != 0)
            this.type = MineralData.TYPE_PLUNDER;      // 可掠夺
        else
            this.type = MineralData.TYPE_NONE;         // 未选择

        this.heros = [];
        if (data.heros && data.heros.length > 0)
        {
            var atk = JSON.parse(data.heros);
            for (var i in atk)
            {
                var hero = new Hero(Config.hero[atk[i].hero_id]);
                hero.has_awake = atk[i].has_awake;
                hero.initUpdate(atk[i]);
                hero.status = Hero.HERO_HAD;
                this.heros.push(hero);
            }
        }
    }
});


var MineralData = {};
MineralData.TYPE_NONE = 0;      // 未选择
MineralData.TYPE_HOLD = 1;      // 自己占领
MineralData.TYPE_PLUNDER = 2;   // 可掠夺
MineralData.TYPE_FIGHT = 3;     // 可攻城
MineralData.TYPE_REWARD = 4;    // 可领奖励

MineralData.HOLD_NONE = 0;      // 未选择
MineralData.HOLD_CUN = 1;       // 村庄
MineralData.HOLD_GANG = 2;      // 港口
MineralData.HOLD_LIN = 3;       // 林场

MineralData.REWARD_ALL = 1;     // 未被掠夺
MineralData.REWARD_LITTLE = 2;  // 被掠夺 （自己被掠夺 || 掠夺别人）

MineralData.heros = null;       // 所有防守的英雄

MineralData.PlunderData = null; // 抢夺对方的Data
MineralData.PlunderWin = false; // 抢夺对方 是否胜利

MineralData.FIND_GOLD = 200;    // 每次搜索金钱

MineralData.mulit = 1;          // 矿洞收益 倍数

// 每小时获得资源
MineralData.getCunRes = function(lv) {
    if (lv > 40)
        lv = 40;
    return (3000 + lv * 100) * MineralData.mulit;
};

MineralData.getGangRes = function(lv) {
    if (lv > 40)
        lv = 40;
    return (1 + Math.floor(lv / 10)) * MineralData.mulit;
};

MineralData.getLinRes = function(lv) {
    if (lv > 40)
        lv = 40;
    return (1 + Math.floor(lv / 10)) * MineralData.mulit;
};

MineralData.getStone = function() {
    return 3;
};

MineralData.getSaoDaoQuan = function(){
    return 1;
};
